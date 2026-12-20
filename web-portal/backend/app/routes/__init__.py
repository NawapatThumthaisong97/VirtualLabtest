"""
API Routes
"""

from fastapi import APIRouter
from .auth_route import router as auth_router
from .example import router as example_router
from .kubernetes_route import router as k8s_router
from .session_route import router as session_router
from .lab_route import router as lab_router
from .courses_route import router as courses_router
from .prewarm_route import router as prewarm_router
from .monitor_route import router as monitor_router
from .billing_route import router as billing_router
from .lab_image_route import router as lab_image_router
from .activity_route import router as activity_router
from .admin_monitor_route import router as admin_monitor_router
from .booking_route import router as booking_router, admin_router as booking_admin_router
from .lab_gateway_route import router as lab_gateway_router
from .sensorstream_route import router as sensorstream_router, admin_read as sensorstream_admin_read, admin_write as sensorstream_admin_write

# สร้าง main router
api_router = APIRouter()

# รวม routes ทั้งหมด
api_router.include_router(auth_router, tags=["Auth"])
api_router.include_router(example_router, prefix="/example", tags=["Example"])
api_router.include_router(k8s_router, prefix="/kubernetes", tags=["Kubernetes"])
api_router.include_router(session_router, tags=["Session"])
api_router.include_router(lab_router, prefix="/labs", tags=["Labs"])
api_router.include_router(courses_router, prefix="/courses", tags=["Courses"])
api_router.include_router(prewarm_router, tags=["Prewarm"])
api_router.include_router(monitor_router, tags=["Monitoring"])
api_router.include_router(billing_router, tags=["Billing"])
api_router.include_router(lab_image_router, tags=["Lab Images"])
api_router.include_router(activity_router, tags=["Activity"])
api_router.include_router(admin_monitor_router, prefix="/v1/admin", tags=["Admin Monitor"])
api_router.include_router(booking_router, tags=["Booking"])
api_router.include_router(booking_admin_router, prefix="/v1/admin", tags=["Booking"])
# Traefik บน vlab-ts-router ดึงตาราง route (docs/AWS_LAB_GATEWAY.md ข้อ 4.5)
api_router.include_router(lab_gateway_router, tags=["Lab Gateway"])
# หน้า Stream Designer (docs/SENSORSTREAM_API.md)
api_router.include_router(sensorstream_router, tags=["Sensorstream"])
api_router.include_router(sensorstream_admin_read, tags=["Sensorstream"])
api_router.include_router(sensorstream_admin_write, tags=["Sensorstream"])

__all__ = ["api_router"]
