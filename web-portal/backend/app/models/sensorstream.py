"""Sensorstream: stack ที่ผู้ใช้ลากการ์ดในหน้า Stream Designer (docs/SENSORSTREAM_API.md ข้อ 3)

stack 1 ตัว = workflow FaaSr 1 ตัว ของบน cloud ทุกชิ้นตั้งชื่อด้วย slug (sensorstream-<slug>-...)
"""
import uuid

from sqlalchemy import (
    CheckConstraint, Column, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.configs.db import Base

STACK_STATUSES = ("draft", "deploying", "running", "paused", "stopped", "deleting", "deleted", "failed")
RESOURCE_KINDS = ("lambda", "gh_workflow", "ow_action", "mqtt_user", "s3_prefix", "workflow_json")
JOB_KINDS = ("deploy", "delete")
JOB_STATUSES = ("queued", "running", "succeeded", "failed")


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class SensorstreamStack(Base):
    """draft → deploying → running ⇄ paused → stopped → deleting → deleted, failed ได้จากทุกขั้น"""
    __tablename__ = "sensorstream_stacks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(80), nullable=False)
    # ใช้ในชื่อของจริงทุกชิ้น เปลี่ยนไม่ได้หลังสร้าง (ชื่อ Lambda ยาวได้ 64 ตัว จึงจำกัด 20)
    # unique เฉพาะ stack ที่ยังไม่ลบ: ลบแล้วชื่อเดิมใช้ใหม่ได้ (migration 20261221_01)
    slug = Column(String(20), nullable=False)
    status = Column(String(16), nullable=False, default="draft", server_default="draft")
    latest_revision = Column(Integer, nullable=False, default=0, server_default="0")
    deployed_revision = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    owner = relationship("User", foreign_keys=[owner_id])

    __table_args__ = (
        CheckConstraint(_in("status", STACK_STATUSES), name="ck_sensorstream_stacks_status"),
        CheckConstraint("slug ~ '^[a-z0-9][a-z0-9-]{0,19}$'", name="ck_sensorstream_stacks_slug"),
        Index("uq_sensorstream_stacks_slug_live", "slug", unique=True, postgresql_where=text("status <> 'deleted'")),
    )


class SensorstreamRevision(Base):
    """กราฟทุกครั้งที่บันทึก faasr_json = JSON ที่สร้างจากกราฟ (ไม่มี key) ใส่ตอน validate ผ่าน"""
    __tablename__ = "sensorstream_revisions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    stack_id = Column(UUID(as_uuid=True), ForeignKey("sensorstream_stacks.id", ondelete="CASCADE"), nullable=False)
    revision = Column(Integer, nullable=False)
    graph = Column(JSONB, nullable=False)
    faasr_json = Column(JSONB, nullable=True)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        UniqueConstraint("stack_id", "revision", name="uq_sensorstream_revisions_stack_revision"),
    )


class SensorstreamResource(Base):
    """ของจริงบน cloud / edge ที่ stack สร้าง จดก่อนสร้างจริง ลบได้เฉพาะของที่อยู่ในตารางนี้"""
    __tablename__ = "sensorstream_resources"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    stack_id = Column(UUID(as_uuid=True), ForeignKey("sensorstream_stacks.id", ondelete="CASCADE"), nullable=False)
    kind = Column(String(16), nullable=False)
    external_id = Column(String(255), nullable=False)       # ชื่อ / ARN / path
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint(_in("kind", RESOURCE_KINDS), name="ck_sensorstream_resources_kind"),
        Index("ix_sensorstream_resources_stack", "stack_id"),
    )


class SensorstreamJob(Base):
    """งานเบื้องหลังที่ทำเป็นขั้น (deploy / ลบ) steps = [{name, status, startedAt, finishedAt, error}]"""
    __tablename__ = "sensorstream_jobs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    stack_id = Column(UUID(as_uuid=True), ForeignKey("sensorstream_stacks.id", ondelete="CASCADE"), nullable=False)
    kind = Column(String(16), nullable=False)
    revision = Column(Integer, nullable=True)
    status = Column(String(16), nullable=False, default="queued", server_default="queued")
    steps = Column(JSONB, nullable=False, default=list, server_default="[]")
    error = Column(Text, nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        CheckConstraint(_in("kind", JOB_KINDS), name="ck_sensorstream_jobs_kind"),
        CheckConstraint(_in("status", JOB_STATUSES), name="ck_sensorstream_jobs_status"),
        Index("ix_sensorstream_jobs_stack", "stack_id"),
    )


class SensorstreamDevice(Base):
    """อุปกรณ์ของ stack เก็บแค่ hash ของรหัส MQTT (แบบ mosquitto_passwd) รหัสจริงแสดงครั้งเดียวตอนออก"""
    __tablename__ = "sensorstream_devices"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    stack_id = Column(UUID(as_uuid=True), ForeignKey("sensorstream_stacks.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(40), nullable=False)
    mqtt_user = Column(String(64), nullable=False, unique=True)   # <slug>-<name>
    password_hash = Column(Text, nullable=True)                   # ยังไม่ออกรหัส = null
    last_seen_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        UniqueConstraint("stack_id", "name", name="uq_sensorstream_devices_stack_name"),
        CheckConstraint("name ~ '^[a-z0-9][a-z0-9-]{0,39}$'", name="ck_sensorstream_devices_name"),
    )
