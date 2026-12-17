"""
เวลาคาบของ lab ในหน้านักศึกษา (docs/UI_REDESIGN.md PR 3)

GET /labs และ GET /labs/{id} คืน nextClass = คาบที่กำลังเรียนหรือคาบถัดไป
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.models.class_slot import ClassSlot, ClassSlotStatus
from app.models.lab import Lab, LabStatus, RunTarget
from app.models.lab_image import ImageStatus, LabImage
from app.models.session import ServiceType, Session, SessionStatus

NOW = datetime.now(timezone.utc)


@pytest.fixture
def image(db, world):
    row = LabImage(
        uploaded_by=world.owner.id, course_id=world.course.id, repository="vlab/class-time",
        tag=f"lab-{uuid.uuid4().hex[:6]}", size_mb=10, status=ImageStatus.APPROVED, exposed_ports=[8443],
    )
    db.add(row)
    db.commit()
    return row


@pytest.fixture
def add_lab(db, world, image):
    def _add(order_no=1, status=LabStatus.PUBLISHED):
        lab = Lab(course_id=world.course.id, title=f"Lab {order_no}", order_no=order_no, image_id=image.id, status=status)
        db.add(lab)
        db.commit()
        return lab
    return _add


@pytest.fixture
def add_slot(db, world, image):
    def _add(lab, start_hours, length_hours=2, **extra):
        starts_at = NOW + timedelta(hours=start_hours)
        slot = ClassSlot(
            course_id=world.course.id, lab_id=lab.id, lab_image_id=image.id, starts_at=starts_at,
            ends_at=starts_at + timedelta(hours=length_hours), expected_seats=10, created_by=world.owner.id, **extra,
        )
        db.add(slot)
        db.commit()
        return slot
    return _add


@pytest.fixture
def get(client, auth, world):
    def _get(path, **params):
        response = client.get(f"/api{path}", params=params, headers=auth(world.student))
        assert response.status_code == 200, response.text
        return response.json()["data"]
    return _get


class TestLabClassTime:
    """Lab class time for students"""

    def test_class_in_progress_wins_over_next_one(self, get, add_lab, add_slot):
        """A class in progress is returned, not the one after it"""
        lab = add_lab()
        add_slot(lab, 24)
        current = add_slot(lab, -1, room="LC-123")
        found = get(f"/labs/{lab.id}")["nextClass"]
        assert datetime.fromisoformat(found["startsAt"]) == current.starts_at
        assert datetime.fromisoformat(found["endsAt"]) == current.ends_at
        assert (found["room"], found["online"]) == ("LC-123", False)

    def test_aws_slot_is_online(self, get, add_lab, add_slot):
        """A class that runs on AWS is reported as online"""
        lab = add_lab()
        add_slot(lab, 3, run_target=RunTarget.AWS)
        assert get(f"/labs/{lab.id}")["nextClass"]["online"] is True

    def test_ended_cancelled_and_deleted_are_ignored(self, get, add_lab, add_slot):
        """Ended, cancelled and deleted classes are not shown"""
        lab = add_lab()
        add_slot(lab, -5)
        add_slot(lab, 5, status=ClassSlotStatus.CANCELLED)
        add_slot(lab, 10, deleted_at=NOW)
        assert get(f"/labs/{lab.id}")["nextClass"] is None

    def test_list_matches_each_lab(self, get, world, add_lab, add_slot):
        """The lab list gives every lab its own class time"""
        first, second, third = add_lab(1), add_lab(2), add_lab(3)
        add_slot(first, 3)
        add_slot(second, 6)
        rows = {row["id"]: row["nextClass"] for row in get("/labs", courseId=str(world.course.id))}
        assert datetime.fromisoformat(rows[str(first.id)]["startsAt"]) == NOW + timedelta(hours=3)
        assert datetime.fromisoformat(rows[str(second.id)]["startsAt"]) == NOW + timedelta(hours=6)
        assert rows[str(third.id)] is None


class TestSessionListForLabPage:
    """Session list used to resume a lab after a reload"""

    def test_waiting_machine_is_distinguishable(self, get, db, world, add_lab):
        """A prelaunched machine nobody claimed is marked, and no secrets are returned"""
        lab = add_lab()
        db.add(Session(
            user_id=world.student.id, lab_id=lab.id, service_type=ServiceType.LAB, status=SessionStatus.RUNNING,
            prelaunched_at=NOW, gateway_token="secret-token", upstreams={"8443": "http://10.0.0.1:8443"},
        ))
        db.commit()
        row = get("/sessions")[0]
        assert row["prelaunched_at"] and row["claimed_at"] is None and row["is_preview"] is False
        assert "gateway_token" not in row and "upstreams" not in row
