"""ส่วน SOPS: ล็อก ไข และเปลี่ยนรายชื่อคนของไฟล์ในเครื่อง ไม่รู้จัก Git และไม่พิมพ์อะไรออกจอ

ค่า key เดินทางผ่าน stdin/stdout ของ sops เท่านั้น ไม่อยู่ใน argument หรือไฟล์ชั่วคราว
และไม่ส่งต่อข้อความ error ดิบของ sops เพราะบางข้อความมีเนื้อไฟล์ติดมาด้วย
"""

import json
import os
import re
import subprocess
import tempfile
from collections.abc import Iterable
from pathlib import Path

from vlab.errors import NoAccessError, VlabError
from vlab.identity import check_private
from vlab.tools import INSTALL, require

MIN_VERSION = (3, 11)
CANNOT_GET_DATA_KEY = 128  # exit code ของ sops เมื่อไม่มีกุญแจไหนไขได้
RECIPIENT = re.compile(r"^sops_age__list_\d+__map_recipient=(\S+)$", re.MULTILINE)


def _run(args: list[str], cwd: Path, key_file: Path | None = None, stdin: str = "") -> subprocess.CompletedProcess:
    tool = require("sops")
    # env ใหม่ทั้งชุด: ไม่ให้ SOPS_* ของผู้ใช้มาเปลี่ยนผล และไม่ให้ sops ไปลองใช้ ~/.ssh
    env = {"PATH": os.environ.get("PATH", ""), "HOME": str(cwd), "SOPS_DISABLE_VERSION_CHECK": "1"}
    if key_file is not None:
        check_private(key_file)
        env["SOPS_AGE_KEY_FILE"] = str(key_file)
    try:
        result = subprocess.run([tool, *args], cwd=cwd, env=env, input=stdin, capture_output=True, encoding="utf-8")
    except OSError as error:  # ไฟล์โปรแกรมเสียหรือผิดสถาปัตยกรรม
        raise _broken(tool) from error
    if result.returncode < 0:  # โดน signal เช่นไฟล์โปรแกรมโหลดมาไม่ครบ
        raise _broken(tool)
    return result


def _broken(tool: str) -> VlabError:
    return VlabError(f"sops at {tool} does not run. The file may be damaged or incomplete.", f"Install it again: {INSTALL['sops']}")


def check_version(cwd: Path) -> None:
    result = _run(["--version"], cwd)
    found = re.search(r"(\d+)\.(\d+)", result.stdout)
    if result.returncode != 0 or not found:
        raise _broken(require("sops"))
    if (int(found[1]), int(found[2])) < MIN_VERSION:
        raise VlabError("vlab needs sops 3.11 or newer.", "Update it: https://github.com/getsops/sops/releases")


def _raise_failure(result: subprocess.CompletedProcess, file: Path) -> None:
    if result.returncode == CANNOT_GET_DATA_KEY:
        raise NoAccessError(f"Your key can't open {file.name}.")
    raise VlabError(
        f"sops could not process {file.name} (exit code {result.returncode}).",
        "The file may be damaged. Check its recent changes in Git history.",
    )


def create_empty(file: Path) -> None:
    """สร้างไฟล์ว่างที่ล็อกแล้ว ตามรายชื่อใน .sops.yaml ที่อยู่โฟลเดอร์เดียวกัน"""
    check_version(file.parent)
    result = _run(
        ["encrypt", "--filename-override", file.name, "--input-type", "dotenv", "--output-type", "dotenv", "/dev/stdin"],
        file.parent,
    )
    if result.returncode != 0:
        _raise_failure(result, file)
    file.write_text(result.stdout, encoding="utf-8")


def read(file: Path, key_file: Path) -> dict[str, str]:
    result = _run(
        ["decrypt", "--input-type", "dotenv", "--output-type", "json", file.name], file.parent, key_file
    )
    if result.returncode != 0:
        _raise_failure(result, file)
    return json.loads(result.stdout)


def set_value(file: Path, key_file: Path, env_name: str, value: str) -> None:
    check_version(file.parent)
    result = _run(
        ["set", "--value-stdin", file.name, json.dumps([env_name])], file.parent, key_file, stdin=json.dumps(value)
    )
    if result.returncode != 0:
        _raise_failure(result, file)


def locked_values(file: Path) -> dict[str, str]:
    """ชื่อ key กับข้อความที่ล็อกอยู่ อ่านได้โดยไม่ต้องไข"""
    pairs = (line.partition("=") for line in file.read_text(encoding="utf-8").splitlines() if "=" in line)
    return {name: locked for name, _, locked in pairs if not name.startswith(("sops_", "#"))}


def recipients(file: Path) -> list[str]:
    """public key ที่ไขไฟล์นี้ได้จริง ต่างจาก .sops.yaml ที่เป็นแค่รายชื่อที่อยากให้เป็น"""
    return RECIPIENT.findall(file.read_text(encoding="utf-8"))


def set_recipients(file: Path, key_file: Path, public_keys: Iterable[str]) -> None:
    """ให้ไฟล์ไขได้เฉพาะ public_keys ที่ระบุ ข้อความล็อกของแต่ละ key ไม่เปลี่ยน

    ไม่ใช้ .sops.yaml ของ repo เพราะในนั้นมีคนที่ยังไม่ได้ approve ปนอยู่
    ไฟล์ config ชั่วคราวมีแค่ public key
    """
    check_version(file.parent)
    wanted = list(dict.fromkeys(public_keys))
    with tempfile.NamedTemporaryFile("w", suffix=".yaml") as config:
        json.dump({"creation_rules": [{"age": ",".join(wanted)}]}, config)
        config.flush()
        result = _run(
            ["--config", config.name, "updatekeys", "-y", "--input-type", "dotenv", file.name], file.parent, key_file
        )
    if result.returncode != 0:
        _raise_failure(result, file)
    if set(recipients(file)) != set(wanted):
        raise VlabError(f"{file.name} was not locked for the expected people. Nothing was pushed.")
