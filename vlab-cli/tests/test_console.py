"""หน้า console: สถานะแต่ละแบบ, ค่า key ไม่โผล่ และเว็บอื่นอ่านหรือสั่งไม่ได้"""

import http.client
import json
import threading

import pytest
from test_push import MACHINES, NEW, OLD, World

from vlab import health, machines, remote, remote_agent, verify
from vlab.archive import Archive
from vlab.commands import console

WATCHING = MACHINES + """\
    watch: [tunnel, registry-push: 'registry.example:5002']
  register:
    ssh: user@register
    watch: [ecr-sync]
"""


@pytest.fixture
def world(team, tmp_path, monkeypatch, capsys):
    world = World(team, tmp_path, monkeypatch, capsys)
    world.list_machines(WATCHING)
    monkeypatch.setattr(verify, "ask_owner", lambda *args: "ok")
    # เครื่องปลอมรันในโปรเซสอื่นและห้ามออกเน็ต จึงตอบแทนเจ้าของ key ตรงนี้
    world.owner_says, world.watching = {"AWS": "ok", "Cloudflare R2": "ok"}, {"tunnel": "ok", "registry-push": "ok", "ecr-sync": "ok"}
    monkeypatch.setattr(remote, "check", lambda m, t, pairs: (remote.read(m, t), {name: world.owner_says[name] for name in pairs}))
    monkeypatch.setattr(remote, "watch", lambda m, what, address: world.watching[what])
    return world


def look(world) -> dict:
    archive = Archive()
    me, keys = archive.load_mine()
    found = dict(health.collect(machines.load(archive.repo.path, me), keys))
    shown = json.dumps(found)
    for secret in [value for keys in (OLD, NEW) for value in keys.values()]:
        assert secret not in shown
    return {name: {key["name"]: (key["status"], key["tail"], key["note"]) for key in rows} for name, rows in found.items()}


def test_old_keys_then_latest_keys(world):
    before = look(world)
    assert before["webserver"]["AWS Key"] == ("Deprecated", "OLD1", "run vlab push")
    assert before["master"]["Cloudflare tunnel"] == ("Active", "", "")
    assert before["register"] == {"AWS Key": ("Active", "", "")}
    assert before[""]["AWS Key"] == ("Active", "NEW2", "")
    assert world.vlab("push")[0] == 0
    after = look(world)
    assert after["webserver"] == {"AWS Key": ("Active", "NEW2", ""), "Cloudflare R2": ("Active", "0new", "")}
    assert after["master"]["AWS Key"] == ("Active", "NEW2", "")


def test_dead_off_and_unknown_are_different(world):
    world.owner_says["AWS"] = "refused"
    world.owner_says["Cloudflare R2"] = "this machine's clock is wrong"
    world.watching["registry-push"] = "refused"
    world.watching["ecr-sync"] = "the last sync failed"
    found = look(world)
    assert found["webserver"]["AWS Key"] == ("Dead", "OLD1", "run vlab push")
    assert found["webserver"]["Cloudflare R2"][0] == "Can't check"
    assert found["master"]["Registry push"][0] == "Dead"
    assert found["register"]["AWS Key"] == ("Can't check", "", "the last sync failed")
    world.save(off=["webserver"])
    off = look(world)["webserver"]
    assert {key[0] for key in off.values()} == {"Can't check"} and "off" in off["AWS Key"][2]


def test_push_skips_machines_that_are_only_watched(world):
    assert world.vlab("push")[0] == 0
    assert "only watched" in world.vlab("push", "register")[1]


@pytest.mark.parametrize(
    "status, body, answer",
    [
        (200, "", "ok"),
        (403, "<Code>InvalidClientTokenId</Code>", "refused"),
        (403, "<Code>SignatureDoesNotMatch</Code><Message>Signature expired: ...</Message>", "this machine's clock is wrong"),
        (403, "<Code>RequestTimeTooSkewed</Code>", "this machine's clock is wrong"),
        (403, "<Code>AccessDenied</Code>", "the provider answered AccessDenied"),
        (503, "", "the provider answered 503"),
    ],
)
def test_what_the_owner_answer_means(monkeypatch, status, body, answer):
    monkeypatch.setattr(remote_agent, "send", lambda url, headers: (status, body))
    assert remote_agent.ask_owner("https://x.example/?a=1", "r", "s", "AKIAFAKE", "fake") == answer


@pytest.mark.parametrize("watch", ["[camera]", "tunnel", "[registry-push]", "[tunnel: x:1]", "[registry-push: 'a b:1']", "[[tunnel]]"])
def test_bad_watch_is_refused(watch):
    with pytest.raises(machines.VlabError, match="is not valid"):
        machines.parse(f"machines:\n  a:\n    ssh: u@h\n    watch: {watch}\n", "x")


@pytest.fixture
def page(world):
    archive = Archive()
    me, _ = archive.load_mine()
    machines.trust(console.trusted_copy(archive), machines.load(archive.repo.path, me))
    checker = console.Checker(archive)
    server = console.make_server(checker, 0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]

    def ask(method, path, **headers):
        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=20)
        connection.request(method, path, headers={"Host": f"localhost:{port}", **headers})
        answer = connection.getresponse()
        return answer.status, answer.read().decode(errors="replace")

    ask.checker = checker
    yield ask
    server.shutdown()
    server.server_close()


def wait(checker):
    assert checker.running.acquire(timeout=30)
    checker.running.release()


def test_page_and_state(page):
    assert page("GET", "/")[0] == 200 and page("GET", "/node-server.png")[0] == 200
    assert page("GET", "/../commands/console.py")[0] == 404
    assert page("POST", "/api/check", **{"X-Vlab": "1"})[0] == 202
    wait(page.checker)
    status, body = page("GET", "/api/state")
    state = json.loads(body)
    assert status == 200 and state["error"] == "" and not state["checking"]
    assert [node["id"] for node in state["nodes"]] == ["webserver", "master", "register", ""]
    assert not [value for keys in (OLD, NEW) for value in keys.values() if value in body]


def test_other_websites_cannot_read_or_start_it(page):
    assert page("GET", "/api/state", Host="evil.example")[0] == 403
    assert page("POST", "/api/check")[0] == 403


def test_changed_machine_list_is_not_contacted(world, page, monkeypatch):
    world.list_machines(WATCHING.replace("user@master", "user@evil"))
    monkeypatch.setattr(remote, "check", lambda *args: pytest.fail("contacted a machine nobody confirmed"))
    page("POST", "/api/check", **{"X-Vlab": "1"})
    wait(page.checker)
    assert "machines file changed" in json.loads(page("GET", "/api/state")[1])["error"]
