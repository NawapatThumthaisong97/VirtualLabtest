"""จำลองทีม: คนละ VLAB_HOME กับ bare repo แทน GitHub รันคำสั่ง vlab เป็น process จริง"""

import os
import pty
import select
import signal
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

VLAB = [sys.executable, "-m", "vlab"]


def git(cwd: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


@dataclass
class Done:
    code: int
    out: str
    err: str = ""


@dataclass
class Person:
    name: str
    home: Path

    @property
    def env(self) -> dict[str, str]:
        return {**os.environ, "VLAB_HOME": str(self.home)}

    def vlab(self, *args: str, stdin: str = "") -> Done:
        result = subprocess.run([*VLAB, *args], env=self.env, input=stdin, capture_output=True, text=True, timeout=60)
        return Done(result.returncode, result.stdout, result.stderr)

    def terminal(self, *args: str, answers: list[tuple[str, str]]) -> Done:
        """รันในเทอร์มินัลจำลอง รอจนเห็นคำถามแล้วค่อยพิมพ์ตอบ"""
        pid, fd = pty.fork()
        if pid == 0:
            os.execve(VLAB[0], [*VLAB, *args], self.env)
        screen, waiting, searched = b"", list(answers), 0
        deadline = time.monotonic() + 60
        while True:
            if time.monotonic() > deadline:
                os.kill(pid, signal.SIGKILL)
                os.waitpid(pid, 0)
                raise AssertionError(f"timed out, screen: {screen.decode()}")
            if not select.select([fd], [], [], 1)[0]:
                continue
            try:
                data = os.read(fd, 4096)
            except OSError:  # Linux แจ้งแบบนี้เมื่อ process ปิดเทอร์มินัล
                data = b""
            if not data:
                break
            screen += data
            if waiting and (at := screen.find(waiting[0][0].encode(), searched)) >= 0:
                searched = at + len(waiting[0][0].encode())
                os.write(fd, waiting.pop(0)[1].encode() + b"\n")
        os.close(fd)
        code = os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
        assert not waiting, f"never asked {waiting}, screen: {screen.decode()}"
        return Done(code, screen.decode().replace("\r\n", "\n"))

    def set_key(self, ref: str, value: str, replace: bool = False) -> Done:
        answers = [("[y/N]", "y")] if replace else []
        return self.terminal("keys", "set", ref, answers=[*answers, ("Value (hidden):", value)])

    def approve(self, name: str, answer: str = "y") -> Done:
        return self.terminal("approve", name, answers=[("[y/N]", answer)])

    def read(self, variable: str, env: str = "dev") -> Done:
        return self.vlab("run", env, "--", "sh", "-c", f'printf %s "${variable}"')

    @property
    def public_key(self) -> str:
        return subprocess.run(
            ["age-keygen", "-y", str(self.home / "key.txt")], check=True, capture_output=True, text=True
        ).stdout.strip()


class Team:
    def __init__(self, root: Path):
        self.root = root
        self.bare = root / "vlab-keys.git"
        self.url = str(self.bare)
        git(root, "init", "--quiet", "--bare", "--initial-branch=main", str(self.bare))

    def person(self, name: str) -> Person:
        return Person(name, self.root / f"home-{name}")

    def start(self) -> Person:
        pete = self.person("pete")
        assert pete.vlab("init", self.url, "--name", "pete").code == 0
        return pete

    def join(self, name: str) -> Person:
        person = self.person(name)
        result = person.vlab("join", self.url, "--name", name)
        assert result.code == 0, result.err
        return person

    def edit(self, change) -> None:
        """แก้ repo แบบคนที่ไม่ใช้ vlab: change(โฟลเดอร์) แล้ว commit + push"""
        work = self.root / f"work-{time.monotonic_ns()}"
        git(self.root, "clone", "--quiet", self.url, str(work))
        change(work)
        git(work, "add", "-A")
        if git(work, "status", "--porcelain"):
            git(work, "commit", "--quiet", "-m", "edit by hand")
        git(work, "push", "--quiet", "origin", "HEAD:main")

    def merge(self, name: str) -> None:
        """แทนการกด Merge pull request ถ้าไฟล์ชนกันจะ error เหมือน GitHub"""
        self.edit(lambda work: git(work, "merge", "--quiet", "--no-ff", "-m", f"Merge {name}", f"origin/join-{name}"))

    def file(self, name: str, branch: str = "main") -> str:
        return git(self.bare, "show", f"{branch}:{name}")

    def log(self) -> list[str]:
        return git(self.bare, "log", "--first-parent", "--format=%s", "main").splitlines()
