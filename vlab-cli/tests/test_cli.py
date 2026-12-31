import subprocess
import sys
import sysconfig
from pathlib import Path

import pytest

from vlab.cli import main


def test_version_prints_exact_text(capsys):
    assert main(["version"]) == 0
    assert capsys.readouterr().out == "VIRTUAL LAB CLI version 1.0.1\n"


def test_no_command_shows_help(capsys):
    assert main([]) == 0
    assert "version" in capsys.readouterr().out


def test_unknown_command_fails_on_stderr(capsys):
    with pytest.raises(SystemExit) as exit_info:
        main(["nope"])
    assert exit_info.value.code == 2
    captured = capsys.readouterr()
    assert captured.out == ""
    assert "nope" in captured.err


@pytest.mark.parametrize(
    "command",
    [
        [str(Path(sysconfig.get_path("scripts")) / "vlab")],
        [sys.executable, "-m", "vlab"],
    ],
    ids=["installed-command", "python-m"],
)
def test_real_process(command):
    """รันเป็น process จริง เพื่อจับกรณีที่ pyproject ผูกคำสั่ง vlab ผิด"""
    result = subprocess.run([*command, "version"], capture_output=True, text=True)
    assert result.returncode == 0
    assert result.stdout == "VIRTUAL LAB CLI version 1.0.1\n"
    assert result.stderr == ""
