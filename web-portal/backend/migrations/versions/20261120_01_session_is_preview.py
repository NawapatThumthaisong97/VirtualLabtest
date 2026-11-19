"""sessions.is_preview: ผู้สอน / admin ทดลองเปิด lab ก่อน publish (docs/LAB_IMAGE_UPLOAD_PLAN.md ข้อ 7)

Revision ID: 20261120_01
Revises: 20261118_01
Create Date: 2026-11-20

server_default false: แถวเดิมทั้งหมดเป็น session ของนักศึกษา ไม่ต้อง backfill
"""
import sqlalchemy as sa
from alembic import op

revision = "20261120_01"
down_revision = "20261118_01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "sessions",
        sa.Column("is_preview", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("sessions", "is_preview")
