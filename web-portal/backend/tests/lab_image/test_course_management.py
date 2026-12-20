"""
หน้า Courses management: เพิ่ม / เอานักศึกษาออก, ตัวเลขสรุป, archive / restore
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.adapters.sso_adapter import SSOUserInfo
from app.models.booking_request import BookingRequest
from app.models.class_slot import ClassSlot, ClassSlotStatus
from app.models.courses import Course
from app.models.enrollment import Enrollment
from app.models.lab import Lab, LabStatus, RunTarget
from app.models.lab_image import ImageStatus, LabImage
from app.models.session import ServiceType, Session as SessionModel, SessionStatus
from app.models.usage_record import UsageRecord
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.services.auth_service import AuthService

NOW = datetime.now(timezone.utc)
DOMAIN = "dome.tu.ac.th"


@pytest.fixture
def lab(db, world):
    image = LabImage(uploaded_by=world.owner.id, course_id=world.course.id, repository="vlab/sql", tag="v1",
                     image_digest=f"sha256:{uuid.uuid4().hex}", size_mb=1, status=ImageStatus.APPROVED)
    db.add(image)
    db.flush()
    lab = Lab(course_id=world.course.id, title="SQL basics", order_no=1, image_id=image.id,
              run_target=RunTarget.AUTO, status=LabStatus.PUBLISHED)
    db.add(lab)
    db.commit()
    return lab


@pytest.fixture
def add_slot(db, world, lab):
    def _add(hours, target=RunTarget.KUBERNETES, status=ClassSlotStatus.SCHEDULED):
        slot = ClassSlot(course_id=world.course.id, lab_id=lab.id, lab_image_id=lab.image_id,
                         starts_at=NOW + timedelta(hours=hours), ends_at=NOW + timedelta(hours=hours + 2),
                         expected_seats=1, run_target=target, status=status, created_by=world.admin.id)
        db.add(slot)
        db.commit()
        return slot
    return _add


@pytest.fixture
def add_session(db, world, lab):
    def _add(status=SessionStatus.STOPPED, **kw):
        s = SessionModel(user_id=world.student.id, lab_id=lab.id, lab_image_id=lab.image_id, service_type=ServiceType.LAB,
                         status=status, started_at=NOW - timedelta(hours=1), is_cloud=True, **kw)
        db.add(s)
        db.commit()
        return s
    return _add


@pytest.fixture
def api(client, world, auth):
    def _call(method, path, user=None, expect=200, course=None, **kw):
        r = client.request(method, f"/api/courses/{(course or world.course).id}{path}",
                           headers=auth(user or world.owner), **kw)
        assert r.status_code == expect, r.text
        return r.json() if r.content else None
    return _call


def person(sid="6609610100", name="Anan K.", email=None):
    return {"studentId": sid, "name": name, "email": email or f"{name.split()[0].lower()}@{DOMAIN}"}


class TestAddStudents:
    """Add students"""

    def test_new_student_waits_for_first_login(self, api, db, world):
        """A student without an account is created, then gets that account on the first login"""
        assert api("POST", "/students", json={"students": [person()]}) == {"added": 1, "alreadyEnrolled": 0, "errors": []}
        row = next(s for s in api("GET", "/students") if s["studentId"] == "6609610100")
        assert (row["name"], row["signedIn"], row["lastLab"]) == ("Anan K.", False, None)

        auth_service = AuthService(db, UserRepository(db))
        user = auth_service.authenticate_sso(SSOUserInfo(email=f"Anan@{DOMAIN}", name="Anan Kaew", email_verified=True))
        auth_service.mark_signed_in(user)
        assert str(user.id) == row["id"]
        row = next(s for s in api("GET", "/students") if s["studentId"] == "6609610100")
        assert (row["name"], row["signedIn"]) == ("Anan Kaew", True)

    def test_one_bad_row_does_not_stop_the_others(self, api, db, world):
        """Bad rows are reported by position, good rows are added once"""
        world.student.student_id = "1"
        db.commit()
        result = api("POST", "/students", json={"students": [
            person(),
            person(),                                                  # ซ้ำในไฟล์
            person("2", "Out Sider", "x@gmail.com"),
            {"studentId": "3"},                                        # ไม่มีบัญชีและไม่มีอีเมล
            person("1", "Anan K.", f"other@{DOMAIN}"),                 # รหัสเป็นของคนอื่น
            person("9", "Owner", world.owner.email),                   # อาจารย์
            {"studentId": "1"},                                        # ลงไว้แล้ว
            {},
        ]})
        assert (result["added"], result["alreadyEnrolled"]) == (1, 2)
        assert [e["index"] for e in result["errors"]] == [2, 3, 4, 5, 7]
        assert "university email" in result["errors"][0]["message"]
        assert db.query(User).filter(User.student_id == "6609610100").count() == 1

    def test_existing_account_needs_only_the_id_and_is_not_changed(self, api, db, world):
        """An existing student is added by ID alone; their own data stays the same"""
        user = User(email=f"boon@{DOMAIN}", name="Boon", student_id="77", first_login_at=NOW)
        no_id = User(email=f"dao@{DOMAIN}", name="Dao", first_login_at=NOW)
        db.add_all([user, no_id])
        db.commit()
        result = api("POST", "/students", json={"students": [
            {"studentId": "77", "name": "Someone"}, {"studentId": "78", "email": no_id.email}]})
        assert result["added"] == 2
        assert (user.name, no_id.student_id) == ("Boon", None)

    @pytest.mark.parametrize("who", ["student", "outsider"])
    def test_only_course_staff(self, api, world, who):
        """Students and other lecturers cannot add, remove, archive or see the numbers"""
        user = getattr(world, who)
        api("POST", "/students", user=user, expect=403, json={"students": [person()]})
        api("DELETE", f"/students/{world.student.id}", user=user, expect=403)
        api("POST", "/archive", user=user, expect=403)
        api("GET", "/overview", user=user, expect=403)


class TestRemoveStudent:
    """Remove a student"""

    def test_account_stays(self, api, db, world):
        """Only the enrollment is deleted"""
        api("DELETE", f"/students/{world.student.id}", expect=204)
        assert db.get(Enrollment, (world.student.id, world.course.id)) is None
        assert db.get(User, world.student.id) is not None
        api("DELETE", f"/students/{world.student.id}", expect=404)

    def test_blocked_while_a_lab_is_open(self, api, world, add_session):
        """Otherwise the student could not stop their own machine"""
        add_session(SessionStatus.RUNNING)
        api("DELETE", f"/students/{world.student.id}", expect=409)

    def test_lecturer_is_not_a_student(self, api, world):
        """A co-lecturer cannot be removed from the student list"""
        api("DELETE", f"/students/{world.co_instructor.id}", expect=404)


class TestOverview:
    """Course numbers"""

    def test_counts_classes_and_cost(self, api, db, world, lab, add_slot, add_session):
        """Cancelled classes are left out; cost covers finished and open machines"""
        add_slot(-48)
        online = add_slot(24, RunTarget.AWS)
        add_slot(72, status=ClassSlotStatus.CANCELLED)
        done = add_session()
        db.add(UsageRecord(session_id=done.id, cpu_seconds=0, gpu_seconds=0, ram_mb_hours=0, est_cost_thb=0, est_cost_usd=1.5))
        db.commit()
        data = api("GET", "/overview")
        assert (data["students"], data["labs"], data["awsCostUsd"]) == (1, 1, 1.5)
        assert [s["online"] for s in data["sessions"]] == [False, True]
        assert data["sessions"][1]["id"] == str(online.id)
        assert data["sessions"][1]["labTitle"] == "SQL basics"

        add_session(SessionStatus.RUNNING)
        assert api("GET", "/overview")["awsCostUsd"] > 1.5

    def test_last_lab(self, api, add_session):
        """A machine prepared for an online class does not count until the student opens it"""
        s = add_session(prelaunched_at=NOW)
        assert api("GET", "/students")[0]["lastLab"] is None
        s.claimed_at = NOW
        assert api("GET", "/students")[0]["lastLab"] == "SQL basics"


class TestArchive:
    """Archive and restore"""

    def test_hidden_then_back(self, client, api, db, auth, world, lab):
        """Everyone stops seeing the course; restore brings it back with its students"""
        listed = lambda user, q="": [c["id"] for c in client.get(f"/api/courses{q}", headers=auth(user)).json()]
        cid = str(world.course.id)
        api("POST", "/archive", expect=204)
        assert cid not in listed(world.owner) and cid not in listed(world.student)
        assert cid in listed(world.owner, "?archived=true")
        assert cid in listed(world.co_instructor, "?archived=true")
        assert cid not in listed(world.outsider, "?archived=true")
        assert client.get("/api/courses?archived=true", headers=auth(world.student)).status_code == 403
        start = client.post("/api/sessions", json={"labId": str(lab.id)}, headers=auth(world.student))
        assert start.status_code == 404

        api("POST", "/restore", user=world.outsider, expect=404)
        api("POST", "/restore")
        assert cid in listed(world.owner) and cid in listed(world.student)

    def test_blocked_by_work_in_progress(self, api, db, world, lab, add_slot, add_session):
        """Upcoming classes, waiting requests and open labs are named in the answer"""
        add_slot(24)
        add_session(SessionStatus.RUNNING)
        day = (NOW + timedelta(days=9)).date()
        db.add(BookingRequest(requested_by=world.owner.id, course_id=world.course.id, lab_id=lab.id, weekday=day.weekday(),
                              start_time=NOW.time().replace(hour=8), end_time=NOW.time().replace(hour=10), valid_from=day,
                              valid_until=day, machines=1, status="pending", mode="onsite"))
        db.commit()
        message = api("POST", "/archive", expect=409)["message"]
        assert "1 upcoming class, 1 booking request waiting for approval, 1 open lab" in message

    def test_past_classes_do_not_block(self, api, add_slot):
        """A finished course can be archived"""
        add_slot(-48)
        api("POST", "/archive", expect=204)

    def test_reusing_an_archived_code(self, client, auth, world):
        """The lecturer cannot see the archived course in the list, so the error names it"""
        r = client.post("/api/courses", headers=auth(world.owner),
                        json={"code": world.deleted_course.code, "name": "X", "lecturerName": "Y"})
        assert r.status_code == 409 and "archived" in r.json()["message"]


def test_semester(client, auth, world, db):
    """Semester is optional and checked"""
    url = f"/api/courses/{world.course.id}"
    assert client.patch(url, json={"semester": "2/2026"}, headers=auth(world.owner)).json()["semester"] == "2/2026"
    assert client.get(url, headers=auth(world.student)).json()["semester"] == "2/2026"
    assert client.patch(url, json={"semester": "next"}, headers=auth(world.owner)).status_code in (400, 422)
    assert client.patch(url, json={"semester": None}, headers=auth(world.owner)).json()["semester"] is None
    assert db.get(Course, world.course.id).semester is None
