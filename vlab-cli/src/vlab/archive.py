"""Key Archive: รวมส่วน Git กับ SOPS เป็นงานหนึ่งอย่าง เรียกจากโค้ดอื่นได้ ไม่ผูกกับหน้าจอ"""

import fcntl
import os
import re
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import replace
from pathlib import Path

from vlab import identity, members, sops
from vlab.errors import NoAccessError, VlabError
from vlab.gitrepo import GitRepo, OfflineError, PushRejected
from vlab.members import Member
from vlab.names import check_loaded

PUSH_ATTEMPTS = 5
SHARED = members.SHARED


def default_home() -> Path:
    return Path(os.environ.get("VLAB_HOME") or Path.home() / ".vlab").expanduser().absolute()


def repo_name(url: str) -> str:
    return re.split(r"[/:]", url.rstrip("/"))[-1].removesuffix(".git")


class Archive:
    def __init__(self, home: Path | None = None):
        self.home = home or default_home()
        self.key_file = self.home / "key.txt"
        self.repo = GitRepo(self.home / "repo")

    @property
    def is_set_up(self) -> bool:
        return self.repo.path.exists()

    def require_set_up(self) -> None:
        if not self.is_set_up:
            raise VlabError("vlab is not set up on this computer.", "Run: vlab join <git-url>")

    @contextmanager
    def lock(self) -> Iterator[None]:
        """ให้คำสั่ง vlab ในเครื่องเดียวกันแตะสำเนาทีละตัว เช่นเปิด backend กับ frontend พร้อมกัน"""
        self.home.mkdir(mode=0o700, parents=True, exist_ok=True)
        with open(self.home / "lock", "w") as file:
            fcntl.flock(file, fcntl.LOCK_EX)
            yield

    # --- อ่าน ---

    def file(self, env: str) -> Path:
        path = self.repo.path / f"{env}.env"
        if not path.exists():
            known = ", ".join(sorted(p.name[:-4] for p in self.repo.path.glob("*.env") if p.name != ".env"))
            raise VlabError(f"There is no environment named '{env}'.", f"Available: {known or 'none'}")
        return path

    def members(self) -> dict[str, Member]:
        return members.load(self.repo.path)

    def waiting(self, env: str) -> list[Member]:
        """คนที่อยู่ในรายชื่อแล้ว แต่ไฟล์จริงยังไม่ได้ล็อกให้"""
        can_open = sops.recipients(self.file(env))
        return [m for m in self.members().values() if env in m.envs and m.public_key not in can_open]

    def sync(self) -> None:
        self.require_set_up()
        with self.lock():
            self.repo.sync()

    def load(self, env: str) -> tuple[dict[str, str], bool]:
        """คืน (key ทั้งหมด, เป็นค่าล่าสุดไหม) ถ้าต่อเน็ตไม่ได้ใช้สำเนาล่าสุดที่มี"""
        self.require_set_up()
        with self.lock():
            try:
                self.repo.fetch()
                latest = True
            except OfflineError:
                latest = False
            self.repo.reset()
            return self._read(env), latest

    def _read(self, env: str) -> dict[str, str]:
        try:
            keys = sops.read(self.file(env), self.key_file)
        except NoAccessError as error:
            raise self._explain_no_access(env) from error
        check_loaded(keys)
        return keys

    def me(self) -> Member | None:
        mine = identity.public_key(self.key_file)
        return next((m for m in self.members().values() if m.public_key == mine), None)

    def load_mine(self) -> tuple[str, dict[str, str]]:
        """คืน (ชื่อเรา, key กลาง + key ของเรา) ต้องเป็นค่าล่าสุดเท่านั้น เพราะจะเอาไปใส่เครื่อง"""
        keys, latest = self.load(SHARED)
        if not latest:
            raise OfflineError("Can't reach the vlab-keys repo, so the keys here may be old. Nothing was sent.", "Check your internet connection.")
        me = self.me()
        if me is None:
            raise self._explain_no_access(SHARED)
        if SHARED == me.name or not (self.repo.path / f"{me.name}.env").exists():
            return me.name, keys
        own = self._read(me.name)
        # ไม่ให้ไฟล์ไหนชนะเงียบๆ: เปลี่ยนตัวกลางแล้วเครื่องจะค้างตัวเก่าโดยไม่มีใครรู้
        if both := sorted(keys.keys() & own.keys()):
            raise VlabError(
                f"{', '.join(both)} is in both {SHARED}.env and {me.name}.env. Nothing was sent.",
                f"Keep it in one file: {SHARED} if the team shares it, {me.name} if only your machines use it.",
            )
        return me.name, keys | own

    def _explain_no_access(self, env: str) -> NoAccessError:
        me = self.me()
        if me is None:
            return NoAccessError(
                f"You can't open {env} yet: you are not in members.yaml.",
                "Ask a teammate to merge your pull request and approve you. If you have no pull request, run vlab join.",
            )
        return NoAccessError(
            f"You can't open {env} yet: nobody has approved you.",
            f"Send your public key to a teammate and ask them to run: vlab approve {me.name}\n  {me.public_key}",
        )

    # --- เขียน ---

    def _change(self, change: Callable[[], tuple[str, list[str]]]) -> None:
        """ดึงล่าสุด -> แก้ -> commit -> push ถ้ามีคน push ก่อนให้เริ่มใหม่จากของเขา

        change คืน (commit message, ไฟล์ที่แก้) และอาจถูกเรียกหลายรอบ
        ไม่ว่าพลาดตรงไหน สำเนาในเครื่องกลับไปเหมือน remote
        """
        self.require_set_up()
        with self.lock():
            for _ in range(PUSH_ATTEMPTS):
                self.repo.sync()
                members.check_in_sync(self.repo.path, self.members())
                try:
                    message, files = change()
                    self.repo.commit(message, *files)
                    self.repo.push()
                    self.repo.reset()
                    return
                except PushRejected:
                    self.repo.reset()
                except BaseException:
                    self.repo.reset()
                    raise
        raise VlabError("Teammates keep pushing at the same time. Nothing was changed.", "Try again in a moment.")

    def is_new_own_file(self, env: str) -> bool:
        """ไฟล์ส่วนตัวของเราที่ยังไม่เคยสร้าง"""
        me = self.me()
        return me is not None and env == me.name != SHARED and not (self.repo.path / f"{env}.env").exists()

    def _create_own_file(self) -> list[str]:
        everyone = self.members()
        me = self.me()
        if others := [m.name for m in everyone.values() if m != me and me.name in m.envs]:
            raise VlabError(f"{', '.join(others)} is listed for {me.name}.env, which must be yours only.", "Remove it from members.yaml first.")
        members.save(self.repo.path, {**everyone, me.name: replace(me, envs=tuple(dict.fromkeys((*me.envs, me.name))))})
        sops.create_empty(self.repo.path / f"{me.name}.env")
        return [members.MEMBERS_FILE, members.SOPS_FILE]

    def locked_value(self, env: str, env_name: str) -> str | None:
        """ข้อความที่ล็อกอยู่ตอนนี้ ใช้เช็กว่ามี key นี้แล้วหรือยัง โดยไม่ต้องไข"""
        if self.is_new_own_file(env):
            return None
        return sops.locked_values(self.file(env)).get(env_name)

    def set_key(self, ref: str, env: str, env_name: str, value: str, replacing: str | None) -> int:
        """replacing คือข้อความล็อกที่ผู้ใช้ยืนยันว่าจะทับ (None = ตั้งใจเพิ่มใหม่) คืนจำนวนคนที่ไขได้"""
        if not value:
            raise VlabError("The value is empty. Nothing was changed.")
        if "\0" in value or _has_lone_surrogate(value):
            raise VlabError("The value contains characters that can't be stored. Nothing was changed.")

        def change() -> tuple[str, list[str]]:
            created = self._create_own_file() if self.is_new_own_file(env) else []
            file = self.file(env)
            if self.locked_value(env, env_name) != replacing:
                raise VlabError(f"Someone else just changed {ref}. Your value was not saved.", "Check with them, then try again.")
            try:
                sops.set_value(file, self.key_file, env_name, value)
            except NoAccessError as error:
                raise self._explain_no_access(env) from error
            return f"Set {ref}", [file.name, *created]

        self._change(change)
        return len(sops.recipients(self.file(env)))

    def save_machines(self, name: str, text: str, replacing: str | None, message: str) -> None:
        """บันทึก machines/<คน>.yaml replacing คือฉบับที่ผู้ใช้เห็นตอนยืนยัน (None = ยังไม่มีไฟล์)"""

        def change() -> tuple[str, list[str]]:
            path = self.repo.path / name
            if (path.read_text(encoding="utf-8") if path.exists() else None) != replacing:
                raise VlabError(f"Someone else just changed {name}. Nothing was saved.", "Run it again.")
            path.parent.mkdir(exist_ok=True)
            path.write_text(text, encoding="utf-8")
            return message, [name]

        self._change(change)

    def approve(self, member: Member) -> None:
        """ให้สิทธิ์เฉพาะคนนี้ member คือข้อมูลที่ผู้ใช้เห็นและยืนยันแล้ว"""

        if private := [env for env in member.envs if env != SHARED and env != member.name and env in self.members()]:
            raise VlabError(f"{member.name} asks to open {private[0]}.env, which belongs to {private[0]}. Nobody was approved.", "Fix members.yaml first.")

        def change() -> tuple[str, list[str]]:
            # ระหว่างรอคนตอบ y อาจมีคนสลับ key ใน members.yaml
            if self.members().get(member.name) != member:
                raise VlabError(f"{member.name}'s entry just changed. Nobody was approved.", "Run vlab approve again.")
            changed = []
            for env in member.envs:
                file = self.file(env)
                now = sops.recipients(file)
                if member.public_key in now:
                    continue
                try:
                    sops.set_recipients(file, self.key_file, [*now, member.public_key])
                except NoAccessError as error:
                    raise self._explain_no_access(env) from error
                changed.append(file.name)
            if not changed:
                raise VlabError(f"{member.name} was already approved by someone else.")
            return f"Approve {member.name} for {', '.join(member.envs)}", changed

        self._change(change)


def _has_lone_surrogate(value: str) -> bool:
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        return True
    return False
