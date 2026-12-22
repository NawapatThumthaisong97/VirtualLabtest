"""
Sensorstream ตาราง + migration 20261220_01
"""
import uuid
from pathlib import Path

import pytest
from sqlalchemy.exc import DataError, IntegrityError

from app.models.sensorstream import SensorstreamDevice, SensorstreamRevision, SensorstreamStack
from app.models.user import User, UserRole

REPO = Path(__file__).resolve().parents[4]


def login(db, role: UserRole) -> tuple[User, None]:
    user = User(id=uuid.uuid4(), email=f"{uuid.uuid4().hex[:8]}@tu.ac.th", name=role.value, role=role)
    db.add(user)
    db.flush()
    return user, None


class TestTables:
    """Sensorstream tables"""

    def make_stack(self, db, slug="capy"):
        user, _ = login(db, UserRole.STUDENT)
        stack = SensorstreamStack(owner_id=user.id, name="Capybara watch", slug=slug)
        db.add(stack)
        db.flush()
        return user, stack

    def test_defaults(self, db):
        """New stack is draft with revision 0"""
        _, stack = self.make_stack(db)
        db.refresh(stack)
        assert stack.status == "draft" and stack.latest_revision == 0 and stack.deployed_revision is None

    @pytest.mark.parametrize("slug", ["Capy", "capy_1", "-capy", "a" * 21, "capy/x"])
    def test_bad_slug(self, db, slug):
        """Slug must be usable in Lambda / S3 / MQTT names"""
        with pytest.raises((IntegrityError, DataError)):
            self.make_stack(db, slug)

    def test_slug_unique(self, db):
        """Two stacks cannot share a slug"""
        self.make_stack(db, "same")
        with pytest.raises(IntegrityError):
            self.make_stack(db, "same")

    def test_slug_reuse_after_delete(self, db):
        """A deleted stack frees its slug (migration 20261221_01)"""
        _, old = self.make_stack(db, "again")
        old.status = "deleted"
        db.flush()
        _, new = self.make_stack(db, "again")
        assert new.id != old.id

    def test_bad_status(self, db):
        """Status outside the life cycle is rejected"""
        _, stack = self.make_stack(db)
        stack.status = "exploded"
        with pytest.raises(IntegrityError):
            db.flush()

    def test_revision_unique_and_cascade(self, db):
        """Revision number unique per stack; deleting stack removes children"""
        user, stack = self.make_stack(db)
        db.add(SensorstreamRevision(stack_id=stack.id, revision=1, graph={"nodes": []}, created_by=user.id))
        db.add(SensorstreamDevice(stack_id=stack.id, name="home-cam", mqtt_user="capy-home-cam"))
        db.flush()
        nested = db.begin_nested()
        db.add(SensorstreamRevision(stack_id=stack.id, revision=1, graph={}, created_by=user.id))
        with pytest.raises(IntegrityError):
            db.flush()
        nested.rollback()
        db.execute(SensorstreamStack.__table__.delete().where(SensorstreamStack.id == stack.id))
        assert db.query(SensorstreamRevision).count() == 0
        assert db.query(SensorstreamDevice).count() == 0


def test_migration_matches_models():
    """Migration 20261220_01 creates the same tables / constraints as the models"""
    from app.models import sensorstream as m
    source = (REPO / "web-portal/backend/migrations/versions/20261220_01_sensorstream_tables.py").read_text()
    for table in m.Base.metadata.sorted_tables:
        if not table.name.startswith("sensorstream_"):
            continue
        assert f'"{table.name}"' in source
        for column in table.columns:
            assert f'"{column.name}"' in source, f"{table.name}.{column.name}"
        for c in table.constraints:
            if c.name:
                assert f'"{c.name}"' in source, c.name
    reuse = (REPO / "web-portal/backend/migrations/versions/20261221_01_sensorstream_slug_reuse.py").read_text()
    names = {i.name for i in m.SensorstreamStack.__table__.indexes}
    assert "uq_sensorstream_stacks_slug_live" in names and '"uq_sensorstream_stacks_slug_live"' in reuse
    assert "status <> 'deleted'" in reuse
    for values in (m.STACK_STATUSES, m.RESOURCE_KINDS, m.JOB_KINDS, m.JOB_STATUSES):
        assert ", ".join(repr(v) for v in values) in source
