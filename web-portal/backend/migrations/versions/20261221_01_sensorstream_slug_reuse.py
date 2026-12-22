"""slug ของ stack ใช้ซ้ำได้หลังลบ (unique เฉพาะ stack ที่ยังไม่ deleted)

Revision ID: 20261221_01
Revises: 20261220_01
Create Date: 2026-12-21

PR 4-7 (docs/SENSORSTREAM_LIFECYCLE.md ข้อ 2 ทาง A): ลบ stack แล้วเก็บแถวไว้เป็นประวัติ
downgrade: ถ้ามี slug ซ้ำกับแถว deleted ต้องเปลี่ยนชื่อแถว deleted ก่อน ไม่งั้น unique เดิมสร้างไม่ได้
"""
from alembic import op

revision = "20261221_01"
down_revision = "20261220_01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("sensorstream_stacks_slug_key", "sensorstream_stacks", type_="unique")
    op.create_index("uq_sensorstream_stacks_slug_live", "sensorstream_stacks", ["slug"], unique=True,
                    postgresql_where="status <> 'deleted'")


def downgrade() -> None:
    op.drop_index("uq_sensorstream_stacks_slug_live", table_name="sensorstream_stacks")
    op.create_unique_constraint("sensorstream_stacks_slug_key", "sensorstream_stacks", ["slug"])
