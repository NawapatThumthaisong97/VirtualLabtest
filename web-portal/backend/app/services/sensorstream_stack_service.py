"""Sensorstream stack: สร้าง / ดู / บันทึกกราฟ (docs/SENSORSTREAM_API.md ข้อ 2.2, PR 4-2b)

ตรงนี้ตรวจแค่โครงกราฟ (id ไม่ซ้ำ เส้นชี้การ์ดที่มีจริง) กฎ FaaSr ทั้งหมดอยู่ที่ validate (PR 4-3)
คนอื่นเรียก stack ที่ไม่ใช่ของตัวเอง = 404 ไม่บอกว่ามีอยู่ (admin ดูได้ทุกอันแต่แก้ไม่ได้)
"""
import re
import secrets
from typing import Optional
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.configs.settings import settings
from app.exceptions.domain import ConflictError, NotFoundError, ValidationError
from app.models.sensorstream import SensorstreamRevision, SensorstreamStack
from app.models.user import User, UserRole
from app.schemas.sensorstream_schema import (
    Graph, StackCreate, StackDetail, StackItem, StackSave, ValidateRequest, ValidationResult,
)
from app.services import sensorstream_faasr

# ชื่อที่ของจริงใช้อยู่แล้ว (Phase 3 ทำมือ: sensorstream-bear-*)
RESERVED_SLUGS = {"bear", "bridge", "control", "admin"}
# ระหว่างนี้ของจริงกำลังถูกสร้าง/ลบ ห้ามแก้กราฟ
LOCKED = {"deploying", "deleting", "deleted"}


class StackLimitError(ConflictError):
    code = "stack_limit"


class SlugTakenError(ConflictError):
    code = "slug_taken"


class RevisionConflictError(ConflictError):
    code = "revision_conflict"


class StackLockedError(ConflictError):
    code = "stack_locked"


class InvalidGraphError(ValidationError):
    code = "invalid_graph"


def _is_admin(user: User) -> bool:
    return user.role == UserRole.ADMIN or str(getattr(user.role, "value", user.role)).lower() == "admin"


def check_graph(graph: Graph) -> None:
    """โครงต้องถูกก่อนเก็บ: id การ์ด/เส้นไม่ซ้ำ เส้นชี้การ์ดที่มี ไม่ชี้ตัวเอง ไม่ซ้ำคู่"""
    ids = [n.id for n in graph.nodes]
    if len(ids) != len(set(ids)):
        raise InvalidGraphError("Duplicate node id")
    edge_ids = [e.id for e in graph.edges]
    if len(edge_ids) != len(set(edge_ids)):
        raise InvalidGraphError("Duplicate edge id")
    known, pairs = set(ids), set()
    for e in graph.edges:
        if e.from_ not in known or e.to not in known:
            raise InvalidGraphError(f"Edge {e.id} points to a missing node")
        if e.from_ == e.to:
            raise InvalidGraphError(f"Edge {e.id} points to itself")
        if (e.from_, e.to) in pairs:
            raise InvalidGraphError(f"Edge {e.id} duplicates another edge")
        pairs.add((e.from_, e.to))


def slug_from_name(name: str) -> str:
    """ชื่อ → slug (a-z0-9- ไม่เกิน 20) ชื่อไทยล้วนได้ "stack" แล้วต่อเลขสุ่มตอนชน"""
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:20].rstrip("-")
    return slug or "stack"


def _slug_used(db: DbSession, slug: str) -> bool:
    """stack ที่ลบแล้วไม่นับ (ชื่อกลับมาใช้ได้)"""
    return db.query(SensorstreamStack.id).filter(SensorstreamStack.slug == slug,
                                                 SensorstreamStack.status != "deleted").first() is not None


def _free_slug(db: DbSession, wanted: Optional[str], name: str) -> str:
    if wanted:
        if wanted in RESERVED_SLUGS or _slug_used(db, wanted):
            raise SlugTakenError(f"Slug '{wanted}' is already used")
        return wanted
    base = slug_from_name(name)
    if base not in RESERVED_SLUGS and not _slug_used(db, base):
        return base
    for _ in range(10):
        candidate = f"{base[:15].rstrip('-')}-{secrets.token_hex(2)}"
        if not _slug_used(db, candidate):
            return candidate
    raise SlugTakenError("Could not find a free slug, please choose one")


def _graph_of(db: DbSession, stack: SensorstreamStack) -> Graph:
    rev = db.query(SensorstreamRevision).filter_by(stack_id=stack.id, revision=stack.latest_revision).first()
    return Graph.model_validate(rev.graph) if rev else Graph()


def _detail(db: DbSession, stack: SensorstreamStack) -> StackDetail:
    return StackDetail(**StackItem.model_validate(stack).model_dump(), owner_id=stack.owner_id,
                       graph=_graph_of(db, stack))


def _add_revision(db: DbSession, stack: SensorstreamStack, graph: Graph, user: User) -> None:
    stack.latest_revision += 1
    db.add(SensorstreamRevision(stack_id=stack.id, revision=stack.latest_revision,
                                graph=graph.model_dump(by_alias=True), created_by=user.id))


def _get(db: DbSession, user: User, stack_id: UUID, *, edit: bool) -> SensorstreamStack:
    stack = db.get(SensorstreamStack, stack_id)
    if not stack or stack.status == "deleted":
        raise NotFoundError("Stack not found")
    if stack.owner_id != user.id and (edit or not _is_admin(user)):
        raise NotFoundError("Stack not found")
    return stack


def list_stacks(db: DbSession, user: User) -> list[StackItem]:
    rows = (db.query(SensorstreamStack)
            .filter(SensorstreamStack.owner_id == user.id, SensorstreamStack.status != "deleted")
            .order_by(SensorstreamStack.created_at.desc()).all())
    return [StackItem.model_validate(s) for s in rows]


def create_stack(db: DbSession, user: User, body: StackCreate) -> StackDetail:
    check_graph(body.graph)
    if not _is_admin(user):
        count = (db.query(SensorstreamStack)
                 .filter(SensorstreamStack.owner_id == user.id, SensorstreamStack.status != "deleted").count())
        if count >= settings.SENSORSTREAM_MAX_STACKS:
            raise StackLimitError(f"You can have at most {settings.SENSORSTREAM_MAX_STACKS} stacks")
    stack = SensorstreamStack(owner_id=user.id, name=body.name.strip(), slug=_free_slug(db, body.slug, body.name))
    db.add(stack)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise SlugTakenError("Slug is already used")
    _add_revision(db, stack, body.graph, user)
    db.commit()
    db.refresh(stack)
    return _detail(db, stack)


def get_stack(db: DbSession, user: User, stack_id: UUID) -> StackDetail:
    return _detail(db, _get(db, user, stack_id, edit=False))


def save_stack(db: DbSession, user: User, stack_id: UUID, body: StackSave) -> StackDetail:
    """บันทึกเป็น revision ใหม่เสมอ ตัวที่ deploy อยู่ไม่เปลี่ยนจนกว่าจะกด Deploy"""
    stack = _get(db, user, stack_id, edit=True)
    if stack.status in LOCKED:
        raise StackLockedError(f"Stack is {stack.status}, try again when it finishes")
    if body.base_revision is not None and body.base_revision != stack.latest_revision:
        raise RevisionConflictError(
            f"Stack was saved elsewhere (revision {stack.latest_revision}), reload before saving")
    check_graph(body.graph)
    if body.name:
        stack.name = body.name.strip()
    _add_revision(db, stack, body.graph, user)
    try:
        db.commit()
    except IntegrityError:  # บันทึกพร้อมกันสองที่ได้เลข revision เดียวกัน
        db.rollback()
        raise RevisionConflictError("Stack was saved elsewhere at the same time, reload before saving")
    db.refresh(stack)
    return _detail(db, stack)


# ---------- validate / faasr-json (PR 4-3) ----------

class StackInvalidError(ValidationError):
    code = "stack_invalid"


def _validate(slug: str, graph: Graph) -> ValidationResult:
    check_graph(graph)
    payload, issues, interval = sensorstream_faasr.build(slug, graph)
    return ValidationResult(valid=not issues, issues=issues, interval_seconds=interval, faasr_json=payload)


def validate_graph(body: ValidateRequest) -> ValidationResult:
    """ตรวจกราฟที่ยังไม่บันทึก (ปุ่ม Validate ระหว่างลาก)"""
    return _validate(body.slug or "draft", body.graph)


def validate_stack(db: DbSession, user: User, stack_id: UUID) -> ValidationResult:
    """ตรวจ revision ล่าสุด ผ่าน = เก็บ JSON ไว้กับ revision นั้น (deploy ใช้ตัวนี้)"""
    stack = _get(db, user, stack_id, edit=False)
    rev = db.query(SensorstreamRevision).filter_by(stack_id=stack.id, revision=stack.latest_revision).first()
    result = _validate(stack.slug, Graph.model_validate(rev.graph if rev else {}))
    if rev and stack.owner_id == user.id:
        rev.faasr_json = result.faasr_json
        db.commit()
    return result


def faasr_json(db: DbSession, user: User, stack_id: UUID) -> dict:
    """JSON ของ FaaSr ที่จะ deploy (ไม่มี key) กราฟยังมีปัญหา = 400 พร้อมข้อแรก"""
    stack = _get(db, user, stack_id, edit=False)
    result = _validate(stack.slug, _graph_of(db, stack))
    if not result.valid:
        first = result.issues[0]
        raise StackInvalidError(f"Fix the stack first ({len(result.issues)} issues): {first.message}")
    return result.faasr_json
