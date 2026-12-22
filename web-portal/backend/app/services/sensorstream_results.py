"""รอบที่รัน + ผลลัพธ์ของ stack (docs/SENSORSTREAM_LIFECYCLE.md ข้อ 3, PR 4-7)

อ่านจาก S3 ด้วย key ของ sensorstream-backend ไม่มีตารางเพิ่ม:
  รอบ   FaaSrLog/sensorstream-<slug>/<invocationId>/.../function_completions/<action>.done + <action>.txt
  ผล    stacks/<slug>/summary.json, report.html, history/<date>.json (ฟังก์ชัน R เขียน ไม่แปลงชื่อฟิลด์)
"""
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session as DbSession

from app.exceptions.domain import NotFoundError, ValidationError
from app.models.sensorstream import SensorstreamStack
from app.models.user import User
from app.schemas.sensorstream_schema import RunAction, RunItem
from app.services import sensorstream_faasr
from app.services.log_masker_service import LogMaskerService
from app.services import sensorstream_deploy
from app.services.sensorstream_deploy import _revision, require_enabled
from app.services.sensorstream_stack_service import _get

RUN_ID = re.compile(r"^[0-9A-Za-z][0-9A-Za-z_-]{0,63}$")   # ไม่มี / หรือ . หลุดออกนอกโฟลเดอร์ของ stack
LOG_TAIL_BYTES = 20 * 1024
STALE_AFTER = timedelta(minutes=15)
# กันพลาดอีกชั้น: log ของ FaaSr ไม่ควรมี key แต่ถ้ามีก็ไม่ส่งออกไป
SECRET_PATTERNS = [
    re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    re.compile(r"\b(?:ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{20,}\b"),
    re.compile(r"(?i)((?:secret|access)_?key|token|password)(\"?\s*[:=]\s*\"?)[^\s\",]+"),
]


class NoResultError(NotFoundError):
    code = "no_result"


class RunNotFoundError(NotFoundError):
    code = "run_not_found"


class InvalidRunIdError(ValidationError):
    code = "invalid_run_id"


def _log_root(stack: SensorstreamStack) -> str:
    return f"FaaSrLog/{sensorstream_faasr.workflow_name(stack.slug)}/"


def _started(invocation_id: str) -> Optional[datetime]:
    """FaaSr ตั้งชื่อโฟลเดอร์รอบเป็นเวลาเริ่ม (UTC) เช่น 2026-12-20T09-45-14"""
    try:
        return datetime.strptime(invocation_id, "%Y-%m-%dT%H-%M-%S").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _actions(db: DbSession, stack: SensorstreamStack) -> list[str]:
    """เรียงตามทางเดินของ workflow (JSONB ไม่เก็บลำดับ key): FunctionInvoke → InvokeNext ..."""
    rev = _revision(db, stack, stack.deployed_revision)
    payload = (rev.faasr_json or {}) if rev else {}
    action_list = payload.get("ActionList", {})
    order, queue = [], [payload.get("FunctionInvoke")]
    while queue:
        name = queue.pop(0)
        if name in action_list and name not in order:
            order.append(name)
            queue += [n for n in action_list[name].get("InvokeNext", []) if isinstance(n, str)]
    return order + sorted(set(action_list) - set(order))


def _run(invocation_id: str, keys: list[str], actions: list[str], now: datetime,
         logs: Optional[dict[str, str]] = None) -> RunItem:
    done = {k.rsplit("/", 1)[1][:-len(".done")] for k in keys
            if "/function_completions/" in k and k.endswith(".done")}
    names = actions or sorted(done)
    started = _started(invocation_id)
    if names and all(a in done for a in names):
        status = "succeeded"
    elif started and now - started > STALE_AFTER:
        status = "failed"    # FaaSr ไม่บอกว่าพัง (choreography) ไม่ครบเกิน 15 นาที = พัง
    else:
        status = "running"
    return RunItem(invocation_id=invocation_id, started_at=started, status=status,
                   actions=[RunAction(name=a, done=a in done, log=(logs or {}).get(a)) for a in names])


def _mask(text: str) -> str:
    text = LogMaskerService().mask_text(text)
    for pattern in SECRET_PATTERNS:
        text = pattern.sub(lambda m: f"{m.group(1)}{m.group(2)}[REDACTED]" if m.lastindex else "[REDACTED]", text)
    return text


def list_runs(db: DbSession, user: User, stack_id: UUID, limit: int) -> list[RunItem]:
    require_enabled()
    stack = _get(db, user, stack_id, edit=False)
    if not stack.deployed_revision:
        return []
    cloud, root = sensorstream_deploy.get_cloud(), _log_root(stack)
    ids = sorted((i for i in cloud.list_prefixes(root) if RUN_ID.match(i)), reverse=True)[:limit]
    actions, now = _actions(db, stack), datetime.now(timezone.utc)
    return [_run(i, cloud.list_keys(f"{root}{i}/"), actions, now) for i in ids]


def get_run(db: DbSession, user: User, stack_id: UUID, invocation_id: str) -> RunItem:
    require_enabled()
    if not RUN_ID.match(invocation_id):
        raise InvalidRunIdError("Invalid run id")
    stack = _get(db, user, stack_id, edit=False)
    cloud = sensorstream_deploy.get_cloud()
    keys = cloud.list_keys(f"{_log_root(stack)}{invocation_id}/")
    if not keys:
        raise RunNotFoundError("Run not found")
    actions = _actions(db, stack)
    logs = {}
    for action in actions or []:
        key = next((k for k in keys if k.endswith(f"/{action}.txt")), None)
        if key:
            body = cloud.get_object(key, tail_bytes=LOG_TAIL_BYTES) or b""
            logs[action] = _mask(body.decode("utf-8", errors="replace"))
    return _run(invocation_id, keys, actions, datetime.now(timezone.utc), logs)


def _result(db: DbSession, user: User, stack_id: UUID, name: str) -> bytes:
    require_enabled()
    stack = _get(db, user, stack_id, edit=False)
    body = sensorstream_deploy.get_cloud().get_object(f"stacks/{stack.slug}/{name}")
    if body is None:
        raise NoResultError("No result yet (wait for the first run)")
    return body


def summary(db: DbSession, user: User, stack_id: UUID) -> dict:
    return json.loads(_result(db, user, stack_id, "summary.json"))


def history(db: DbSession, user: User, stack_id: UUID, date: str) -> dict:
    return json.loads(_result(db, user, stack_id, f"history/{date}.json"))


def report(db: DbSession, user: User, stack_id: UUID) -> bytes:
    return _result(db, user, stack_id, "report.html")
