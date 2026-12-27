"""กุญแจ age ของเจ้าของเครื่อง: private key อยู่ในไฟล์เดียว อ่านได้คนเดียว ไม่ออกจากเครื่อง"""

import os
import re
import subprocess
from pathlib import Path

from vlab.errors import VlabError
from vlab.tools import require

# key แบบ X25519 ยาว 62 ตัว คนเทียบด้วยตาได้ และ SOPS ใช้ได้โดยไม่ต้องมี plugin
PUBLIC_KEY = re.compile(r"age1[02-9ac-hj-np-z]{58}")


def is_public_key(text: object) -> bool:
    return isinstance(text, str) and PUBLIC_KEY.fullmatch(text) is not None


def create(path: Path) -> bool:
    """สร้างกุญแจใหม่ คืน False ถ้ามีอยู่แล้ว (ใช้ของเดิม ไม่เขียนทับ)"""
    if path.exists():
        return False
    tool = require("age-keygen")
    # age 1.4 ขึ้นไปสร้างกุญแจ post-quantum เป็นค่าเริ่มต้น ส่วน age รุ่นเก่าไม่รู้จัก -pq
    result = subprocess.run([tool, "-pq=false"], capture_output=True, text=True)
    if result.returncode != 0:
        result = subprocess.run([tool], capture_output=True, text=True)
    if result.returncode != 0 or "AGE-SECRET-KEY-1" not in result.stdout:
        raise VlabError("age-keygen could not create a key pair.", "Check that age works: age-keygen --help")

    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    # O_EXCL กันเขียนทับ และตั้ง 0600 ตั้งแต่สร้าง จึงไม่มีช่วงที่คนอื่นอ่านได้
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as file:
        file.write(result.stdout)
    return True


def check_private(path: Path) -> None:
    if not path.exists():
        raise VlabError("You have no key pair on this computer.", "Run: vlab join <git-url>")
    if path.stat().st_mode & 0o077:
        raise VlabError("Other users can read your private key.", f"Run: chmod 600 {path}")


def public_key(path: Path) -> str:
    check_private(path)
    result = subprocess.run([require("age-keygen"), "-y", str(path)], capture_output=True, text=True)
    key = result.stdout.strip()
    if result.returncode != 0 or not is_public_key(key):
        raise VlabError(f"Can't use the key in {path}.", "Move it somewhere safe, then run vlab join again.")
    return key
