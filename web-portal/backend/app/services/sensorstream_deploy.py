"""Deploy stack ของ Sensorstream (docs/SENSORSTREAM_DEPLOY.md, PR 4-6)

กด Deploy → job queued → sensorstream_reconciler หยิบมาทำทีละขั้น:
  validate → record → devices → lambda → actions → workflow_json → control
ทุกขั้นทำซ้ำได้ (รีสตาร์ตกลางทางแล้วทำต่อได้) จดของลง sensorstream_resources ก่อนสร้างจริง
ไม่แตะของ Phase 3 (sensorstream-bear-*): slug bear จองไว้ และ IAM ของ backend Deny ไว้อีกชั้น
"""
import base64
import hashlib
import json
import secrets
import time
from datetime import datetime, timezone
from typing import Callable, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session as DbSession
from sqlalchemy.orm.attributes import flag_modified

from app.configs.settings import settings
from app.exceptions.domain import ConflictError, NotFoundError, NotReadyError
from app.models.sensorstream import (
    SensorstreamDevice, SensorstreamJob, SensorstreamResource, SensorstreamRevision, SensorstreamStack,
)
from app.models.user import User
from app.schemas.sensorstream_schema import DeviceCredentials, Graph, JobItem
from app.services import sensorstream_faasr
from app.services.sensorstream_stack_service import LOCKED, StackInvalidError, StackLockedError, _get, _is_admin

STEPS = ["validate", "record", "devices", "lambda", "actions", "workflow_json", "control"]
CONTROL_LOCK_KEY = 880_005


class SensorstreamDisabledError(NotReadyError):
    code = "sensorstream_disabled"


class JobBusyError(ConflictError):
    code = "job_busy"


def mosquitto_hash(password: str, iterations: int = 20000, salt: Optional[bytes] = None) -> str:
    """hash แบบ $7$ ของ mosquitto_passwd (PBKDF2-SHA512, salt 64 ไบต์) ตรงกับ edge-agent"""
    salt = salt if salt is not None else secrets.token_bytes(64)
    digest = hashlib.pbkdf2_hmac("sha512", password.encode(), salt, iterations, 64)
    return f"$7${iterations}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def get_cloud():
    from app.adapters.sensorstream_cloud import SensorstreamCloud

    return SensorstreamCloud()


def require_enabled() -> None:
    ok = (settings.SENSORSTREAM_ENABLED and settings.SENSORSTREAM_AWS_ACCESS_KEY_ID
          and settings.SENSORSTREAM_AWS_SECRET_ACCESS_KEY and settings.SENSORSTREAM_GH_TOKEN)
    if not ok:
        raise SensorstreamDisabledError("Sensorstream deploy is not enabled on this server")


# ---------- ชื่อของจริง ----------

def lambda_name(slug: str, action: str) -> str:
    return f"{sensorstream_faasr.workflow_name(slug)}-{action}"


def workflow_file(slug: str, action: str) -> str:
    """FaaSr สั่ง GitHub Actions ด้วยไฟล์ชื่อ <WorkflowName>-<action>.yml ใน ActionRepoName"""
    return f".github/workflows/{sensorstream_faasr.workflow_name(slug)}-{action}.yml"


def stack_json_path(slug: str) -> str:
    return f"stacks/{slug}.json"


def actions_yml(slug: str, action: str) -> str:
    """แบบเดียวกับ sensorstream/actions/sensorstream-bear-report.yml (ใช้แค่ secret ที่ FaaSr ต้องใช้ ล็อก image)"""
    name = f"{sensorstream_faasr.workflow_name(slug)}-{action}"
    return f"""# สร้างโดย backend ของ Virtual Lab (Sensorstream stack {slug}) อย่าแก้มือ แก้ผ่านหน้าเว็บแล้วกด Deploy
name: {name}

on:
  workflow_dispatch:
    inputs:
      OVERWRITTEN:
        description: "Overwritten fields"
        required: true
      PAYLOAD_URL:
        description: "URL to payload"
        required: true

permissions: {{}}

concurrency:
  group: {name}
  cancel-in-progress: false

jobs:
  run_docker_image:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    container: {settings.SENSORSTREAM_ACTIONS_IMAGE}
    env:
      S3_AccessKey: ${{{{ secrets.S3_AccessKey }}}}
      S3_SecretKey: ${{{{ secrets.S3_SecretKey }}}}
      GH_PAT: ${{{{ secrets.GH_PAT }}}}
      OVERWRITTEN: ${{{{ github.event.inputs.OVERWRITTEN }}}}
      PAYLOAD_URL: ${{{{ github.event.inputs.PAYLOAD_URL }}}}
    steps:
      - name: Run Python entrypoint
        run: |
          cd /action
          python3 faasr_entry.py
"""


def _actions_on(payload: dict, server: str) -> list[str]:
    return [a for a, spec in payload["ActionList"].items() if spec["FaaSServer"] == server]


def _device_names(graph: Graph) -> list[str]:
    return [n.name for n in graph.nodes if n.kind == "device"]


# ---------- ขอ deploy ----------

def _job_item(job: SensorstreamJob) -> JobItem:
    return JobItem.model_validate(job)


def request_deploy(db: DbSession, user: User, stack_id: UUID) -> JobItem:
    require_enabled()
    stack = _get(db, user, stack_id, edit=True)
    if stack.status in LOCKED:
        raise StackLockedError(f"Stack is {stack.status}, try again when it finishes")
    busy = db.query(SensorstreamJob).filter(SensorstreamJob.stack_id == stack.id,
                                            SensorstreamJob.status.in_(["queued", "running"])).first()
    if busy:
        raise JobBusyError("Another job is already running for this stack")
    rev = _revision(db, stack, stack.latest_revision)
    _, issues, _ = sensorstream_faasr.build(stack.slug, Graph.model_validate(rev.graph if rev else {}))
    if issues:
        raise StackInvalidError(f"Fix the stack first ({len(issues)} issues): {issues[0].message}")
    steps = [{"name": n, "status": "pending"} for n in STEPS]
    steps[0]["from"] = stack.status   # คืนสถานะนี้ถ้า deploy ไม่ผ่าน (stack ที่รันอยู่ยังรันตัวเดิม)
    job = SensorstreamJob(stack_id=stack.id, kind="deploy", revision=stack.latest_revision, status="queued",
                          steps=steps)
    db.add(job)
    stack.status = "deploying"
    db.commit()
    db.refresh(job)
    return _job_item(job)


def get_job(db: DbSession, user: User, stack_id: UUID, job_id: UUID) -> JobItem:
    """ดู job ของ stack ที่ลบแล้วได้ (หน้าเว็บ poll job ลบจนเห็นว่าเสร็จ)"""
    stack = db.get(SensorstreamStack, stack_id)
    job = db.get(SensorstreamJob, job_id)
    if not stack or not job or job.stack_id != stack.id or (stack.owner_id != user.id and not _is_admin(user)):
        raise NotFoundError("Job not found")
    return _job_item(job)


# ---------- ทำ job ----------

def _revision(db: DbSession, stack: SensorstreamStack, number: Optional[int]) -> Optional[SensorstreamRevision]:
    if not number:
        return None
    return db.query(SensorstreamRevision).filter_by(stack_id=stack.id, revision=number).first()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _step(db: DbSession, job: SensorstreamJob, name: str, **fields) -> None:
    for s in job.steps:
        if s["name"] == name:
            s.update(fields)
    flag_modified(job, "steps")
    db.commit()


def _record(db: DbSession, stack: SensorstreamStack, kind: str, external_id: str) -> None:
    exists = db.query(SensorstreamResource).filter_by(stack_id=stack.id, kind=kind, external_id=external_id,
                                                      deleted_at=None).first()
    if not exists:
        db.add(SensorstreamResource(stack_id=stack.id, kind=kind, external_id=external_id))


def _stale(db: DbSession, stack: SensorstreamStack, kind: str, keep: set[str]) -> list[SensorstreamResource]:
    rows = db.query(SensorstreamResource).filter_by(stack_id=stack.id, kind=kind, deleted_at=None).all()
    return [r for r in rows if r.external_id not in keep]


def _payload_url(db: DbSession, stack: SensorstreamStack, revision: int) -> Optional[str]:
    """payload_url ของ revision ที่ deploy แล้ว (เก็บไว้ในขั้น workflow_json ของ job ที่สำเร็จ)"""
    jobs = (db.query(SensorstreamJob)
            .filter_by(stack_id=stack.id, kind="deploy", revision=revision, status="succeeded")
            .order_by(SensorstreamJob.created_at.desc()).all())
    for job in jobs:
        for s in job.steps:
            if s["name"] == "workflow_json" and s.get("payloadUrl"):
                return s["payloadUrl"]
    return None


def run_job(db: DbSession, job: SensorstreamJob, cloud) -> None:
    stack = db.get(SensorstreamStack, job.stack_id)
    rev = _revision(db, stack, job.revision)
    from_status = job.steps[0].get("from", "draft")
    job.status, job.started_at, job.error = "running", job.started_at or datetime.now(timezone.utc), None
    db.commit()

    state: dict = {}
    actions: dict[str, Callable[[], Optional[dict]]] = {
        "validate": lambda: _do_validate(stack, rev, state),
        "record": lambda: _do_record(db, stack, rev, state),
        "devices": lambda: _do_devices(db, stack, state),
        "lambda": lambda: _do_lambda(db, stack, state, cloud),
        "actions": lambda: _do_actions(db, stack, state, cloud),
        "workflow_json": lambda: _do_workflow_json(stack, state, cloud),
        "control": lambda: _do_control(db, stack, job, state, cloud),
    }
    for name in STEPS:
        _step(db, job, name, status="running", startedAt=_now())
        try:
            extra = actions[name]() or {}
        except Exception as e:  # noqa: BLE001  ขั้นไหนพังก็จบ job พร้อมเหตุผล
            db.rollback()
            message = f"{type(e).__name__}: {e}"[:500]
            _step(db, job, name, status="failed", finishedAt=_now(), error=message)
            job.status, job.error, job.finished_at = "failed", f"{name}: {message}", datetime.now(timezone.utc)
            # เคย deploy แล้ว = ตัวเดิมยังรันอยู่ คืนสถานะเดิม / ยังไม่เคย = failed
            stack.status = from_status if stack.deployed_revision and from_status in ("running", "paused", "stopped") \
                else "failed"
            db.commit()
            return
        _step(db, job, name, status="done", finishedAt=_now(), **extra)

    stack.deployed_revision = job.revision
    stack.status = from_status if from_status == "paused" else "running"
    job.status, job.finished_at = "succeeded", datetime.now(timezone.utc)
    db.commit()


def _do_validate(stack, rev, state) -> None:
    if rev is None:
        raise ValueError("Revision not found")
    graph = Graph.model_validate(rev.graph)
    payload, issues, interval = sensorstream_faasr.build(stack.slug, graph)
    if issues:
        raise ValueError(f"{len(issues)} issues: {issues[0].message}")
    rev.faasr_json = payload
    state.update(graph=graph, payload=payload, interval=interval)


def _do_record(db, stack, rev, state) -> dict:
    """จดชื่อของที่จะสร้างทั้งหมดก่อนสร้างจริง (ลบทีหลังได้ครบแม้พังกลางทาง)"""
    slug, payload = stack.slug, state["payload"]
    state["lambdas"] = {lambda_name(slug, a) for a in _actions_on(payload, "AWS")}
    state["workflows"] = {workflow_file(slug, a) for a in _actions_on(payload, "GH")}
    for name in state["lambdas"]:
        _record(db, stack, "lambda", name)
    for path in state["workflows"]:
        _record(db, stack, "gh_workflow", path)
    _record(db, stack, "workflow_json", stack_json_path(slug))
    _record(db, stack, "s3_prefix", f"stacks/{slug}/")
    for device in _device_names(state["graph"]):
        _record(db, stack, "mqtt_user", sensorstream_faasr.mqtt_user(slug, device))
    db.commit()
    return {"lambdas": sorted(state["lambdas"]), "workflows": sorted(state["workflows"])}


def _do_devices(db, stack, state) -> dict:
    """แถวอุปกรณ์ตามการ์ด device: ใหม่ = ยังไม่มีรหัส (ออกที่ credentials) / หายไป = ลบ (edge ถอดรหัสตอนเขียน control)"""
    names = set(_device_names(state["graph"]))
    rows = {d.name: d for d in db.query(SensorstreamDevice).filter_by(stack_id=stack.id).all()}
    for name in names - set(rows):
        db.add(SensorstreamDevice(stack_id=stack.id, name=name,
                                  mqtt_user=sensorstream_faasr.mqtt_user(stack.slug, name)))
    for name in set(rows) - names:
        db.delete(rows[name])
    for r in _stale(db, stack, "mqtt_user", {sensorstream_faasr.mqtt_user(stack.slug, n) for n in names}):
        r.deleted_at = datetime.now(timezone.utc)
    db.commit()
    return {"devices": sorted(names)}


def _do_lambda(db, stack, state, cloud) -> dict:
    if state["lambdas"]:
        image = cloud.lambda_image_uri()
        for name in sorted(state["lambdas"]):
            cloud.ensure_log_group(name)
            cloud.ensure_lambda(name, image)
    removed = []
    for r in _stale(db, stack, "lambda", state["lambdas"]):
        cloud.delete_lambda(r.external_id)
        r.deleted_at = datetime.now(timezone.utc)
        removed.append(r.external_id)
    db.commit()
    return {"removed": removed} if removed else None


def _do_actions(db, stack, state, cloud) -> dict:
    repo = f"{settings.SENSORSTREAM_GH_USER}/{settings.SENSORSTREAM_GH_REPO}"
    for path in sorted(state["workflows"]):
        action = path.rsplit("/", 1)[1][len(sensorstream_faasr.workflow_name(stack.slug)) + 1:-len(".yml")]
        cloud.put_file(repo, path, actions_yml(stack.slug, action).encode(), f"deploy {stack.slug}: {action}")
    removed = []
    for r in _stale(db, stack, "gh_workflow", state["workflows"]):
        cloud.delete_file(repo, r.external_id, f"remove {stack.slug}: {r.external_id}")
        r.deleted_at = datetime.now(timezone.utc)
        removed.append(r.external_id)
    db.commit()
    return {"removed": removed} if removed else None


def _do_workflow_json(stack, state, cloud) -> dict:
    repo, path = settings.SENSORSTREAM_STACKS_REPO, stack_json_path(stack.slug)
    body = (json.dumps(state["payload"], indent=2, ensure_ascii=False) + "\n").encode()
    commit = cloud.put_file(repo, path, body, f"deploy {stack.slug}")
    state["payload_url"] = f"{repo}/{commit}/{path}"
    return {"payloadUrl": state["payload_url"]}


def _do_control(db, stack, job, state, cloud) -> dict:
    target = job.steps[0].get("from")
    override = {stack.id: {"status": "paused" if target == "paused" else "running", "workflow": state["payload"],
                           "payload_url": state["payload_url"], "interval_seconds": state["interval"]}}
    generation = write_control(db, cloud, override)
    return {"generation": generation}


# ---------- control/stacks.json ----------

def build_control(db: DbSession, override: Optional[dict] = None) -> dict:
    """ทุก stack ที่ deploy แล้ว (running / paused / stopped) รูปแบบตาม docs/SENSORSTREAM_EDGE.md ข้อ 2"""
    override = override or {}
    stacks = []
    rows = db.query(SensorstreamStack).filter(SensorstreamStack.status.in_(
        ["running", "paused", "stopped", "deploying"])).order_by(SensorstreamStack.slug).all()
    for stack in rows:
        entry = override.get(stack.id)
        if entry is None:
            if not stack.deployed_revision:
                continue
            rev = _revision(db, stack, stack.deployed_revision)
            payload_url = _payload_url(db, stack, stack.deployed_revision)
            if not rev or not rev.faasr_json or not payload_url:
                continue
            status = stack.status
            if status == "deploying":   # deploy ใหม่ยังไม่จบ ตัวเดิมรันต่อด้วยสถานะก่อนกด
                job = (db.query(SensorstreamJob).filter_by(stack_id=stack.id, kind="deploy")
                       .order_by(SensorstreamJob.created_at.desc()).first())
                status = (job.steps[0].get("from") if job else None) or "running"
                if status not in ("running", "paused", "stopped"):
                    status = "running"
            _, _, interval = sensorstream_faasr.build(stack.slug, Graph.model_validate(rev.graph))
            entry = {"status": status, "workflow": rev.faasr_json, "payload_url": payload_url,
                     "interval_seconds": interval or sensorstream_faasr.MIN_INTERVAL}
        devices = (db.query(SensorstreamDevice).filter(SensorstreamDevice.stack_id == stack.id,
                                                       SensorstreamDevice.password_hash.isnot(None))
                   .order_by(SensorstreamDevice.name).all())
        stacks.append({"slug": stack.slug, **entry,
                       "devices": [{"name": d.name, "mqtt_user": d.mqtt_user, "password_hash": d.password_hash}
                                   for d in devices]})
    return {"version": 1, "generation": int(time.time() * 1000), "stacks": stacks}


def write_control(db: DbSession, cloud, override: Optional[dict] = None) -> int:
    """เขียนทีละคน (advisory lock) ไม่งั้นสองงานเขียนพร้อมกันแล้วตัวหลังทับของตัวแรกหาย"""
    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": CONTROL_LOCK_KEY})
    control = build_control(db, override)
    cloud.put_control(json.dumps(control, ensure_ascii=False).encode())
    return control["generation"]


# ---------- รหัสอุปกรณ์ ----------

def issue_credentials(db: DbSession, user: User, stack_id: UUID, name: str) -> DeviceCredentials:
    """ออกรหัส MQTT ใหม่ แสดงครั้งเดียว เก็บแค่ hash รหัสเดิมใช้ไม่ได้ทันทีที่ edge โหลด control ใหม่ (≤ 30 วิ)"""
    require_enabled()
    stack = _get(db, user, stack_id, edit=True)
    if stack.status in LOCKED:
        raise StackLockedError(f"Stack is {stack.status}, try again when it finishes")
    device = db.query(SensorstreamDevice).filter_by(stack_id=stack.id, name=name).first()
    if not device:
        raise NotFoundError("Device not found (deploy the stack first)")
    password = secrets.token_urlsafe(24)
    device.password_hash = mosquitto_hash(password)
    db.flush()
    if stack.deployed_revision and stack.status in ("running", "paused"):
        write_control(db, get_cloud())
    db.commit()
    return DeviceCredentials(device=device.name, mqtt_user=device.mqtt_user, password=password,
                             topic=f"sensors/{device.mqtt_user}/bear")
