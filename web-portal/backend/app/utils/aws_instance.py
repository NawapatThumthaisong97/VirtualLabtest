"""
เลือก EC2 ของ lab จาก CPU / RAM ที่ตั้งไว้ใน lab image — ใช้ทั้งตอน launch และตอนประมาณค่าใช้จ่าย

ไม่ปล่อยให้ SkyPilot เลือกเอง เพราะค่าเริ่มต้นดูแค่ตระกูล m / c / r (2 vCPU ได้ c6i.large $0.098)
ไม่เห็น t3a ที่ถูกกว่าครึ่ง ส่วน lab ใช้ CPU เป็นช่วงสั้น ๆ เข้ากับเครื่องแบบ burstable
"""
import re
from typing import NamedTuple, Optional

from app.configs.settings import settings


class InstanceType(NamedTuple):
    name: str
    vcpus: int
    memory_gb: int
    usd_per_hour: float


# on-demand ap-southeast-1 จาก catalog ของ SkyPilot 2026-12-17 เรียงถูก → แพง ทุกตัวเป็น x86 (AMI และ image ของ lab)
LAB_INSTANCES = (
    InstanceType("t3a.medium", 2, 4, 0.0472),
    InstanceType("t3a.large", 2, 8, 0.0944),
    InstanceType("t3a.xlarge", 4, 16, 0.1888),
    InstanceType("t3a.2xlarge", 8, 32, 0.3776),
)
# RAM ที่ Ubuntu + Docker + SkyPilot บนเครื่องใช้เอง (วัดจริงบน t3a.medium ~1.5 GB) ต้องเหลือนอกจากที่ lab ขอ
# เครื่อง 2 GB จึงไม่อยู่ในรายการ เหลือให้ lab ไม่ถึงครึ่ง GB
SYSTEM_MEMORY_GB = 2
DISK_USD_PER_GB_HOUR = 0.096 / 730   # gp3 ap-southeast-1


def amount(requirement: Optional[str], default: float) -> float:
    """"2+" / "4" / "0.5" → ตัวเลข"""
    match = re.search(r"\d+(?:\.\d+)?", requirement or "")
    return float(match.group()) if match else default


def pick_instance(lab_image) -> Optional[InstanceType]:
    """เครื่องถูกที่สุดที่พอกับ lab — None = ไม่มีเครื่องไหนใหญ่พอ"""
    cpus = amount(lab_image.cpu_requirement if lab_image else None, 2)
    memory_gb = amount(lab_image.memory_requirement if lab_image else None, 4) + SYSTEM_MEMORY_GB
    return next((i for i in LAB_INSTANCES if i.vcpus >= cpus and i.memory_gb >= memory_gb), None)


def hourly_price_usd(lab_image) -> float:
    """ค่าเครื่อง + ดิสก์ ต่อชั่วโมง ของ lab นี้ (None = lab ค่าเริ่มต้น 2 CPU / 4 GB)"""
    if settings.AWS_INSTANCE_TYPE:
        return settings.AWS_HOURLY_PRICE_USD
    instance = pick_instance(lab_image) or LAB_INSTANCES[-1]
    return instance.usd_per_hour + settings.AWS_DISK_SIZE * DISK_USD_PER_GB_HOUR
