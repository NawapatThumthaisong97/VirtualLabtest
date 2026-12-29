"""รายชื่อคน: members.yaml เป็นต้นทาง ส่วน .sops.yaml สร้างจากมันเสมอ"""

from dataclasses import dataclass
from pathlib import Path

import yaml

from vlab.errors import VlabError
from vlab.identity import is_public_key
from vlab.names import NAME

MEMBERS_FILE = "members.yaml"
SOPS_FILE = ".sops.yaml"
SHARED = "dev"  # ไฟล์กลางที่ทุกคนเปิดได้ ส่วน <ชื่อคน>.env เปิดได้เฉพาะเจ้าของ


@dataclass(frozen=True)
class Member:
    name: str
    public_key: str
    envs: tuple[str, ...]


def _bad(reason: str) -> VlabError:
    return VlabError(f"{MEMBERS_FILE} is not valid: {reason}.", "Fix it in vlab-keys on GitHub, then try again.")


def load(repo: Path) -> dict[str, Member]:
    """อ่านและตรวจ เพราะไฟล์นี้คนแก้ผ่าน PR ได้"""
    path = repo / MEMBERS_FILE
    if not path.exists():
        raise VlabError(f"This repo has no {MEMBERS_FILE}.", "The first person on the team runs: vlab init <git-url>")
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (yaml.YAMLError, UnicodeDecodeError):
        raise _bad("it can't be read as YAML") from None
    if not isinstance(data, dict) or not isinstance(data.get("members"), dict):
        raise _bad("it needs a 'members' list")

    members: dict[str, Member] = {}
    owners: dict[str, str] = {}
    for name, info in data["members"].items():
        if not isinstance(name, str) or not NAME.fullmatch(name):
            raise _bad(f"{name!r} is not a valid name")
        if not isinstance(info, dict) or not is_public_key(info.get("public_key")):
            raise _bad(f"{name} has no valid public_key")
        envs = info.get("envs")
        if not isinstance(envs, list) or not all(isinstance(e, str) and NAME.fullmatch(e) for e in envs):
            raise _bad(f"{name} has no valid envs")
        key = info["public_key"]
        # key เดียวสองชื่อ = approve คนหนึ่งแล้วอีกชื่อได้สิทธิ์ไปด้วยโดยไม่มีใครเห็น
        if key in owners:
            raise _bad(f"{owners[key]} and {name} have the same public_key")
        owners[key] = name
        members[name] = Member(name, key, tuple(envs))
    return members


def _sops_config(members: dict[str, Member]) -> dict:
    envs = sorted({env for member in members.values() for env in member.envs})
    return {
        "creation_rules": [
            {
                "path_regex": f"^{env}\\.env$",
                "age": ",".join(m.public_key for m in members.values() if env in m.envs),
            }
            for env in envs
        ]
    }


def save(repo: Path, members: dict[str, Member]) -> None:
    data = {"members": {m.name: {"public_key": m.public_key, "envs": list(m.envs)} for m in members.values()}}
    (repo / MEMBERS_FILE).write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
    (repo / SOPS_FILE).write_text(
        f"# Generated from {MEMBERS_FILE} by vlab. Do not edit.\n"
        + yaml.safe_dump(_sops_config(members), sort_keys=False, width=100_000),
        encoding="utf-8",
    )


def check_in_sync(repo: Path, members: dict[str, Member]) -> None:
    """คำสั่งที่ล็อกไฟล์เรียกก่อนเสมอ"""
    try:
        current = yaml.safe_load((repo / SOPS_FILE).read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError, UnicodeDecodeError):
        current = None
    if current != _sops_config(members):
        raise VlabError(
            f"{MEMBERS_FILE} and {SOPS_FILE} don't match, so nothing was locked.",
            "Someone edited one of them by hand. Check their recent changes on GitHub and undo that edit.",
        )
