"""หยิบ job deploy ของ Sensorstream ที่รออยู่มาทำทีละตัว (แบบ scan_reconciler)

lock ถือบน connection แยก: backend หลายตัวก็มีคนทำแค่คนเดียว
ได้ lock แล้วเจอ job ที่ค้าง running = process เดิมตายกลางทาง → กลับไป queued ทำใหม่ (ทุกขั้นทำซ้ำได้)
"""
import asyncio
from typing import Optional

from sqlalchemy import text

from app.configs.db import SessionLocal, engine
from app.models.sensorstream import SensorstreamJob
from app.services import sensorstream_deploy, sensorstream_lifecycle
from app.utils.logger import logger

ADVISORY_LOCK_KEY = 880_004


def run_pending(db, cloud_factory=sensorstream_deploy.get_cloud) -> Optional[str]:
    """ทำ job ที่รอนานสุดหนึ่งตัว คืน "<job id> <status>" หรือ None ถ้าไม่มีงาน"""
    for job in db.query(SensorstreamJob).filter_by(status="running").all():
        logger.warning(f"[sensorstream] job {job.id} was left running, retrying")
        job.status = "queued"
    db.commit()
    job = (db.query(SensorstreamJob).filter_by(status="queued")
           .order_by(SensorstreamJob.created_at).first())
    if not job:
        return None
    if job.kind == "deploy":
        sensorstream_deploy.run_job(db, job, cloud_factory())
    elif job.kind == "delete":
        sensorstream_lifecycle.run_delete_job(db, job, cloud_factory())
    else:
        job.status, job.error = "failed", f"{job.kind} is not supported"
        db.commit()
    return f"{job.id} {job.status}"


def reconcile_once() -> Optional[str]:
    with engine.connect() as lock_conn:
        if not lock_conn.execute(text("SELECT pg_try_advisory_lock(:k)"), {"k": ADVISORY_LOCK_KEY}).scalar():
            return None
        try:
            db = SessionLocal()
            try:
                return run_pending(db)
            finally:
                db.close()
        finally:
            lock_conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": ADVISORY_LOCK_KEY})


async def run_sensorstream_reconciler(interval_seconds: int, stop: asyncio.Event) -> None:
    """boto3 / httpx เป็น blocking จึงรันใน thread ไม่ให้ event loop ของ FastAPI ค้าง"""
    logger.info(f"Sensorstream reconciler started (every {interval_seconds}s)")
    while not stop.is_set():
        try:
            result = await asyncio.to_thread(reconcile_once)
            if result:
                logger.info(f"Sensorstream job: {result}")
        except Exception as e:  # noqa: BLE001
            logger.warning(f"Sensorstream reconciler failed: {e}")
        try:
            await asyncio.wait_for(stop.wait(), timeout=interval_seconds)
        except asyncio.TimeoutError:
            pass
    logger.info("Sensorstream reconciler stopped")
