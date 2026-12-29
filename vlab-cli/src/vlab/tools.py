"""หาโปรแกรมภายนอกที่ vlab เรียกใช้"""

import shutil

from vlab.errors import VlabError

INSTALL = {
    "git": "macOS: brew install git   Ubuntu: sudo apt install git",
    "sops": "macOS: brew install sops   Linux: https://github.com/getsops/sops/releases (3.11 or newer)",
    "ssh": "Ubuntu: sudo apt install openssh-client",
    "age-keygen": "macOS: brew install age   Ubuntu: sudo apt install age",
}


def require(name: str) -> str:
    path = shutil.which(name)
    if path is None:
        raise VlabError(f"{name} is not installed.", f"Install it: {INSTALL[name]}")
    return path
