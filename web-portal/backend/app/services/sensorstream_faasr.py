"""กราฟจากหน้า Stream Designer → JSON ของ FaaSr + กฎตรวจ (docs/SENSORSTREAM_API.md ข้อ 2.2, PR 4-3)

ไม่แตะ cloud: ตรวจและสร้าง JSON อย่างเดียว JSON ไม่มี key (key ใส่ตอนสั่งรันจาก env ของ bridge)
schema = FaaSr_py/FaaSr.schema.json ของ FaaSr-Backend 2.1.0 (commit f17f58f8, sha256 bd074ebc…43bb)

รูปที่รับได้ (ตามที่ Phase 1–3 รันผ่าน):
  device → broker → bridge → ฟังก์ชันแรก → ฟังก์ชัน … (→ datastore เป็นแค่ภาพ)
ฟังก์ชัน = การ์ด openwhisk / lambda / github ชื่อการ์ด = ชื่อฟังก์ชันใน catalog ใช้ได้ฟังก์ชันละครั้ง
"""
import json
import re
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
from typing import Optional

from jsonschema import Draft202012Validator

from app.configs.settings import settings
from app.schemas.sensorstream_schema import CatalogFunction, Graph, GraphNode, ValidationIssue
from app.services.sensorstream_catalog import FUNCTIONS

SCHEMA_PATH = Path(__file__).parent / "faasr" / "FaaSr.schema.2.1.0.json"
SERVER_OF = {"openwhisk": "OW", "lambda": "AWS", "github": "GH"}
CLOUD = {"AWS", "GH"}
DEVICE_NAME = r"^[a-z0-9][a-z0-9-]{0,39}$"
MAX_DEVICES = 2
MIN_INTERVAL = 300                 # bridge สั่งรอบได้ถี่สุดทุก 5 นาที
LAMBDA_NAME_MAX = 64
# image ของ FaaSr 2.1.0 ที่รันผ่านใน Phase 2–3 (Lambda ใช้ image ของเราเอง ดู settings)
CONTAINERS = {
    "OW": "faasr/openwhisk-r:2.1.0",
    "GH": "ghcr.io/faasr/github-actions-r:2.1.0",
}


@lru_cache
def _validator() -> Draft202012Validator:
    return Draft202012Validator(json.loads(SCHEMA_PATH.read_text()))


def workflow_name(slug: str) -> str:
    return f"sensorstream-{slug}"


def mqtt_user(slug: str, device: str) -> str:
    return f"{slug}-{device}"


class _Check:
    def __init__(self):
        self.issues: list[ValidationIssue] = []

    def add(self, code: str, message: str, node: Optional[str] = None, edge: Optional[str] = None):
        self.issues.append(ValidationIssue(code=code, message=message, node_id=node, edge_id=edge))


def _int(value) -> Optional[int]:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.strip().lstrip("-").isdigit():
        return int(value.strip())
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return None


def _arguments(c: _Check, node: GraphNode, fn: CatalogFunction, devices: list[GraphNode], slug: str) -> dict:
    args = {}
    for arg in fn.arguments:
        value = node.props.get(arg.name)
        if arg.name == "device":
            names = [d.name for d in devices]
            if value in (None, "") and len(names) == 1:
                value = names[0]
            if value not in names:
                c.add("missing_argument", f"{node.name}: choose which device ({', '.join(names) or 'none'})", node.id)
                continue
            args["device"] = mqtt_user(slug, value)
            continue
        if value in (None, ""):
            if arg.required:
                c.add("missing_argument", f"{node.name}: {arg.name} is required", node.id)
            elif arg.default is not None:
                args[arg.name] = arg.default
            continue
        if arg.type == "integer":
            number = _int(value)
            if number is None:
                c.add("bad_argument", f"{node.name}: {arg.name} must be a whole number", node.id)
                continue
            value = number
        else:
            value = str(value)
        args[arg.name] = value
    # ทุก stack มีโฟลเดอร์ของตัวเองใน bucket (PR 4-1) ผู้ใช้ไม่ต้องกรอก
    args["prefix"] = f"stacks/{slug}"
    return args


def build(slug: str, graph: Graph) -> tuple[Optional[dict], list[ValidationIssue], Optional[int]]:
    """คืน (JSON ของ FaaSr หรือ None ถ้ามีปัญหา, รายการปัญหา, ทุกกี่วินาทีที่ bridge สั่งรอบ)"""
    c = _Check()
    by_id = {n.id: n for n in graph.nodes}
    kinds = defaultdict(list)
    for n in graph.nodes:
        kinds[n.kind].append(n)
    catalog = {f.name: f for f in FUNCTIONS}

    # ---- การ์ดที่ต้องมี ----
    for n in kinds["trigger"]:
        c.add("not_supported", "Trigger cards are not supported yet: the bridge starts each run", n.id)
    if len(kinds["broker"]) != 1:
        c.add("need_one", "A stack needs exactly one broker")
    if len(kinds["bridge"]) != 1:
        c.add("need_one", "A stack needs exactly one bridge")
    if len(kinds["datastore"]) > 1:
        for n in kinds["datastore"][1:]:
            c.add("need_one", "Only one datastore per stack", n.id)
    devices = kinds["device"]
    if not devices:
        c.add("need_device", "Add at least one device")
    if len(devices) > MAX_DEVICES:
        c.add("too_many_devices", f"At most {MAX_DEVICES} devices per stack", devices[MAX_DEVICES].id)
    seen_devices = set()
    for d in devices:
        if not re.fullmatch(DEVICE_NAME, d.name or ""):
            c.add("bad_name", "Device name: a-z, 0-9 and - only (max 40)", d.id)
        elif d.name in seen_devices:
            c.add("duplicate_name", f"Device name '{d.name}' is used twice", d.id)
        seen_devices.add(d.name)

    # ---- ฟังก์ชัน ----
    functions = [n for n in graph.nodes if n.kind in SERVER_OF]
    if not functions:
        c.add("need_function", "Add at least one function")
    action_of: dict[str, str] = {}
    used = {}
    for n in functions:
        fn = catalog.get(n.name)
        if not fn:
            c.add("unknown_function", f"'{n.name}' is not in the catalog ({', '.join(catalog)})", n.id)
            continue
        if n.name in used:
            c.add("duplicate_function", f"{n.name} is used twice", n.id)
            continue
        used[n.name] = n.id
        server = SERVER_OF[n.kind]
        if server not in fn.platforms:
            c.add("platform_not_allowed", f"{n.name} cannot run on {server} (allowed: {', '.join(fn.platforms)})", n.id)
        action_of[n.id] = fn.action_name
        lambda_name = f"{workflow_name(slug)}-{fn.action_name}"
        if server == "AWS" and len(lambda_name) > LAMBDA_NAME_MAX:
            c.add("name_too_long", f"Lambda name {lambda_name} is longer than {LAMBDA_NAME_MAX}", n.id)

    # ---- เส้น ----
    allowed = {("device", "broker"), ("broker", "bridge"), ("bridge", "fn"), ("fn", "fn"), ("fn", "datastore")}
    group = lambda n: "fn" if n.kind in SERVER_OF else n.kind  # noqa: E731
    nxt, preds, starts = defaultdict(list), defaultdict(list), []
    linked_devices = set()
    for e in graph.edges:
        a, b = by_id[e.from_], by_id[e.to]
        pair = (group(a), group(b))
        if pair not in allowed:
            c.add("edge_not_allowed", f"{a.kind} → {b.kind} is not a valid connection", edge=e.id)
            continue
        if pair == ("device", "broker"):
            linked_devices.add(a.id)
        if pair == ("bridge", "fn"):
            starts.append(b.id)
        if pair == ("fn", "fn"):
            if SERVER_OF[a.kind] in CLOUD and SERVER_OF[b.kind] == "OW":
                c.add("cloud_to_edge", f"{a.name} runs in the cloud and cannot call {b.name} on the VM (OpenWhisk)",
                      edge=e.id)
            nxt[a.id].append(b.id)
            preds[b.id].append(a.id)
    for d in devices:
        if d.id not in linked_devices:
            c.add("not_connected", f"Connect {d.name} to the broker", d.id)
    if kinds["broker"] and kinds["bridge"] and not any(
            by_id[e.from_].kind == "broker" and by_id[e.to].kind == "bridge" for e in graph.edges):
        c.add("not_connected", "Connect the broker to the bridge", kinds["bridge"][0].id)
    if functions and len(starts) != 1:
        c.add("need_one_start", "Connect the bridge to exactly one function (the first step)",
              kinds["bridge"][0].id if kinds["bridge"] else None)
    for n in functions:
        if n.id not in starts and not preds[n.id]:
            c.add("not_connected", f"{n.name} is never called", n.id)
        if n.id in starts and preds[n.id]:
            c.add("start_has_input", f"{n.name} is the first step and cannot also be called by another function", n.id)

    # วงวน (FaaSr ไม่ยอม)
    state = {}

    def visit(i):
        state[i] = 1
        for j in nxt[i]:
            if state.get(j) == 1:
                c.add("cycle", f"Loop: {by_id[i].name} → {by_id[j].name}", j)
            elif j not in state:
                visit(j)
        state[i] = 2

    for n in functions:
        if n.id not in state:
            visit(n.id)

    # ---- รอบ ----
    interval = None
    if kinds["bridge"]:
        bridge = kinds["bridge"][0]
        raw = bridge.props.get("interval_seconds")
        interval = MIN_INTERVAL if raw in (None, "") else _int(raw)
        if interval is None or interval < MIN_INTERVAL:
            c.add("bad_argument", f"Bridge interval_seconds must be a whole number ≥ {MIN_INTERVAL}", bridge.id)
            interval = None

    # ---- ถ้าโครงพัง ไม่ต้องสร้าง JSON ----
    if c.issues:
        return None, c.issues, interval

    actions, containers, git_repo, servers = {}, {}, {}, set()
    for n in functions:
        fn = catalog[n.name]
        server = SERVER_OF[n.kind]
        servers.add(server)
        action = action_of[n.id]
        actions[action] = {
            "FunctionName": fn.name,
            "FaaSServer": server,
            "Type": "R",
            "Arguments": _arguments(c, n, fn, devices, slug),
            "InvokeNext": [action_of[j] for j in nxt[n.id]],
        }
        containers[action] = settings.SENSORSTREAM_LAMBDA_IMAGE if server == "AWS" else CONTAINERS[server]
        git_repo[fn.name] = (f"{settings.SENSORSTREAM_FUNCTIONS_REPO}/blob/{settings.SENSORSTREAM_FUNCTIONS_REF}"
                             f"/sensorstream/functions/{fn.name}.R")
    if c.issues:
        return None, c.issues, interval

    compute = {
        "OW": {"FaaSType": "OpenWhisk", "Endpoint": settings.SENSORSTREAM_OW_ENDPOINT, "Namespace": "guest",
               "UseSecretStore": False},
        "AWS": {"FaaSType": "Lambda", "Region": settings.SENSORSTREAM_LAMBDA_REGION, "UseSecretStore": False},
        # GitHub แสดง OVERWRITTEN ใน log สาธารณะ จึงให้ Actions อ่าน key จาก secret เอง
        "GH": {"FaaSType": "GitHubActions", "UserName": settings.SENSORSTREAM_GH_USER,
               "ActionRepoName": settings.SENSORSTREAM_GH_REPO, "Branch": settings.SENSORSTREAM_GH_BRANCH,
               "UseSecretStore": True},
    }
    payload = {
        "WorkflowName": workflow_name(slug),
        "FunctionInvoke": action_of[starts[0]],
        "InvocationIDFromDate": "%Y%m%d%H%M",
        "DefaultDataStore": "S3",
        "LoggingDataStore": "S3",
        "FaaSrLog": "FaaSrLog",
        "ActionList": actions,
        "ComputeServers": {k: v for k, v in compute.items() if k in servers},
        "DataStores": {"S3": {"Bucket": settings.SENSORSTREAM_S3_BUCKET, "Region": settings.SENSORSTREAM_S3_REGION,
                              "Writable": "TRUE"}},
        "ActionContainers": containers,
        "FunctionGitRepo": git_repo,
    }
    for err in sorted(_validator().iter_errors(payload), key=lambda e: list(e.path)):
        where = "/".join(str(p) for p in err.path) or "(root)"
        c.add("faasr_schema", f"FaaSr schema: {where}: {err.message}")
    if c.issues:
        return None, c.issues, interval
    return payload, [], interval
