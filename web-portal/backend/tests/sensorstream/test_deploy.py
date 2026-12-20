"""
Sensorstream PR 4-6: deploy stack (cloud จำลอง ไม่แตะ AWS / GitHub จริง)
"""
import base64
import copy
import hashlib
import json
import uuid

import pytest

from app.configs.settings import settings
from app.models.sensorstream import SensorstreamDevice, SensorstreamJob, SensorstreamResource, SensorstreamStack
from app.models.user import UserRole
from app.services import sensorstream_deploy as deploy
from app.services.sensorstream_reconciler import run_pending
from tests.sensorstream.test_api import S, auth_settings, client, login  # noqa: F401  fixture
from tests.sensorstream.test_validate import PHASE3, node

IMAGE = "568318158381.dkr.ecr.us-east-1.amazonaws.com/sensorstream-faasr-lambda@sha256:abc"


class FakeCloud:
    def __init__(self):
        self.lambdas, self.log_groups, self.files, self.controls = {}, set(), {}, []
        self.calls, self.fail_on = [], None
        self.commits = 0

    def _call(self, name, *args):
        self.calls.append((name, *args))
        if self.fail_on == name:
            raise RuntimeError(f"{name} broke")

    def lambda_image_uri(self):
        self._call("lambda_image_uri")
        return IMAGE

    def ensure_log_group(self, fn):
        self._call("ensure_log_group", fn)
        self.log_groups.add(fn)

    def ensure_lambda(self, fn, image):
        self._call("ensure_lambda", fn, image)
        self.lambdas[fn] = image

    def delete_lambda(self, fn):
        self._call("delete_lambda", fn)
        self.lambdas.pop(fn, None)
        self.log_groups.discard(fn)

    def put_control(self, body):
        self._call("put_control")
        self.controls.append(json.loads(body))

    def put_file(self, repo, path, content, message):
        self._call("put_file", repo, path)
        self.commits += 1
        self.files[(repo, path)] = content
        return f"commit{self.commits}"

    def delete_file(self, repo, path, message):
        self._call("delete_file", repo, path)
        self.files.pop((repo, path), None)


@pytest.fixture
def cloud(monkeypatch):
    fake = FakeCloud()
    monkeypatch.setattr(deploy, "get_cloud", lambda: fake)
    monkeypatch.setattr(settings, "SENSORSTREAM_ENABLED", True)
    monkeypatch.setattr(settings, "SENSORSTREAM_AWS_ACCESS_KEY_ID", "AKIATEST")
    monkeypatch.setattr(settings, "SENSORSTREAM_AWS_SECRET_ACCESS_KEY", "secret-test")
    monkeypatch.setattr(settings, "SENSORSTREAM_GH_TOKEN", "ghp-test")
    return fake


def make_stack(db, client, h, slug="capy", graph=PHASE3):
    return client.post(f"{S}/stacks", headers=h, json={"name": slug, "slug": slug, "graph": graph}).json()["data"]["id"]


def run(db, cloud):
    return run_pending(db, lambda: cloud)


def deploy_now(db, client, h, sid, cloud):
    r = client.post(f"{S}/stacks/{sid}/deploy", headers=h)
    assert r.status_code == 202, r.text
    run(db, cloud)
    return client.get(f"{S}/stacks/{sid}/jobs/{r.json()['data']['id']}", headers=h).json()["data"]


def verify(line, password):
    _, _, it, salt, digest = line.split("$")
    return base64.b64encode(hashlib.pbkdf2_hmac("sha512", password.encode(), base64.b64decode(salt), int(it), 64)).decode() == digest


class TestDeploy:
    """Sensorstream deploy"""

    def test_disabled(self, db, client):
        """Deploy is off by default (no cloud calls)"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        r = client.post(f"{S}/stacks/{sid}/deploy", headers=h)
        assert r.status_code == 501 and r.json()["error"]["code"] == "sensorstream_disabled"

    def test_full_deploy(self, db, client, cloud):
        """Phase 3 graph: Lambda for summarize, Actions .yml for report, JSON + control, stack running"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        r = client.post(f"{S}/stacks/{sid}/deploy", headers=h)
        assert r.json()["data"]["status"] == "queued"
        assert client.get(f"{S}/stacks/{sid}", headers=h).json()["data"]["status"] == "deploying"
        run(db, cloud)
        job = client.get(f"{S}/stacks/{sid}/jobs/{r.json()['data']['id']}", headers=h).json()["data"]
        assert job["status"] == "succeeded", job
        assert [s["status"] for s in job["steps"]] == ["done"] * len(deploy.STEPS)

        assert cloud.lambdas == {"sensorstream-capy-summarize": IMAGE}
        assert cloud.log_groups == {"sensorstream-capy-summarize"}
        yml = cloud.files[("Petewresker/sensorstream-faasr", ".github/workflows/sensorstream-capy-report.yml")].decode()
        assert "name: sensorstream-capy-report" in yml and "group: sensorstream-capy-report" in yml
        assert "${{ secrets.S3_AccessKey }}" in yml and "permissions: {}" in yml
        payload = json.loads(cloud.files[("Petewresker/sensorstream-stacks", "stacks/capy.json")])
        assert payload["WorkflowName"] == "sensorstream-capy"

        control = cloud.controls[-1]
        assert control["version"] == 1 and isinstance(control["generation"], int)
        [entry] = control["stacks"]
        assert entry["slug"] == "capy" and entry["status"] == "running" and entry["interval_seconds"] == 300
        assert entry["payload_url"] == "Petewresker/sensorstream-stacks/commit2/stacks/capy.json"
        assert entry["workflow"] == payload and entry["devices"] == []   # ยังไม่ออกรหัส

        d = client.get(f"{S}/stacks/{sid}", headers=h).json()["data"]
        assert d["status"] == "running" and d["deployedRevision"] == 1
        kinds = {(r.kind, r.external_id) for r in db.query(SensorstreamResource).filter_by(stack_id=uuid.UUID(sid))}
        assert kinds == {("lambda", "sensorstream-capy-summarize"),
                         ("gh_workflow", ".github/workflows/sensorstream-capy-report.yml"),
                         ("workflow_json", "stacks/capy.json"), ("s3_prefix", "stacks/capy/"),
                         ("mqtt_user", "capy-home-cam")}

    def test_no_secrets_leave_backend(self, db, client, cloud):
        """Keys / tokens never appear in anything written to GitHub or S3"""
        _, h = login(db, UserRole.STUDENT)
        deploy_now(db, client, h, make_stack(db, client, h), cloud)
        written = b"".join(cloud.files.values()) + json.dumps(cloud.controls).encode()
        for value in (b"AKIATEST", b"secret-test", b"ghp-test"):
            assert value not in written

    def test_record_before_create(self, db, client, cloud):
        """Resources are recorded even when creating them fails"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        cloud.fail_on = "ensure_lambda"
        job = deploy_now(db, client, h, sid, cloud)
        assert job["status"] == "failed" and job["error"].startswith("lambda: RuntimeError")
        steps = {s["name"]: s["status"] for s in job["steps"]}
        assert steps["record"] == "done" and steps["lambda"] == "failed" and steps["actions"] == "pending"
        assert db.query(SensorstreamResource).filter_by(stack_id=uuid.UUID(sid), kind="lambda").count() == 1
        assert client.get(f"{S}/stacks/{sid}", headers=h).json()["data"]["status"] == "failed"
        assert cloud.controls == []
        cloud.fail_on = None   # กด Deploy ใหม่ได้
        assert deploy_now(db, client, h, sid, cloud)["status"] == "succeeded"

    def test_failed_redeploy_keeps_running(self, db, client, cloud):
        """A failed redeploy leaves the running stack as it was"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        deploy_now(db, client, h, sid, cloud)
        cloud.fail_on = "put_file"
        assert deploy_now(db, client, h, sid, cloud)["status"] == "failed"
        d = client.get(f"{S}/stacks/{sid}", headers=h).json()["data"]
        assert d["status"] == "running" and d["deployedRevision"] == 1

    def test_redeploy_removes_dropped_actions(self, db, client, cloud):
        """Moving summarize off Lambda deletes the Lambda it created (and only that)"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        deploy_now(db, client, h, sid, cloud)
        g = copy.deepcopy(PHASE3)
        node(g, "n5")["kind"] = "openwhisk"
        node(g, "n6")["kind"] = "openwhisk"
        client.put(f"{S}/stacks/{sid}", headers=h, json={"graph": g})
        job = deploy_now(db, client, h, sid, cloud)
        assert job["status"] == "succeeded"
        assert cloud.lambdas == {} and ("delete_lambda", "sensorstream-capy-summarize") in cloud.calls
        assert ("delete_file", "Petewresker/sensorstream-faasr", ".github/workflows/sensorstream-capy-report.yml") in cloud.calls
        live = db.query(SensorstreamResource).filter_by(stack_id=uuid.UUID(sid), kind="lambda", deleted_at=None).count()
        assert live == 0
        assert client.get(f"{S}/stacks/{sid}", headers=h).json()["data"]["deployedRevision"] == 2

    def test_never_touches_phase3(self, db, client, cloud):
        """No cloud call ever names sensorstream-bear-*"""
        _, h = login(db, UserRole.STUDENT)
        deploy_now(db, client, h, make_stack(db, client, h), cloud)
        assert not any("sensorstream-bear" in str(c) for c in cloud.calls)

    def test_resume_after_restart(self, db, client, cloud):
        """A job left running (backend died) is picked up again"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        jid = client.post(f"{S}/stacks/{sid}/deploy", headers=h).json()["data"]["id"]
        db.get(SensorstreamJob, uuid.UUID(jid)).status = "running"
        db.commit()
        run(db, cloud)
        assert db.get(SensorstreamJob, uuid.UUID(jid)).status == "succeeded"

    def test_request_rules(self, db, client, cloud):
        """Invalid stack 400, second deploy while queued 409, someone else's stack 404"""
        _, h = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        bad = client.post(f"{S}/stacks", headers=h, json={"name": "empty"}).json()["data"]["id"]
        assert client.post(f"{S}/stacks/{bad}/deploy", headers=h).status_code == 400
        sid = make_stack(db, client, h)
        assert client.post(f"{S}/stacks/{sid}/deploy", headers=other).status_code == 404
        assert client.post(f"{S}/stacks/{sid}/deploy", headers=h).status_code == 202
        r = client.post(f"{S}/stacks/{sid}/deploy", headers=h)
        assert r.status_code == 409   # deploying = locked
        assert client.put(f"{S}/stacks/{sid}", headers=h, json={"graph": PHASE3}).status_code == 409

    def test_control_has_all_deployed_stacks(self, db, client, cloud):
        """Control lists every deployed stack; drafts are left out; paused stays paused"""
        _, h = login(db, UserRole.STUDENT)
        a = make_stack(db, client, h, "capy")
        b = make_stack(db, client, h, "dog")
        make_stack(db, client, h, "draft")
        deploy_now(db, client, h, a, cloud)
        stack_a = db.get(SensorstreamStack, uuid.UUID(a))
        stack_a.status = "paused"
        db.commit()
        deploy_now(db, client, h, b, cloud)
        entries = {s["slug"]: s for s in cloud.controls[-1]["stacks"]}
        assert set(entries) == {"capy", "dog"}
        assert entries["capy"]["status"] == "paused" and entries["dog"]["status"] == "running"
        assert entries["capy"]["payload_url"].endswith("stacks/capy.json")
        assert cloud.controls[-1]["generation"] >= cloud.controls[0]["generation"]


class TestCredentials:
    """Sensorstream device credentials"""

    def test_issue(self, db, client, cloud):
        """Password shown once, only the hash is stored and sent to the edge"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        assert client.post(f"{S}/stacks/{sid}/devices/home-cam/credentials", headers=h).status_code == 404
        deploy_now(db, client, h, sid, cloud)
        r = client.post(f"{S}/stacks/{sid}/devices/home-cam/credentials", headers=h)
        d = r.json()["data"]
        assert r.status_code == 200 and d["mqttUser"] == "capy-home-cam" and d["topic"] == "sensors/capy-home-cam/bear"
        row = db.query(SensorstreamDevice).filter_by(stack_id=uuid.UUID(sid)).one()
        assert d["password"] not in row.password_hash and verify(row.password_hash, d["password"])
        [entry] = cloud.controls[-1]["stacks"]
        assert entry["devices"] == [{"name": "home-cam", "mqtt_user": "capy-home-cam",
                                     "password_hash": row.password_hash}]
        assert d["password"] not in json.dumps(cloud.controls)

    def test_reissue_replaces(self, db, client, cloud):
        """New password invalidates the old one"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h)
        deploy_now(db, client, h, sid, cloud)
        first = client.post(f"{S}/stacks/{sid}/devices/home-cam/credentials", headers=h).json()["data"]["password"]
        client.post(f"{S}/stacks/{sid}/devices/home-cam/credentials", headers=h)
        row = db.query(SensorstreamDevice).filter_by(stack_id=uuid.UUID(sid)).one()
        assert not verify(row.password_hash, first)

    def test_hash_matches_mosquitto(self):
        """Hash format is the one mosquitto_passwd 2.1.4 makes"""
        real = ("$7$20000$T2mAmNvyxhfwUEd7ZxZVxCknNCaYPgbh/8Zz7XQMruJ1dxeALRRGxZA/H5+r/wik880PjSdkwlEwT28ECDYdAQ==$"
                "x8NssfrkVGvMNz8tTc8w28L3xuH87CgGRtu+RdpRrEupJ1HaD6j8W0jMpX3JueC8YL9Zd1SgDMILmM6nXQazSA==")
        salt = base64.b64decode(real.split("$")[3])
        assert deploy.mosquitto_hash("secret123", salt=salt) == real
