"""เครื่อง + ราคาที่ติดมากับ lab image (หน้า Lab list / Schedule Lab คำนวณค่าใช้จ่ายต่อคาบ)"""
import pytest

from app.configs.settings import settings
from app.schemas.lab_image_schema import LabImageResponse

BASE = dict(
    id="00000000-0000-0000-0000-000000000001", course_id="00000000-0000-0000-0000-000000000002", repository="vlab/a",
    tag="v1", image_digest=None, size_mb=1, description=None, disk_size=50, lifespan_minutes=120, exposed_ports=[],
    entrypoint_script=None, workdir=None, env_vars=None, status="approved", scan_status="passed", scan_attempts=1,
    scan_summary=None, archive_uploaded_at=None, scan_started_at=None, scan_finished_at=None, created_at="2026-12-17T00:00:00Z",
)


def machine(cpu, memory):
    image = LabImageResponse(**BASE, cpu_requirement=cpu, memory_requirement=memory)
    return image.model_dump(by_alias=True)["machine"]


@pytest.fixture(autouse=True)
def auto_instance(monkeypatch):
    monkeypatch.setattr(settings, "AWS_INSTANCE_TYPE", None)


def test_follows_the_lab_size():
    small, big = machine("2+", "4+"), machine("4+", "8+")
    assert small["instanceType"] == "t3a.large" and big["instanceType"] == "t3a.xlarge"
    assert small["usdPerHour"] == pytest.approx(0.0944 + 30 * 0.096 / 730, abs=1e-4)
    assert big["usdPerHour"] > small["usdPerHour"]
    assert small["prelaunchMinutes"] == settings.PRELAUNCH_LEAD_MINUTES


def test_fixed_instance_type_uses_its_price(monkeypatch):
    monkeypatch.setattr(settings, "AWS_INSTANCE_TYPE", "m7i-flex.large")
    assert machine("2+", "4+")["instanceType"] == "m7i-flex.large"
    assert machine("2+", "4+")["usdPerHour"] == settings.AWS_HOURLY_PRICE_USD


def test_too_big_has_no_machine():
    assert machine("64+", "512+") is None
