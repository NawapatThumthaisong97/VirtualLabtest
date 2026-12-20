"""ของสำเร็จรูปที่ผู้ใช้ลากมาใช้ได้ (docs/SENSORSTREAM_API.md ข้อ 2.1)

ตรงกับโค้ดจริงใน sensorstream/functions/*.R และ sensorstream/camera/camera.py
ห้ามเพิ่มฟังก์ชัน / อุปกรณ์ที่ยังไม่มีโค้ด ทุก stack มี prefix ของตัวเอง ระบบใส่ให้ ผู้ใช้ไม่ต้องกรอก
"""
from app.schemas.sensorstream_schema import (
    Catalog, CatalogArgument, CatalogDevice, CatalogDeviceField, CatalogFunction,
)

FUNCTIONS = [
    CatalogFunction(
        name="fetch_data", action_name="fetch-data", title="Fetch data",
        description="รวม CSV ของวันนี้จาก bridge แล้วทำความสะอาด ต้องรันบน VM edge เพราะไฟล์อยู่ที่นั่น",
        platforms=["OW"],
        arguments=[
            CatalogArgument(name="device", type="string", required=True,
                            description="mqtt user ของอุปกรณ์ที่จะสรุป"),
        ],
        reads=["raw/<date>.csv"], writes=["clean/clean.csv", "clean/date.txt"],
    ),
    CatalogFunction(
        name="summarize", action_name="summarize", title="Summarize",
        description="อยู่กี่ % ขยับกี่ครั้ง หายช่วงไหน",
        platforms=["OW", "AWS"],
        arguments=[
            CatalogArgument(name="device", type="string", required=True,
                            description="mqtt user ของอุปกรณ์ที่จะสรุป"),
            CatalogArgument(name="interval_seconds", type="integer", required=False, default=5,
                            description="อุปกรณ์ส่งข้อความทุกกี่วินาที"),
        ],
        reads=["clean/clean.csv", "clean/date.txt"], writes=["summary.json", "history/<date>.json"],
    ),
    CatalogFunction(
        name="report", action_name="report", title="Report",
        description="ทำหน้า report.html จาก summary.json",
        platforms=["OW", "AWS", "GH"],
        arguments=[],
        reads=["summary.json"], writes=["report.html"],
    ),
]

DEVICES = [
    CatalogDevice(
        type="webcam-yolo", title="Webcam (YOLOv8n)",
        description="กล้องตรวจหาวัตถุด้วย YOLOv8n ภาพไม่ถูกบันทึกและไม่ออกจากเครื่อง ส่งแค่ผลเป็น JSON",
        topic="sensors/{user}/bear",
        message_fields=["ts", "bear", "conf", "x", "y", "moved"],
        fields=[
            CatalogDeviceField(name="DETECT_LABELS", type="string", default="teddy bear",
                               description="คลาสของ YOLO ที่นับว่าเจอ คั่นด้วย ,"),
            CatalogDeviceField(name="INTERVAL_SECONDS", type="number", default=5,
                               description="ส่งทุกกี่วินาที"),
        ],
    ),
]


def get_catalog() -> Catalog:
    return Catalog(functions=FUNCTIONS, devices=DEVICES)
