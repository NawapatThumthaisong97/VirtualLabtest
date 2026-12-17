"""courses.semester + users.first_login_at สำหรับหน้า Courses management

Revision ID: 20261217_01
Revises: 20261120_01
Create Date: 2026-12-17

อาจารย์เพิ่มนักศึกษาเข้าวิชาได้ก่อนที่คนนั้นจะเคย login (first_login_at = null → "Not signed in yet")
ผู้ใช้เดิมทั้งหมดเคย login หรือถูกสร้างไว้ใช้งานแล้ว จึง backfill ด้วย created_at
"""
import sqlalchemy as sa
from alembic import op

revision = "20261217_01"
down_revision = "20261120_01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("courses", sa.Column("semester", sa.String(20), nullable=True))
    op.add_column("users", sa.Column("first_login_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE users SET first_login_at = created_at")


def downgrade() -> None:
    op.drop_column("users", "first_login_at")
    op.drop_column("courses", "semester")
