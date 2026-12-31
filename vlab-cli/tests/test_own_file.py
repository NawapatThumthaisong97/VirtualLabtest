import yaml
import pytest

from vlab.archive import Archive
from vlab.errors import VlabError


def two_people(team):
    pete, mon = team.start(), team.join("mon")
    team.merge("mon")
    assert pete.approve("mon").code == 0
    return pete, mon


def test_own_file_opens_only_for_its_owner(team):
    pete, mon = two_people(team)
    assert pete.vlab("keys", "set", "pete/tunnel-token", stdin="fake-tunnel").code == 0
    assert pete.read("TUNNEL_TOKEN", "pete").out == "fake-tunnel"
    assert mon.read("TUNNEL_TOKEN", "pete").code == 1
    assert mon.public_key not in team.file("pete.env")
    # ของเดิมยังใช้ได้ทั้งสองคน
    assert mon.vlab("keys", "set", "dev/a", stdin="one").code == 0
    assert pete.read("A").out == "one"
    assert pete.vlab("keys", "set", "pete/second", stdin="two").code == 0


def test_cannot_create_a_file_for_someone_else(team):
    _, mon = two_people(team)
    assert "no environment named 'pete'" in mon.vlab("keys", "set", "pete/x", stdin="x").err


def test_same_name_in_both_files_stops(team):
    pete = team.start()
    pete.vlab("keys", "set", "dev/a", stdin="shared")
    assert Archive(pete.home).load_mine() == ("pete", {"A": "shared"})
    pete.vlab("keys", "set", "pete/b", stdin="own")
    assert Archive(pete.home).load_mine() == ("pete", {"A": "shared", "B": "own"})
    pete.vlab("keys", "set", "pete/a", stdin="own")
    with pytest.raises(VlabError, match="A is in both dev.env and pete.env") as stopped:
        Archive(pete.home).load_mine()
    assert "shared" not in stopped.value.message


def test_nobody_can_be_let_into_someone_elses_file(team):
    pete, mon = two_people(team)

    def sneak(work):
        data = yaml.safe_load((work / "members.yaml").read_text())
        data["members"]["mon"]["envs"].append("pete")
        (work / "members.yaml").write_text(yaml.safe_dump(data, sort_keys=False))
        rules = yaml.safe_load((work / ".sops.yaml").read_text())
        rules["creation_rules"].append({"path_regex": "^pete\\.env$", "age": mon.public_key})
        (work / ".sops.yaml").write_text(yaml.safe_dump(rules))

    team.edit(sneak)
    refused = pete.vlab("keys", "set", "pete/a", stdin="x")
    assert refused.code == 1 and "must be yours only" in refused.err


def test_approve_refuses_someone_elses_file(team):
    pete, mon = two_people(team)
    pete.vlab("keys", "set", "pete/a", stdin="x")

    def sneak(work):
        data = yaml.safe_load((work / "members.yaml").read_text())
        data["members"]["mon"]["envs"].append("pete")
        (work / "members.yaml").write_text(yaml.safe_dump(data, sort_keys=False))

    team.edit(sneak)
    refused = pete.approve("mon")
    assert refused.code == 1 and "belongs to pete" in refused.out
