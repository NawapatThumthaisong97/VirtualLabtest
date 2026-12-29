import subprocess

import pytest
from team import VLAB

from vlab.archive import Archive
from vlab.errors import VlabError
from vlab.names import parse_ref


def test_init_creates_files_and_second_init_points_to_join(team):
    pete = team.start()
    assert all(line.startswith("sops_") for line in team.file("dev.env").splitlines())
    assert pete.public_key in team.file("members.yaml")
    assert pete.public_key in team.file(".sops.yaml")
    again = team.person("mon").vlab("init", team.url, "--name", "mon")
    assert again.code == 1
    assert "vlab join" in again.err
    assert len(team.log()) == 1


def test_set_add_replace_and_say_no(team):
    pete = team.start()
    added = pete.set_key("dev/r2-secret", "abc123")
    assert added.code == 0
    assert "abc123" not in added.out
    assert "✓ Locked for 1 person\n✓ Pushed to vlab-keys\n" in added.out
    assert pete.read("R2_SECRET").out == "abc123"

    no = pete.terminal("keys", "set", "dev/r2-secret", answers=[("already exists. Replace it? [y/N]", "")])
    assert no.code == 1
    assert pete.read("R2_SECRET").out == "abc123"

    assert pete.set_key("dev/r2-secret", "xyz789", replace=True).code == 0
    assert pete.read("R2_SECRET").out == "xyz789"
    assert team.log() == ["Set dev/r2-secret", "Set dev/r2-secret", "Set up vlab-keys"]


def test_multi_line_value_from_stdin(team):
    pete = team.start()
    assert pete.vlab("keys", "set", "dev/cert", stdin="line1\nline2\n").code == 0
    assert pete.read("CERT").out == "line1\nline2"


def test_empty_and_dangerous_are_refused(team):
    pete = team.start()
    assert "empty" in pete.vlab("keys", "set", "dev/x", stdin="\n").err
    assert "system variable" in pete.vlab("keys", "set", "dev/ld-preload", stdin="x").err
    assert "no environment named 'prod'" in pete.vlab("keys", "set", "prod/x", stdin="x").err
    assert len(team.log()) == 1


def set_directly(archive, ref, value, replacing=None):
    return archive.set_key(ref, *parse_ref(ref), value, replacing)


def test_two_people_push_at_the_same_time(team, monkeypatch):
    """เพื่อน push แทรกระหว่างที่เราแก้เสร็จกับตอนเรา push ต้องได้ของทั้งสองคน"""
    pete = team.start()
    archive = Archive(pete.home)
    real_push, calls = archive.repo.push, []

    def push_after_teammate():
        calls.append(1)
        if len(calls) == 1:
            other = team.root / "other"
            other.mkdir(mode=0o700)
            (other / "key.txt").write_bytes((pete.home / "key.txt").read_bytes())
            (other / "key.txt").chmod(0o600)
            subprocess.run(["git", "clone", "-q", team.url, str(other / "repo")], check=True)
            set_directly(Archive(other), "dev/from-mon", "mon-value")
        real_push()

    monkeypatch.setattr(archive.repo, "push", push_after_teammate)
    set_directly(archive, "dev/from-pete", "pete-value")
    assert len(calls) == 2
    keys, latest = archive.load("dev")
    assert keys == {"FROM_MON": "mon-value", "FROM_PETE": "pete-value"} and latest
    assert team.log()[:2] == ["Set dev/from-pete", "Set dev/from-mon"]


def test_teammate_changed_same_key_after_we_confirmed(team):
    pete = team.start()
    archive = Archive(pete.home)
    set_directly(archive, "dev/a", "one")
    confirmed = archive.locked_value("dev", "A")
    set_directly(archive, "dev/a", "from teammate", confirmed)
    with pytest.raises(VlabError, match="Someone else just changed"):
        set_directly(archive, "dev/a", "mine", confirmed)
    assert archive.load("dev")[0] == {"A": "from teammate"}


def test_failed_push_leaves_copy_unchanged(team):
    pete = team.start()
    hook = team.bare / "hooks" / "pre-receive"
    hook.parent.mkdir(exist_ok=True)
    hook.write_text("#!/bin/sh\necho no thanks >&2\nexit 1\n")
    hook.chmod(0o755)
    before = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=pete.home / "repo")
    result = pete.vlab("keys", "set", "dev/a", stdin="abc123")
    assert result.code == 1
    assert "✗" in result.err and "abc123" not in result.err + result.out
    after = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=pete.home / "repo")
    changed = subprocess.check_output(["git", "status", "--porcelain"], cwd=pete.home / "repo")
    assert (after, changed) == (before, b"")


def test_run_output_is_clean_and_exit_code_is_the_apps(team):
    pete = team.start()
    pete.set_key("dev/a", "one")
    result = pete.vlab("run", "dev", "--", "sh", "-c", 'echo "$A" -- "$1"; exit 9', "sh", "--flag")
    assert (result.code, result.out) == (9, "one -- --flag\n")
    assert result.err == "VIRTUAL LAB  Key Archive\n✓ Pulled the latest keys\n✓ Loaded 1 key from dev\n"


def test_run_offline_warns_but_refused_access_stops(team):
    pete = team.start()
    pete.set_key("dev/a", "one")
    config = ["git", "config", "remote.origin.url"]
    subprocess.run([*config, "http://127.0.0.1:1/x.git"], cwd=pete.home / "repo", check=True)
    offline = pete.read("A")
    assert (offline.code, offline.out) == (0, "one")
    assert "OFFLINE" in offline.err and "Pulled" not in offline.err
    assert pete.vlab("keys", "set", "dev/b", stdin="x").code == 1

    subprocess.run([*config, str(team.root / "gone.git")], cwd=pete.home / "repo", check=True)
    refused = pete.read("A")
    assert (refused.code, refused.out) == (1, "")


def test_run_refuses_dangerous_name_added_by_hand(team):
    """คนที่มีสิทธิ์ใช้ sops ตรงๆ ใส่ NODE_OPTIONS ได้ แต่ run ต้องไม่เปิดแอป"""
    pete = team.start()

    def change(work):
        env = {**pete.env, "SOPS_AGE_KEY_FILE": str(pete.home / "key.txt")}
        subprocess.run(["sops", "set", "dev.env", '["NODE_OPTIONS"]', '"--require ./x.js"'], cwd=work, env=env, check=True)

    team.edit(change)
    result = pete.vlab("run", "dev", "--", "echo", "started")
    assert (result.code, result.out) == (1, "")
    assert "NODE_OPTIONS" in result.err


def test_lock_commands_stop_when_lists_do_not_match(team):
    pete = team.start()
    team.edit(lambda work: (work / ".sops.yaml").write_text("creation_rules: []\n"))
    result = pete.vlab("keys", "set", "dev/a", stdin="x")
    assert result.code == 1 and "don't match" in result.err


def test_two_runs_at_once(team):
    pete = team.start()
    pete.set_key("dev/a", "one")
    command = ["run", "dev", "--", "sh", "-c", 'printf %s "$A"']
    apps = [subprocess.Popen([*VLAB, *command], env=pete.env, stdout=subprocess.PIPE, text=True) for _ in range(6)]
    assert [app.communicate(timeout=60)[0] for app in apps] == ["one"] * 6


def test_run_usage_and_not_set_up(team):
    nobody = team.person("nobody")
    assert "vlab join" in nobody.read("A").err
    no_command = nobody.vlab("run", "dev")
    assert no_command.code == 2 and "after --" in no_command.err
    assert nobody.vlab("run", "dev", "--", "no-such-app").code == 127


def test_ctrl_c_while_typing_value(team):
    pete = team.start()
    result = pete.terminal("keys", "set", "dev/a", answers=[("Value (hidden):", "abc\x03")])
    assert result.code == 130 and "Traceback" not in result.out
    assert len(team.log()) == 1
