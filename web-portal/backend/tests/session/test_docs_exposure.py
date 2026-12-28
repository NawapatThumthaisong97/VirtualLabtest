"""/docs /redoc /openapi.json ต้องปิดใน production (เปิดได้เฉพาะ non-production)

ทดสอบในโพรเซสแยกคุม ENVIRONMENT เอง เพราะ app ถูกสร้างตอน import ตามค่า ณ ตอนนั้น
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[2]
SNIPPET = "from app.main import app; print('URLS=%s|%s|%s' % (app.docs_url, app.redoc_url, app.openapi_url))"


def _urls(environment: str) -> str:
    env = dict(os.environ)
    env.update(
        ENVIRONMENT=environment,
        PYTHONUTF8="1",
        SECRET_KEY="x" * 40,
        ADMIN_SESSION_SECRET_KEY="y" * 40,
        DATABASE_URL="postgresql://u:p@127.0.0.1:5432/none",
    )
    run = subprocess.run(
        [sys.executable, "-c", SNIPPET],
        cwd=BACKEND, env=env, capture_output=True, text=True, encoding="utf-8", timeout=90,
    )
    line = [l for l in run.stdout.splitlines() if l.startswith("URLS=")]
    assert line, run.stdout + run.stderr
    return line[-1]


def test_docs_disabled_in_production():
    assert _urls("production") == "URLS=None|None|None"


def test_docs_enabled_in_development():
    assert _urls("development") == "URLS=/docs|/redoc|/openapi.json"
