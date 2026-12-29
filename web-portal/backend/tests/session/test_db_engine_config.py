"""engine ต้องผูก echo กับ DEBUG ไม่ใช่ตั้ง True ตายตัว

echo=True log ทุก SQL + ค่าพารามิเตอร์ (อาจมี PII) ลง stdout และช้า
ทดสอบในโพรเซสแยก (เลี่ยง engine ที่ถูก import แล้ว และ monkeypatch ของ conftest)
คุมค่า DEBUG เองแล้วดูว่า engine.echo ตามจริง
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[2]
SNIPPET = "from app.configs.db import engine; print('ECHO=' + str(bool(engine.echo)))"


def _echo_with_debug(debug: str) -> str:
    env = dict(os.environ)
    env.update(
        DEBUG=debug,
        PYTHONUTF8="1",
        SECRET_KEY="x" * 40,
        ADMIN_SESSION_SECRET_KEY="y" * 40,
        DATABASE_URL="postgresql://u:p@127.0.0.1:5432/none",
    )
    run = subprocess.run(
        [sys.executable, "-c", SNIPPET],
        cwd=BACKEND, env=env, capture_output=True, text=True, encoding="utf-8", timeout=60,
    )
    assert "ECHO=" in run.stdout, run.stdout + run.stderr
    return [l for l in run.stdout.splitlines() if l.startswith("ECHO=")][-1]


@pytest.mark.parametrize("debug,expected", [("false", "ECHO=False"), ("true", "ECHO=True")])
def test_echo_follows_debug(debug, expected):
    assert _echo_with_debug(debug) == expected
