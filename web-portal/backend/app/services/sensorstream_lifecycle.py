"""pause / resume / stop / ลบ stack ของ Sensorstream (docs/SENSORSTREAM_LIFECYCLE.md, PR 4-7)

pause / resume / stop ทำทันทีในคำขอ: แก้ status แล้วเขียน control/stacks.json ใหม่ (edge เห็นภายใน 30 วิ)
ลบ = job kind delete ให้ sensorstream_reconciler ทำทีละขั้น:
  control → lambda → actions → workflow_json → data → finish
ลบตามรายการใน sensorstream_resources ที่ deploy จดไว้ ไม่เดาชื่อ ทุกขั้นทำซ้ำได้
"""
from datetime import datetime, timezone
from typing import Callable, Optional
from uuid import UUID

from sqlalchemy.orm import Session as DbSession

from app.configs.settings import settings
from app.exceptions.domain import BadGatewayError, ConflictError, ValidationError
from app.models.sensorstream import SensorstreamDevice, SensorstreamJob, SensorstreamResource, SensorstreamStack
from app.models.user import User
from app.schemas.sensorstream_schema import JobItem, StackItem
from app.services import sensorstream_faasr
from app.services import sensorstream_deploy
from app.services.sensorstream_deploy import JobBusyError, _job_item, _now, _step, require_enabled, write_control
from app.services.sensorstream_stack_service import StackLockedError, _get
from app.utils.logger import logger

DELETE_STEPS = ["control", "lambda", "actions", "workflow_json", "data", "finish"]
# action → (สถานะปลายทาง, สถานะที่เริ่มได้)
TRANSITIONS = {
    "pause": ("paused", {"running"}),
    "resume": ("running", {"paused", "stopped"}),
    "stop": ("stopped", {"running", "paused"}),
}
PROTECTED_PREFIX = "sensorstream-bear-"   # ของ Phase 3 ห้ามแตะ (IAM Deny อีกชั้น)


class StackNotDeployedError(ValidationError):
    code = "stack_not_deployed"


class InvalidStateError(ConflictError):
    code = "invalid_state"


class ConfirmNameError(ValidationError):
    code = "confirm_name_mismatch"


# ---------- pause / resume / stop ----------

def change_state(db: DbSession, user: User, stack_id: UUID, action: str) -> StackItem:
    require_enabled()
    stack = _get(db, user, stack_id, edit=True)
    target, allowed = TRANSITIONS[action]
    if stack.status == target:          # กดซ้ำ ไม่ต้องเขียน control ใหม่
        return StackItem.model_validate(stack)
    if stack.status in ("deploying", "deleting"):
        raise StackLockedError(f"Stack is {stack.status}, try again when it finishes")
    if not stack.deployed_revision:
        raise StackNotDeployedError("Deploy the stack first")
    if stack.status not in allowed:
        raise InvalidStateError(f"Cannot {action} a stack that is {stack.status}")
    stack.status = target
    db.flush()
    try:
        write_control(db, sensorstream_deploy.get_cloud())
    except Exception as e:  # noqa: BLE001  S3 ล่ม = ไม่เปลี่ยนอะไรเลย
        db.rollback()
        logger.warning(f"[sensorstream] {action} {stack_id} could not write control: {type(e).__name__}: {e}")
        raise BadGatewayError("Could not update the edge control file, nothing was changed") from e
    db.commit()
    db.refresh(stack)
    return StackItem.model_validate(stack)


# ---------- ขอลบ ----------

def request_delete(db: DbSession, user: User, stack_id: UUID, confirm_name: str) -> JobItem:
    require_enabled()
    stack = _get(db, user, stack_id, edit=True)
    if (confirm_name or "").strip() != stack.name:
        raise ConfirmNameError("Type the stack name exactly to delete it")
    if stack.status == "deploying":
        raise StackLockedError("Stack is deploying, try again when it finishes")
    busy = db.query(SensorstreamJob).filter(SensorstreamJob.stack_id == stack.id,
                                            SensorstreamJob.status.in_(["queued", "running"])).first()
    if busy:
        raise JobBusyError("Another job is already running for this stack")
    steps = [{"name": n, "status": "pending"} for n in DELETE_STEPS]
    steps[0]["from"] = stack.status
    job = SensorstreamJob(stack_id=stack.id, kind="delete", revision=stack.deployed_revision, status="queued",
                          steps=steps)
    db.add(job)
    stack.status = "deleting"
    db.commit()
    db.refresh(job)
    return _job_item(job)


# ---------- ทำ job ลบ ----------

def _live(db: DbSession, stack: SensorstreamStack, kind: str) -> list[SensorstreamResource]:
    return (db.query(SensorstreamResource).filter_by(stack_id=stack.id, kind=kind, deleted_at=None)
            .order_by(SensorstreamResource.external_id).all())


def _gone(rows: list[SensorstreamResource]) -> None:
    now = datetime.now(timezone.utc)
    for r in rows:
        r.deleted_at = now


def run_delete_job(db: DbSession, job: SensorstreamJob, cloud) -> None:
    """พังขั้นไหน stack ค้าง deleting + job failed กด DELETE อีกครั้งทำต่อ (ไม่ย้อนกลับ เพราะ control เอาออกแล้ว)"""
    stack = db.get(SensorstreamStack, job.stack_id)
    job.status, job.started_at, job.error = "running", job.started_at or datetime.now(timezone.utc), None
    stack.status = "deleting"
    db.commit()

    actions: dict[str, Callable[[], Optional[dict]]] = {
        "control": lambda: {"generation": write_control(db, cloud)},
        "lambda": lambda: _delete_lambdas(db, stack, cloud),
        "actions": lambda: _delete_files(db, stack, cloud, "gh_workflow",
                                         f"{settings.SENSORSTREAM_GH_USER}/{settings.SENSORSTREAM_GH_REPO}"),
        "workflow_json": lambda: _delete_files(db, stack, cloud, "workflow_json", settings.SENSORSTREAM_STACKS_REPO),
        "data": lambda: _delete_data(db, stack, cloud),
        "finish": lambda: _finish(db, stack),
    }
    for name in DELETE_STEPS:
        _step(db, job, name, status="running", startedAt=_now())
        try:
            extra = actions[name]() or {}
            db.commit()
        except Exception as e:  # noqa: BLE001
            db.rollback()
            message = f"{type(e).__name__}: {e}"[:500]
            _step(db, job, name, status="failed", finishedAt=_now(), error=message)
            job.status, job.error, job.finished_at = "failed", f"{name}: {message}", datetime.now(timezone.utc)
            db.commit()
            return
        _step(db, job, name, status="done", finishedAt=_now(), **extra)

    job.status, job.finished_at = "succeeded", datetime.now(timezone.utc)
    db.commit()


def _delete_lambdas(db, stack, cloud) -> Optional[dict]:
    rows = _live(db, stack, "lambda")
    for r in rows:
        if r.external_id.startswith(PROTECTED_PREFIX):
            raise RuntimeError(f"Refusing to delete protected function {r.external_id}")
        cloud.delete_lambda(r.external_id)
    _gone(rows)
    return {"removed": [r.external_id for r in rows]} if rows else None


def _delete_files(db, stack, cloud, kind: str, repo: str) -> Optional[dict]:
    rows = _live(db, stack, kind)
    for r in rows:
        cloud.delete_file(repo, r.external_id, f"delete {stack.slug}: {r.external_id}")
    _gone(rows)
    return {"removed": [r.external_id for r in rows]} if rows else None


def _delete_data(db, stack, cloud) -> dict:
    """ผลลัพธ์ของ stack + log ของ FaaSr (CSV บน VM edge ลบจาก backend ไม่ได้ ตามกฎขาออกอย่างเดียว)"""
    prefixes = [f"stacks/{stack.slug}/", f"FaaSrLog/{sensorstream_faasr.workflow_name(stack.slug)}/"]
    removed = {p: cloud.delete_prefix(p) for p in prefixes}
    _gone(_live(db, stack, "s3_prefix"))
    return {"objects": removed}


def _finish(db, stack) -> None:
    for device in db.query(SensorstreamDevice).filter_by(stack_id=stack.id).all():
        db.delete(device)
    _gone(db.query(SensorstreamResource).filter_by(stack_id=stack.id, deleted_at=None).all())
    stack.status = "deleted"
