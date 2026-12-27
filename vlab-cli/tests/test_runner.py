"""launch แทนที่ process ตัวเอง จึงต้องเทสต์ผ่าน process ลูก"""

import signal
import subprocess
import sys

import pytest

from vlab import runner
from vlab.errors import VlabError

START = """
import sys
from vlab import runner
command = sys.argv[1:]
runner.launch(runner.find(command), command, {"R2_SECRET": "abc 123"})
"""


def start(*command, **options):
    return subprocess.Popen([sys.executable, "-c", START, *command], stdout=subprocess.PIPE, text=True, **options)


def test_app_gets_key_and_its_exit_code_is_returned():
    app = start("sh", "-c", 'printf %s "$R2_SECRET"; exit 7')
    assert app.communicate(timeout=20)[0] == "abc 123"
    assert app.returncode == 7


def test_app_takes_over_the_process_so_ctrl_c_reaches_it():
    code = (
        "import os,signal,sys,time\n"
        "def stop(*_): print('clean stop', flush=True); sys.exit(5)\n"
        "signal.signal(signal.SIGINT, stop)\n"
        "print(os.getpid(), flush=True)\n"
        "time.sleep(20)"
    )
    app = start(sys.executable, "-c", code)
    assert int(app.stdout.readline()) == app.pid
    app.send_signal(signal.SIGINT)
    assert "clean stop" in app.communicate(timeout=20)[0]
    assert app.returncode == 5


def test_app_gets_default_sigpipe():
    app = start("sh", "-c", "kill -PIPE $$; echo survived")
    assert "survived" not in app.communicate(timeout=20)[0]
    assert app.returncode == -signal.SIGPIPE


def test_missing_command():
    with pytest.raises(VlabError) as error:
        runner.find(["no-such-command-here"])
    assert error.value.exit_code == 127
