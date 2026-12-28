"""
ต่อ DB เทสไม่ได้: ใน CI ต้อง fail ไม่ใช่ skip (skip แล้ว job เขียวทั้งที่ไม่ได้ทดสอบ)
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[2]
# port 1 ไม่มีอะไรฟังอยู่ = ต่อไม่ได้ทันที
UNREACHABLE = "postgresql://nobody@127.0.0.1:1/unreachable_test"


@pytest.mark.parametrize("target", [
    "tests/session/test_reconcile.py",
    "tests/course/test_courses_repository.py",
])
@pytest.mark.parametrize("ci, exit_code, outcome", [("true", 1, "error"), (None, 0, "skipped")])
def test_unreachable_db(target, ci, exit_code, outcome):
    """CI: error / เครื่อง dev: skip"""
    env = {k: v for k, v in os.environ.items() if k not in ("CI", "PYTEST_ADDOPTS")}
    env.update(TEST_DATABASE_URL=UNREACHABLE, PYTHONUTF8="1")
    if ci:
        env["CI"] = ci
    run = subprocess.run(
        [sys.executable, "-m", "pytest", target, "--maxfail=1",
         "--no-case-table", "-p", "no:cacheprovider"],
        cwd=BACKEND, env=env, capture_output=True, text=True, encoding="utf-8", timeout=120,
    )
    assert run.returncode == exit_code, run.stdout[-3000:]
    assert outcome in run.stdout.splitlines()[-1]
