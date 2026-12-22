"""Sensorstream schemas (docs/SENSORSTREAM_API.md ข้อ 2) ตอบเป็น camelCase"""
from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import Field

from app.schemas.base import CamelModel

# ชื่อใน FaaSr: OW = OpenWhisk บน VM edge, AWS = Lambda, GH = GitHub Actions
Platform = Literal["OW", "AWS", "GH"]


class CatalogArgument(CamelModel):
    name: str
    type: Literal["string", "integer"]
    required: bool
    default: Optional[Any] = None
    description: str


class CatalogFunction(CamelModel):
    """ฟังก์ชัน R ที่ลากมาใช้ได้ platforms = ที่รันผ่านแล้วจริงใน Phase 2–3"""
    name: str                     # FunctionName ใน FaaSr
    action_name: str              # ชื่อ action (ห้ามมี _)
    title: str
    description: str
    platforms: list[Platform]
    arguments: list[CatalogArgument]
    reads: list[str]              # ไฟล์ใน datastore ที่อ่าน (ต่อจาก prefix ของ stack)
    writes: list[str]


class CatalogDeviceField(CamelModel):
    name: str                     # ชื่อตัวแปรใน .env ของอุปกรณ์
    type: Literal["string", "number"]
    default: Optional[Any] = None
    description: str


class CatalogDevice(CamelModel):
    type: str
    title: str
    description: str
    topic: str                    # {user} = mqtt_user ของอุปกรณ์
    message_fields: list[str]
    fields: list[CatalogDeviceField]


class Catalog(CamelModel):
    functions: list[CatalogFunction]
    devices: list[CatalogDevice]


# ---------- stack (PR 4-2b) ----------

# ชนิดการ์ดในหน้า Stream Designer (design-reference/StreamDesignerPage)
NodeKind = Literal["device", "broker", "bridge", "trigger", "github", "lambda", "openwhisk", "datastore"]
MAX_NODES = 50
MAX_EDGES = 100


class GraphNode(CamelModel):
    id: str = Field(min_length=1, max_length=40)
    kind: NodeKind
    x: float = 0
    y: float = 0
    name: str = Field("", max_length=80)
    props: dict[str, Any] = Field(default_factory=dict)


class GraphEdge(CamelModel):
    id: str = Field(min_length=1, max_length=40)
    from_: str = Field(alias="from")
    to: str


class Graph(CamelModel):
    nodes: list[GraphNode] = Field(default_factory=list, max_length=MAX_NODES)
    edges: list[GraphEdge] = Field(default_factory=list, max_length=MAX_EDGES)


class StackCreate(CamelModel):
    name: str = Field(min_length=1, max_length=80)
    slug: Optional[str] = Field(None, pattern=r"^[a-z0-9][a-z0-9-]{0,19}$")   # ไม่ใส่ = สร้างจากชื่อ
    graph: Graph = Field(default_factory=Graph)


class StackSave(CamelModel):
    name: Optional[str] = Field(None, min_length=1, max_length=80)
    graph: Graph
    # revision ที่หน้าเว็บแก้ต่อจาก ไม่ตรงกับล่าสุด = มีคนบันทึกทับไปแล้ว (409)
    base_revision: Optional[int] = None


class StackItem(CamelModel):
    id: UUID
    name: str
    slug: str
    status: str
    latest_revision: int
    deployed_revision: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class StackDetail(StackItem):
    owner_id: UUID
    graph: Graph


# ---------- validate (PR 4-3) ----------

class ValidationIssue(CamelModel):
    """ปัญหาหนึ่งข้อ nodeId / edgeId = การ์ดหรือเส้นที่ต้องแก้ (ไม่มี = ทั้ง stack)"""
    code: str
    message: str
    node_id: Optional[str] = None
    edge_id: Optional[str] = None


class ValidateRequest(CamelModel):
    graph: Graph
    slug: Optional[str] = Field(None, pattern=r"^[a-z0-9][a-z0-9-]{0,19}$")   # ไม่ใส่ = ใช้ "draft" ตรวจความยาวชื่อ


class ValidationResult(CamelModel):
    valid: bool
    issues: list[ValidationIssue]
    interval_seconds: Optional[int] = None
    faasr_json: Optional[dict[str, Any]] = None


# ---------- deploy (PR 4-6) ----------

class JobItem(CamelModel):
    """steps = [{name, status: pending/running/done/failed, startedAt, finishedAt, error, ...}]"""
    id: UUID
    stack_id: UUID
    kind: str
    revision: Optional[int] = None
    status: str
    steps: list[dict[str, Any]]
    error: Optional[str] = None
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    created_at: datetime


class DeviceCredentials(CamelModel):
    """แสดงครั้งเดียว backend เก็บแค่ hash"""
    device: str
    mqtt_user: str
    password: str
    topic: str


# ---------- วงจรชีวิต + ผลลัพธ์ (PR 4-7) ----------

class DeleteRequest(CamelModel):
    """พิมพ์ชื่อ stack ให้ตรงก่อนลบ (กันกดพลาด)"""
    confirm_name: str = Field(..., max_length=80)


class RunAction(CamelModel):
    """action หนึ่งตัวในรอบ: done = มีไฟล์ .done ของ FaaSr, log ผ่านการ mask แล้ว (เฉพาะตอนดูทีละรอบ)"""
    name: str
    done: bool
    log: Optional[str] = None


class RunItem(CamelModel):
    """status: succeeded = ครบทุก action / running / failed = ไม่ครบเกิน 15 นาที"""
    invocation_id: str
    started_at: Optional[datetime] = None
    status: Literal["succeeded", "running", "failed"]
    actions: list[RunAction]
