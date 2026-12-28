"""
FastAPI Main Application
Entry point for the FastAPI backend
"""

import asyncio
import os
import sys
from types import ModuleType

if sys.platform == "win32":
    for _unix_mod in ("resource", "fcntl", "termios", "tty", "pty", "pwd", "grp", "syslog"):
        if _unix_mod not in sys.modules:
            _m = ModuleType(_unix_mod)
            _m.__all__ = []  # type: ignore[attr-defined]
            _m.getpagesize = lambda: 4096  # type: ignore[attr-defined]
            _m.getrlimit = lambda *_: (1024, 4096)  # type: ignore[attr-defined]
            _m.setrlimit = lambda *_: None  # type: ignore[attr-defined]
            _m.ioctl = lambda _fd, _req, buf=b"", *_: buf  # type: ignore[attr-defined]
            _m.__getattr__ = lambda _name: 0  # type: ignore[attr-defined]
            sys.modules[_unix_mod] = _m

from contextlib import asynccontextmanager
from fastapi import FastAPI, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy import inspect
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqladmin import Admin, ModelView

from app.configs import settings, check_db_connection
from app.configs.db import engine
from app.services.session_reconciler import run_reconciler
from app.services.prewarm_scheduler import run_prewarm_scheduler
from app.services.scan_reconciler import run_scan_reconciler
from app.services.health_service import run_health_checker
from app.services.sensorstream_reconciler import run_sensorstream_reconciler
from app.models import (
    User,
    Course,
    CourseImage,
    Enrollment,
    Lab,
    LabImage,
    LabProgress,
    Session,
    UsageRecord,
    Quota,
    Announcement,
)
from app.exceptions.domain import (
    BadGatewayError,
    ConflictError,
    DomainError,
    ForbiddenError,
    InternalServerError,
    NotFoundError,
    UnauthorizedError,
    ValidationError,
    NotReadyError,
)
from app.middlewares.admin_auth import AdminAuth
from app.middlewares.security_log import SecurityLogMiddleware, open_log
from app.routes import api_router
from app.schemas.response import ApiResponse, ErrorDetail
from app.utils.logger import logger


from sqladmin import Admin, ModelView
from sqlalchemy import inspect


# SQLAdmin Model Views - Dynamic column_list from model
def get_model_columns(model, exclude=None):
    """
    Extract column names from SQLAlchemy model
    exclude: list of column names to exclude
    """
    if exclude is None:
        exclude = []

    mapper = inspect(model)
    columns = []
    for column in mapper.columns:
        if column.name not in exclude:
            columns.append(getattr(model, column.name))
    return columns


class UserAdmin(ModelView, model=User):
    name = "User"
    icon = "fa-solid fa-user"
    column_list = get_model_columns(User)


class CourseAdmin(ModelView, model=Course):
    name = "Course"
    icon = "fa-solid fa-book"
    column_list = get_model_columns(Course)


class CourseImageAdmin(ModelView, model=CourseImage):
    name = "Course Image"
    icon = "fa-solid fa-image"
    column_list = get_model_columns(CourseImage)


class EnrollmentAdmin(ModelView, model=Enrollment):
    name = "Enrollment"
    icon = "fa-solid fa-graduation-cap"
    column_list = get_model_columns(Enrollment)


class LabAdmin(ModelView, model=Lab):
    name = "Lab"
    icon = "fa-solid fa-flask"
    column_list = get_model_columns(Lab)


class LabImageAdmin(ModelView, model=LabImage):
    name = "Lab Image"
    icon = "fa-solid fa-image"
    column_list = get_model_columns(LabImage)


class LabProgressAdmin(ModelView, model=LabProgress):
    name = "Lab Progress"
    icon = "fa-solid fa-chart-line"
    column_list = get_model_columns(LabProgress)


class SessionAdmin(ModelView, model=Session):
    name = "Session"
    icon = "fa-solid fa-terminal"
    # endpoints: ซ่อน JSON ที่ซับซ้อน
    # lab gateway: gateway_token = กุญแจเข้า lab ของนักศึกษา / upstreams = IP ภายใน — ไม่แสดงทั้งตาราง หน้า detail และฟอร์ม
    column_list = get_model_columns(Session, exclude=["endpoints", "gateway_token", "upstreams"])
    column_details_exclude_list = ["gateway_token", "upstreams"]
    form_excluded_columns = ["gateway_token", "upstreams"]


class UsageRecordAdmin(ModelView, model=UsageRecord):
    name = "Usage Record"
    icon = "fa-solid fa-chart-bar"
    column_list = get_model_columns(UsageRecord)


class QuotaAdmin(ModelView, model=Quota):
    name = "Quota"
    icon = "fa-solid fa-pie-chart"
    column_list = get_model_columns(Quota)


class AnnouncementAdmin(ModelView, model=Announcement):
    name = "Announcement"
    icon = "fa-solid fa-bullhorn"
    column_list = get_model_columns(Announcement)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifespan events
    - startup: เช็คการเชื่อมต่อ database ก่อนเปิด server
    - shutdown: cleanup resources
    """
    # Startup
    logger.info("Starting FastAPI application...")
    logger.info(f"App: {settings.APP_NAME} v{settings.APP_VERSION}")
    logger.info(f"Debug Mode: {settings.DEBUG}")
    # บอกว่า launch ไปที่ SkyPilot ตัวไหน (ไม่ log token)
    sky_endpoint = os.environ.get("SKYPILOT_API_SERVER_ENDPOINT")
    if sky_endpoint:
        has_token = bool(os.environ.get("SKYPILOT_SERVICE_ACCOUNT_TOKEN"))
        logger.info(f"SkyPilot API server: {sky_endpoint} (token: {'yes' if has_token else 'NO'})")
    else:
        logger.info("SkyPilot API server: local (127.0.0.1:46580)")

    # เช็คการเชื่อมต่อ database
    logger.info("Checking database connection...")
    if not check_db_connection():
        logger.error("Cannot connect to database. Server will not start.")
        sys.exit(1)  # ออกจากโปรแกรมถ้าเชื่อมต่อ DB ไม่สำเร็จ

    # Ensure RBAC roles and permissions are seeded
    try:
        from app.configs.db import SessionLocal
        from app.seeds.rbac_seed import RBACSeeder
        with SessionLocal() as db_session:
            RBACSeeder(db_session).seed()
        logger.info("RBAC roles and permissions verified.")
    except Exception as e:
        logger.warning(f"Failed to verify/seed RBAC: {e}")

    reconciler_stop = asyncio.Event()
    reconciler_task = None
    if settings.SESSION_RECONCILE_INTERVAL_SECONDS > 0:
        reconciler_task = asyncio.create_task(
            run_reconciler(settings.SESSION_RECONCILE_INTERVAL_SECONDS, reconciler_stop)
        )
    prewarm_task = None
    # รอบเดียวกันทำทั้ง prewarm (คาบ on-site) และ prelaunch (คาบ online) เปิดตัวไหนก็ต้องมี scheduler
    if (settings.PREWARM_ENABLED or settings.PRELAUNCH_ENABLED) and settings.PREWARM_INTERVAL_SECONDS > 0:
        prewarm_task = asyncio.create_task(
            run_prewarm_scheduler(settings.PREWARM_INTERVAL_SECONDS, reconciler_stop)
        )
    else:
        # บอกไว้ใน log จะได้ไม่งงว่าทำไมไม่มี DaemonSet ขึ้น
        logger.info("Prewarm scheduler disabled (set PREWARM_ENABLED / PRELAUNCH_ENABLED=true to enable)")
    scan_task = None
    if (
        settings.LAB_IMAGE_SCAN_ENABLED
        and settings.K8S_ENABLED
        and settings.SCAN_RECONCILE_INTERVAL_SECONDS > 0
    ):
        scan_task = asyncio.create_task(
            run_scan_reconciler(settings.SCAN_RECONCILE_INTERVAL_SECONDS, reconciler_stop)
        )
    elif settings.LAB_IMAGE_SCAN_ENABLED:
        logger.warning("LAB_IMAGE_SCAN_ENABLED is set but K8S_ENABLED is false: scan reconciler not started")

    health_task = None
    if settings.HEALTH_CHECK_INTERVAL_SECONDS > 0:
        health_task = asyncio.create_task(
            run_health_checker(settings.HEALTH_CHECK_INTERVAL_SECONDS, reconciler_stop)
        )

    sensorstream_task = None
    if settings.SENSORSTREAM_ENABLED and settings.SENSORSTREAM_RECONCILE_INTERVAL_SECONDS > 0:
        sensorstream_task = asyncio.create_task(
            run_sensorstream_reconciler(settings.SENSORSTREAM_RECONCILE_INTERVAL_SECONDS, reconciler_stop)
        )

    logger.info("Application started successfully!")

    yield  # Server กำลังทำงาน

    # Shutdown
    logger.info("Shutting down application...")
    reconciler_stop.set()
    # รอบที่กำลังเรียก SkyPilot / K3s อยู่หยุดกลางทางไม่ได้ (อยู่ใน thread) รอสั้น ๆ แล้วปล่อย
    for name, task in (
        ("Session reconciler", reconciler_task),
        ("Prewarm scheduler", prewarm_task),
        ("Scan reconciler", scan_task),
        ("Health checker", health_task),
        ("Sensorstream reconciler", sensorstream_task),
    ):
        if task is None:
            continue
        try:
            await asyncio.wait_for(task, timeout=10)
        except asyncio.TimeoutError:
            logger.warning(f"{name} did not stop within 10s")


# สร้าง FastAPI app
# ปิด Swagger/ReDoc/openapi.json ใน production ไม่ให้คนนอกดึง schema ของทุก route มา map ระบบ
_docs_enabled = not settings.is_production
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="FastAPI Backend with PostgreSQL, Cloudflare R2, and more",
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
    lifespan=lifespan,
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# GZip Compression Middleware
app.add_middleware(GZipMiddleware, minimum_size=1000)

# ใส่ท้ายสุด = อยู่นอกสุด เห็น status จริงของทุก request
if settings.SECURITY_LOG_PATH:
    open_log(settings.SECURITY_LOG_PATH)
    app.add_middleware(SecurityLogMiddleware)


# Global Exception Handlers

# map กลุ่มของ domain exception -> HTTP status
# เรียงจากเจาะจงไปกว้าง เพราะ isinstance() จะ match ตัวแรกที่เจอ
STATUS_MAP = {
    NotFoundError: status.HTTP_404_NOT_FOUND,
    ConflictError: status.HTTP_409_CONFLICT,
    ForbiddenError: status.HTTP_403_FORBIDDEN,
    UnauthorizedError: status.HTTP_401_UNAUTHORIZED,
    ValidationError: status.HTTP_400_BAD_REQUEST,
    InternalServerError: status.HTTP_500_INTERNAL_SERVER_ERROR,
    NotReadyError: status.HTTP_501_NOT_IMPLEMENTED,
    BadGatewayError: status.HTTP_502_BAD_GATEWAY,
}


def error_response_content(code: str, message: str) -> dict:
    return ApiResponse[None](
        success=False,
        message=message,
        error=ErrorDetail(code=code, message=message),
    ).model_dump(by_alias=True, exclude_none=True)


@app.exception_handler(DomainError)
async def domain_exception_handler(request, exc: DomainError):
    """
    แปลง domain exception (ภาษา business) -> HTTP response (ภาษา HTTP)

    service layer โยน LabNotFoundError / DuplicateOrderNoError ออกมา
    โดยไม่ต้องรู้จัก HTTP เลย -> handler ตัวนี้เป็นคนแปลให้

    เพิ่ม exception ใหม่ที่สืบทอดจากกลุ่มใน STATUS_MAP
    จะได้ status ถูกต้องอัตโนมัติ ไม่ต้องแก้ไฟล์นี้
    """
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    for error_type, code in STATUS_MAP.items():
        if isinstance(exc, error_type):
            status_code = code
            break

    logger.warning(f"[{exc.code}] {exc.message}")
    request.state.error_code = exc.code
    
    # Generic message based on error type for top-level message
    generic_messages = {
        status.HTTP_404_NOT_FOUND: "Resource not found",
        status.HTTP_403_FORBIDDEN: "Access denied",
        status.HTTP_401_UNAUTHORIZED: "Authentication required",
        status.HTTP_409_CONFLICT: "Resource conflict",
        status.HTTP_400_BAD_REQUEST: "Invalid request",
        status.HTTP_500_INTERNAL_SERVER_ERROR: "Internal server error",
    }
    
    generic_message = generic_messages.get(status_code, "Request failed")

    return JSONResponse(
        status_code=status_code,
        content=error_response_content(exc.code, exc.message),
    )


@app.exception_handler(RequestValidationError)
async def request_validation_exception_handler(request, exc: RequestValidationError):
    logger.warning("Request validation failed")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content=error_response_content(
            "validation_error", "Request validation failed"
        ),
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request, exc: StarletteHTTPException):
    message = str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content=error_response_content("http_error", message),
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc: RequestValidationError):
    """
    จับ Pydantic validation errors (เช่น UUID ผิดรูปแบบ, required field หาย)
    แปลงให้เป็น format เดียวกับระบบ
    """
    # ดึง error message แรก (ปกติจะมีหลาย errors)
    errors = exc.errors()
    first_error = errors[0] if errors else {}
    
    # สร้าง error message ที่อ่านง่าย
    field_name = " -> ".join(str(loc) for loc in first_error.get("loc", []))
    error_msg = first_error.get("msg", "Validation error")
    
    message = f"Invalid {field_name}: {error_msg}"
    
    logger.warning(f"Validation error: {message}")
    
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "success": False,
            "message": message,
            "data": None,
            "error": {
                "code": "validation_error",
                "message": message,
                "details": errors,  # รายละเอียดเต็มสำหรับ debug
            },
        },
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(request, exc):
    """จับ database errors"""
    logger.error(f"Database error: {str(exc)}")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=error_response_content("database_error", "Database error occurred"),
    )


@app.exception_handler(ValueError)
async def value_error_handler(request, exc):
    """จับ validation errors"""
    logger.warning(f"Validation error: {str(exc)}")
    message = str(exc)
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content=error_response_content("validation_error", message),
    )


@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    """จับ unexpected errors"""
    logger.error(f"Unexpected error: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=error_response_content(
            "internal_server_error", "Internal server error"
        ),
    )


# Health Check Endpoint
@app.api_route("/", methods=["GET", "POST", "HEAD"], tags=["Health"])
def health_check():
    """
    Health check endpoint
    """
    return {"status": "ok", "app": settings.APP_NAME, "version": settings.APP_VERSION}


@app.get("/health", tags=["Health"])
def health():
    """
    Detailed health check
    """
    db_status = check_db_connection()
    return {
        "status": "healthy" if db_status else "unhealthy",
        "database": "connected" if db_status else "disconnected",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
    }


# Include API routes
app.include_router(api_router, prefix=settings.API_PREFIX)


# Setup SQLAdmin
admin = Admin(
    app,
    engine,
    authentication_backend=AdminAuth(
        secret_key=settings.ADMIN_SESSION_SECRET_KEY,
        session_cookie="virtual_lab_admin_session",
        same_site="strict",
        https_only=True,
    ),
)

# Add model views to admin
admin.add_view(UserAdmin)
admin.add_view(CourseAdmin)
admin.add_view(CourseImageAdmin)
admin.add_view(EnrollmentAdmin)
admin.add_view(LabAdmin)
admin.add_view(LabImageAdmin)
admin.add_view(LabProgressAdmin)
admin.add_view(SessionAdmin)
admin.add_view(UsageRecordAdmin)
admin.add_view(QuotaAdmin)
admin.add_view(AnnouncementAdmin)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=settings.DEBUG)
