"""การพิมพ์และการถาม ใช้ร่วมกันทุกคำสั่ง"""

import getpass
import re
import sys

from vlab.errors import VlabError
from vlab.names import check_name


def done(text: str, file=None) -> None:
    print(f"✓ {text}", file=file or sys.stdout)


def count(number: int, one: str, many: str) -> str:
    return f"{number} {one if number == 1 else many}"


def confirm(question: str) -> bool:
    """ค่าเริ่มต้นคือไม่ และต้องเป็นคนตอบเท่านั้น"""
    if not sys.stdin.isatty():
        raise VlabError("This needs your confirmation.", "Run it in a terminal.")
    return input(f"{question} [y/N] ").strip().lower() in ("y", "yes")


def ask(question: str) -> str:
    if not sys.stdin.isatty():
        raise VlabError(f"Missing an answer for: {question}.", "Run it in a terminal.")
    return input(f"{question}: ").strip()


def ask_name(given: str | None) -> str:
    if given is None:
        given = re.sub(r"[^a-z0-9]+", "-", getpass.getuser().lower()).strip("-")
        if sys.stdin.isatty():
            given = input(f"Your name in the team [{given}]: ").strip() or given
    return check_name(given)


def ask_value() -> str:
    """พิมพ์ในเทอร์มินัลจะไม่เห็นค่า ส่วนค่าหลายบรรทัดส่งเข้ามาทาง stdin ได้"""
    if sys.stdin.isatty():
        return getpass.getpass("Value (hidden): ")
    return sys.stdin.read().removesuffix("\n")
