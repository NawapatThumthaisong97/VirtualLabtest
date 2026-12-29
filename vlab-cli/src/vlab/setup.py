"""เริ่มใช้ครั้งแรก: init สำหรับคนแรกของทีม และ join สำหรับคนถัดไป"""

import re
import shutil
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

from vlab import identity, members, sops
from vlab.archive import Archive
from vlab.errors import VlabError
from vlab.gitrepo import MAIN, GitRepo, PushRejected
from vlab.members import Member

FIRST_ENV = members.SHARED
GITHUB = re.compile(r"(?:https://(?:[^/@]+@)?github\.com/|git@github\.com:|ssh://git@github\.com/)([^/]+/[^/]+?)(?:\.git)?/?")


@dataclass(frozen=True)
class Joined:
    public_key: str
    status: str  # "pull-request", "branch", "waiting" หรือ "ready"
    link: str = ""
    branch: str = ""


@contextmanager
def _staging(archive: Archive, url: str) -> Iterator[GitRepo]:
    """ทำทุกอย่างในสำเนาชั่วคราวก่อน ถ้าพลาดกลางทางจะไม่เหลือสำเนาครึ่งๆ กลางๆ"""
    if archive.is_set_up and archive.repo.url() != url:
        raise VlabError(
            "vlab is already set up with a different repo.",
            f"To use another one, set VLAB_HOME to a new folder. Current copy: {archive.repo.path}",
        )
    path = archive.home / "repo.new"
    shutil.rmtree(path, ignore_errors=True)
    try:
        yield GitRepo.clone(url, path)
    finally:
        shutil.rmtree(path, ignore_errors=True)


def _keep(archive: Archive, staged: GitRepo) -> None:
    if not archive.is_set_up:
        staged.sync()
        staged.path.rename(archive.repo.path)


def init(archive: Archive, url: str, name: str) -> None:
    with archive.lock(), _staging(archive, url) as repo:
        already = VlabError("This repo is already set up for vlab.", f"Run: vlab join {url}")
        branches = repo.remote_branches()
        if MAIN in branches:
            repo.sync()
            if any((repo.path / f).exists() for f in (members.MEMBERS_FILE, members.SOPS_FILE, f"{FIRST_ENV}.env")):
                raise already
        elif branches:
            raise VlabError("This repo has no 'main' branch.", "Use an empty repo, or rename its branch to main.")
        else:
            repo.git("symbolic-ref", "HEAD", f"refs/heads/{MAIN}")

        me = Member(name, identity.public_key(archive.key_file), (FIRST_ENV,))
        members.save(repo.path, {name: me})
        sops.create_empty(repo.path / f"{FIRST_ENV}.env")
        repo.commit("Set up vlab-keys", members.MEMBERS_FILE, members.SOPS_FILE, f"{FIRST_ENV}.env")
        try:
            repo.push()
        except PushRejected:
            raise already from None
        _keep(archive, repo)


def join(archive: Archive, url: str, name: str) -> Joined:
    with archive.lock(), _staging(archive, url) as repo:
        if MAIN not in repo.remote_branches():
            raise VlabError("This repo is empty.", f"The first person on the team runs: vlab init {url}")
        repo.sync()
        key = identity.public_key(archive.key_file)
        me = Member(name, key, (FIRST_ENV,))

        current = members.load(repo.path)
        known = next((m for m in current.values() if m.public_key == key), None)
        if known:
            _keep(archive, repo)
            can_open = key in sops.recipients(archive.file(FIRST_ENV))
            return Joined(key, "ready" if can_open else "waiting", branch=known.name)
        taken = VlabError(f"The name '{name}' is already taken.", f"Pick another: vlab join {url} --name {name}-laptop")
        if name in current:
            raise taken
        members.check_in_sync(repo.path, current)

        branch = f"join-{name}"
        _prepare_branch(repo, branch, me, current, taken)
        link = _open_pull_request(repo, url, branch, name)
        _keep(archive, repo)
        if link:
            return Joined(key, "pull-request", link, branch)
        github = GITHUB.fullmatch(url)
        manual = f"https://github.com/{github[1]}/compare/{MAIN}...{branch}?expand=1" if github else ""
        return Joined(key, "branch", manual, branch)




def _prepare_branch(repo: GitRepo, branch: str, me: Member, current: dict[str, Member], taken: VlabError) -> None:
    """push branch ที่มี main ล่าสุด + ชื่อเรา

    ถ้าเคย push ไว้แล้ว (เช่น PR ชนกับของเพื่อนที่ join พร้อมกัน) จะต่อจาก branch เดิม ไม่ force push
    """
    if branch in repo.remote_branches():
        repo.fetch(branch)
        repo.reset(branch)
        if members.load(repo.path).get(me.name) != me:
            raise taken
        if repo.git("merge-base", "--is-ancestor", f"origin/{MAIN}", "HEAD", check=False).code == 0:
            return
        repo.begin_merge_keeping_main()
    else:
        repo.start_branch(branch)
    members.save(repo.path, {**current, me.name: me})
    repo.commit(f"Add {me.name}", members.MEMBERS_FILE, members.SOPS_FILE)
    try:
        repo.push(branch)
    except PushRejected:
        raise taken from None


def _open_pull_request(repo: GitRepo, url: str, branch: str, name: str) -> str:
    """คืนลิงก์ PR หรือ "" ถ้าเปิดให้ไม่ได้ ซึ่งไม่ถือว่าพลาด เพราะ branch ขึ้นไปแล้ว"""
    github = GITHUB.fullmatch(url)
    gh = shutil.which("gh")
    if not github or not gh:
        return ""
    body = (
        f"{name} asks to open `{FIRST_ENV}`.\n\n"
        f"Merging does not give access yet. After merging, run `vlab approve {name}` "
        f"and compare the public key with the one {name} sent you on Discord or in person."
    )
    target = ["--repo", github[1]]
    result = subprocess.run(
        [gh, "pr", "create", *target, "--base", MAIN, "--head", branch, "--title", f"Add {name}", "--body", body],
        cwd=repo.path, stdin=subprocess.DEVNULL, capture_output=True, text=True,
    )  # fmt: skip
    # ถ้า PR เปิดอยู่แล้ว gh จะ error แต่บอกลิงก์เดิมมาด้วย
    link = re.search(r"https://github\.com/\S+/pull/\d+", result.stdout + result.stderr)
    return link[0] if link else ""
