"""ตาราง Sensorstream (stack / revision / resource / job / device)

Revision ID: 20261220_01
Revises: 20261217_01
Create Date: 2026-12-20

หน้า Stream Designer (docs/SENSORSTREAM_API.md ข้อ 3) ตารางใหม่ทั้งหมด ไม่แตะตารางเดิม
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261220_01"
down_revision = "20261217_01"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
JSONB = postgresql.JSONB()


def _stack_fk():
    return sa.Column("stack_id", UUID, sa.ForeignKey("sensorstream_stacks.id", ondelete="CASCADE"), nullable=False)


def _created():
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "sensorstream_stacks",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("owner_id", UUID, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("slug", sa.String(20), nullable=False, unique=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="draft"),
        sa.Column("latest_revision", sa.Integer, nullable=False, server_default="0"),
        sa.Column("deployed_revision", sa.Integer, nullable=True),
        _created(),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('draft', 'deploying', 'running', 'paused', 'stopped', 'deleting', 'deleted', 'failed')",
            name="ck_sensorstream_stacks_status"),
        sa.CheckConstraint("slug ~ '^[a-z0-9][a-z0-9-]{0,19}$'", name="ck_sensorstream_stacks_slug"),
    )
    op.create_table(
        "sensorstream_revisions",
        sa.Column("id", UUID, primary_key=True),
        _stack_fk(),
        sa.Column("revision", sa.Integer, nullable=False),
        sa.Column("graph", JSONB, nullable=False),
        sa.Column("faasr_json", JSONB, nullable=True),
        sa.Column("created_by", UUID, sa.ForeignKey("users.id"), nullable=False),
        _created(),
        sa.UniqueConstraint("stack_id", "revision", name="uq_sensorstream_revisions_stack_revision"),
    )
    op.create_table(
        "sensorstream_resources",
        sa.Column("id", UUID, primary_key=True),
        _stack_fk(),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("external_id", sa.String(255), nullable=False),
        _created(),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ('lambda', 'gh_workflow', 'ow_action', 'mqtt_user', 's3_prefix', 'workflow_json')",
            name="ck_sensorstream_resources_kind"),
    )
    op.create_index("ix_sensorstream_resources_stack", "sensorstream_resources", ["stack_id"])
    op.create_table(
        "sensorstream_jobs",
        sa.Column("id", UUID, primary_key=True),
        _stack_fk(),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("revision", sa.Integer, nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="queued"),
        sa.Column("steps", JSONB, nullable=False, server_default="[]"),
        sa.Column("error", sa.Text, nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        _created(),
        sa.CheckConstraint("kind IN ('deploy', 'delete')", name="ck_sensorstream_jobs_kind"),
        sa.CheckConstraint("status IN ('queued', 'running', 'succeeded', 'failed')", name="ck_sensorstream_jobs_status"),
    )
    op.create_index("ix_sensorstream_jobs_stack", "sensorstream_jobs", ["stack_id"])
    op.create_table(
        "sensorstream_devices",
        sa.Column("id", UUID, primary_key=True),
        _stack_fk(),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column("mqtt_user", sa.String(64), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text, nullable=True),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        _created(),
        sa.UniqueConstraint("stack_id", "name", name="uq_sensorstream_devices_stack_name"),
        sa.CheckConstraint("name ~ '^[a-z0-9][a-z0-9-]{0,39}$'", name="ck_sensorstream_devices_name"),
    )


def downgrade() -> None:
    op.drop_table("sensorstream_devices")
    op.drop_index("ix_sensorstream_jobs_stack", table_name="sensorstream_jobs")
    op.drop_table("sensorstream_jobs")
    op.drop_index("ix_sensorstream_resources_stack", table_name="sensorstream_resources")
    op.drop_table("sensorstream_resources")
    op.drop_table("sensorstream_revisions")
    op.drop_table("sensorstream_stacks")
