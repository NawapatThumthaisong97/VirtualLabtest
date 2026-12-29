"""ส่งงานไปทำบนเครื่องปลายทางผ่าน ssh ค่า key ไปทาง stdin เท่านั้น ใน argument มีแค่โค้ดของ remote_agent"""

import json
import re
import shlex
import subprocess
from pathlib import Path

from vlab.errors import VlabError
from vlab.machines import Machine, Target
from vlab.tools import require

AGENT = Path(__file__).with_name("remote_agent.py")
# BatchMode: ไม่ถามรหัส และเครื่องที่ไม่เคยรู้จักต้องถูกปฏิเสธ ไม่ใช่เชื่อเงียบๆ
OPTIONS = ["-T", "-a", "-x", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "ServerAliveInterval=15"]
CHECK_TIMEOUT = 30
OFF = re.compile(r"timed? ?out|no route to host|connection refused|network is unreachable|could not resolve", re.IGNORECASE)


class MachineOff(VlabError):
    """ต่อไม่ติด ยังไม่มีอะไรเปลี่ยน"""


def _ask(machine: Machine, job: dict, timeout: int) -> dict:
    command = f"python3 -c {shlex.quote(AGENT.read_text(encoding='utf-8'))}"
    try:
        done = subprocess.run(
            [require("ssh"), *OPTIONS, "--", machine.ssh, command],
            input=json.dumps(job), capture_output=True, encoding="utf-8", errors="replace", timeout=timeout,
        )  # fmt: skip
    except subprocess.TimeoutExpired:
        raise VlabError(f"{machine.name} did not answer in time.") from None
    answer = re.search(r"^VLAB (\{.*\})$", done.stdout, re.MULTILINE)
    if answer:
        return json.loads(answer[1])
    if done.returncode == 255:  # ssh เองพลาด
        reason = (done.stderr.strip().splitlines() or ["ssh failed"])[-1]
        if OFF.search(reason):
            raise MachineOff(f"{machine.name} is off or can't be reached.")
        raise VlabError(f"ssh to {machine.name} failed: {reason}", f"Try it yourself: ssh {machine.ssh}")
    raise VlabError(f"{machine.name} could not run the update (exit code {done.returncode}).", "It needs python3.")


def read(machine: Machine, target: Target) -> dict[str, dict]:
    """{ชื่อใน vlab: {sha256, tail}} ของที่เครื่องถืออยู่"""
    job = {"do": "read", "kind": target.kind, "place": target.place, "names": list(target.keys.values())}
    answer = _ask(machine, job, timeout=60)
    if "error" in answer:
        raise VlabError(f"{machine.name}: {answer['error']}")
    return {name: answer["has"][field] for name, field in target.keys.items() if field in answer["has"]}


def check(machine: Machine, target: Target, pairs: dict[str, dict]) -> tuple[dict[str, dict], dict[str, str]]:
    """(ของที่เครื่องถืออยู่, ผลลอง key ของแต่ละเจ้า) เครื่องลองเองด้วย key ของมัน"""
    job = {"do": "read", "kind": target.kind, "place": target.place, "names": list(target.keys.values()), "pairs": pairs}
    answer = _ask(machine, job, timeout=CHECK_TIMEOUT)
    if "error" in answer:
        raise VlabError(answer["error"])
    return {name: answer["has"][field] for name, field in target.keys.items() if field in answer["has"]}, answer["works"]


def watch(machine: Machine, what: str, address: str) -> str:
    answer = _ask(machine, {"do": "watch", "what": what, "address": address}, timeout=CHECK_TIMEOUT)
    return answer.get("result") or answer["error"]


def find(machine: Machine, names: list[str]) -> dict:
    """เครื่องนี้มีแอปไหนใช้ key ชื่อพวกนี้ และมีอะไรให้ดู ได้กลับมาแค่ชื่อ"""
    answer = _ask(machine, {"do": "find", "names": names}, timeout=90)
    if "error" in answer:
        raise VlabError(f"{machine.name}: {answer['error']}")
    return answer


def push(machine: Machine, target: Target, keys: dict[str, str]) -> dict:
    """คืน result: same / updated / restored (แอปไม่ขึ้น ใส่ตัวเดิมคืนแล้ว) / broken"""
    values = {field: keys[name] for name, field in target.keys.items()}
    return _ask(machine, {"do": "push", "kind": target.kind, "place": target.place, "values": values}, timeout=900)
