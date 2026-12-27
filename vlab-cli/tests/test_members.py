import pytest

from vlab import members
from vlab.errors import VlabError
from vlab.members import Member

A, B = "age1" + "q" * 58, "age1" + "p" * 58


def test_each_env_has_its_own_people(tmp_path):
    team = {"pete": Member("pete", A, ("dev", "prod")), "mon": Member("mon", B, ("dev",))}
    members.save(tmp_path, team)
    assert members.load(tmp_path) == team
    members.check_in_sync(tmp_path, team)
    rules = members._sops_config(team)["creation_rules"]
    assert rules == [{"path_regex": "^dev\\.env$", "age": f"{A},{B}"}, {"path_regex": "^prod\\.env$", "age": A}]


def test_mismatch_is_reported(tmp_path):
    team = {"pete": Member("pete", A, ("dev",))}
    members.save(tmp_path, team)
    with pytest.raises(VlabError, match="don't match"):
        members.check_in_sync(tmp_path, {**team, "mon": Member("mon", B, ("dev",))})


@pytest.mark.parametrize(
    "text",
    [
        "members: [",
        "[]",
        "members: {pete: {public_key: nope, envs: [dev]}}",
        f"members: {{pete: {{public_key: '{A},{B}', envs: [dev]}}}}",
        f"members: {{pete: {{public_key: {A}, envs: ['../x']}}}}",
        f"members: {{../pete: {{public_key: {A}, envs: [dev]}}}}",
        f"members: {{pete: {{public_key: {A}, envs: [dev]}}, mon: {{public_key: {A}, envs: [dev]}}}}",
    ],
)
def test_bad_file_is_refused(tmp_path, text):
    (tmp_path / "members.yaml").write_text(text)
    with pytest.raises(VlabError, match="not valid"):
        members.load(tmp_path)
