"""Sensorstream schemas (docs/SENSORSTREAM_API.md ข้อ 2) ตอบเป็น camelCase"""
from typing import Any, Literal, Optional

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
