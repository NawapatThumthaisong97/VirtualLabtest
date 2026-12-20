"""
Sensorstream Routes — backend ของหน้า Stream Designer (docs/SENSORSTREAM_API.md ข้อ 2)

PR 4-2a: มีครบทุกเส้นให้หน้าเว็บต่อได้ ใช้งานได้จริงแค่ catalog
เส้นอื่นตอบ 501 code "not_ready" พร้อมบอกว่าจะมาใน PR ไหน
"""
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status as http_status

from app.exceptions.domain import NotReadyError
from app.middlewares.auth import get_current_user
from app.middlewares.rbac import verify_permission
from app.schemas.response import ApiResponse
from app.schemas.sensorstream_schema import Catalog, CatalogDevice, CatalogFunction
from app.services import sensorstream_catalog

router = APIRouter(prefix="/v1/sensorstream", dependencies=[Depends(get_current_user)])
admin_read = APIRouter(prefix="/v1/admin/sensorstream",
                       dependencies=[Depends(verify_permission("monitoring:read:all"))])
admin_write = APIRouter(prefix="/v1/admin/sensorstream",
                        dependencies=[Depends(verify_permission("monitoring:write:all"))])

STACK = "/stacks/{stack_id}"


def ok(message: str, data) -> dict:
    return {"success": True, "message": message, "data": data}


def not_ready(pr: str):
    raise NotReadyError(f"Not implemented yet (PR {pr})")


# ---------- 2.1 ของสำเร็จรูป ----------

@router.get("/catalog", response_model=ApiResponse[Catalog], response_model_by_alias=True)
def catalog():
    """ฟังก์ชัน + อุปกรณ์ทั้งหมดในครั้งเดียว (หน้า Designer โหลดตอนเปิด)"""
    return ok("Catalog retrieved", sensorstream_catalog.get_catalog())


@router.get("/catalog/functions", response_model=ApiResponse[list[CatalogFunction]], response_model_by_alias=True)
def catalog_functions():
    """ฟังก์ชัน R ที่เลือกได้ + Arguments + แพลตฟอร์มที่รันได้"""
    return ok("Functions retrieved", sensorstream_catalog.get_catalog().functions)


@router.get("/catalog/devices", response_model=ApiResponse[list[CatalogDevice]], response_model_by_alias=True)
def catalog_devices():
    """ชนิดอุปกรณ์ + ค่าที่ต้องกรอก"""
    return ok("Devices retrieved", sensorstream_catalog.get_catalog().devices)


# ---------- 2.2 stack ----------

@router.get("/stacks")
def list_stacks():
    """stack ของฉัน + สถานะ"""
    not_ready("4-2b")


@router.post("/stacks", status_code=http_status.HTTP_201_CREATED)
def create_stack():
    """สร้าง stack จากกราฟ (draft)"""
    not_ready("4-2b")


@router.get(STACK)
def get_stack(stack_id: UUID):
    """กราฟ + สถานะ + revision ที่ deploy อยู่"""
    not_ready("4-2b")


@router.put(STACK)
def save_stack(stack_id: UUID):
    """บันทึกกราฟเป็น revision ใหม่"""
    not_ready("4-2b")


@router.post("/validate")
def validate_graph():
    """ตรวจกราฟที่ยังไม่บันทึก"""
    not_ready("4-3")


@router.post(STACK + "/validate")
def validate_stack(stack_id: UUID):
    """ตรวจ revision ล่าสุด"""
    not_ready("4-3")


@router.get(STACK + "/faasr-json")
def faasr_json(stack_id: UUID):
    """JSON ของ FaaSr ที่จะ deploy (ไม่มี key)"""
    not_ready("4-3")


# ---------- 2.3 วงจรชีวิต ----------

@router.post(STACK + "/deploy", status_code=http_status.HTTP_202_ACCEPTED)
def deploy(stack_id: UUID):
    """สร้าง/อัปเดตของทุกชิ้น ตอบ job id"""
    not_ready("4-6")


@router.post(STACK + "/pause")
def pause(stack_id: UUID):
    not_ready("4-7")


@router.post(STACK + "/resume")
def resume(stack_id: UUID):
    not_ready("4-7")


@router.post(STACK + "/stop")
def stop(stack_id: UUID):
    """pause + ปิดรหัส MQTT ของอุปกรณ์"""
    not_ready("4-7")


@router.delete(STACK, status_code=http_status.HTTP_202_ACCEPTED)
def delete_stack(stack_id: UUID):
    """ลบทุกชิ้น ต้องส่ง confirmName ตรงกับชื่อ stack"""
    not_ready("4-7")


@router.get(STACK + "/jobs/{job_id}")
def get_job(stack_id: UUID, job_id: UUID):
    """ความคืบหน้าของ deploy / ลบ ทีละขั้น"""
    not_ready("4-6")


# ---------- 2.4 รอบการทำงานและผลลัพธ์ ----------

@router.post(STACK + "/runs", status_code=http_status.HTTP_202_ACCEPTED)
def run_now(stack_id: UUID):
    not_ready("4-7")


@router.get(STACK + "/runs")
def list_runs(stack_id: UUID, limit: int = Query(20, ge=1, le=100)):
    not_ready("4-7")


@router.get(STACK + "/runs/{invocation_id}")
def get_run(stack_id: UUID, invocation_id: str):
    not_ready("4-7")


@router.get(STACK + "/results/summary")
def result_summary(stack_id: UUID):
    not_ready("4-7")


@router.get(STACK + "/results/report")
def result_report(stack_id: UUID):
    not_ready("4-7")


@router.get(STACK + "/results/history")
def result_history(stack_id: UUID, date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$")):
    not_ready("4-7")


# ---------- 2.5 อุปกรณ์ ----------

@router.get(STACK + "/devices")
def list_devices(stack_id: UUID):
    not_ready("4-7")


@router.post(STACK + "/devices/{name}/credentials")
def issue_credentials(stack_id: UUID, name: str):
    """ออกรหัส MQTT ใหม่ แสดงครั้งเดียว"""
    not_ready("4-7")


@router.get(STACK + "/devices/{name}/setup")
def device_setup(stack_id: UUID, name: str):
    """.env + คำสั่งรันกล้อง (ไม่มีรหัส)"""
    not_ready("4-7")


# ---------- 2.6 admin ----------

@admin_read.get("/stacks")
def admin_list_stacks():
    """ทุก stack ทุกคน"""
    not_ready("4-7")


@admin_write.post(STACK + "/pause")
def admin_pause(stack_id: UUID):
    not_ready("4-7")
