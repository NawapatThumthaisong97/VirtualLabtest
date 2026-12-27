import os
import subprocess

import pytest

from vlab.archive import Archive
from vlab.errors import VlabError


@pytest.fixture
def pete(team):
    pete = team.start()
    pete.set_key("dev/r2-secret", "abc123")
    return pete


def test_join_shows_full_key_and_keeps_existing_key_pair(team, pete):
    mon = team.person("mon")
    first = mon.vlab("join", team.url, "--name", "mon")
    assert "✓ Created your key pair" in first.out and mon.public_key in first.out
    assert "vlab approve mon" in first.out
    before = (mon.home / "key.txt").read_bytes()
    again = mon.vlab("join", team.url, "--name", "mon")
    assert again.code == 0 and "Using your existing key pair" in again.out
    assert (mon.home / "key.txt").read_bytes() == before
    assert (mon.home / "key.txt").stat().st_mode & 0o777 == 0o600


def test_steps_before_access(team, pete):
    mon = team.join("mon")
    assert "not in members.yaml" in mon.read("R2_SECRET").err
    early = pete.vlab("approve", "mon")
    assert early.code == 1 and "pull request first" in early.err

    team.merge("mon")
    waiting = mon.read("R2_SECRET")
    assert waiting.code == 1 and waiting.out == ""
    assert "nobody has approved you" in waiting.err and mon.public_key in waiting.err
    # คนที่ยังไขไม่ได้ approve ตัวเองไม่ได้
    assert mon.approve("mon").code == 1
    assert "Locked for 1 person" in pete.set_key("dev/other", "x").out

    no = pete.approve("mon", answer="n")
    assert no.code == 1 and mon.public_key in no.out
    assert mon.read("R2_SECRET").code == 1

    yes = pete.approve("mon")
    assert yes.code == 0 and "✓ mon can now open dev.env" in yes.out
    assert mon.read("R2_SECRET").out == "abc123"
    assert "can already open" in pete.vlab("approve", "mon").out
    assert "Locked for 2 people" in mon.set_key("dev/from-mon", "y").out
    assert team.log()[0] == "Set dev/from-mon"


def test_two_waiting_approve_only_one(team, pete):
    mon = team.join("mon")
    team.merge("mon")
    friend = team.join("friend")
    team.merge("friend")
    result = pete.approve("mon")
    assert "Still waiting: friend" in result.out
    assert mon.read("R2_SECRET").out == "abc123"
    denied = friend.read("R2_SECRET")
    assert (denied.code, denied.out) == (1, "")
    assert friend.public_key not in team.file("dev.env")
    # แก้ key หลังจากนั้นก็ต้องไม่หลุดให้ friend
    pete.set_key("dev/r2-secret", "xyz789", replace=True)
    assert friend.read("R2_SECRET").code == 1


def test_join_at_the_same_time_then_join_again_fixes_conflict(team, pete):
    team.join("mon")
    friend = team.join("friend")
    team.merge("mon")
    with pytest.raises(subprocess.CalledProcessError):
        team.merge("friend")
    pete.set_key("dev/later", "new")
    locked = team.file("dev.env")
    assert friend.vlab("join", team.url, "--name", "friend").code == 0
    team.merge("friend")
    assert team.file("dev.env") == locked
    pete.approve("friend")
    assert friend.read("R2_SECRET").out == "abc123"


def test_name_taken(team, pete):
    team.join("mon")
    for name in ("pete", "mon"):
        result = team.person("other").vlab("join", team.url, "--name", name)
        assert result.code == 1 and "already taken" in result.err


def test_key_swapped_while_waiting_for_answer(team, pete):
    team.join("mon")
    team.merge("mon")
    archive = Archive(pete.home)
    archive.sync()
    seen = archive.members()["mon"]
    evil = team.join("evil").public_key

    def swap(work):
        for name in ("members.yaml", ".sops.yaml"):
            (work / name).write_text((work / name).read_text().replace(seen.public_key, evil))

    team.edit(swap)
    with pytest.raises(VlabError, match="just changed"):
        archive.approve(seen)
    assert evil not in team.file("dev.env")


def test_join_empty_repo_points_to_init(team):
    result = team.person("mon").vlab("join", team.url, "--name", "mon")
    assert result.code == 1 and "vlab init" in result.err


@pytest.mark.parametrize("gh_works", [True, False])
def test_github_pull_request(team, pete, monkeypatch, tmp_path, gh_works):
    """ใช้ gh ปลอมที่จด argument และให้ git แปลง URL ของ GitHub มาที่ bare repo"""
    url = "https://github.com/some-org/vlab-keys.git"
    subprocess.run(["git", "config", "--global", f"url.{team.url}.insteadOf", url], check=True)
    fake = tmp_path / "bin" / "gh"
    fake.parent.mkdir()
    answer = "echo https://github.com/some-org/vlab-keys/pull/7" if gh_works else "echo not logged in >&2; exit 4"
    fake.write_text(f'#!/bin/sh\necho "$@" > "{tmp_path}/gh.log"\n{answer}\n')
    fake.chmod(0o755)
    monkeypatch.setenv("PATH", f"{fake.parent}:{os.environ['PATH']}")

    result = team.person("mon").vlab("join", url, "--name", "mon")
    assert result.code == 0, result.err
    assert "pr create --repo some-org/vlab-keys --base main --head join-mon" in (tmp_path / "gh.log").read_text()
    if gh_works:
        assert "✓ Opened a pull request" in result.out and "/pull/7" in result.out
    else:
        assert "compare/main...join-mon" in result.out
