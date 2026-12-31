"""validation error ต้องไม่ส่งค่า input ดิบกลับไป

เดิมมี handler ของ RequestValidationError ซ้ำสองตัว ตัวหลัง (ที่ชนะ) ใส่ exc.errors()
ซึ่งมี field "input" = ค่าดิบที่ client ส่งมา ลงใน response -> echo input กลับ
"""
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import main as app_main
from app.configs.db import get_db
from app.routes import api_router


@pytest.fixture
def client():
    web = FastAPI()
    web.include_router(api_router, prefix="/api")
    web.dependency_overrides[get_db] = lambda: None
    # ใช้ exception handler ชุดเดียวกับ app จริง
    for exc, handler in app_main.app.exception_handlers.items():
        web.add_exception_handler(exc, handler)
    return TestClient(web, raise_server_exceptions=False)


def test_validation_error_does_not_echo_input(client):
    marker = "SENSITIVE-INPUT-9ZQ"
    # password หาย -> RequestValidationError; marker อยู่ในค่า input ที่ client ส่ง
    r = client.post("/api/auth/login", json={"username": marker})
    assert r.status_code == 400, r.text
    body = r.json()
    assert "details" not in json.dumps(body.get("error", {}))
    assert marker not in r.text
    assert body["success"] is False
