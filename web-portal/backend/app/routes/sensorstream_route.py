"""
Sensorstream Routes — backend ของหน้า Stream Designer (docs/SENSORSTREAM_API.md ข้อ 2)

PR 4-2a: มีครบทุกเส้นให้หน้าเว็บต่อได้ / PR 4-2b: catalog + สร้าง / ดู / บันทึก stack / PR 4-3: validate + faasr-json / PR 4-6: deploy + job + ออกรหัสอุปกรณ์
PR 4-7: pause / resume / stop / ลบ + รอบที่รัน / ผลลัพธ์
เส้นที่เหลือ (สั่งรันทันที, รายการอุปกรณ์ / setup, admin) ตอบ 501 code "not_ready" ทำหลัง Phase 4
"""
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status as http_status
from sqlalchemy.orm import Session

from app.configs.db import get_db

from app.exceptions.domain import NotReadyError
from app.middlewares.auth import get_current_user
from app.middlewares.rbac import verify_permission
from app.models.user import User
from app.schemas.response import ApiResponse
from app.schemas.sensorstream_schema import (
    Catalog, CatalogDevice, CatalogFunction, StackCreate, StackDetail, StackItem, StackSave,
    DeleteRequest, DeviceCredentials, JobItem, RunItem, ValidateRequest, ValidationResult,
)
from app.services import (
    sensorstream_catalog, sensorstream_deploy as deploys, sensorstream_lifecycle as lifecycle,
    sensorstream_results as results, sensorstream_stack_service as stacks,
)

router = APIRouter(prefix="/v1/sensorstream", dependencies=[Depends(get_current_user)])
admin_read = APIRouter(prefix="/v1/admin/sensorstream",
                       dependencies=[Depends(verify_permission("monitoring:read:all"))])
admin_write = APIRouter(prefix="/v1/admin/sensorstream",
                        dependencies=[Depends(verify_permission("monitoring:write:all"))])

STACK = "/stacks/{stack_id}"
LATER = "after Phase 4"


def ok(message: str, data) -> dict:
    return {"success": True, "message": message, "data": data}


def not_ready(when: str):
    raise NotReadyError(f"Not implemented yet ({when})")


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

@router.get("/stacks", response_model=ApiResponse[list[StackItem]], response_model_by_alias=True)
def list_stacks(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """stack ของฉัน + สถานะ (ไม่รวมที่ลบแล้ว)"""
    return ok("Stacks retrieved", stacks.list_stacks(db, user))


@router.post("/stacks", status_code=http_status.HTTP_201_CREATED,
             response_model=ApiResponse[StackDetail], response_model_by_alias=True)
def create_stack(body: StackCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """สร้าง stack (draft) + revision 1 ไม่ใส่ slug = สร้างจากชื่อ"""
    return ok("Stack created", stacks.create_stack(db, user, body))


@router.get(STACK, response_model=ApiResponse[StackDetail], response_model_by_alias=True)
def get_stack(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """กราฟล่าสุด + สถานะ + revision ที่ deploy อยู่"""
    return ok("Stack retrieved", stacks.get_stack(db, user, stack_id))


@router.put(STACK, response_model=ApiResponse[StackDetail], response_model_by_alias=True)
def save_stack(stack_id: UUID, body: StackSave, db: Session = Depends(get_db),
               user: User = Depends(get_current_user)):
    """บันทึกกราฟเป็น revision ใหม่ (ส่ง baseRevision มาด้วยกันบันทึกทับกัน)"""
    return ok("Stack saved", stacks.save_stack(db, user, stack_id, body))


@router.post("/validate", response_model=ApiResponse[ValidationResult], response_model_by_alias=True)
def validate_graph(body: ValidateRequest):
    """ตรวจกราฟที่ยังไม่บันทึก คืนปัญหาทีละการ์ด/เส้น + JSON ของ FaaSr ถ้าผ่าน"""
    return ok("Graph checked", stacks.validate_graph(body))


@router.post(STACK + "/validate", response_model=ApiResponse[ValidationResult], response_model_by_alias=True)
def validate_stack(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """ตรวจ revision ล่าสุด ผ่านแล้วเก็บ JSON ไว้กับ revision"""
    return ok("Stack checked", stacks.validate_stack(db, user, stack_id))


@router.get(STACK + "/faasr-json", response_model=ApiResponse[dict], response_model_by_alias=True)
def faasr_json(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """JSON ของ FaaSr ที่จะ deploy (ไม่มี key)"""
    return ok("FaaSr JSON built", stacks.faasr_json(db, user, stack_id))


# ---------- 2.3 วงจรชีวิต ----------

@router.post(STACK + "/deploy", status_code=http_status.HTTP_202_ACCEPTED,
             response_model=ApiResponse[JobItem], response_model_by_alias=True)
def deploy(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """สร้าง/อัปเดตของทุกชิ้นจาก revision ล่าสุด ทำเบื้องหลัง ดูความคืบหน้าที่ jobs/{jobId}"""
    return ok("Deploy queued", deploys.request_deploy(db, user, stack_id))


@router.post(STACK + "/pause", response_model=ApiResponse[StackItem], response_model_by_alias=True)
def pause(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """หยุดสั่ง workflow อุปกรณ์ยังส่งข้อมูลได้"""
    return ok("Stack paused", lifecycle.change_state(db, user, stack_id, "pause"))


@router.post(STACK + "/resume", response_model=ApiResponse[StackItem], response_model_by_alias=True)
def resume(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """กลับมาสั่งทุกรอบ (จาก paused / stopped)"""
    return ok("Stack resumed", lifecycle.change_state(db, user, stack_id, "resume"))


@router.post(STACK + "/stop", response_model=ApiResponse[StackItem], response_model_by_alias=True)
def stop(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """pause + ปิดรหัส MQTT ของอุปกรณ์"""
    return ok("Stack stopped", lifecycle.change_state(db, user, stack_id, "stop"))


@router.delete(STACK, status_code=http_status.HTTP_202_ACCEPTED,
               response_model=ApiResponse[JobItem], response_model_by_alias=True)
def delete_stack(stack_id: UUID, body: DeleteRequest, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    """ลบทุกชิ้น ต้องส่ง confirmName ตรงกับชื่อ stack ทำเบื้องหลัง ดูความคืบหน้าที่ jobs/{jobId}"""
    return ok("Delete queued", lifecycle.request_delete(db, user, stack_id, body.confirm_name))


@router.get(STACK + "/jobs/{job_id}", response_model=ApiResponse[JobItem], response_model_by_alias=True)
def get_job(stack_id: UUID, job_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """ความคืบหน้าของ deploy / ลบ ทีละขั้น"""
    return ok("Job retrieved", deploys.get_job(db, user, stack_id, job_id))


# ---------- 2.4 รอบการทำงานและผลลัพธ์ ----------

@router.post(STACK + "/runs", status_code=http_status.HTTP_202_ACCEPTED)
def run_now(stack_id: UUID):
    not_ready(LATER)


@router.get(STACK + "/runs", response_model=ApiResponse[list[RunItem]], response_model_by_alias=True)
def list_runs(stack_id: UUID, limit: int = Query(20, ge=1, le=100), db: Session = Depends(get_db),
              user: User = Depends(get_current_user)):
    """รอบล่าสุดก่อน สถานะรวมจากไฟล์ .done ของ FaaSr"""
    return ok("Runs retrieved", results.list_runs(db, user, stack_id, limit))


@router.get(STACK + "/runs/{invocation_id}", response_model=ApiResponse[RunItem], response_model_by_alias=True)
def get_run(stack_id: UUID, invocation_id: str, db: Session = Depends(get_db),
            user: User = Depends(get_current_user)):
    """ทีละ action: done ไหม + log (mask แล้ว ท้ายไฟล์ 20 KB)"""
    return ok("Run retrieved", results.get_run(db, user, stack_id, invocation_id))


@router.get(STACK + "/results/summary", response_model=ApiResponse[dict])
def result_summary(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """summary.json ล่าสุด (ชื่อฟิลด์ตามที่ summarize เขียน)"""
    return ok("Summary retrieved", results.summary(db, user, stack_id))


@router.get(STACK + "/results/report", response_class=Response)
def result_report(stack_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """report.html ล่าสุด แสดงใน iframe sandbox (ห้ามรันสคริปต์ / ห้ามแตะ origin ของเว็บ)"""
    return Response(results.report(db, user, stack_id), media_type="text/html; charset=utf-8", headers={
        "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    })


@router.get(STACK + "/results/history", response_model=ApiResponse[dict])
def result_history(stack_id: UUID, date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
                   db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """สรุปของวันนั้น"""
    return ok("History retrieved", results.history(db, user, stack_id, date))


# ---------- 2.5 อุปกรณ์ ----------

@router.get(STACK + "/devices")
def list_devices(stack_id: UUID):
    not_ready(LATER)


@router.post(STACK + "/devices/{name}/credentials", response_model=ApiResponse[DeviceCredentials],
             response_model_by_alias=True)
def issue_credentials(stack_id: UUID, name: str, db: Session = Depends(get_db),
                      user: User = Depends(get_current_user)):
    """ออกรหัส MQTT ใหม่ แสดงครั้งเดียว (เก็บแค่ hash) รหัสเดิมใช้ไม่ได้อีก"""
    return ok("Credentials issued", deploys.issue_credentials(db, user, stack_id, name))


@router.get(STACK + "/devices/{name}/setup")
def device_setup(stack_id: UUID, name: str):
    """.env + คำสั่งรันกล้อง (ไม่มีรหัส)"""
    not_ready(LATER)


# ---------- 2.6 admin ----------

@admin_read.get("/stacks")
def admin_list_stacks():
    """ทุก stack ทุกคน"""
    not_ready(LATER)


@admin_write.post(STACK + "/pause")
def admin_pause(stack_id: UUID):
    not_ready(LATER)
