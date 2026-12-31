import os
import shutil

import pytest

from vlab import identity, sops
from vlab.errors import NoAccessError, VlabError


@pytest.fixture
def people(tmp_path):
    keys = {}
    for name in ("pete", "mon", "friend"):
        path = tmp_path / name / "key.txt"
        assert identity.create(path)
        keys[name] = path
    return keys


@pytest.fixture
def dev(tmp_path, people):
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / ".sops.yaml").write_text(
        f"creation_rules:\n  - path_regex: ^dev\\.env$\n    age: {identity.public_key(people['pete'])}\n"
    )
    sops.create_empty(repo / "dev.env")
    return repo / "dev.env"


def test_key_is_short_private_and_never_overwritten(people):
    path = people["pete"]
    before = path.read_bytes()
    assert path.stat().st_mode & 0o777 == 0o600
    assert path.parent.stat().st_mode & 0o777 == 0o700
    assert len(identity.public_key(path)) == 62
    assert identity.create(path) is False
    assert path.read_bytes() == before


def test_refuses_private_key_others_can_read(people):
    people["pete"].chmod(0o644)
    with pytest.raises(VlabError, match="Other users can read"):
        identity.public_key(people["pete"])


def test_new_file_is_locked_and_empty(dev, people):
    assert sops.read(dev, people["pete"]) == {}
    assert sops.locked_values(dev) == {}


@pytest.mark.parametrize(
    "value",
    ["abc123", "a=b#c 'q' \"d\" $HOME `x`", "line1\nline2\n", "back\\nslash", "  ไทย\r\n", "123", "true", "{\"a\": 1}"],
)
def test_value_round_trip(dev, people, value):
    sops.set_value(dev, people["pete"], "R2_SECRET", value)
    assert sops.read(dev, people["pete"]) == {"R2_SECRET": value}
    assert value not in dev.read_text() or value in ("123", "true")


def test_change_keeps_other_locked_values(dev, people):
    sops.set_value(dev, people["pete"], "ONE", "first")
    sops.set_value(dev, people["pete"], "TWO", "second")
    before = sops.locked_values(dev)
    sops.set_value(dev, people["pete"], "TWO", "changed")
    after = sops.locked_values(dev)
    assert after["ONE"] == before["ONE"]
    assert after["TWO"] != before["TWO"]


def test_stranger_cannot_read_or_write(dev, people):
    sops.set_value(dev, people["pete"], "ONE", "first")
    before = dev.read_bytes()
    with pytest.raises(NoAccessError):
        sops.read(dev, people["mon"])
    with pytest.raises(NoAccessError):
        sops.set_value(dev, people["mon"], "ONE", "evil")
    assert dev.read_bytes() == before


def test_set_recipients_ignores_repo_config_and_keeps_values(dev, people):
    pete, mon, friend = (identity.public_key(people[n]) for n in ("pete", "mon", "friend"))
    sops.set_value(dev, people["pete"], "ONE", "first")
    before = sops.locked_values(dev)
    # friend อยู่ใน .sops.yaml แล้วแต่ยังไม่มีใคร approve
    (dev.parent / ".sops.yaml").write_text(
        f"creation_rules:\n  - path_regex: ^dev\\.env$\n    age: {pete},{mon},{friend}\n"
    )
    sops.set_recipients(dev, people["pete"], [pete, mon])
    assert set(sops.recipients(dev)) == {pete, mon}
    assert sops.locked_values(dev) == before
    assert sops.read(dev, people["mon"]) == {"ONE": "first"}
    with pytest.raises(NoAccessError):
        sops.read(dev, people["friend"])


def test_damaged_file_error_does_not_show_content(dev, people):
    sops.set_value(dev, people["pete"], "ONE", "first")
    locked = sops.locked_values(dev)["ONE"]
    dev.write_text(dev.read_text().replace(locked, "plainsecret"))
    with pytest.raises(VlabError) as error:
        sops.read(dev, people["pete"])
    assert "plainsecret" not in error.value.message + error.value.hint


def test_value_never_in_process_arguments(dev, people, tmp_path, monkeypatch):
    """แทน sops ด้วยตัวที่จด argument ไว้ก่อนเรียกตัวจริง"""
    log = tmp_path / "args.log"
    shim = tmp_path / "bin" / "sops"
    shim.parent.mkdir()
    shim.write_text(f'#!/bin/sh\nprintf "%s\\n" "$@" >> "{log}"\nexec "{shutil.which("sops")}" "$@"\n')
    shim.chmod(0o755)
    monkeypatch.setenv("PATH", f"{shim.parent}{os.pathsep}{os.environ['PATH']}")
    sops.set_value(dev, people["pete"], "R2_SECRET", "abc123")
    assert "R2_SECRET" in log.read_text()
    assert "abc123" not in log.read_text()


def test_missing_tool_says_how_to_install(dev, people, monkeypatch, tmp_path):
    monkeypatch.setenv("PATH", str(tmp_path))
    with pytest.raises(VlabError) as error:
        sops.read(dev, people["pete"])
    assert "sops is not installed" in error.value.message
    assert "Install it" in error.value.hint


@pytest.mark.parametrize(
    ("program", "message"),
    [
        (b"\x7fELF broken", "does not run"),  # โหลดมาไม่ครบ
        (b"#!/bin/sh\nkill -SEGV $$\n", "does not run"),
        (b"#!/bin/sh\nexit 0\n", "does not run"),
        (b"#!/bin/sh\necho sops 3.10.2\n", "3.11 or newer"),
    ],
)
def test_broken_sops_is_not_reported_as_old(tmp_path, monkeypatch, program, message):
    tool = tmp_path / "bin" / "sops"
    tool.parent.mkdir()
    tool.write_bytes(program)
    tool.chmod(0o755)
    monkeypatch.setenv("PATH", f"{tool.parent}{os.pathsep}{os.environ['PATH']}")
    with pytest.raises(VlabError, match=message):
        sops.check_version(tmp_path)
