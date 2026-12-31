import pytest

from vlab.errors import VlabError
from vlab.gitrepo import GitRepo, OfflineError, PushRejected, hide_password


@pytest.fixture
def two(team, tmp_path):
    team.start()
    copies = [GitRepo.clone(team.url, tmp_path / name) for name in ("one", "two")]
    for copy in copies:
        copy.sync()
    return copies


def test_second_push_is_rejected_not_forced(two):
    one, other = two
    for copy, text in ((one, "1"), (other, "2")):
        (copy.path / "note").write_text(text)
        copy.commit("note", "note")
    one.push()
    with pytest.raises(PushRejected):
        other.push()
    other.sync()
    assert (other.path / "note").read_text() == "1"


@pytest.mark.parametrize("url", ["http://127.0.0.1:1/x.git", "ssh://git@127.0.0.1:1/x.git", "https://no-such-host.invalid/x.git"])
def test_unreachable_is_offline(two, url):
    two[0].git("config", "remote.origin.url", url)
    with pytest.raises(OfflineError):
        two[0].fetch()


def test_refused_is_not_offline(two, tmp_path):
    two[0].git("config", "remote.origin.url", str(tmp_path / "gone.git"))
    with pytest.raises(VlabError) as error:
        two[0].fetch()
    assert not isinstance(error.value, OfflineError)


def test_token_in_url_is_hidden():
    assert hide_password("fatal: https://me:tok123@github.com/a/b.git") == "fatal: https://github.com/a/b.git"
