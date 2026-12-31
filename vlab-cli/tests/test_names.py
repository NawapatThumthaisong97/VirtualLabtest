import pytest

from vlab.errors import VlabError
from vlab.names import check_loaded, parse_ref


def test_ref_becomes_env_name():
    assert parse_ref("dev/r2-secret") == ("dev", "R2_SECRET")
    assert parse_ref("dev/r2-secret-access-key") == ("dev", "R2_SECRET_ACCESS_KEY")


@pytest.mark.parametrize("ref", ["r2-secret", "dev/", "/x", "dev/R2", "dev/a_b", "dev/-a", "dev/a/b", "../x/a", "dev/1a", "dev/a\n"])
def test_bad_refs(ref):
    with pytest.raises(VlabError):
        parse_ref(ref)


FORBIDDEN = ["PATH", "HOME", "LD_PRELOAD", "DYLD_INSERT_LIBRARIES", "PYTHONPATH", "NODE_OPTIONS", "BASH_ENV", "GIT_SSH_COMMAND"]


@pytest.mark.parametrize("env_name", FORBIDDEN)
def test_forbidden_on_set_and_on_run(env_name):
    with pytest.raises(VlabError, match="system variable"):
        parse_ref("dev/" + env_name.lower().replace("_", "-"))
    with pytest.raises(VlabError, match="not allowed"):
        check_loaded([env_name])


@pytest.mark.parametrize("env_name", ["path", "A B", "", "A=B", "BASH_FUNC_x%%"])
def test_run_refuses_names_vlab_would_never_write(env_name):
    with pytest.raises(VlabError):
        check_loaded(["OK", env_name])
