"""
Sensorstream PR 4-7: pause / resume / stop / ลบ stack (cloud จำลอง ไม่แตะ AWS / GitHub จริง)
"""
import uuid

import pytest

from app.configs.settings import settings
from app.models.sensorstream import SensorstreamDevice, SensorstreamJob, SensorstreamResource, SensorstreamStack
from app.models.user import UserRole
from app.services import sensorstream_deploy as deploy
from tests.sensorstream.test_api import S, auth_settings, client, login  # noqa: F401  fixture
from tests.sensorstream.test_deploy import FakeCloud, deploy_now, make_stack, run


class FakeStore(FakeCloud):
    """FakeCloud + S3 แบบ dict (key → bytes)"""

    def __init__(self):
        super().__init__()
        self.objects: dict[str, bytes] = {}

    def list_prefixes(self, prefix):
        self._call("list_prefixes", prefix)
        return sorted({k[len(prefix):].split("/", 1)[0] for k in self.objects
                       if k.startswith(prefix) and "/" in k[len(prefix):]})

    def list_keys(self, prefix):
        self._call("list_keys", prefix)
        return sorted(k for k in self.objects if k.startswith(prefix))

    def get_object(self, key, tail_bytes=None):
        self._call("get_object", key)
        body = self.objects.get(key)
        return body[-tail_bytes:] if body is not None and tail_bytes else body

    def delete_prefix(self, prefix):
        self._call("delete_prefix", prefix)
        keys = [k for k in self.objects if k.startswith(prefix)]
        for k in keys:
            del self.objects[k]
        return len(keys)


@pytest.fixture
def cloud(monkeypatch):
    fake = FakeStore()
    monkeypatch.setattr(deploy, "get_cloud", lambda: fake)
    from app.services import sensorstream_lifecycle
    monkeypatch.setattr(sensorstream_lifecycle, "get_cloud", lambda: fake)
    monkeypatch.setattr(settings, "SENSORSTREAM_ENABLED", True)
    monkeypatch.setattr(settings, "SENSORSTREAM_AWS_ACCESS_KEY_ID", "AKIATEST")
    monkeypatch.setattr(settings, "SENSORSTREAM_AWS_SECRET_ACCESS_KEY", "secret-test")
    monkeypatch.setattr(settings, "SENSORSTREAM_GH_TOKEN", "ghp-test")
    return fake


def deployed(db, client, h, cloud, slug="capy"):
    sid = make_stack(db, client, h, slug)
    assert deploy_now(db, client, h, sid, cloud)["status"] == "succeeded"
    client.post(f"{S}/stacks/{sid}/devices/home-cam/credentials", headers=h)
    return sid


def status(client, h, sid):
    return client.get(f"{S}/stacks/{sid}", headers=h).json()["data"]["status"]


def entry(cloud, slug="capy"):
    return next((s for s in cloud.controls[-1]["stacks"] if s["slug"] == slug), None)


class TestStates:
    """Sensorstream pause / resume / stop"""

    def test_pause_resume_stop(self, db, client, cloud):
        """Each change updates the stack and the control file the edge reads"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        r = client.post(f"{S}/stacks/{sid}/pause", headers=h)
        assert r.status_code == 200 and r.json()["data"]["status"] == "paused"
        assert entry(cloud)["status"] == "paused" and len(entry(cloud)["devices"]) == 1

        assert client.post(f"{S}/stacks/{sid}/stop", headers=h).json()["data"]["status"] == "stopped"
        assert entry(cloud)["status"] == "stopped"   # edge-agent เอารหัสอุปกรณ์ออกเอง

        assert client.post(f"{S}/stacks/{sid}/resume", headers=h).json()["data"]["status"] == "running"
        assert entry(cloud)["status"] == "running" and len(entry(cloud)["devices"]) == 1

    def test_same_state_no_write(self, db, client, cloud):
        """Pressing pause twice writes the control file once"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        client.post(f"{S}/stacks/{sid}/pause", headers=h)
        before = len(cloud.controls)
        assert client.post(f"{S}/stacks/{sid}/pause", headers=h).status_code == 200
        assert len(cloud.controls) == before

    def test_rules(self, db, client, cloud):
        """Not deployed 400, stopped cannot pause 409, deploying 409, someone else's 404"""
        _, h = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        draft = make_stack(db, client, h, "draft")
        r = client.post(f"{S}/stacks/{draft}/pause", headers=h)
        assert r.status_code == 400 and r.json()["error"]["code"] == "stack_not_deployed"
        sid = deployed(db, client, h, cloud)
        assert client.post(f"{S}/stacks/{sid}/pause", headers=other).status_code == 404
        client.post(f"{S}/stacks/{sid}/stop", headers=h)
        r = client.post(f"{S}/stacks/{sid}/pause", headers=h)
        assert r.status_code == 409 and r.json()["error"]["code"] == "invalid_state"
        client.post(f"{S}/stacks/{sid}/deploy", headers=h)
        r = client.post(f"{S}/stacks/{sid}/resume", headers=h)
        assert r.status_code == 409 and r.json()["error"]["code"] == "stack_locked"

    def test_s3_down_changes_nothing(self, db, client, cloud):
        """Control write fails → 502 and the stack keeps its status"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        cloud.fail_on = "put_control"
        r = client.post(f"{S}/stacks/{sid}/pause", headers=h)
        assert r.status_code == 502 and "broke" not in r.text
        assert status(client, h, sid) == "running"

    def test_disabled(self, db, client):
        """Off by default"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        assert client.post(f"{S}/stacks/{sid}/pause", headers=h).status_code == 501


class TestDelete:
    """Sensorstream delete stack"""

    def delete(self, client, h, sid, name="capy"):
        return client.request("DELETE", f"{S}/stacks/{sid}", headers=h, json={"confirmName": name})

    def test_full_delete(self, db, client, cloud):
        """Every recorded piece is removed, data too, stack ends deleted and slug is free again"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        cloud.objects.update({"stacks/capy/summary.json": b"{}", "stacks/capy/raw/a.csv": b"x",
                              "FaaSrLog/sensorstream-capy/r1/fetch-data.txt": b"log",
                              "stacks/capybara/summary.json": b"{}", "raw/2026-12-20.csv": b"bear"})
        r = self.delete(client, h, sid)
        assert r.status_code == 202 and r.json()["data"]["kind"] == "delete"
        assert status(client, h, sid) == "deleting"
        run(db, cloud)
        job = client.get(f"{S}/stacks/{sid}/jobs/{r.json()['data']['id']}", headers=h)
        assert job.status_code == 200, job.text   # หน้าเว็บ poll จนเห็นว่าลบเสร็จ
        assert job.json()["data"]["status"] == "succeeded", job.json()["data"]["error"]
        assert [s["status"] for s in job.json()["data"]["steps"]] == ["done"] * 6
        _, other = login(db, UserRole.STUDENT)
        assert client.get(f"{S}/stacks/{sid}/jobs/{r.json()['data']['id']}", headers=other).status_code == 404

        assert entry(cloud) is None                       # edge ไม่มี stack นี้แล้ว (ปิดรหัสกล้อง)
        assert cloud.lambdas == {} and cloud.log_groups == set()
        assert ("Petewresker/sensorstream-faasr", ".github/workflows/sensorstream-capy-report.yml") not in cloud.files
        assert ("Petewresker/sensorstream-stacks", "stacks/capy.json") not in cloud.files
        assert set(cloud.objects) == {"stacks/capybara/summary.json", "raw/2026-12-20.csv"}
        stack = db.get(SensorstreamStack, uuid.UUID(sid))
        assert stack.status == "deleted"
        assert db.query(SensorstreamDevice).filter_by(stack_id=stack.id).count() == 0
        assert db.query(SensorstreamResource).filter_by(stack_id=stack.id, deleted_at=None).count() == 0
        assert client.get(f"{S}/stacks/{sid}", headers=h).status_code == 404
        assert all(s["id"] != sid for s in client.get(f"{S}/stacks", headers=h).json()["data"])
        again = client.post(f"{S}/stacks", headers=h, json={"name": "capy", "slug": "capy"})
        assert again.status_code == 201

    def test_confirm_name(self, db, client, cloud):
        """Wrong name 400, nothing queued"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        r = self.delete(client, h, sid, "Capy")
        assert r.status_code == 400 and r.json()["error"]["code"] == "confirm_name_mismatch"
        assert status(client, h, sid) == "running"

    def test_failure_then_retry(self, db, client, cloud):
        """Broken step leaves deleting + failed job; DELETE again finishes the rest"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        cloud.fail_on = "delete_file"
        r = self.delete(client, h, sid)
        run(db, cloud)
        job = db.get(SensorstreamJob, uuid.UUID(r.json()["data"]["id"]))
        assert job.status == "failed" and job.error.startswith("actions: RuntimeError")
        assert status(client, h, sid) == "deleting"
        assert entry(cloud) is None and cloud.lambdas == {}
        assert client.post(f"{S}/stacks/{sid}/deploy", headers=h).status_code == 409
        cloud.fail_on = None
        assert self.delete(client, h, sid).status_code == 202
        run(db, cloud)
        assert db.get(SensorstreamStack, uuid.UUID(sid)).status == "deleted"

    def test_draft_and_rules(self, db, client, cloud):
        """A draft deletes with no cloud pieces; deploying 409; second delete while queued 409; others 404"""
        _, h = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        draft = make_stack(db, client, h, "draft")
        assert self.delete(client, h, draft, "draft").status_code == 202
        assert self.delete(client, h, draft, "draft").status_code == 409   # job ยังรออยู่
        run(db, cloud)
        assert db.get(SensorstreamStack, uuid.UUID(draft)).status == "deleted"
        assert not any(c[0] in ("delete_lambda", "delete_file") for c in cloud.calls)

        sid = make_stack(db, client, h)
        assert self.delete(client, other, sid).status_code == 404
        db.get(SensorstreamStack, uuid.UUID(sid)).status = "deploying"
        db.commit()
        assert self.delete(client, h, sid).status_code == 409

    def test_never_touches_phase3(self, db, client, cloud):
        """A bear resource slipped into the table is refused, not deleted"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        db.add(SensorstreamResource(stack_id=uuid.UUID(sid), kind="lambda", external_id="sensorstream-bear-summarize"))
        db.commit()
        r = self.delete(client, h, sid)
        run(db, cloud)
        job = db.get(SensorstreamJob, uuid.UUID(r.json()["data"]["id"]))
        assert job.status == "failed" and "protected" in job.error
        assert not any("sensorstream-bear" in str(c) for c in cloud.calls)


class TestS3Guard:
    """Sensorstream S3 path guard"""

    @pytest.mark.parametrize("path", ["raw/2026-12-20.csv", "raw/", "control/stacks.json", "stacks/bear/summary.json",
                                      "FaaSrLog/sensorstream-bear/", "FaaSrLog/teddy-bear-watch/",
                                      "stacks/../raw/x", ""])
    def test_refuses_other_paths(self, path):
        """Only stacks/<slug>/ and FaaSrLog/sensorstream-<slug>/ can be read or deleted"""
        from app.adapters.sensorstream_cloud import CloudError, _safe_prefix
        with pytest.raises(CloudError):
            _safe_prefix(path)

    @pytest.mark.parametrize("prefix", ["stacks/capy", "stacks/", "FaaSrLog/sensorstream-capy"])
    def test_delete_needs_folder(self, prefix):
        """Delete refuses a prefix that could match another stack (stacks/capy → stacks/capybara)"""
        from app.adapters.sensorstream_cloud import CloudError, SensorstreamCloud
        cloud = object.__new__(SensorstreamCloud)   # ไม่สร้าง boto3 client
        with pytest.raises(CloudError):
            cloud.delete_prefix(prefix)
