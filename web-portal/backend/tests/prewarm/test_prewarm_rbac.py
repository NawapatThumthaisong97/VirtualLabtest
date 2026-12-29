"""prewarm / warm-pods เป็นข้อมูล cluster ภายใน ต้องเป็น admin เท่านั้น (เหมือน monitor)

ก่อนแก้: route ไม่มี verify_permission นักศึกษา/คนไม่ล็อกอินเรียกได้ 200
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI, status as http_status
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from jose import jwt

from app.configs.db import get_db
from app.configs.settings import settings
from app.exceptions.domain import DomainError
from app.main import STATUS_MAP
from app.models.rbac import Role, UserRoleAssignment
from app.models.user import User, UserRole
from app.routes import api_router
from app.seeds.rbac_seed import RBACSeeder

ENDPOINTS = ["/api/prewarm", "/api/warm-pods", "/api/prewarm/schedule"]


@pytest.fixture(autouse=True)
def auth_settings(monkeypatch):
    monkeypatch.setattr(settings, "SECRET_KEY", "test-secret-salt-for-prewarm-rbac-xx")
    monkeypatch.setattr(settings, "ALGORITHM", "HS256")
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 60)
    monkeypatch.setattr(settings, "K8S_ENABLED", False)


@pytest.fixture
def client(db):
    app = FastAPI()

    @app.exception_handler(DomainError)
    async def _h(request, exc: DomainError):
        status_code = 500
        for error_type, code in STATUS_MAP.items():
            if isinstance(exc, error_type):
                status_code = code
                break
        return JSONResponse(status_code=status_code, content={"success": False, "message": exc.message,
                                                              "data": None, "error": {"code": exc.code, "message": exc.message}})

    app.include_router(api_router, prefix="/api")
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


@pytest.fixture
def seed_rbac(db):
    RBACSeeder(db).seed()
    db.commit()


def _token(user: User) -> str:
    return jwt.encode(
        {"sub": str(user.id), "email": user.email, "name": user.name,
         "role": user.role.value, "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp())},
        settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def _user(db, email, role: UserRole) -> str:
    user = User(id=uuid.uuid4(), email=email, name=f"U {role.value}", role=role)
    db.add(user)
    db.flush()
    role_row = db.query(Role).filter(Role.role_name == role.value.capitalize()).first()
    if role_row:
        db.add(UserRoleAssignment(user_id=user.id, role_id=role_row.id))
    db.commit()
    return _token(user)


class TestPrewarmRBAC:
    def test_unauthenticated_rejected(self, client):
        for ep in ENDPOINTS:
            assert client.get(ep).status_code == http_status.HTTP_401_UNAUTHORIZED, ep

    def test_student_and_instructor_rejected(self, client, db, seed_rbac):
        for role in (UserRole.STUDENT, UserRole.INSTRUCTOR):
            tok = _user(db, f"{role.value}@dome.tu.ac.th", role)
            for ep in ENDPOINTS:
                r = client.get(ep, headers={"Authorization": f"Bearer {tok}"})
                assert r.status_code == http_status.HTTP_403_FORBIDDEN, f"{role.value} {ep} -> {r.status_code}"

    def test_admin_passes_permission_gate(self, client, db, seed_rbac):
        """admin ผ่านด่านสิทธิ์ (schedule ไม่พึ่ง K8s — ยืนยันว่า gate ใหม่ไม่บล็อก admin)"""
        tok = _user(db, "admin@dome.tu.ac.th", UserRole.ADMIN)
        r = client.get("/api/prewarm/schedule", headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code == http_status.HTTP_200_OK, r.text
