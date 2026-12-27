"""ส่วนเปิดแอป: ใส่ key เป็น env แล้วให้แอปมาแทนที่ process ของ vlab"""

import os
import shutil
import signal
import sys
from collections.abc import Mapping, Sequence
from typing import NoReturn

from vlab.errors import VlabError


def find(command: Sequence[str]) -> str:
    path = shutil.which(command[0])
    if path is None:
        raise VlabError(f"Command not found: {command[0]}", "Check the spelling, or activate your venv.", 127)
    return path


def launch(path: str, command: Sequence[str], keys: Mapping[str, str]) -> NoReturn:
    """ไม่กลับมาอีก: execve ทำให้แอปใช้ PID เดิม Ctrl+C และ exit code จึงเป็นของแอปโดยตรง"""
    sys.stdout.flush()
    sys.stderr.flush()
    # Python ตั้งให้เมิน SIGPIPE และค่านี้ติดไปหลัง execve ต้องคืนค่าเดิมให้แอป
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    try:
        os.execve(path, list(command), {**os.environ, **keys})
    except (OSError, ValueError) as error:
        reason = error.strerror if isinstance(error, OSError) else "a key contains a character that env can't hold"
        raise VlabError(f"Could not start {command[0]}: {reason}", exit_code=126) from None
