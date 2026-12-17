"""
หน้า Courses management ของอาจารย์: ตัวเลขสรุป, เพิ่ม / เอานักศึกษาออก, archive / restore

archive = ใส่ deleted_at: หายจากทุกหน้าและทุก API ที่เช็กสิทธิ์วิชา ข้อมูลไม่ถูกลบ restore แล้วกลับมาครบ
ข้อความ error เป็นอังกฤษเพราะแสดงในหน้าเว็บตรง ๆ
"""
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.exceptions.domain import (
    ConflictError,
    CourseNotFoundError,
    InvalidEmailDomainError,
    NotFoundError,
    SSOAuthenticationError,
)
from app.configs.settings import settings
from app.models.booking_request import BookingRequest
from app.models.class_slot import ClassSlot, ClassSlotStatus
from app.models.courses import Course
from app.models.enrollment import Enrollment, RoleInCourse
from app.models.lab import Lab, RunTarget
from app.models.session import Session as SessionModel, SessionStatus
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.schemas.course_schema import (
    CourseOverviewResponse,
    CourseSessionItem,
    EnrolledStudentResponse,
    StudentAddError,
    StudentInput,
    StudentsAddResponse,
)
from app.services.admin_billing_service import course_aws_usd
from app.services.auth_service import AuthService

ACTIVE = (SessionStatus.PENDING, SessionStatus.RUNNING)


def _plural(n: int, one: str, many: str) -> str:
    return f"{n} {one if n == 1 else many}"


class _RowError(Exception):
    """แถวนี้เพิ่มไม่ได้ แถวอื่นเพิ่มต่อ"""


class CourseManagementService:
    def __init__(self, db: DbSession):
        self.db = db

    # ---------- สรุป ----------

    def overview(self, course_id: UUID) -> CourseOverviewResponse:
        slots = self.db.execute(
            select(ClassSlot, Lab.title)
            .outerjoin(Lab, Lab.id == ClassSlot.lab_id)
            .where(ClassSlot.course_id == course_id, ClassSlot.deleted_at.is_(None),
                   ClassSlot.status != ClassSlotStatus.CANCELLED)
            .order_by(ClassSlot.starts_at)
        ).all()
        return CourseOverviewResponse(
            # ไม่นับ TA ตรงกับจำนวนเครื่องที่ระบบเปิดให้ในคาบ online
            students=self._count(Enrollment, Enrollment.course_id == course_id,
                                 Enrollment.role_in_course == RoleInCourse.STUDENT),
            labs=self._count(Lab, Lab.course_id == course_id, Lab.deleted_at.is_(None)),
            sessions=[
                CourseSessionItem(
                    id=slot.id, starts_at=slot.starts_at, ends_at=slot.ends_at, lab_id=slot.lab_id, lab_title=title,
                    lab_image_id=slot.lab_image_id, room=slot.room, online=slot.run_target == RunTarget.AWS,
                )
                for slot, title in slots
            ],
            aws_cost_usd=course_aws_usd(self.db, course_id, datetime.now(timezone.utc)),
        )

    def _count(self, model, *where) -> int:
        return self.db.execute(select(func.count()).select_from(model).where(*where)).scalar_one()

    # ---------- นักศึกษา ----------

    def students(self, course_id: UUID) -> list[EnrolledStudentResponse]:
        last_labs = dict(self.db.execute(
            select(SessionModel.user_id, Lab.title)
            .join(Lab, Lab.id == SessionModel.lab_id)
            .where(Lab.course_id == course_id, SessionModel.is_preview.is_(False),
                   # เครื่องที่ระบบเปิดรอไว้ให้ในคาบ online แต่นักศึกษาไม่มารับ = ยังไม่ได้เปิด lab
                   or_(SessionModel.prelaunched_at.is_(None), SessionModel.claimed_at.isnot(None)))
            .distinct(SessionModel.user_id)
            .order_by(SessionModel.user_id, SessionModel.started_at.desc().nulls_last())
        ).tuples().all())
        rows = self.db.execute(
            select(User, Enrollment)
            .join(Enrollment, Enrollment.user_id == User.id)
            .where(Enrollment.course_id == course_id,
                   Enrollment.role_in_course.in_([RoleInCourse.STUDENT, RoleInCourse.TA]))
            .order_by(User.student_id.asc().nulls_last(), User.name.asc())
        ).all()
        return [
            EnrolledStudentResponse(
                id=user.id, name=user.name, email=user.email, student_id=user.student_id,
                role_in_course=enrollment.role_in_course.value, enrolled_at=enrollment.enrolled_at,
                last_lab=last_labs.get(user.id), signed_in=user.first_login_at is not None,
            )
            for user, enrollment in rows
        ]

    def add_students(self, course_id: UUID, rows: list[StudentInput]) -> StudentsAddResponse:
        """เพิ่มทีละแถว แถวที่ผิดไม่ทำให้แถวอื่นเพิ่มไม่ได้ คนที่ยังไม่มีบัญชีสร้างรอไว้ให้ (login ด้วยอีเมลนั้นแล้วได้บัญชีนี้)"""
        added = already = 0
        errors: list[StudentAddError] = []
        try:
            for index, row in enumerate(rows):
                try:
                    user = self._student_account(row)
                except _RowError as e:
                    errors.append(StudentAddError(index=index, message=str(e)))
                    continue
                if self.db.get(Enrollment, (user.id, course_id)) is not None:
                    already += 1
                    continue
                self.db.add(Enrollment(user_id=user.id, course_id=course_id, role_in_course=RoleInCourse.STUDENT))
                self.db.flush()
                added += 1
            self.db.commit()
        except IntegrityError as e:
            # มีคนเพิ่ม / login คนเดียวกันพร้อมกันพอดี
            self.db.rollback()
            raise ConflictError("Someone changed these students at the same time. Nothing was added. Try again.") from e
        return StudentsAddResponse(added=added, already_enrolled=already, errors=errors)

    def _student_account(self, row: StudentInput) -> User:
        student_id = (row.student_id or "").strip() or None
        email = (row.email or "").strip().lower() or None
        name = " ".join((row.name or "").split())
        if not student_id and not email:
            raise _RowError("Needs a student ID or an email")

        by_id = self.db.execute(select(User).where(User.student_id == student_id)).scalar_one_or_none() if student_id else None
        by_email = UserRepository(self.db).find_by_email(email) if email else None
        if by_id and email and by_id is not by_email:
            raise _RowError(f"Student ID {student_id} already belongs to a different email")
        if by_email and student_id and by_email.student_id not in (None, student_id):
            raise _RowError(f"{email} already belongs to a different student ID")

        user = by_id or by_email
        if user is not None:
            if user.role is not UserRole.STUDENT:
                raise _RowError(f"{user.email} is not a student account")
            # บัญชีที่เจ้าตัวเคย login แล้ว อาจารย์แก้ข้อมูลให้ไม่ได้
            if student_id and user.student_id is None and user.first_login_at is None:
                user.student_id = student_id
                self.db.flush()
            return user

        if not email:
            raise _RowError(f"Student ID {student_id} has no account yet. Add a name and an email")
        if not name:
            raise _RowError(f"{email} has no account yet. Add a name")
        try:
            AuthService.validate_university_email(email)
        except InvalidEmailDomainError as e:
            raise _RowError(f"{email} is not a university email ({', '.join(settings.allowed_email_domains)})") from e
        except SSOAuthenticationError as e:
            raise _RowError(f"{email} is not a valid email") from e
        user = User(email=email, name=name, student_id=student_id, password_hash=None, role=UserRole.STUDENT)
        self.db.add(user)
        self.db.flush()
        return user

    def remove_student(self, course_id: UUID, user_id: UUID) -> None:
        """เอาออกจากวิชา บัญชีและประวัติการใช้ lab ยังอยู่"""
        enrollment = self.db.get(Enrollment, (user_id, course_id))
        if enrollment is None or enrollment.role_in_course is RoleInCourse.INSTRUCTOR:
            raise NotFoundError("This student is not in the course")
        if self._open_labs(course_id, SessionModel.user_id == user_id):
            raise ConflictError("This student has a lab open now. Remove them after it stops.")
        self.db.delete(enrollment)
        self.db.commit()

    def _open_labs(self, course_id: UUID, *where) -> int:
        return self._count(
            SessionModel,
            SessionModel.lab_id.in_(select(Lab.id).where(Lab.course_id == course_id)),
            SessionModel.status.in_(ACTIVE), SessionModel.deleted_at.is_(None), *where,
        )

    # ---------- archive ----------

    def archived(self, user: User) -> list[Course]:
        stmt = select(Course).where(Course.deleted_at.isnot(None)).order_by(Course.code)
        if user.role is not UserRole.ADMIN:
            stmt = stmt.where(self._taught_by(user))
        return list(self.db.execute(stmt).scalars())

    @staticmethod
    def _taught_by(user: User):
        # กฎเดียวกับ ResourceContextPolicy._is_course_instructor ซึ่งใช้กับวิชาที่ archive แล้วไม่ได้
        teaching = select(Enrollment.course_id).where(
            Enrollment.user_id == user.id, Enrollment.role_in_course == RoleInCourse.INSTRUCTOR)
        return or_(Course.created_by == user.id, Course.lecturer_name == user.name, Course.id.in_(teaching))

    def archive(self, course_id: UUID) -> None:
        """มีคาบข้างหน้า / คำขอจองค้าง / lab เปิดอยู่ = ยังไม่ให้ archive ไม่งั้นระบบเปิดเครื่องบน AWS ให้วิชาที่ไม่มีใครเห็น"""
        course = self.db.get(Course, course_id)
        if course is None or course.deleted_at is not None:
            raise CourseNotFoundError(f"Course {course_id} not found")
        classes = self._count(ClassSlot, ClassSlot.course_id == course_id, ClassSlot.deleted_at.is_(None),
                              ClassSlot.status != ClassSlotStatus.CANCELLED, ClassSlot.ends_at > func.now())
        requests = self._count(BookingRequest, BookingRequest.course_id == course_id, BookingRequest.status == "pending")
        labs = self._open_labs(course_id)
        blockers = [text for n, text in (
            (classes, _plural(classes, "upcoming class", "upcoming classes")),
            (requests, _plural(requests, "booking request", "booking requests") + " waiting for approval"),
            (labs, _plural(labs, "open lab", "open labs")),
        ) if n]
        if blockers:
            raise ConflictError(f"This course still has {', '.join(blockers)}. "
                                "Wait until they finish, or ask an admin to cancel them.")
        course.deleted_at = datetime.now(timezone.utc)
        self.db.commit()

    def restore(self, course_id: UUID, user: User) -> Course:
        course = next((c for c in self.archived(user) if c.id == course_id), None)
        if course is None:
            raise CourseNotFoundError(f"Course {course_id} not found")
        course.deleted_at = None
        self.db.commit()
        return course
