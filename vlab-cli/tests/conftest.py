import pytest
from team import Team


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    """เทสต์ทุกตัวห้ามแตะ ~/.vlab, ~/.gitconfig หรือกุญแจจริงของคนรัน"""
    home = tmp_path / "home"
    home.mkdir()
    gitconfig = home / ".gitconfig"
    gitconfig.write_text("[user]\n name = Test\n email = test@example.invalid\n[init]\n defaultBranch = main\n")
    monkeypatch.setenv("HOME", str(home))
    monkeypatch.setenv("VLAB_HOME", str(home / ".vlab"))
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(gitconfig))
    monkeypatch.setenv("GIT_CONFIG_NOSYSTEM", "1")
    for name in ("SOPS_AGE_KEY", "SOPS_AGE_KEY_FILE", "XDG_CONFIG_HOME"):
        monkeypatch.delenv(name, raising=False)


@pytest.fixture
def team(tmp_path):
    return Team(tmp_path)
