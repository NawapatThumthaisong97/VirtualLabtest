from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.base import CamelModel

BackgroundKey = Literal["blue1", "blue2", "blue3", "blue4"]
IconKey = Literal["layers", "database", "cloud"]


class AnnouncementResponse(CamelModel):
    id: UUID
    message: str
    created_at: datetime | None = None
    # ชื่อคนโพสต์ — หน้า course detail แสดง "ใครประกาศ" ไม่ใช่แค่ข้อความลอย ๆ
    # เก็บเป็นชื่อ ไม่ใช่ author_id เพราะ frontend ไม่มีเส้นแลก id -> ชื่อ
    author_name: str | None = None


class EnrolledStudentResponse(CamelModel):
    id: UUID
    name: str
    email: str
    student_id: str | None = None
    role_in_course: str
    enrolled_at: datetime
    # lab ล่าสุดของวิชานี้ที่เคยเปิด (ไม่นับ preview)
    last_lab: str | None = None
    signed_in: bool = True


class StudentInput(CamelModel):
    """นักศึกษา 1 คนที่จะเพิ่ม — คนที่มีบัญชีแล้วใส่แค่ student_id หรือ email ก็พอ"""
    student_id: str | None = Field(None, max_length=50)
    name: str | None = Field(None, max_length=255)
    email: str | None = Field(None, max_length=255)


class StudentsAddRequest(CamelModel):
    students: list[StudentInput] = Field(min_length=1, max_length=1000)


class StudentAddError(CamelModel):
    # ลำดับใน request เริ่มที่ 0
    index: int
    message: str


class StudentsAddResponse(CamelModel):
    added: int
    already_enrolled: int
    errors: list[StudentAddError]


class CourseSessionItem(CamelModel):
    """คาบที่อนุมัติแล้ว 1 คาบ"""
    id: UUID
    starts_at: datetime
    ends_at: datetime
    lab_id: UUID | None = None
    lab_title: str | None = None
    lab_image_id: UUID
    room: str | None = None
    online: bool


class CourseOverviewResponse(CamelModel):
    students: int
    labs: int
    sessions: list[CourseSessionItem]
    aws_cost_usd: float = Field(description="ค่า AWS ประมาณจากเวลาที่เปิดเครื่อง รวมเครื่องที่เปิดอยู่ตอนนี้")


class AnnouncementCreateRequest(CamelModel):
    message: str = Field(min_length=1, max_length=1000)


class AnnouncementUpdateRequest(CamelModel):
    message: str = Field(min_length=1, max_length=1000)


class CourseResponse(CamelModel):
    id: UUID
    code: str
    name: str
    lecturer_name: str
    semester: str | None = None
    image_url: str | None
    background_key: BackgroundKey | None
    icon_key: IconKey | None
    announcement_ids: list[UUID] | None = None


class CourseDetailResponse(CourseResponse):
    announcements: list[AnnouncementResponse] = Field(default_factory=list)


SEMESTER = r"^[1-3]/\d{4}$"


class CourseCreateRequest(CamelModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=255)
    lecturer_name: str = Field(min_length=1, max_length=255)
    semester: str | None = Field(None, pattern=SEMESTER)
    image_url: str | None = Field(None, max_length=2048)
    background_key: BackgroundKey | None = None
    icon_key: IconKey | None = None
    # created_by จะถูกดึงจาก JWT token ใน route handler


class CourseUpdateRequest(CamelModel):
    code: str | None = Field(None, min_length=1, max_length=50)
    name: str | None = Field(None, min_length=1, max_length=255)
    lecturer_name: str | None = Field(None, min_length=1, max_length=255)
    semester: str | None = Field(None, pattern=SEMESTER)
    image_url: str | None = Field(None, max_length=2048)
    background_key: BackgroundKey | None = None
    icon_key: IconKey | None = None
    announcement_ids: list[UUID] | None = Field(None, min_length=1)


class CourseDocumentResponse(CamelModel):
    """เอกสารของวิชา (ไม่ผูก lab) — ดาวน์โหลดที่ GET /courses/{course_id}/documents/{id}/file"""
    id: UUID
    title: str
    size_bytes: int
    created_at: datetime | None = None
    uploader_name: str | None = None
