import mimetypes
from uuid import UUID

from fastapi import (
    Form,
    APIRouter,
    Depends,
    File,
    Request,
    UploadFile,
    status as http_status,
)
from sqlalchemy.orm import Session

from app.configs.db import get_db
from app.middlewares.auth import get_current_user
from app.middlewares.rbac import verify_permission
from app.models.user import User, UserRole
from app.repositories.courses_repositories import CourseRepository
from app.repositories.annoucement_repositories import AnnouncementRepository
from app.schemas.course_schema import (
    CourseDocumentResponse,
    AnnouncementResponse,
    AnnouncementCreateRequest,
    AnnouncementUpdateRequest,
    CourseCreateRequest,
    CourseDetailResponse,
    CourseResponse,
    CourseOverviewResponse,
    CourseUpdateRequest,
    EnrolledStudentResponse,
    StudentsAddRequest,
    StudentsAddResponse,
)
from app.services.course_management_service import CourseManagementService
from app.services.courses_service import CourseService
from app.services.course_document_service import CourseDocumentService
from app.controllers.course_controller import CourseController
from app.middlewares.request_validation import require_non_empty_body
from app.adapters.storage import content_disposition, get_storage
from app.exceptions.domain import ForbiddenError, NotFoundError, ValidationError
from app.services.rbac_service import ResourceContextPolicy

router = APIRouter()

# สร้าง policy สำหรับ course context
course_policy = ResourceContextPolicy()


def course_response(course, request: Request) -> CourseResponse:
    response = CourseResponse.model_validate(course)
    if response.image_url and not response.image_url.startswith(
        ("http://", "https://")
    ):
        response.image_url = str(
            request.url_for("get_course_image", course_id=course.id)
        )
    return response


def announcement_response(announcement) -> AnnouncementResponse:
    """
    map เอง ไม่ใช้ model_validate เพราะ author_name ไม่ได้อยู่บนตาราง
    announcements ตรง ๆ — ต้องเดินผ่าน relationship ไปหยิบชื่อจาก users
    """
    author_name = announcement.author.name if announcement.author else None
    
    return AnnouncementResponse(
        id=announcement.id,
        message=announcement.message,
        created_at=announcement.created_at,
        author_name=author_name,
    )


def course_detail_response(
    course, announcements: list, request: Request
) -> CourseDetailResponse:
    response = CourseDetailResponse(
        id=course.id,
        code=course.code,
        name=course.name,
        lecturer_name=course.lecturer_name,
        semester=course.semester,
        image_url=course.image_url,
        background_key=course.background_key,
        icon_key=course.icon_key,
        announcement_ids=None,
        announcements=[announcement_response(item) for item in announcements],
    )
    if response.image_url and not response.image_url.startswith(
        ("http://", "https://")
    ):
        response.image_url = str(
            request.url_for("get_course_image", course_id=course.id)
        )
    return response


def get_course_controller(db: Session = Depends(get_db)) -> CourseController:
    course_repository = CourseRepository(db)
    announcement_repository = AnnouncementRepository(db)
    course_service = CourseService(course_repository, announcement_repository)
    return CourseController(course_service)


@router.get("/{course_id}", response_model=CourseDetailResponse)
def get_course(
    course_id: UUID,
    request: Request,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
    _: User = Depends(
        verify_permission(
            "courses:read:self",
            context_policy=course_policy
        )
    ),
):
    """ดึงข้อมูล course พร้อม announcement (ต้อง login และมีสิทธิ์เข้าถึง)"""
    course, announcements = controller.get_course_detail(course_id)
    return course_detail_response(course, announcements, request)


@router.post(
    "",
    response_model=CourseResponse,
    status_code=http_status.HTTP_201_CREATED,
    dependencies=[
        Depends(require_non_empty_body),
        Depends(verify_permission("courses:create:self"))
    ],
)
def create_course(
    course: CourseCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
):
    """สร้าง course ใหม่ (ต้อง login และเป็น Instructor หรือ Admin)"""
    # RBAC จัดการสิทธิ์แล้ว ไม่ต้อง check role
    created_course = controller.create_course(course, created_by_user_id=current_user.id)
    return course_response(created_course, request)


@router.get("", response_model=list[CourseResponse])
def get_all_courses(
    request: Request,
    archived: bool = False,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
    db: Session = Depends(get_db),
    _: User = Depends(
        verify_permission("courses:read:self", allow_collection=True)
    ),
):
    """คืนรายการวิชา (ต้อง login) - ถูกกรองตาม role อัตโนมัติ (archived=true: เฉพาะวิชาที่ archive ไว้ ของผู้สอน)"""
    if archived:
        if current_user.role is UserRole.STUDENT:
            raise ForbiddenError("Only instructors can view archived courses")
        return [course_response(c, request) for c in CourseManagementService(db).archived(current_user)]
    # Admin เห็นทุกวิชา (มี courses:manage:global)
    # Instructor เห็นวิชาที่สร้างเองหรือสอน
    # Student เห็นเฉพาะวิชาที่ลงทะเบียน
    if current_user.role is UserRole.ADMIN:
        courses = controller.get_all_courses()
    elif current_user.role is UserRole.INSTRUCTOR:
        courses = controller.get_courses_by_instructor(current_user.id, current_user.name)
    else:
        courses = controller.get_courses_by_student(current_user.id)
    
    return [course_response(course, request) for course in courses]


@router.get("/{course_id}/image", name="get_course_image")
def get_course_image(
    course_id: UUID,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
):
    """ดึงรูปปกของ course (ต้อง login) — disk: ส่งไฟล์ตรง / S3: 307 ไป presigned URL (<img> ตาม redirect ได้)"""
    course = controller.get_course(course_id)
    if not course.image_url or course.image_url.startswith(("http://", "https://")):
        raise NotFoundError(f"Course image {course_id} not found")
    storage = get_storage()
    if not storage.exists(course.image_url):
        raise NotFoundError(f"Course image {course_id} not found")
    filename = course.image_url.rsplit("/", 1)[-1]
    media_type, _ = mimetypes.guess_type(filename)
    return storage.response(
        course.image_url,
        media_type=media_type or "application/octet-stream",
        disposition=content_disposition(filename),
    )


@router.delete(
    "/{course_id}/image",
    response_model=CourseResponse,
    dependencies=[Depends(verify_permission("storage:images:push:course", context_policy=course_policy))],
)
def delete_course_image(
    course_id: UUID,
    request: Request,
    controller: CourseController = Depends(get_course_controller),
):
    """ลบรูปปกที่อัปเอง (ผู้สอนวิชานี้ / admin) การ์ดกลับไปใช้พื้นหลัง preset"""
    return course_response(controller.delete_course_image(course_id), request)


@router.post(
    "/{course_id}/image",
    response_model=CourseResponse,
    dependencies=[
        Depends(
            verify_permission(
                "storage:images:push:course",
                context_policy=course_policy,
            )
        )
    ],
)
def upload_course_image(
    course_id: UUID,
    request: Request,
    current_user: User = Depends(get_current_user),
    image: UploadFile = File(...),
    controller: CourseController = Depends(get_course_controller),
):
    """อัปโหลดรูปภาพของ course (ต้องเป็น Instructor ที่สอนวิชานี้ หรือ Admin)"""
    if image.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise ValidationError("Only JPEG, PNG, and WebP images are supported")
    
    course = controller.save_course_image(
        course_id, image.filename or "image.bin", image
    )
    return course_response(course, request)


@router.patch(
    "/{course_id}",
    response_model=CourseResponse,
    dependencies=[
        Depends(require_non_empty_body),
        Depends(
            verify_permission(
                "courses:update:course",
                context_policy=course_policy
            )
        )
    ],
)
def update_course(
    course_id: UUID,
    updated_course: CourseUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
):
    """อัปเดตข้อมูล course (ต้องเป็น Instructor ที่สอนวิชานี้ หรือ Admin)"""
    # RBAC + Policy เช็คสิทธิ์แล้ว
    course = controller.update_course(course_id, updated_course)
    return course_response(course, request)


@router.delete(
    "/{course_id}",
    status_code=http_status.HTTP_204_NO_CONTENT,
    dependencies=[
        Depends(
            verify_permission(
                "courses:delete:course",
                context_policy=course_policy
            )
        )
    ],
)
def soft_delete_course(
    course_id: UUID,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
    db: Session = Depends(get_db),
):
    """
    ลบ course (soft delete หรือ hard delete ขึ้นอยู่กับเงื่อนไข)
    - ไม่มี enrollment / lab / lab image / class schedule / class slot -> hard delete
    - มีอย่างใดอย่างหนึ่ง -> ห้ามลบ (409 Conflict) พร้อมจำนวนที่ติดอยู่
    """
    from app.exceptions.domain import ConflictError
    from app.models.class_schedule import ClassSchedule
    from app.models.class_slot import ClassSlot
    from app.models.enrollment import Enrollment
    from app.models.lab import Lab
    from app.models.lab_image import LabImage
    from sqlalchemy import func, select

    # ทุกตารางข้างล่างอ้าง courses.id อยู่ ลบวิชาก่อนเคลียร์ = ชน FK หรือข้อมูลหาย จึงบล็อกเป็น 409 พร้อมบอกว่าติดอะไร
    checks = {
        "enrolled students": Enrollment,
        "labs": Lab,
        "lab images": LabImage,
        "class schedules": ClassSchedule,
        "class slots": ClassSlot,
    }
    blockers = []
    for label, model in checks.items():
        count = db.execute(
            select(func.count()).select_from(model).where(model.course_id == course_id)
        ).scalar_one()
        if count:
            blockers.append(f"{count} {label}")

    if blockers:
        raise ConflictError(
            f"Cannot delete course: it still has {', '.join(blockers)}. "
            "Remove them before deleting the course."
        )

    controller.hard_delete_course(course_id)


@router.delete(
    "/{course_id}/hard",
    status_code=http_status.HTTP_204_NO_CONTENT,
    dependencies=[
        Depends(verify_permission("courses:manage:global"))
    ],
)
def hard_delete_course(
    course_id: UUID,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller)
):
    """ลบ course ถาวร (เฉพาะ Admin)"""
    # RBAC เช็คว่าต้องมี courses:manage:global แล้ว (Admin only)
    controller.hard_delete_course(course_id)


@router.post(
    "/{course_id}/announcements",
    response_model=AnnouncementResponse,
    status_code=http_status.HTTP_201_CREATED,
    dependencies=[
        Depends(require_non_empty_body),
        Depends(
            verify_permission(
                "courses:announcements:create:course",
                context_policy=course_policy
            )
        )
    ],
)
def create_announcement(
    course_id: UUID,
    announcement: AnnouncementCreateRequest,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
):
    """สร้าง announcement (ต้องเป็น Instructor ที่สอนวิชานี้ หรือ Admin)"""
    # RBAC + Policy เช็คสิทธิ์แล้ว
    created_announcement = controller.create_announcement(
        course_id=course_id,
        message=announcement.message,
        author_id=current_user.id
    )
    return announcement_response(created_announcement)


@router.patch(
    "/{course_id}/announcements/{announcement_id}",
    response_model=AnnouncementResponse,
    dependencies=[
        Depends(require_non_empty_body),
        Depends(
            verify_permission(
                "courses:announcements:update:course",
                context_policy=course_policy
            )
        )
    ],
)
def update_announcement(
    course_id: UUID,
    announcement_id: UUID,
    announcement: AnnouncementUpdateRequest,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
):
    """อัปเดต announcement (ต้องเป็น Instructor ที่สอนวิชานี้ หรือ Admin)"""
    # RBAC + Policy เช็คสิทธิ์แล้ว
    updated_announcement = controller.update_announcement(
        course_id=course_id,
        announcement_id=announcement_id,
        message=announcement.message
    )
    return announcement_response(updated_announcement)


@router.delete(
    "/{course_id}/announcements/{announcement_id}",
    status_code=http_status.HTTP_204_NO_CONTENT,
    dependencies=[
        Depends(
            verify_permission(
                "courses:announcements:delete:course",
                context_policy=course_policy
            )
        )
    ],
)
def delete_announcement(
    course_id: UUID,
    announcement_id: UUID,
    current_user: User = Depends(get_current_user),
    controller: CourseController = Depends(get_course_controller),
):
    """ลบ announcement (Hard Delete) - ต้องเป็น Instructor ที่สอนวิชานี้ หรือ Admin"""
    # RBAC + Policy เช็คสิทธิ์แล้ว, service เช็ค ownership ว่า announcement เป็นของ course_id นี้จริง
    controller.delete_announcement(course_id=course_id, announcement_id=announcement_id)


@router.get("/{course_id}/students", response_model=list[EnrolledStudentResponse])
def get_course_students(
    course_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    _: User = Depends(verify_permission("courses:read:self", context_policy=course_policy)),
):
    """รายชื่อนักศึกษา (student / ta) ที่ลงทะเบียนวิชานี้ — เฉพาะ instructor ของวิชาหรือ admin"""
    if current_user.role is UserRole.STUDENT:
        raise ForbiddenError("Only instructors can view the student list")
    return CourseManagementService(db).students(course_id)


# ---------- Courses management ----------

def get_management_service(db: Session = Depends(get_db)) -> CourseManagementService:
    return CourseManagementService(db)


course_staff = Depends(verify_permission("courses:update:course", context_policy=course_policy))


@router.get("/{course_id}/overview", response_model=CourseOverviewResponse, dependencies=[course_staff])
def get_course_overview(course_id: UUID, service: CourseManagementService = Depends(get_management_service)):
    """จำนวนนักศึกษา / lab, คาบที่อนุมัติแล้วทุกคาบ และค่า AWS ของวิชา"""
    return service.overview(course_id)


@router.post("/{course_id}/students", response_model=StudentsAddResponse, dependencies=[course_staff])
def add_course_students(
    course_id: UUID,
    body: StudentsAddRequest,
    service: CourseManagementService = Depends(get_management_service),
):
    """เพิ่มนักศึกษา 1 คนหรือทั้งไฟล์ CSV แถวที่เพิ่มไม่ได้บอกเหตุผลใน errors"""
    return service.add_students(course_id, body.students)


@router.delete(
    "/{course_id}/students/{user_id}", status_code=http_status.HTTP_204_NO_CONTENT, dependencies=[course_staff]
)
def remove_course_student(
    course_id: UUID, user_id: UUID, service: CourseManagementService = Depends(get_management_service)
):
    service.remove_student(course_id, user_id)


@router.post("/{course_id}/archive", status_code=http_status.HTTP_204_NO_CONTENT, dependencies=[course_staff])
def archive_course(course_id: UUID, service: CourseManagementService = Depends(get_management_service)):
    """ซ่อนวิชาจากทุกคน ข้อมูลไม่ถูกลบ (409 ถ้ายังมีคาบข้างหน้า / คำขอจอง / lab เปิดอยู่)"""
    service.archive(course_id)


@router.post(
    "/{course_id}/restore",
    response_model=CourseResponse,
    # policy ของวิชาไม่เจอวิชาที่ archive แล้ว service จึงเช็กว่าเป็นผู้สอนเอง
    dependencies=[Depends(verify_permission("courses:create:self"))],
)
def restore_course(
    course_id: UUID,
    request: Request,
    current_user: User = Depends(get_current_user),
    service: CourseManagementService = Depends(get_management_service),
):
    return course_response(service.restore(course_id, current_user), request)


# ---------- เอกสารของวิชา (ไม่ผูก lab) ----------

def get_course_document_service(db: Session = Depends(get_db)) -> CourseDocumentService:
    return CourseDocumentService(db)


def course_document_response(doc) -> CourseDocumentResponse:
    return CourseDocumentResponse(
        id=doc.id,
        title=doc.title,
        size_bytes=doc.size_bytes,
        created_at=doc.created_at,
        uploader_name=doc.uploader.name if doc.uploader else None,
    )


@router.get(
    "/{course_id}/documents",
    response_model=list[CourseDocumentResponse],
    dependencies=[Depends(verify_permission("courses:read:self", context_policy=course_policy))],
)
def list_course_documents(
    course_id: UUID,
    service: CourseDocumentService = Depends(get_course_document_service),
):
    """เอกสารของวิชา (นักศึกษาที่ลงเรียน / ผู้สอน / admin)"""
    return [course_document_response(doc) for doc in service.list(course_id)]


@router.post(
    "/{course_id}/documents",
    response_model=CourseDocumentResponse,
    status_code=http_status.HTTP_201_CREATED,
    dependencies=[Depends(verify_permission("courses:update:course", context_policy=course_policy))],
)
def upload_course_document(
    course_id: UUID,
    title: str = Form(""),
    document: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    service: CourseDocumentService = Depends(get_course_document_service),
):
    """อัปโหลด PDF เป็นเอกสารของวิชา (ผู้สอนวิชานี้ / admin) ไม่ใส่ title = ใช้ชื่อไฟล์"""
    doc = service.upload(course_id, current_user, title, document.filename or "", document)
    return course_document_response(doc)


@router.get(
    "/{course_id}/documents/{document_id}/file",
    dependencies=[Depends(verify_permission("courses:read:self", context_policy=course_policy))],
)
def get_course_document_file(
    course_id: UUID,
    document_id: UUID,
    service: CourseDocumentService = Depends(get_course_document_service),
):
    doc = service.get_existing(course_id, document_id)
    # ชื่อไฟล์ตอนดาวน์โหลด = ชื่อเอกสาร (รองรับภาษาไทยผ่าน filename*)
    return get_storage().response(
        doc.file_key, media_type="application/pdf", disposition=content_disposition(f"{doc.title}.pdf")
    )


@router.delete(
    "/{course_id}/documents/{document_id}",
    status_code=http_status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(verify_permission("courses:update:course", context_policy=course_policy))],
)
def delete_course_document(
    course_id: UUID,
    document_id: UUID,
    service: CourseDocumentService = Depends(get_course_document_service),
):
    service.delete(course_id, document_id)
