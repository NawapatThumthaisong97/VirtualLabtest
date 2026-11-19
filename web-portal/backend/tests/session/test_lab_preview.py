"""
Preview: ผู้สอน / admin ทดลองเปิด lab บน AWS ก่อน publish (docs/LAB_IMAGE_UPLOAD_PLAN.md ข้อ 7)
ใช้ sky ปลอม (FakeSky) ไม่เปิด EC2 จริง
"""
import uuid
from datetime import datetime, timedelta

import pytest

from app.configs.settings import settings
from app.exceptions.domain import (
    CloudBurstDisabledError,
    ClusterOperationError,
    ForbiddenError,
    LabImageMissingError,
    LabImageNotReadyError,
    LabNotFoundError,
)
from app.models.enrollment import Enrollment, RoleInCourse
from app.models.lab import LabStatus
from app.models.lab_image import ImageStatus
from app.models.session import Session as SessionModel, SessionStatus
from app.models.user import User, UserRole
from app.services import admin_billing_service
from tests.session.conftest import sessions_of


@pytest.fixture
def people(db, world):
    """คนแต่ละแบบรอบวิชาเดียวกัน (world.user = ผู้สร้างวิชา และลงทะเบียนเป็นนักศึกษาด้วย)"""

    def user(role=UserRole.INSTRUCTOR, enroll=None):
        u = User(email=f"u-{uuid.uuid4().hex[:8]}@test.local", name="U", role=role)
        db.add(u)
        db.flush()
        if enroll is not None:
            db.add(Enrollment(user_id=u.id, course_id=world.course.id, role_in_course=enroll))
        return u

    ns = type("People", (), {})()
    ns.owner = world.user
    ns.co_instructor = user(enroll=RoleInCourse.INSTRUCTOR)
    ns.admin = user(role=UserRole.ADMIN)
    ns.student = user(role=UserRole.STUDENT, enroll=RoleInCourse.STUDENT)
    ns.ta = user(role=UserRole.STUDENT, enroll=RoleInCourse.TA)
    ns.other_instructor = user()
    db.commit()
    return ns


@pytest.fixture
def client(db, svc):
    """app จริง (exception handler ตัวเดียวกับ production) แต่ route ของ session ใช้ svc ที่ต่อ sky ปลอม"""
    from fastapi.testclient import TestClient
    from app.configs.db import get_db
    from app.controllers.session_controller import SessionController
    from app.main import app
    from app.routes.session_route import get_controller

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_controller] = lambda: SessionController(svc)
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def auth(db):
    """auth(user) -> header Authorization: Bearer <access token>"""
    from app.repositories.user_repository import UserRepository
    from app.services.auth_service import AuthService

    service = AuthService(db, UserRepository(db))
    return lambda user: {"Authorization": f"Bearer {service.create_access_token(user)}"}


@pytest.fixture(autouse=True)
def burst_on(monkeypatch):
    monkeypatch.setattr(admin_billing_service, "is_burst_enabled", lambda db: True)


@pytest.fixture
def draft_lab(db, world):
    """lab K3s ที่ยังเป็น draft (นักศึกษากด Start ไม่ได้)"""
    world.k8s_lab.status = LabStatus.DRAFT
    db.commit()
    return world.k8s_lab


class TestWhoCanPreview:
    """Preview: only the course's instructors and admins"""

    @pytest.mark.parametrize("who", ["owner", "co_instructor", "admin"])
    def test_allowed(self, svc, people, draft_lab, fake_sky, who):
        """Course creator, co-instructor and admin can preview a draft lab"""
        result = svc.start_preview(getattr(people, who), draft_lab.id)
        assert result["active"]["status"] == "running"
        assert len(fake_sky.launched) == 1

    @pytest.mark.parametrize("who", ["student", "ta", "other_instructor"])
    def test_forbidden(self, svc, people, draft_lab, fake_sky, who):
        """Students, TAs and instructors of other courses cannot, and no machine is launched"""
        with pytest.raises(ForbiddenError):
            svc.start_preview(getattr(people, who), draft_lab.id)
        with pytest.raises(ForbiddenError):
            svc.get_preview(getattr(people, who), draft_lab.id)
        assert fake_sky.launched == []

    def test_student_start_on_draft_is_still_blocked(self, svc, people, draft_lab, fake_sky):
        """Regression: the normal Start endpoint keeps its rules (published only)"""
        with pytest.raises(LabNotFoundError):
            svc.create_session(people.student.id, draft_lab.id)


class TestPreviewLaunch:
    """Preview launch"""

    def test_always_aws_with_short_lifetime(self, db, svc, people, draft_lab, fake_sky):
        """A K3s lab previews on AWS, with autostop and expiry = LAB_PREVIEW_MINUTES, marked as preview"""
        before = datetime.utcnow()
        result = svc.start_preview(people.owner, draft_lab.id)

        [(_, task)] = fake_sky.launched
        resources = list(task.resources)[0]
        assert "aws" in str(resources.cloud).lower()
        [s] = sessions_of(db, people.owner, draft_lab)
        assert s.is_preview is True
        assert s.is_cloud is True
        assert s.status is SessionStatus.RUNNING
        expires = s.expires_at.replace(tzinfo=None)
        assert timedelta(minutes=settings.LAB_PREVIEW_MINUTES - 1) < expires - before \
            < timedelta(minutes=settings.LAB_PREVIEW_MINUTES + 1)
        assert result["active"]["endpoints"] == {"8080": "http://10.0.0.5:8080"}
        assert result["minutes"] == settings.LAB_PREVIEW_MINUTES

    def test_published_lab_can_be_previewed_too(self, svc, people, world, fake_sky):
        """Preview is not limited to drafts"""
        assert svc.start_preview(people.owner, world.aws_lab.id)["active"]["status"] == "running"

    def test_second_click_returns_the_same_machine(self, db, svc, people, draft_lab, fake_sky):
        """One preview per person per lab: pressing again does not launch another EC2"""
        first = svc.start_preview(people.owner, draft_lab.id)
        second = svc.start_preview(people.owner, draft_lab.id)
        assert first["active"]["session_id"] == second["active"]["session_id"]
        assert len(fake_sky.launched) == 1

    def test_expired_preview_is_replaced(self, db, svc, people, draft_lab, fake_sky):
        """Preview past its expiry is closed and a new one is launched"""
        svc.start_preview(people.owner, draft_lab.id)
        [old] = sessions_of(db, people.owner, draft_lab)
        old.expires_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()

        svc.start_preview(people.owner, draft_lab.id)
        db.refresh(old)
        assert old.status is SessionStatus.STOPPED
        assert len(fake_sky.launched) == 2

    def test_image_must_be_approved(self, db, svc, people, draft_lab, world, fake_sky):
        """The security scan is never skipped: a pending image cannot be previewed"""
        world.k8s_image.status = ImageStatus.PENDING
        db.commit()
        with pytest.raises(LabImageNotReadyError):
            svc.start_preview(people.owner, draft_lab.id)
        assert fake_sky.launched == []

    def test_lab_without_image(self, svc, people, world, fake_sky):
        """Reading-only lab has nothing to preview"""
        with pytest.raises(LabImageMissingError):
            svc.start_preview(people.owner, world.no_image_lab.id)

    def test_burst_off_blocks_preview(self, svc, people, draft_lab, fake_sky, monkeypatch):
        """Admin turned AWS off (budget): preview is off too"""
        monkeypatch.setattr(admin_billing_service, "is_burst_enabled", lambda db: False)
        with pytest.raises(CloudBurstDisabledError):
            svc.start_preview(people.owner, draft_lab.id)
        assert fake_sky.launched == []

    def test_failed_launch_reports_reason_and_cleans_up(self, db, svc, people, draft_lab, fake_sky):
        """App never ready (setup fails): error, session FAILED, machine downed, no success recorded"""
        fake_sky.job_statuses = ["FAILED_SETUP"]
        with pytest.raises(ClusterOperationError):
            svc.start_preview(people.owner, draft_lab.id)
        [s] = sessions_of(db, people.owner, draft_lab)
        assert s.status is SessionStatus.FAILED
        assert fake_sky.downed == [s.sky_cluster_name]
        assert svc.get_preview(people.owner, draft_lab.id)["last_success_at"] is None


class TestPreviewState:
    """Preview state and the publish warning"""

    def test_nothing_yet(self, svc, people, draft_lab):
        """Never previewed: no active preview and no success"""
        state = svc.get_preview(people.owner, draft_lab.id)
        assert state["active"] is None
        assert state["last_success_at"] is None
        assert state["image_id"] == draft_lab.image_id

    def test_success_is_remembered_after_stop(self, db, svc, people, draft_lab, fake_sky):
        """Stopping the preview keeps 'previewed OK' (the publish warning goes away)"""
        svc.start_preview(people.owner, draft_lab.id)
        state = svc.stop_preview(people.owner, draft_lab.id)
        assert state["active"] is None
        assert state["last_success_at"] is not None
        assert len(fake_sky.downed) == 1

    def test_success_by_co_instructor_counts(self, svc, people, draft_lab, fake_sky):
        """Any instructor's successful preview of this image counts for everyone"""
        svc.start_preview(people.co_instructor, draft_lab.id)
        assert svc.get_preview(people.owner, draft_lab.id)["last_success_at"] is not None
        # แต่ preview ที่ยังเปิดอยู่เป็นของคนที่เปิดเท่านั้น
        assert svc.get_preview(people.owner, draft_lab.id)["active"] is None

    def test_new_image_needs_a_new_preview(self, db, svc, people, draft_lab, world, fake_sky):
        """Changing the lab's image resets 'previewed OK'"""
        svc.start_preview(people.owner, draft_lab.id)
        draft_lab.image_id = world.aws_image.id
        db.commit()
        assert svc.get_preview(people.owner, draft_lab.id)["last_success_at"] is None

    def test_stop_without_preview_is_a_no_op(self, svc, people, draft_lab, fake_sky):
        """Stop when nothing runs: nothing happens"""
        assert svc.stop_preview(people.owner, draft_lab.id)["active"] is None
        assert fake_sky.downed == []


class TestPreviewIsSeparateFromStudents:
    """Preview does not mix with students' sessions"""

    def test_owner_who_is_also_a_student_can_still_start(self, db, svc, people, world, fake_sky):
        """world.user owns the course and is enrolled as a student: a running preview does not block Start"""
        svc.start_preview(people.owner, world.aws_lab.id)
        svc.create_session(people.owner.id, world.aws_lab.id)
        rows = sessions_of(db, people.owner, world.aws_lab)
        assert sorted(s.is_preview for s in rows) == [False, True]

    def test_not_in_instructor_launch_count(self, db, client, auth, people, world, fake_sky, svc):
        """Co-instructor's preview is not counted as a student launch in the activity feed

        ถามในนาม admin (ได้ feed แบบผู้สอน) — world.user มี role นักศึกษาจึงได้ feed แบบนักศึกษาซึ่งไม่มี launch_count
        มี Start ของนักศึกษาจริง 1 ครั้งเป็นตัวเทียบ ไม่งั้นเทสจะผ่านเพราะไม่มีอะไรนับเลย
        """
        svc.start_preview(people.co_instructor, world.aws_lab.id)
        svc.create_session(people.student.id, world.aws_lab.id)
        response = client.get("/api/v1/me/activity", params={"limit": 20}, headers=auth(people.admin))
        counts = [item["detail"]["count"] for item in response.json()["data"] if item["kind"] == "launch_count"
                  and item["courseId"] == str(world.course.id)]
        assert counts == [1]


class TestPreviewApi:
    """Preview API"""

    def test_routes(self, client, auth, people, draft_lab, fake_sky):
        """GET / POST / DELETE /api/labs/{id}/preview, camelCase body; student gets 403"""
        path = f"/api/labs/{draft_lab.id}/preview"
        assert client.get(path, headers=auth(people.owner)).json()["data"]["active"] is None

        started = client.post(path, headers=auth(people.owner))
        assert started.status_code == 200, started.text
        data = started.json()["data"]
        assert data["active"]["status"] == "running"
        assert data["minutes"] == settings.LAB_PREVIEW_MINUTES
        assert "lastSuccessAt" in data and "sessionId" in data["active"]

        stopped = client.delete(path, headers=auth(people.owner)).json()["data"]
        assert stopped["active"] is None and stopped["lastSuccessAt"]

        assert client.post(path, headers=auth(people.student)).status_code == 403
