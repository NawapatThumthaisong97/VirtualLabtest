"""
Shipping the web security log: portal VM -> web-ingest -> NATS -> aggregator -> VictoriaLogs
"""
import json
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[4]
LAYER3 = REPO_ROOT / "k8s" / "siem" / "layer3-processing"
WEB = REPO_ROOT / "web-portal"


def load(path: Path):
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def aggregator() -> dict:
    return yaml.safe_load(load(LAYER3 / "01-vector-aggregator-configmap.yaml")["data"]["vector-aggregator.yaml"])


def run_vrl(tmp_path: Path, source: str, event: dict) -> dict:
    (tmp_path / "prog.vrl").write_text(source, encoding="utf-8")
    (tmp_path / "in.json").write_text(json.dumps(event), encoding="utf-8")
    res = subprocess.run(
        ["docker", "run", "--rm", "-v", f"{tmp_path}:/t:ro", "timberio/vector:0.42.0-debian",
         "vrl", "--program", "/t/prog.vrl", "--input", "/t/in.json", "--print-object"],
        capture_output=True, text=True, encoding="utf-8",
    )
    assert res.returncode == 0, res.stderr
    return json.loads(res.stdout)


class TestIsolation:
    """Turning web shipping off changes nothing"""

    def test_base_compose_has_no_siem_parts(self):
        """The production compose file runs without the shipper or its variables"""
        text = (WEB / "docker-compose.prod.yml").read_text(encoding="utf-8")
        assert "SIEM_WEB_INGEST" not in text and "web-log-shipper" not in text

    def test_ansible_is_off_without_a_token(self):
        """The override file is only used when a token is set"""
        defaults = load(REPO_ROOT / "ansible/roles/web-service/defaults/main.yml")
        assert "default('')" in defaults["webservice_siem_web_ingest_token"]
        assert "if webservice_siem_web_ingest_token" in defaults["webservice_compose_files"]

    def test_web_ingest_requires_its_own_secret(self):
        """web-ingest cannot start without a token, and shares no secret with other components"""
        docs = list(yaml.safe_load_all((LAYER3 / "03-web-ingest.yaml").read_text(encoding="utf-8")))
        container = next(d for d in docs if d["kind"] == "Deployment")["spec"]["template"]["spec"]["containers"][0]
        (env,) = container["env"]
        assert env["valueFrom"]["secretKeyRef"] == {"name": "siem-web-ingest", "key": "token"}

    def test_web_requests_skip_postgres_and_s3(self):
        """Web requests go to VictoriaLogs only"""
        cfg = aggregator()
        assert '&& .eventType != "WEB_REQUEST"' in cfg["transforms"]["filter_control_plane_events"]["condition"]
        assert cfg["sinks"]["aws_s3_cold_storage_parquet"]["inputs"] == ["exclude_web_requests"]
        assert cfg["sinks"]["victorialogs_hot_storage"]["inputs"] == ["ecs_normalize_and_enrich"]


    def test_shipper_does_not_hold_back_the_last_events(self):
        """A Vector disk buffer can hold the end of a burst until the next event; the log file is the buffer instead"""
        cfg = load(WEB / "siem/vector.yaml")
        sink = cfg["sinks"]["web_ingest"]
        assert "buffer" not in sink  # memory, block when full
        assert sink["acknowledgements"] == {"enabled": True}
        assert cfg["sources"]["backend_security_log"]["include"] == ["/var/log/vlab/security.jsonl*"]


@pytest.mark.skipif(not shutil.which("docker"), reason="needs Docker for the Vector binary")
class TestAggregator:
    """Aggregator transform, run by the real Vector binary"""

    def test_web_request_keeps_http_fields_and_cannot_fake_a_cluster_alert(self, tmp_path):
        """HTTP fields survive; an IOC string in a URL does not become a container alert"""
        event = {
            "source": "web-portal-backend", "category": "INFRASTRUCTURE", "eventType": "WEB_REQUEST",
            "severity": "INFO", "message": "GET /etc/shadow 404", "_time": "2026-12-24T10:00:00+00:00",
            "metadata": {"http": {"client_ip": "100.64.0.9", "status": 404, "attack": ["traversal"]}},
        }
        out = run_vrl(tmp_path, aggregator()["transforms"]["ecs_normalize_and_enrich"]["source"], event)
        assert out["metadata"]["http"] == event["metadata"]["http"]
        assert out["metadata"]["ecs"]["source"]["ip"] == "100.64.0.9"
        assert out["_time"] == event["_time"]  # ส่งช้าหลัง SIEM ล่ม ต้องไม่กองรวมเป็นเวลาเดียว
        assert out["category"] == "INFRASTRUCTURE" and out["severity"] == "INFO"

    def test_image_scan_event_cannot_fake_a_cluster_alert(self, tmp_path):
        """Regression: free text in a scan event is not matched against cluster IOCs"""
        event = {"source": "web-portal-backend", "eventType": "LAB_IMAGE_SCAN_FAILED", "severity": "WARNING",
                 "category": "INFRASTRUCTURE", "message": "/etc/shadow"}
        out = run_vrl(tmp_path, aggregator()["transforms"]["ecs_normalize_and_enrich"]["source"], event)
        assert (out["category"], out["severity"]) == ("INFRASTRUCTURE", "WARNING")

    def test_cluster_event_unchanged(self, tmp_path):
        """The same string from a container is still a CRITICAL security violation"""
        event = {"source": "worker", "eventType": "FALCO_EBPF_ALERT", "message": "cat /etc/shadow",
                 "metadata": {"http": {"x": 1}}}
        out = run_vrl(tmp_path, aggregator()["transforms"]["ecs_normalize_and_enrich"]["source"], event)
        assert out["category"] == "SECURITY_VIOLATION" and out["severity"] == "CRITICAL"
        assert "http" not in out["metadata"] and "_time" not in out

    def test_shipper_transforms(self, tmp_path):
        """Backend lines pass through; nginx lines get the same shape as backend events"""
        transforms = load(WEB / "siem" / "vector.yaml")["transforms"]
        event = {"source": "web-portal-backend", "eventType": "WEB_REQUEST"}
        assert run_vrl(tmp_path, transforms["backend_events"]["source"], {"message": json.dumps(event)}) == event

        line = {"time": "2026-12-24T17:00:00+07:00", "client_ip": "100.64.0.9", "method": "GET", "path": "/%2eenv/a@tu.ac.th", "status": "200", "user_agent": "curl"}
        out = run_vrl(tmp_path, transforms["nginx_events"]["source"], {"message": json.dumps(line)})
        assert (out["source"], out["eventType"]) == ("web-portal-nginx", "WEB_REQUEST")
        assert out["message"] == "GET /.env/[REDACTED_EMAIL] 200"
        assert out["_time"] == line.pop("time")
        assert out["metadata"]["http"] == {**line, "status": 200, "path": "/.env/[REDACTED_EMAIL]"}

    def test_web_ingest_cannot_forge_cluster_events(self, tmp_path):
        """web-ingest overwrites category and severity whatever the sender claims"""
        docs = list(yaml.safe_load_all((LAYER3 / "03-web-ingest.yaml").read_text(encoding="utf-8")))
        cfg = yaml.safe_load(docs[0]["data"]["web-ingest.yaml"])
        event = {"source": "web-portal-backend", "eventType": "WEB_REQUEST", "category": "SECURITY_VIOLATION",
                 "severity": "CRITICAL", "message": "x", "_time": "2026-12-24T10:00:00Z", "metadata": {"fast_track": True, "http": {"status": 200}}}
        out = run_vrl(tmp_path, cfg["transforms"]["fixed_fields"]["source"], event)
        assert (out["category"], out["severity"]) == ("INFRASTRUCTURE", "INFO")
        assert out["metadata"] == {"http": {"status": 200}} and out["_time"] == event["_time"]
