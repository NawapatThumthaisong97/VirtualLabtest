"""ส่วน Git: สำเนา vlab-keys ในเครื่อง ไม่รู้จัก key และไม่พิมพ์อะไรออกจอ

สำเนานี้เป็นของ vlab ทั้งหมด การ sync จึงทับของในเครื่องด้วยของบน remote ได้เสมอ
ไม่มีคำสั่งไหนใช้ force push
"""

import os
import re
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from vlab.errors import VlabError
from vlab.tools import require

MAIN = "main"
NETWORK_TIMEOUT = 30

# ข้อความที่แปลว่า "ไปไม่ถึง" เท่านั้น นอกนั้นถือว่าไปถึงแล้วแต่ถูกปฏิเสธ
UNREACHABLE = re.compile(
    r"could not resolve|name resolution|timed? ?out|network is (unreachable|down)|no route to host"
    r"|connection (refused|reset)|failed to connect|couldn't connect|could not connect",
    re.IGNORECASE,
)
SOMEONE_PUSHED_FIRST = re.compile(r"\[rejected\]|cannot lock ref|failed to update ref", re.IGNORECASE)


class OfflineError(VlabError):
    """ติดต่อ remote ไม่ได้"""


class PushRejected(Exception):
    """มีคน push ก่อนเรา ให้ดึงใหม่แล้วทำซ้ำ"""


@dataclass(frozen=True)
class Result:
    code: int
    out: str
    err: str


def hide_password(text: str) -> str:
    """https://user:token@host -> https://host"""
    return re.sub(r"(\w+://)[^/@\s]+@", r"\1", text)


def _git(cwd: Path, *args: str, check: bool = True, timeout: int | None = None) -> Result:
    # ตัด GIT_DIR ฯลฯ ที่ติดมาเวลารันจาก Git hook ไม่งั้น git จะไปทำงานกับ repo อื่น
    env = {k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}
    env |= {"LC_ALL": "C", "GIT_TERMINAL_PROMPT": "0"}
    # เขียน output ลงไฟล์แทน pipe: ถ้าหมดเวลาแล้ว ssh ลูกยังค้างอยู่ เราจะไม่ต้องรอมัน
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        try:
            code = subprocess.run(
                [require("git"), *args], cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=out, stderr=err, timeout=timeout
            ).returncode
        except subprocess.TimeoutExpired:
            raise OfflineError("GitHub did not answer in time.", "Check your internet connection.") from None
        out.seek(0)
        err.seek(0)
        result = Result(code, out.read().decode(errors="replace"), err.read().decode(errors="replace"))
    if check and code != 0:
        raise _explain(result)
    return result


def _explain(result: Result) -> VlabError:
    detail = hide_password(result.err.strip() or result.out.strip())
    if UNREACHABLE.search(detail):
        return OfflineError("Can't reach the vlab-keys repo.", "Check your internet connection.")
    return VlabError(f"git failed:\n{detail}", "Check the repo URL and that your GitHub account can write to it.")


class GitRepo:
    def __init__(self, path: Path):
        self.path = path

    @classmethod
    def clone(cls, url: str, path: Path) -> "GitRepo":
        _git(path.parent, "clone", "--quiet", "--no-checkout", "--", url, str(path), timeout=NETWORK_TIMEOUT)
        return cls(path)

    def git(self, *args: str, **options) -> Result:
        return _git(self.path, *args, **options)

    def url(self) -> str:
        return self.git("config", "--get", "remote.origin.url").out.strip()

    def remote_branches(self) -> set[str]:
        lines = self.git("ls-remote", "--heads", "origin", timeout=NETWORK_TIMEOUT).out.splitlines()
        return {line.split("refs/heads/", 1)[1] for line in lines}

    def fetch(self, branch: str = MAIN) -> None:
        spec = f"+refs/heads/{branch}:refs/remotes/origin/{branch}"
        self.git("fetch", "--quiet", "origin", spec, timeout=NETWORK_TIMEOUT)

    def reset(self, branch: str = MAIN) -> None:
        """ทำให้สำเนาเหมือน remote เท่าที่รู้ล่าสุด"""
        self.git("checkout", "--quiet", "--force", "-B", branch, f"origin/{branch}")

    def sync(self) -> None:
        self.fetch()
        self.reset()

    def start_branch(self, branch: str) -> None:
        self.git("checkout", "--quiet", "-B", branch)

    def commit(self, message: str, *files: str) -> None:
        self.git("add", "--", *files)
        self.git("commit", "--quiet", "-m", message)

    def begin_merge_keeping_main(self) -> None:
        """เริ่ม merge main เข้า branch นี้ โดยเอาไฟล์ของ main ทั้งชุด ไม่รวมไฟล์ทีละบรรทัด"""
        self.git("merge", "--quiet", "--no-ff", "--no-commit", "-s", "ours", f"origin/{MAIN}")
        self.git("read-tree", "--reset", "-u", f"origin/{MAIN}")

    def push(self, branch: str = MAIN) -> None:
        result = self.git(
            "push", "--porcelain", "origin", f"HEAD:refs/heads/{branch}", check=False, timeout=NETWORK_TIMEOUT
        )
        if result.code == 0:
            return
        if SOMEONE_PUSHED_FIRST.search(result.out + result.err):
            raise PushRejected
        raise _explain(result)
