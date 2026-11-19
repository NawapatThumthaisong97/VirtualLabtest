from uuid import UUID
from typing import Optional
from datetime import datetime

from app.models.session import SessionStatus
from app.models.user import User
from app.schemas.session_schema import (
    CreateSessionResponse,
    LabPreviewResponse,
    SessionDetailResponse,
    SessionResponse,
)
from app.services.session_service import SessionService


class SessionController:
    """Controller สำหรับจัดการ Session API"""

    def __init__(self, service: SessionService):
        self.service = service

    def get_all_sessions(
        self, user_id: Optional[UUID] = None, status: Optional[SessionStatus] = None
    ) -> list[SessionResponse]:
        """ดึง sessions ทั้งหมด"""
        sessions = self.service.get_all_sessions(user_id=user_id, status=status)
        return [SessionResponse.model_validate(session) for session in sessions]

    def get_session(self, session_id: UUID) -> SessionDetailResponse:
        """ดึง session ตาม ID"""
        session = self.service.get_session_by_id(session_id)
        return SessionDetailResponse.model_validate(session)

    def create_session(self, user_id: UUID, lab_id: UUID,
                       client_ip: Optional[str] = None) -> CreateSessionResponse:
        """สร้าง session ใหม่ - return session info with endpoints"""
        result = self.service.create_session(user_id, lab_id, client_ip=client_ip)
        return CreateSessionResponse(**result)

    def delete_session(self, session_id: UUID) -> dict:
        """ลบ session - stop cluster และ soft delete"""
        return self.service.delete_session(session_id)

    # Preview: ผู้สอน / admin ทดลองเปิด lab บน AWS (docs/LAB_IMAGE_UPLOAD_PLAN.md ข้อ 7)
    def get_preview(self, user: User, lab_id: UUID) -> LabPreviewResponse:
        return LabPreviewResponse(**self.service.get_preview(user, lab_id))

    def start_preview(self, user: User, lab_id: UUID) -> LabPreviewResponse:
        return LabPreviewResponse(**self.service.start_preview(user, lab_id))

    def stop_preview(self, user: User, lab_id: UUID) -> LabPreviewResponse:
        return LabPreviewResponse(**self.service.stop_preview(user, lab_id))
