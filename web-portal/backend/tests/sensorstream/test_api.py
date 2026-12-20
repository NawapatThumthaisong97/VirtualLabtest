"""
Sensorstream API PR 4-2a: catalog, route ครบทุกเส้น (501 not_ready), สิทธิ์
"""
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import FastAPI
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

REPO = Path(__file__).resolve().parents[4]
S = "/api/v1/sensorstream"
STACK = f"{S}/stacks/{uuid.uuid4()}"

# ทุกเส้นใน docs/SENSORSTREAM_API.md ข้อ 2 ที่ยังไม่ทำ → (method, path, PR ที่จะทำ)
PENDING = [
    ("get", f"{S}/stacks", "4-2b"),
    ("post", f"{S}/stacks", "4-2b"),
    ("get", STACK, "4-2b"),
    ("put", STACK, "4-2b"),
    ("post", f"{S}/validate", "4-3"),
    ("post", f"{STACK}/validate", "4-3"),
    ("get", f"{STACK}/faasr-json", "4-3"),
    ("post", f"{STACK}/deploy", "4-6"),
    ("post", f"{STACK}/pause", "4-7"),
    ("post", f"{STACK}/resume", "4-7"),
    ("post", f"{STACK}/stop", "4-7"),
    ("delete", STACK, "4-7"),
    ("get", f"{STACK}/jobs/{uuid.uuid4()}", "4-6"),
    ("post", f"{STACK}/runs", "4-7"),
    ("get", f"{STACK}/runs", "4-7"),
    ("get", f"{STACK}/runs/abc123", "4-7"),
    ("get", f"{STACK}/results/summary", "4-7"),
    ("get", f"{STACK}/results/report", "4-7"),
    ("get", f"{STACK}/results/history?date=2026-12-20", "4-7"),
    ("get", f"{STACK}/devices", "4-7"),
    ("post", f"{STACK}/devices/home-cam/credentials", "4-7"),
    ("get", f"{STACK}/devices/home-cam/setup", "4-7"),
]


@pytest.fixture(autouse=True)
def auth_settings(monkeypatch):
    monkeypatch.setattr(settings, "SECRET_KEY", "test-secret-salt-for-hmac-sha256")
    monkeypatch.setattr(settings, "ALGORITHM", "HS256")


@pytest.fixture
def client(db):
    app = FastAPI()

    @app.exception_handler(DomainError)
    async def _domain(request, exc: DomainError):
        code = next((c for t, c in STATUS_MAP.items() if isinstance(exc, t)), 500)
        return JSONResponse(status_code=code, content={"success": False, "message": exc.message,
                                                       "error": {"code": exc.code, "message": exc.message}})

    app.include_router(api_router, prefix="/api")
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


def login(db, role: UserRole) -> tuple[User, dict]:
    user = User(id=uuid.uuid4(), email=f"{uuid.uuid4().hex[:8]}@tu.ac.th", name=role.value, role=role)
    db.add(user)
    db.flush()
    row = db.query(Role).filter(Role.role_name == role.value.capitalize()).first()
    if row:
        db.add(UserRoleAssignment(user_id=user.id, role_id=row.id))
    db.commit()
    token = jwt.encode({"sub": str(user.id), "email": user.email, "name": user.name, "role": role.value,
                        "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp())},
                       settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return user, {"Authorization": f"Bearer {token}"}


@pytest.fixture
def rbac(db):
    RBACSeeder(db).seed()
    db.commit()


class TestCatalog:
    """Sensorstream catalog"""

    def test_catalog_matches_real_code(self, db, client):
        """Catalog lists only functions / args that exist in sensorstream/functions"""
        _, h = login(db, UserRole.STUDENT)
        data = client.get(f"{S}/catalog", headers=h).json()["data"]
        names = {f["name"] for f in data["functions"]}
        assert names == {"fetch_data", "summarize", "report"}
        for f in data["functions"]:
            assert re.fullmatch(r"[a-zA-Z][a-zA-Z0-9-]*", f["actionName"])
            source = (REPO / "sensorstream/functions" / f"{f['name']}.R").read_text()
            signature = re.search(rf"^{f['name']} <- function\((.*)\)", source, re.M).group(1)
            for arg in f["arguments"]:
                assert re.search(rf"\b{arg['name']}\b", signature), arg["name"]
        fetch = next(f for f in data["functions"] if f["name"] == "fetch_data")
        assert fetch["platforms"] == ["OW"]

    def test_device_fields_match_camera(self, db, client):
        """Device message fields match what camera.py publishes"""
        _, h = login(db, UserRole.STUDENT)
        devices = client.get(f"{S}/catalog/devices", headers=h).json()["data"]
        camera = (REPO / "sensorstream/camera/camera.py").read_text()
        for field in devices[0]["messageFields"]:
            assert f'"{field}"' in camera, field
        for env in devices[0]["fields"]:
            assert f'"{env["name"]}"' in camera, env["name"]

    def test_functions_endpoint(self, db, client):
        """/catalog/functions returns camelCase"""
        _, h = login(db, UserRole.INSTRUCTOR)
        body = client.get(f"{S}/catalog/functions", headers=h).json()
        assert body["success"] is True
        assert "actionName" in body["data"][0]


class TestRoutes:
    """Sensorstream routes not ready"""

    @pytest.mark.parametrize("method,path,pr", PENDING, ids=[f"{m} {p.replace(S, '')}" for m, p, _ in PENDING])
    def test_not_ready(self, db, client, method, path, pr):
        """Every planned route exists and answers 501 not_ready"""
        _, h = login(db, UserRole.STUDENT)
        r = client.request(method.upper(), path, headers=h)
        assert r.status_code == 501, r.text
        assert r.json()["error"]["code"] == "not_ready"
        assert pr in r.json()["message"]

    @pytest.mark.parametrize("method,path", [("get", f"{S}/catalog"), ("get", f"{S}/stacks"), ("post", f"{STACK}/deploy")])
    def test_requires_login(self, client, method, path):
        """No token = 401"""
        assert client.request(method.upper(), path).status_code == 401

    def test_admin_routes(self, db, client, rbac):
        """Admin routes: student 403, admin reaches the route"""
        _, student = login(db, UserRole.STUDENT)
        _, admin = login(db, UserRole.ADMIN)
        assert client.get("/api/v1/admin/sensorstream/stacks", headers=student).status_code == 403
        assert client.post(f"/api/v1/admin/sensorstream/stacks/{uuid.uuid4()}/pause", headers=student).status_code == 403
        assert client.get("/api/v1/admin/sensorstream/stacks", headers=admin).status_code == 501
        assert client.post(f"/api/v1/admin/sensorstream/stacks/{uuid.uuid4()}/pause", headers=admin).status_code == 501
