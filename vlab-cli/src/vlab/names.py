"""กติกาชื่อ: แปลง dev/r2-secret เป็นไฟล์ dev กับตัวแปร R2_SECRET และกันชื่ออันตราย"""

import re

from vlab.errors import VlabError

NAME = re.compile(r"[a-z][a-z0-9]*(-[a-z0-9]+)*")
ENV_NAME = re.compile(r"[A-Z][A-Z0-9_]*")

# ตัวแปรที่เปลี่ยนตัวตน / พฤติกรรมของระบบ หรือทำให้โปรแกรมโหลดโค้ดอื่นมารัน
FORBIDDEN = frozenset(
    """
    PATH HOME USER LOGNAME SHELL PWD OLDPWD IFS TMPDIR TERM LANG VLAB_HOME
    BASH_ENV ENV SHELLOPTS BASHOPTS PS4 PROMPT_COMMAND ZDOTDIR
    NODE_OPTIONS NODE_PATH PERL5LIB PERL5OPT PERL5DB RUBYOPT RUBYLIB
    JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS CLASSPATH
    EDITOR VISUAL PAGER BROWSER
    """.split()
)
# PYTHON* และ GIT_* ทั้งกลุ่ม เพราะมีหลายตัวที่ชี้ไปโค้ดอื่นได้ เช่น PYTHONSTARTUP, GIT_SSH_COMMAND
FORBIDDEN_PREFIXES = ("LD_", "DYLD_", "PYTHON", "GIT_", "BASH_FUNC_")


def is_forbidden(env_name: str) -> bool:
    return env_name in FORBIDDEN or env_name.startswith(FORBIDDEN_PREFIXES)


def check_name(name: str, what: str = "name") -> str:
    if not NAME.fullmatch(name):
        raise VlabError(f"'{name}' is not a valid {what}.", "Use lowercase letters, numbers and '-', like r2-secret.")
    return name


def parse_ref(ref: str) -> tuple[str, str]:
    """dev/r2-secret -> ("dev", "R2_SECRET")"""
    env, slash, name = ref.partition("/")
    if not slash:
        raise VlabError(f"'{ref}' has no environment.", f"Write it as <env>/<name>, like dev/{ref}.")
    check_name(env, "environment")
    check_name(name, "key name")
    env_name = name.upper().replace("-", "_")
    if is_forbidden(env_name):
        raise VlabError(f"{env_name} is a system variable, so vlab won't set it.", "Choose another name.")
    return env, env_name


def check_loaded(env_names) -> None:
    """ตรวจซ้ำก่อนเปิดแอป เพราะไฟล์อาจถูกแก้โดยไม่ผ่าน vlab"""
    for env_name in env_names:
        if not ENV_NAME.fullmatch(env_name) or is_forbidden(env_name):
            raise VlabError(
                f"The key file contains {env_name!r}, which is not allowed. The app was not started.",
                "Ask your team who added it, then remove it from the file.",
            )
