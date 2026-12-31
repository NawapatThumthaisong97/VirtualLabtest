"""สถานการณ์ในหัวข้อ "เสร็จเมื่อ" ของ docs/vlab-key-archive.md"""

import base64
import subprocess
from pathlib import Path


def everything(*folders: Path) -> bytes:
    """ทุกไฟล์ในโฟลเดอร์ + ทุก object ใน Git (ที่ถูกบีบอัดไว้ ค้นตรงๆ ไม่เจอ)"""
    parts = []
    for folder in folders:
        parts += [p.read_bytes() for p in folder.rglob("*") if p.is_file()]
        repos = [p.parent for p in folder.rglob("HEAD") if (p.parent / "objects").is_dir()]
        for repo in repos:
            command = ["git", f"--git-dir={repo}", "cat-file", "--batch", "--batch-all-objects"]
            parts.append(subprocess.run(command, check=True, capture_output=True).stdout)
    return b"\n".join(parts)


def test_team_scenario(team):
    pete = team.start()
    pete.set_key("dev/r2-secret", "abc123")

    mon = team.join("mon")
    assert mon.read("R2_SECRET").code == 1
    team.merge("mon")
    friend = team.join("friend")
    team.merge("friend")
    assert mon.public_key in pete.approve("mon").out
    assert mon.read("R2_SECRET").out == "abc123"

    pete.set_key("dev/r2-secret", "xyz789", replace=True)
    assert mon.read("R2_SECRET").out == "xyz789"

    stranger = team.person("stranger")
    stranger.vlab("join", team.url, "--name", "stranger")
    for person in (friend, stranger):
        denied = person.read("R2_SECRET")
        assert (denied.code, denied.out) == (1, "")

    homes = [p.home for p in (pete, mon, friend, stranger)]
    found = everything(team.bare, *homes)
    # ตัวค้นหาต้องเจอของที่ควรเจอ ไม่งั้นการ "ไม่เจอ" ไม่มีความหมาย
    assert b"R2_SECRET=ENC[" in everything(team.bare)
    assert all(b"R2_SECRET=ENC[" in everything(home) for home in homes)
    for value in (b"abc123", b"xyz789"):
        assert value not in found
        assert base64.b64encode(value) not in found

    # private key อยู่ในไฟล์ของเจ้าของที่เดียว
    for person in (pete, mon):
        secret = (person.home / "key.txt").read_text().split("AGE-SECRET-KEY-1")[1].strip().encode()
        others = [home for home in homes if home != person.home]
        assert secret not in everything(team.bare, person.home / "repo", *others)
