from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, Boolean, Enum, false
from sqlalchemy.sql import func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from app.configs.db import Base
import uuid
import enum


class ServiceType(enum.Enum):
    """
    Service types สำหรับ sessions:
    
    - LAB: Lab assignment ที่นักเรียนทำ (ผูกกับ lab_id)
    - COMPUTE_SERVICE: General compute/sandbox ที่ไม่ผูกกับ lab
    - AI_TRAINING: AI/ML model training jobs (มักใช้ GPU, รันนาน, ต้อง checkpoint)
    """
    LAB = "lab"
    COMPUTE_SERVICE = "compute_service"
    AI_TRAINING = "ai_training"


class SessionStatus(enum.Enum):
    PENDING = "pending"
    RUNNING = "running"
    STOPPED = "stopped"
    FAILED = "failed"


class SessionEndReason(enum.Enum):
    """session จบเพราะอะไร (NULL = ยังไม่จบ หรือจบก่อนมี column นี้)

    - USER_DELETE: ผู้ใช้กดปิดเอง
    - EXPIRED: cluster หายหลัง expires_at (autostop ตาม lifespan_minutes)
    - LOST: cluster หายก่อนเวลา (pod / EC2 ตายเอง)
    - LAUNCH_FAILED: launch หรือ setup ไม่ผ่าน
    - STALE_PENDING: PENDING ค้างเกิน timeout (backend ตายกลาง launch)
    - PRELAUNCH_UNCLAIMED: เครื่องที่เปิดรอไว้ให้ในคาบ online แต่นักศึกษาไม่กด Start ทันเวลา ระบบคืนเครื่อง
    """
    USER_DELETE = "user_delete"
    EXPIRED = "expired"
    LOST = "lost"
    LAUNCH_FAILED = "launch_failed"
    STALE_PENDING = "stale_pending"
    PRELAUNCH_UNCLAIMED = "prelaunch_unclaimed"


class Session(Base):
    __tablename__ = "sessions"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    lab_id = Column(UUID(as_uuid=True), ForeignKey("labs.id"), nullable=True)
    lab_image_id = Column(UUID(as_uuid=True), ForeignKey("lab_images.id"), nullable=True)
    service_type = Column(Enum(ServiceType), nullable=False)
    k8s_pod_name = Column(String(255), nullable=True)   # ****** Must Check
    node_name = Column(String(255), nullable=True)      # ****** Must Check
    is_remote = Column(Boolean, default=False, nullable=False)
    is_cloud = Column(Boolean, default=False, nullable=False)
    sky_cluster_name = Column(String(255), nullable=True)
    sky_job_id = Column(Integer, nullable=True)
    endpoints = Column(JSONB, nullable=True)
    status = Column(Enum(SessionStatus), default=SessionStatus.PENDING, nullable=False)
    started_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    end_reason = Column(Enum(SessionEndReason), nullable=True)
    deleted_at = Column(DateTime(timezone=True), nullable=True, index=True)
    # เปิดในคาบไหน (null = เปิดนอกคาบ) โค้ด launch ยังไม่ได้เขียนค่านี้
    class_slot_id = Column(UUID(as_uuid=True), ForeignKey("class_slots.id", ondelete="SET NULL"), nullable=True)
    # คาบ online: scheduler เปิดเครื่องรอไว้ให้ตอนไหน (null = นักศึกษากด Start เอง) / นักศึกษามารับตอนไหน
    prelaunched_at = Column(DateTime(timezone=True), nullable=True)
    claimed_at = Column(DateTime(timezone=True), nullable=True)
    # lab gateway (docs/AWS_LAB_GATEWAY.md ข้อ 4.3): lab AWS เปิดผ่าน https://l-<token>-<port>.<domain>
    # endpoints = URL ที่นักศึกษาเปิด / upstreams = ปลายทางจริงที่ Traefik ส่งต่อ {"8443": "http://10.10.2.14:8443"}
    # ห้ามใส่ 2 field นี้ใน SessionResponse: token = กุญแจเข้า lab, upstreams = IP ภายใน
    gateway_token = Column(String(32), nullable=True, unique=True)
    upstreams = Column(JSONB, nullable=True)
    # Preview: ผู้สอน / admin ทดลองเปิด lab ก่อน publish (เปิด AWS เสมอ อายุ LAB_PREVIEW_MINUTES)
    # ไม่ใช่ session ของนักศึกษา: ไม่นับใน activity / สถิติการใช้ของวิชา แต่ยังนับใน billing (เสียเงิน AWS จริง)
    is_preview = Column(Boolean, nullable=False, default=False, server_default=false())

    # Relationships
    user = relationship("User", back_populates="sessions", foreign_keys=[user_id])
    lab = relationship("Lab", back_populates="sessions", foreign_keys=[lab_id])
    lab_image = relationship("LabImage", back_populates="sessions", foreign_keys=[lab_image_id])
    usage_records = relationship("UsageRecord", back_populates="session")
    class_slot = relationship("ClassSlot", back_populates="sessions", foreign_keys=[class_slot_id])
    
    def __repr__(self):
        return f"<Session(id={self.id}, user_id={self.user_id}, service_type='{self.service_type.value}', status='{self.status.value}')>"
