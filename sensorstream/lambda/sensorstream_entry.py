"""ตัวรับคำสั่งของ Lambda: รัน faasr_entry.handler ใน process ใหม่ทุกครั้ง

FaaSr 2.1.0 เก็บของไว้ระดับ process ข้ามการเรียก:
- S3LogSender เป็น singleton ที่จำ payload ของการเรียกครั้งแรกไว้ตลอด
- add_s3_log_handler เพิ่ม handler เข้า root logger ทุกครั้งไม่เคยถอด
Lambda ใช้ process เดิมซ้ำเมื่อยังอุ่นอยู่ รอบที่สองจึงเขียน log ด้วย payload ของรอบก่อน
ซึ่งถูกตัด key ออกไปแล้วตอนสั่ง GitHub Actions (UseSecretStore) → KeyError: 'AccessKey'
แยก process ทำให้ทุกการเรียกเริ่มจากศูนย์เหมือนบน OpenWhisk และ GitHub Actions
"""

import multiprocessing


def _run(event):
    import faasr_entry

    faasr_entry.handler(event)


def handler(event, context=None):
    # spawn: เริ่ม interpreter ใหม่ ไม่สืบทอด module ที่ import ไว้ใน process แม่
    proc = multiprocessing.get_context("spawn").Process(target=_run, args=(event,))
    proc.start()
    proc.join()
    if proc.exitcode != 0:
        raise RuntimeError(f"faasr_entry exited with code {proc.exitcode}")
