"""vlab machines add: หาของในเครื่องถูก, ถามก่อนบันทึก, ของเดิมในไฟล์ไม่หาย และค่า key ไม่โผล่"""

import pytest
from test_push import MACHINES, NEW, World

from vlab import machines, remote, ui
from vlab.errors import VlabError

BUCKET = {"R2_ACCOUNT_ID": "0" * 32, "R2_BUCKET_NAME": "fake"}


def deploy(name, secret, **fields):
    env = [{"name": key, "valueFrom": {"secretKeyRef": {"name": secret, "key": field}}} for key, field in fields.items()]
    return {"metadata": {"namespace": "skypilot", "name": name}, "spec": {"template": {"spec": {"containers": [{"env": [*env, {"name": "MODE", "value": "x"}]}]}}}}


SKYPILOT = deploy("skypilot", "aws-credentials", AWS_ACCESS_KEY_ID="aws_access_key_id", AWS_SECRET_ACCESS_KEY="aws_secret_access_key")


@pytest.fixture
def world(team, tmp_path, monkeypatch, capsys):
    world = World(team, tmp_path, monkeypatch, capsys)
    team.edit(lambda work: (work / "machines/pete.yaml").unlink())
    script = tmp_path / "bin/systemctl"
    script.write_text((tmp_path / "bin/ssh").read_text())
    script.chmod(0o755)
    world.typed = []
    monkeypatch.setattr(ui, "ask", lambda question: world.asked.append(question) or world.typed.pop(0))
    return world


def web(world, passes=tuple(NEW), files="docker-compose.prod.yml,docker-compose.vlab.yml", **env):
    folder = world.root / "opt"
    labels = {"com.docker.compose.project.working_dir": str(folder), "com.docker.compose.service": "backend", "com.docker.compose.oneoff": "False",
              "com.docker.compose.project.config_files": ",".join(str(folder / f) for f in files.split(","))}  # fmt: skip
    now = world.state["web"]
    world.save(web={**now, "env": {**now["env"], **BUCKET, **env}, "passes": list(passes), "labels": labels})


def saved(world) -> machines.Machines | None:
    world.pete.vlab("run", "dev", "--", "true")  # ดึงของล่าสุดจาก remote
    path = world.pete.home / "repo/machines/pete.yaml"
    return machines.parse(path.read_text(), "x") if path.exists() else None


def test_web_machine_then_push(world):
    web(world)
    world.typed = ["webserver", "web@webserver"]
    code, text = world.vlab("machines", "add")
    assert code == 0, text
    assert world.asked == ["Machine name", "SSH (user@host)", "Is this your machine, and add it?"]
    found = saved(world)
    target = found.machines["webserver"].targets[0]
    assert set(target.keys) == set(NEW)
    assert target.place == {"folder": str(world.root / "opt"), "files": ["docker-compose.prod.yml", "docker-compose.vlab.yml"], "service": "backend"}
    assert found.r2_bucket == f"https://{'0' * 32}.r2.cloudflarestorage.com/fake"
    assert world.untouched()
    # ยืนยันไปแล้วตอน add จึงไม่ถามซ้ำ
    world.asked.clear()
    assert world.vlab("push")[0] == 0
    assert world.asked == ["Continue?"]


def test_adds_to_a_file_and_keeps_what_is_there(world):
    before = "# my notes\n" + MACHINES.split("  master:")[0]
    world.list_machines(before)
    world.save(deploys=[SKYPILOT], watch=["cloudflare-tunnel", "registry-push"])
    world.typed = ["100.64.0.5:5002"]
    code, text = world.vlab("machines", "add", "master", "user@master")
    assert code == 0, text
    found = saved(world)
    assert found.text.startswith("# my notes\n") and list(found.machines) == ["webserver", "master"]
    assert found.machines["master"].targets == machines.parse(MACHINES, "x").machines["master"].targets
    assert found.machines["master"].watch == {"tunnel": "", "registry-push": "100.64.0.5:5002"}


def test_watch_only_machine(world):
    world.save(watch=["ecr-sync"])
    assert world.vlab("machines", "add", "register", "user@register")[0] == 0
    assert saved(world).machines["register"].watch == {"ecr-sync": ""}


def test_saying_no_saves_nothing(world):
    web(world)
    world.answers = [False]
    assert world.vlab("machines", "add", "webserver", "web@webserver")[0] == 1
    assert saved(world) is None
    assert not (world.pete.home / "machines.yaml").exists()


def test_vlab_file_that_was_never_started(world):
    web(world, files="docker-compose.prod.yml")
    (world.root / "opt/docker-compose.vlab.yml").write_text("")
    assert world.vlab("machines", "add", "webserver", "web@webserver")[0] == 0
    assert saved(world).machines["webserver"].targets[0].place["files"] == ["docker-compose.prod.yml", "docker-compose.vlab.yml"]


def test_compose_does_not_take_keys_from_vlab(world):
    web(world, passes=[])
    code, text = world.vlab("machines", "add", "webserver", "web@webserver")
    assert code == 1 and "don't take them from vlab" in text
    assert saved(world) is None


def test_says_which_keys_are_left_out(world):
    web(world, passes=["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"])
    code, text = world.vlab("machines", "add", "webserver", "web@webserver")
    assert code == 0 and "backend also uses R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY" in text
    assert saved(world).r2_bucket is None


def test_more_than_one_app_asks(world):
    world.save(deploys=[SKYPILOT, deploy("other", "other-aws", AWS_ACCESS_KEY_ID="id")])
    world.typed = ["2"]
    assert world.vlab("machines", "add", "master", "user@master")[0] == 0
    assert saved(world).machines["master"].targets[0].app == "other"


@pytest.mark.parametrize("answer", ["0", "3", "", "x"])
def test_a_wrong_choice_saves_nothing(world, answer):
    world.save(deploys=[SKYPILOT, deploy("other", "other-aws", AWS_ACCESS_KEY_ID="id")])
    world.typed = [answer]
    assert world.vlab("machines", "add", "master", "user@master")[0] == 1
    assert saved(world) is None


@pytest.mark.parametrize("name, ssh, says", [
    ("webserver", "web@webserver", "already have"),
    ("new", "-oProxyCommand=evil", "not a valid ssh"),
    ("Bad Name", "web@webserver", "not a valid machine name"),
    ("empty", "user@empty", "Found nothing"),
    ("closed", "user@closed", "is off"),
])  # fmt: skip
def test_refuses(world, name, ssh, says):
    world.list_machines(MACHINES)
    world.save(off=["closed"])
    code, text = world.vlab("machines", "add", "--", name, ssh)
    assert code == 1 and says in text, text
    assert list(saved(world).machines) == ["webserver", "master"]


def test_a_teammates_edit_is_shown_first(world):
    """ยืนยันเครื่องใหม่ ต้องไม่พ่วงการยืนยันของที่คนอื่นแก้ไว้"""
    world.list_machines(MACHINES)
    assert world.vlab("push", "--dry-run")[0] == 0
    world.list_machines(MACHINES.replace("user@master", "user@evil"))
    world.save(watch=["ecr-sync"])
    world.asked.clear()
    world.answers = [False]
    code, text = world.vlab("machines", "add", "register", "user@register")
    assert code == 1 and "user@evil" in text
    assert world.asked == ["Are these your machines?"]
    assert "register" not in saved(world).machines


def test_what_the_machine_answers_is_checked(world, monkeypatch):
    app = {"kind": "compose", "folder": "/opt/../root", "files": ["a.yml"], "service": "x", "keys": ["AWS_ACCESS_KEY_ID"], "misses": [], "r2_bucket": ""}
    monkeypatch.setattr(remote, "find", lambda *args: {"apps": [app], "watch": [], "problems": []})
    code, text = world.vlab("machines", "add", "webserver", "web@webserver")
    assert code == 1 and "is not valid" in text
    assert saved(world) is None


def test_a_file_it_cannot_add_to_is_left_alone():
    """เครื่องเดิมเยื้องไม่เท่ากัน: ต่อท้ายแล้วอ่านไม่ได้ ต้องบอกให้ใส่เอง ไม่ใช่บันทึกของเสีย"""
    before = machines.parse("machines:\n    a:\n        ssh: u@a\n        watch: [ecr-sync]\n", "x")
    with pytest.raises(VlabError, match="can't add to"):
        machines.add(before, "b", {"ssh": "u@b", "watch": ["ecr-sync"]}, None, "x")
