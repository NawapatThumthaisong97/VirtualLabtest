"""vlab push กับเครื่องปลอม: ssh รัน remote_agent จริงในเครื่องนี้ แต่ docker / kubectl เป็นตัวปลอม"""

import json
import os
from pathlib import Path

import pytest

from vlab import ui, verify
from vlab.cli import main

OLD = {"AWS_ACCESS_KEY_ID": "AKIAFAKEFAKEFAKEOLD1", "AWS_SECRET_ACCESS_KEY": "old-aws-secret",
       "R2_ACCESS_KEY_ID": "00000000000000000000000000000old", "R2_SECRET_ACCESS_KEY": "old-r2-secret"}  # fmt: skip
NEW = {"AWS_ACCESS_KEY_ID": "AKIAFAKEFAKEFAKENEW2", "AWS_SECRET_ACCESS_KEY": "new-aws-secret",
       "R2_ACCESS_KEY_ID": "00000000000000000000000000000new", "R2_SECRET_ACCESS_KEY": "new-r2-secret"}  # fmt: skip
MACHINES = """\
r2_bucket: https://00000000000000000000000000000000.r2.cloudflarestorage.com/fake
machines:
  webserver:
    ssh: web@webserver
    type: compose
    folder: /opt/web-service
    files: [docker-compose.prod.yml, docker-compose.vlab.yml]
    service: backend
    keys: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY]
  master:
    ssh: user@master
    type: k8s-secret
    secrets:
      - name: skypilot/aws-credentials
        restart: deploy/skypilot
        keys: {AWS_ACCESS_KEY_ID: aws_access_key_id, AWS_SECRET_ACCESS_KEY: aws_secret_access_key}
"""


class World:
    def __init__(self, team, root: Path, monkeypatch, capsys):
        self.team, self.root, self.capsys = team, root, capsys
        self.pete = team.start()
        self.answers, self.asked, self.sent = [], [], []
        for name, value in NEW.items():
            assert self.pete.vlab("keys", "set", f"dev/{name.lower().replace('_', '-')}", stdin=value).code == 0
        self.list_machines(MACHINES)
        bin_dir = root / "bin"
        bin_dir.mkdir()
        for tool in ("ssh", "docker", "kubectl"):
            (bin_dir / tool).write_text(Path(__file__).with_name("fake_machine.py").read_text())
            (bin_dir / tool).chmod(0o755)
        self.folder = root / "opt"
        self.save(off=[], unknown=[], breaks_app=[], compose_error=False,
                  web={"env": {**OLD, "PATH": "/bin"}, "passes": list(NEW), "restarts": 0},
                  secret={"data": {"aws_access_key_id": OLD["AWS_ACCESS_KEY_ID"], "aws_secret_access_key": OLD["AWS_SECRET_ACCESS_KEY"], "other": "keep"},
                          "restarts": 0})  # fmt: skip
        monkeypatch.setenv("FAKE", str(root))
        monkeypatch.setenv("PATH", f"{bin_dir}:{os.environ['PATH']}")
        monkeypatch.setenv("VLAB_HOME", str(self.pete.home))
        monkeypatch.setattr(verify, "send", self.owner)
        monkeypatch.setattr(ui, "confirm", self.confirm)
        self.reply = (200, "")

    def list_machines(self, text):
        def change(work):
            (work / "machines").mkdir(exist_ok=True)
            # โฟลเดอร์จริงบนเครื่องปลอม เพราะ remote_agent ใช้เป็น cwd
            (self.root / "opt").mkdir(exist_ok=True)
            (work / "machines/pete.yaml").write_text(text.replace("/opt/web-service", str(self.root / "opt")))

        self.team.edit(change)

    def owner(self, url, headers):
        self.sent.append(url)
        return self.reply

    def confirm(self, question):
        self.asked.append(question)
        return self.answers.pop(0) if self.answers else True

    def save(self, **changes):
        path = self.root / "state.json"
        now = json.loads(path.read_text()) if path.exists() else {}
        path.write_text(json.dumps({**now, **changes}))

    @property
    def state(self):
        return json.loads((self.root / "state.json").read_text())

    def vlab(self, *args):
        code = main(list(args))
        out, err = self.capsys.readouterr()
        # ข้อห้ามหลัก: ค่าลับไม่โผล่บนจอหรือใน argument ไม่ว่าผลจะเป็นยังไง
        log = self.root / "argv.log"
        everywhere = out + err + (log.read_text() if log.exists() else "")
        for keys in (OLD, NEW):
            assert not [name for name, value in keys.items() if value in everywhere]
        return code, out + err

    def untouched(self):
        return self.state["web"]["restarts"] == 0 and self.state["secret"]["restarts"] == 0


@pytest.fixture
def world(team, tmp_path, monkeypatch, capsys):
    return World(team, tmp_path, monkeypatch, capsys)


def test_push_updates_both_then_has_nothing_to_do(world):
    code, screen = world.vlab("push")
    assert code == 0, screen
    assert "✓ New keys work: AWS, Cloudflare R2" in screen
    assert "AWS ...OLD1 -> ...NEW2, Cloudflare R2 ...0old -> ...0new    restart backend" in screen
    assert {k: world.state["web"]["env"][k] for k in NEW} == NEW
    assert world.state["secret"]["data"] == {
        "aws_access_key_id": NEW["AWS_ACCESS_KEY_ID"], "aws_secret_access_key": NEW["AWS_SECRET_ACCESS_KEY"], "other": "keep"}  # fmt: skip
    assert world.asked == ["Are these your machines?", "Continue?"]

    code, screen = world.vlab("push")
    assert code == 0 and "already has the latest keys" in screen
    assert (world.state["web"]["restarts"], world.state["secret"]["restarts"]) == (1, 1)
    assert len(world.asked) == 2  # รายการเครื่องเดิม ไม่ถามซ้ำ


def test_dry_run_one_machine_and_saying_no(world):
    code, screen = world.vlab("push", "--dry-run", "master")
    assert code == 0 and "nothing was sent" in screen
    assert "restart skypilot" in screen and "webserver" not in screen.split("Will change:")[1]
    world.answers = [False]
    assert world.vlab("push")[0] == 1
    assert world.untouched()
    assert "no machine named 'nope'" in world.vlab("push", "nope")[1]


@pytest.mark.parametrize("reply", [(403, "<Error><Code>InvalidClientTokenId</Code></Error>"), (500, "")])
def test_key_its_owner_refuses_stops_before_any_machine(world, reply):
    world.reply = reply
    code, screen = world.vlab("push")
    assert code == 1 and "AWS refused the new key (...NEW2)" in screen
    assert world.untouched() and not (world.root / "argv.log").exists()


def test_machine_that_is_off_is_skipped(world):
    world.save(off=["master"])
    code, screen = world.vlab("push")
    assert code == 1 and "! master is off or can't be reached. It keeps the keys it has now." in screen
    assert world.state["web"]["restarts"] == 1 and world.state["secret"]["restarts"] == 0


def test_unknown_host_key_stops_everything(world):
    world.save(unknown=["master"])
    code, screen = world.vlab("push")
    assert code == 1 and "Host key verification failed" in screen and world.untouched()


def test_app_that_breaks_gets_old_keys_back_and_next_machine_is_left_alone(world):
    world.save(breaks_app=[NEW["R2_SECRET_ACCESS_KEY"]])
    code, screen = world.vlab("push")
    assert code == 1 and "backend is unhealthy. The old keys are back" in screen
    assert {k: world.state["web"]["env"][k] for k in OLD} == OLD
    assert world.state["secret"]["restarts"] == 0


def test_compose_error_does_not_show_the_key(world):
    world.save(compose_error=True)
    code, screen = world.vlab("push")
    assert code == 1 and "bad value ***" in screen and "may be down" in screen


def test_compose_file_that_ignores_a_key_is_noticed(world):
    web = world.state["web"]
    world.save(web={**web, "passes": ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]})
    code, screen = world.vlab("push")
    assert code == 1 and "without the new keys" in screen


def test_changed_machine_list_is_shown_and_needs_a_yes(world):
    world.vlab("push", "--dry-run")
    world.list_machines(MACHINES.replace("user@master", "user@evil"))
    (world.root / "argv.log").unlink()
    world.answers = [False]
    code, screen = world.vlab("push")
    assert code == 1 and "+    ssh: user@evil" in screen and "-    ssh: user@master" in screen
    assert not (world.root / "argv.log").exists()


def test_missing_key_and_missing_list(world):
    world.list_machines(MACHINES.replace("aws_access_key_id,", "aws_access_key_id, TUNNEL_TOKEN: token,"))
    code, screen = world.vlab("push")
    assert code == 1 and "Not in vlab yet: TUNNEL_TOKEN" in screen and "dev/tunnel-token" in screen
    world.team.edit(lambda work: (work / "machines/pete.yaml").unlink())
    assert "no machines/pete.yaml" in world.vlab("push")[1]
    assert world.untouched()
