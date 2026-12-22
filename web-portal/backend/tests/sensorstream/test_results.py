"""
Sensorstream PR 4-7: รอบที่รัน + ผลลัพธ์ (S3 จำลอง)
"""
import json
from datetime import datetime, timedelta, timezone

import pytest

from app.models.user import UserRole
from tests.sensorstream.test_api import S, auth_settings, client, login  # noqa: F401  fixture
from tests.sensorstream.test_deploy import make_stack
from tests.sensorstream.test_lifecycle import cloud, deployed  # noqa: F401  fixture

ROOT = "FaaSrLog/sensorstream-capy"
ACTIONS = ["fetch-data", "summarize", "report"]


def add_run(cloud, run_id, done=ACTIONS, logs=None):
    inner = run_id.replace("-", "").replace("T", "")[:12]
    for a in done:
        cloud.objects[f"{ROOT}/{run_id}/{inner}/function_completions/{a}.done"] = b"TRUE"
    for a, text in (logs or {}).items():
        cloud.objects[f"{ROOT}/{run_id}/{inner}/{a}.txt"] = text.encode()


def stamp(minutes_ago):
    return (datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)).strftime("%Y-%m-%dT%H-%M-%S")


class TestRuns:
    """Sensorstream runs"""

    def test_list(self, db, client, cloud):
        """Newest first; all .done = succeeded, missing recent = running, missing old = failed"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        ok, running, failed = stamp(30), stamp(2), stamp(60)
        add_run(cloud, ok)
        add_run(cloud, running, done=["fetch-data"])
        add_run(cloud, failed, done=["fetch-data", "summarize"])
        cloud.objects["FaaSrLog/sensorstream-capybara/x/y.done"] = b"TRUE"   # stack อื่น
        r = client.get(f"{S}/stacks/{sid}/runs", headers=h)
        assert r.status_code == 200
        runs = r.json()["data"]
        assert [x["invocationId"] for x in runs] == [running, ok, failed]
        assert [x["status"] for x in runs] == ["running", "succeeded", "failed"]
        assert [a["name"] for a in runs[2]["actions"]] == ACTIONS
        assert runs[2]["actions"][2] == {"name": "report", "done": False, "log": None}
        assert len(client.get(f"{S}/stacks/{sid}/runs?limit=1", headers=h).json()["data"]) == 1

    def test_not_deployed(self, db, client, cloud):
        """Draft has no runs (no S3 call)"""
        _, h = login(db, UserRole.STUDENT)
        sid = make_stack(db, client, h, "draft")
        assert client.get(f"{S}/stacks/{sid}/runs", headers=h).json()["data"] == []
        assert not any(c[0] == "list_prefixes" for c in cloud.calls)

    def test_detail_masks_log(self, db, client, cloud):
        """One run: per-action logs, secrets and e-mails masked"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        run_id = stamp(5)
        add_run(cloud, run_id, logs={"fetch-data": "start\nkey AKIAABCDEFGHIJKLMNOP\nSecretKey=abc123xyz\n"
                                                   "mail pete@tu.ac.th\nfetch_data: 120 rows",
                                     "summarize": "token: ghp_" + "a" * 36})
        d = client.get(f"{S}/stacks/{sid}/runs/{run_id}", headers=h).json()["data"]
        assert d["status"] == "succeeded"
        log = d["actions"][0]["log"]
        assert "120 rows" in log and "AKIAABCDEFGHIJKLMNOP" not in log and "abc123xyz" not in log
        assert "pete@tu.ac.th" not in log
        assert "ghp_" not in d["actions"][1]["log"]
        assert d["actions"][2]["log"] is None

    @pytest.mark.parametrize("bad", ["a.b", "-x", "x" * 65, "%2e%2e"])
    def test_bad_run_id(self, db, client, cloud, bad):
        """Run id cannot leave the stack folder"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        r = client.get(f"{S}/stacks/{sid}/runs/{bad}", headers=h)
        assert r.status_code in (400, 404) and not any(c[0] == "list_keys" and ".." in c[1] for c in cloud.calls)

    def test_run_not_found(self, db, client, cloud):
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        r = client.get(f"{S}/stacks/{sid}/runs/2026-01-01T00-00-00", headers=h)
        assert r.status_code == 404 and r.json()["error"]["code"] == "run_not_found"


class TestResults:
    """Sensorstream results"""

    def test_summary_and_history(self, db, client, cloud):
        """JSON comes back as written by summarize (field names untouched)"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        r = client.get(f"{S}/stacks/{sid}/results/summary", headers=h)
        assert r.status_code == 404 and r.json()["error"]["code"] == "no_result"
        summary = {"date": "2026-12-20", "device": "capy-home-cam", "present_pct": 38.2, "missing": []}
        cloud.objects["stacks/capy/summary.json"] = json.dumps(summary).encode()
        cloud.objects["stacks/capy/history/2026-12-20.json"] = json.dumps(summary).encode()
        assert client.get(f"{S}/stacks/{sid}/results/summary", headers=h).json()["data"] == summary
        r = client.get(f"{S}/stacks/{sid}/results/history?date=2026-12-20", headers=h)
        assert r.json()["data"]["present_pct"] == 38.2
        assert client.get(f"{S}/stacks/{sid}/results/history?date=../../x", headers=h).status_code in (400, 422)

    def test_report_sandboxed(self, db, client, cloud):
        """report.html is served with a sandbox CSP so it cannot run scripts on our origin"""
        _, h = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        cloud.objects["stacks/capy/report.html"] = "<html><b>38.2%</b><script>alert(1)</script></html>".encode()
        r = client.get(f"{S}/stacks/{sid}/results/report", headers=h)
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
        csp = r.headers["content-security-policy"]
        assert csp.startswith("sandbox") and "script-src" not in csp and "default-src 'none'" in csp
        assert r.headers["x-content-type-options"] == "nosniff"

    def test_owner_only(self, db, client, cloud):
        """Someone else's stack 404"""
        _, h = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        sid = deployed(db, client, h, cloud)
        for path in ("runs", "results/summary", "results/report"):
            assert client.get(f"{S}/stacks/{sid}/{path}", headers=other).status_code == 404
