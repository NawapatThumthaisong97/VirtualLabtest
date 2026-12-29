"""รายการเครื่อง: machines/<ชื่อคน>.yaml บอกว่าเครื่องไหนใช้ key ชื่ออะไร มีแค่ชื่อ ไม่มีค่า key

ทุกคนในทีมแก้ไฟล์นี้ได้ และค่าในไฟล์ไปอยู่ในคำสั่งบนเครื่องจริง จึงตรวจรูปแบบทุกช่อง
และจำฉบับที่เจ้าของยืนยันล่าสุดไว้ในเครื่อง (is_trusted / trust)
"""

import difflib
import re
from dataclasses import dataclass
from pathlib import Path

import yaml

from vlab.errors import VlabError
from vlab.names import ENV_NAME, NAME, is_forbidden

K8S = r"[a-z0-9]([a-z0-9.-]*[a-z0-9])?"
SSH = re.compile(r"[a-z_][a-z0-9_-]*@[A-Za-z0-9][A-Za-z0-9.-]*")
FOLDER = re.compile(r"/[\w./-]+", re.ASCII)
COMPOSE_FILE = re.compile(r"[A-Za-z0-9][\w.-]*\.ya?ml", re.ASCII)
SERVICE = re.compile(r"[A-Za-z0-9][\w.-]*", re.ASCII)
SECRET = re.compile(f"{K8S}/{K8S}")
DEPLOY = re.compile(f"deploy/{K8S}")
FIELD = re.compile(r"[A-Za-z0-9_][\w.-]*", re.ASCII)
ADDRESS = re.compile(r"[A-Za-z0-9][A-Za-z0-9.-]*:\d{1,5}", re.ASCII)
WATCH = {"tunnel": False, "ecr-sync": False, "registry-push": True}  # ค่าคือต้องบอกที่อยู่ไหม
R2_BUCKET = re.compile(r"https://[0-9a-f]{32}\.r2\.cloudflarestorage\.com/[a-z0-9][a-z0-9-]*")


@dataclass(frozen=True)
class Target:
    """ที่หนึ่งแห่งที่เก็บ key: service ของ compose หรือ Secret ของ k8s"""

    kind: str  # "compose" หรือ "k8s-secret"
    place: dict  # ส่งไปให้ remote_agent ตามนี้
    keys: dict[str, str]  # ชื่อใน vlab -> ชื่อช่องในเครื่อง
    app: str  # แอปที่ต้องเปิดใหม่ ใช้แสดงผล


@dataclass(frozen=True)
class Machine:
    name: str
    ssh: str
    targets: tuple[Target, ...]
    watch: dict[str, str]  # ดูอย่างเดียว ไม่ส่ง key: {สิ่งที่ดู: ที่อยู่ หรือ ""}

    @property
    def key_names(self) -> set[str]:
        return {name for target in self.targets for name in target.keys}


@dataclass(frozen=True)
class Machines:
    text: str
    machines: dict[str, Machine]
    r2_bucket: str | None  # ใช้ลอง key ของ R2 ก่อนส่ง


def file_of(person: str) -> str:
    return f"machines/{person}.yaml"


def load(repo: Path, person: str) -> Machines:
    path = repo / file_of(person)
    if not path.exists():
        raise VlabError(f"vlab-keys has no {file_of(person)}.", "It lists your machines and the keys each one needs. See vlab-cli/README.md.")
    try:
        text = path.read_text(encoding="utf-8")
        return parse(text, file_of(person))
    except UnicodeDecodeError:
        raise VlabError(f"{file_of(person)} is not valid: it can't be read as text.") from None


def parse(text: str, name: str) -> Machines:
    def bad(reason: str) -> VlabError:
        return VlabError(f"{name} is not valid: {reason}.", "Fix it in vlab-keys, then try again.")

    def fields(data, where: str, required: set[str], optional: set[str] = frozenset()) -> dict:
        if not isinstance(data, dict):
            raise bad(f"{where} must be a list of settings")
        if missing := required - data.keys():
            raise bad(f"{where} has no '{sorted(missing)[0]}'")
        if extra := {str(key) for key in data} - required - optional:
            raise bad(f"{where} has an unknown setting '{sorted(extra)[0]}'")
        return data

    def match(pattern: re.Pattern, value, where: str) -> str:
        if not isinstance(value, str) or not pattern.fullmatch(value) or ".." in value:
            raise bad(f"{where} can't be {value!r}")
        return value

    def key_name(value, where: str) -> str:
        if is_forbidden(match(ENV_NAME, value, where)):
            raise bad(f"{where} can't be {value!r}")
        return value

    def compose(machine: dict, where: str) -> tuple[Target, ...]:
        fields(machine, where, {"ssh", "type", "folder", "files", "service", "keys"}, {"watch"})
        if not isinstance(machine["files"], list) or not machine["files"]:
            raise bad(f"'files' of {where} must be a list")
        if not isinstance(machine["keys"], list) or not machine["keys"]:
            raise bad(f"'keys' of {where} must be a list")
        place = {
            "folder": match(FOLDER, machine["folder"], f"'folder' of {where}").rstrip("/"),
            "files": [match(COMPOSE_FILE, file, f"'files' of {where}") for file in machine["files"]],
            "service": match(SERVICE, machine["service"], f"'service' of {where}"),
        }
        keys = {key_name(key, f"a key of {where}"): key for key in machine["keys"]}
        return (Target("compose", place, keys, place["service"]),)

    def k8s(machine: dict, where: str) -> tuple[Target, ...]:
        fields(machine, where, {"ssh", "type", "secrets"}, {"watch"})
        if not isinstance(machine["secrets"], list) or not machine["secrets"]:
            raise bad(f"'secrets' of {where} must be a list")
        targets = []
        for secret in machine["secrets"]:
            inside = f"a secret of {where}"
            fields(secret, inside, {"name", "restart", "keys"})
            if not isinstance(secret["keys"], dict) or not secret["keys"]:
                raise bad(f"'keys' of {inside} must say which field each key goes to")
            namespace, _, name = match(SECRET, secret["name"], f"'name' of {inside}").partition("/")
            place = {"namespace": namespace, "secret": name, "deploy": match(DEPLOY, secret["restart"], f"'restart' of {inside}")}
            keys = {key_name(k, f"a key of {inside}"): match(FIELD, v, f"a field of {inside}") for k, v in secret["keys"].items()}
            if len(set(keys.values())) != len(keys):
                raise bad(f"{secret['name']} puts two keys in the same field")
            targets.append(Target("k8s-secret", place, keys, place["deploy"].removeprefix("deploy/")))
        return tuple(targets)

    def watch_only(machine: dict, where: str) -> tuple[Target, ...]:
        fields(machine, where, {"ssh", "watch"})
        return ()

    def watched(items, where: str) -> dict[str, str]:
        found = {}
        if not isinstance(items, list):
            raise bad(f"'watch' of {where} must be a list")
        for item in items:
            what, address = next(iter(item.items())) if isinstance(item, dict) and len(item) == 1 else (item, "")
            if not isinstance(what, str) or what not in WATCH:
                raise bad(f"{where} can't watch {what!r}, only {', '.join(WATCH)}")
            if WATCH[what]:
                match(ADDRESS, address, f"the address of {what} in {where}, written like '{what}: host:5002',")
            elif address != "":
                raise bad(f"{what} of {where} takes no address")
            found[what] = address
        return found

    try:
        data = yaml.safe_load(text)
    except yaml.YAMLError:
        raise bad("it can't be read as YAML") from None
    fields(data, "the file", {"machines"}, {"r2_bucket"})
    if not isinstance(data["machines"], dict) or not data["machines"]:
        raise bad("'machines' must be a list of machines")
    kinds = {"compose": compose, "k8s-secret": k8s, None: watch_only}
    machines = {}
    for machine_name, machine in data["machines"].items():
        match(NAME, machine_name, "a machine name")
        kind = machine.get("type") if isinstance(machine, dict) else ""
        if not isinstance(kind, str | None) or kind not in kinds or (kind is None and "watch" not in machine):
            raise bad(f"'type' of {machine_name} must be compose or k8s-secret")
        targets = kinds[kind](machine, machine_name)
        machines[machine_name] = Machine(machine_name, match(SSH, machine["ssh"], f"'ssh' of {machine_name}"), targets, watched(machine.get("watch", []), machine_name))
    bucket = data.get("r2_bucket")
    return Machines(text, machines, None if bucket is None else match(R2_BUCKET, bucket, "'r2_bucket'"))


def add(before: Machines | None, name: str, machine: dict, r2_bucket: str | None, file: str) -> Machines:
    """ต่อเครื่องใหม่ท้ายไฟล์ ของเดิมและ comment อยู่ครบ ค่าจากเครื่องปลายทางผ่าน parse ก่อนเสมอ"""
    block = yaml.safe_dump({name: machine}, sort_keys=False, default_flow_style=None, width=1000)
    block = "".join(f"  {line}\n" for line in block.splitlines())
    text = f"{before.text.rstrip()}\n{block}" if before else f"machines:\n{block}"
    if r2_bucket and not (before and before.r2_bucket):
        text = f"r2_bucket: {r2_bucket}\n{text}"
    alone = parse(f"machines:\n{block}", f"What {name} answered")
    try:
        after = parse(text, file)
    except VlabError:
        after = None
    if after is None or after.machines != {**(before.machines if before else {}), **alone.machines}:
        raise VlabError(f"{file} is laid out in a way vlab can't add to. Nothing was saved.", f"Add this under 'machines:' yourself:\n{block}")
    return after


# --- ฉบับที่เจ้าของยืนยันแล้ว ---


def changes_since_trusted(copy: Path, now: Machines) -> list[str]:
    """บรรทัดที่ต่างจากฉบับที่ยืนยันไว้ ว่างแปลว่าเหมือนเดิม"""
    before = copy.read_text(encoding="utf-8") if copy.exists() else ""
    diff = difflib.unified_diff(before.splitlines(), now.text.splitlines(), lineterm="", n=1)
    # repr กันอักขระควบคุมในไฟล์มาซ่อนบรรทัดบนจอ
    return [line if line.isprintable() else repr(line) for line in list(diff)[2:]]


def trust(copy: Path, now: Machines) -> None:
    copy.write_text(now.text, encoding="utf-8")
