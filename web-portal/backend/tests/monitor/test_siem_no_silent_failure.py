"""
SIEM ต้องไม่พังแบบเงียบ: ส่วนไหนหยุดทำงานต้องเห็นได้ และเวลาของเหตุต้องเป็นเวลาที่เกิดจริง
"""
import json
import shutil
import subprocess
import sys
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest
import yaml

from app.schemas.monitor_schema import CreateInfrastructureLogRequest

from test_siem_web_shipping import aggregator, load, run_vrl

REPO_ROOT = Path(__file__).resolve().parents[4]
LAYER1 = REPO_ROOT / "k8s/siem/layer1-collector"
ANSIBLE_RULES = REPO_ROOT / "ansible/roles/siem-layer1-collector/templates/vlab_custom_rules.yaml.j2"
SIGMA = REPO_ROOT / "k8s/siem/layer5-detection/02-sigma-rules-cronjob.yaml"

needs_docker = pytest.mark.skipif(not shutil.which("docker"), reason="needs Docker")


def falco_pod() -> dict:
    return load(LAYER1 / "02-falco-daemonset.yaml")["spec"]["template"]["spec"]


def k8s_rules() -> str:
    return load(LAYER1 / "01-falco-rules-configmap.yaml")["data"]["vlab_custom_rules.yaml"]


class TestFalco:
    """Falco ล้มแล้วต้องเห็น และกฎ VLab ต้องยิงได้"""

    def test_falco_runs_directly(self):
        """pod รัน falco ตรงๆ ไม่มี shell ครอบแล้ว sleep ทับตอนล้ม"""
        (container,) = falco_pod()["containers"]
        assert container["command"] == ["/usr/bin/falco"]
        assert "sleep" not in " ".join(container["args"])

    def test_falco_version_loads_on_patched_ubuntu_kernels(self):
        """Falco ก่อน 0.45.2 โหลด eBPF ไม่ได้บน Ubuntu 6.8.0-151 ขึ้นไป"""
        image = falco_pod()["containers"][0]["image"]
        assert tuple(map(int, image.rsplit(":", 1)[1].split("."))) >= (0, 45, 2)

    def test_containerd_socket_is_under_host_root(self):
        """Falco หา socket ใต้ HOST_ROOT ถ้า mount ที่อื่นจะไม่รู้ชื่อ pod"""
        (container,) = falco_pod()["containers"]
        host_root = next(e["value"] for e in container["env"] if e["name"] == "HOST_ROOT")
        mounts = {m["mountPath"] for m in container["volumeMounts"]}
        assert f"{host_root}/run/k3s/containerd" in mounts

    def test_rules_do_not_need_container_name(self):
        """ชื่อ container หาไม่เจอ กฎต้องยังยิง"""
        for item in yaml.safe_load(k8s_rules()):
            assert "container.name" not in item.get("condition", ""), item

    def test_ansible_rules_match_k8s(self):
        """กฎฝั่ง EC2 (Ansible) ตรงกับฝั่ง k3s"""
        assert yaml.safe_load(ANSIBLE_RULES.read_text(encoding="utf-8")) == yaml.safe_load(k8s_rules())

    @needs_docker
    def test_rules_compile(self, tmp_path):
        """Falco รุ่นที่ใช้จริงอ่านกฎได้โดยไม่มี error"""
        (tmp_path / "vlab.yaml").write_text(k8s_rules(), encoding="utf-8")
        tmp_path.chmod(0o755)
        res = subprocess.run(
            ["docker", "run", "--rm", "-v", f"{tmp_path}:/t:ro", "--entrypoint", "/usr/bin/falco",
             falco_pod()["containers"][0]["image"], "-V", "/etc/falco/falco_rules.yaml", "-V", "/t/vlab.yaml"],
            capture_output=True, text=True, encoding="utf-8",
        )
        assert res.returncode == 0, res.stdout + res.stderr


class TestEventTime:
    """log ที่ส่งช้าต้องไม่กลายเป็นเหตุของวันนี้"""

    FALCO = {
        "time": "2026-12-08T12:59:58.682676053Z", "priority": "Critical",
        "rule": "VLab Sensitive System File Read in Container", "output": "cat /etc/shadow",
    }

    @needs_docker
    def test_falco_time_reaches_the_backend(self, tmp_path):
        """เวลาจาก Falco ผ่าน agent และ aggregator ไปถึง backend ครบ"""
        agent = yaml.safe_load(load(LAYER1 / "03-vector-agent-configmap.yaml")["data"]["vector.yaml"])
        sent = run_vrl(tmp_path, agent["transforms"]["enrich_falco_ebpf_alerts"]["source"], self.FALCO)
        out = run_vrl(tmp_path, aggregator()["transforms"]["ecs_normalize_and_enrich"]["source"], sent)
        assert out["_time"] == out["timestamp"] == self.FALCO["time"]
        saved = CreateInfrastructureLogRequest.model_validate(out).timestamp
        assert saved.replace(microsecond=0) == datetime(2026, 12, 8, 12, 59, 58, tzinfo=timezone.utc)

    @needs_docker
    def test_other_sources_cannot_set_the_time(self, tmp_path):
        """log ทั่วไปตั้งเวลาเองไม่ได้"""
        event = {"eventType": "SYSTEM_LOG", "message": "x", "_time": "2020-01-01T00:00:00Z"}
        out = run_vrl(tmp_path, aggregator()["transforms"]["ecs_normalize_and_enrich"]["source"], event)
        assert "_time" not in out and "timestamp" not in out

    def test_falco_alerts_are_deduplicated(self):
        """Falco ส่งทั้ง HTTP และไฟล์ ต้องผ่าน dedupe ก่อนส่งต่อ"""
        agent = yaml.safe_load(load(LAYER1 / "03-vector-agent-configmap.yaml")["data"]["vector.yaml"])
        assert agent["transforms"]["dedupe_falco_alerts"]["inputs"] == ["enrich_falco_ebpf_alerts"]
        inputs = agent["sinks"]["nats_jetstream_buffer"]["inputs"]
        assert "dedupe_falco_alerts" in inputs and "enrich_falco_ebpf_alerts" not in inputs


@pytest.fixture
def siem_server():
    """VictoriaLogs (/query) และ backend (/logs) ปลอม ตั้ง status ของแต่ละตัวได้"""
    state = {"query": 200, "logs": 201, "rows": [], "posted": []}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            name = self.path.strip("/")
            if name == "logs":
                state["posted"].append(json.loads(body))
            self.send_response(state[name])
            self.end_headers()
            if name == "query":
                self.wfile.write("\n".join(json.dumps(r) for r in state["rows"]).encode())

        def log_message(self, *_):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    state["url"] = f"http://127.0.0.1:{server.server_port}"
    yield state
    server.shutdown()
    server.server_close()


class TestSigma:
    """Sigma ค้นไม่ได้ต้องบอกว่าล้มเหลว"""

    def scan(self, tmp_path, url):
        config = next(d for d in yaml.safe_load_all(SIGMA.read_text(encoding="utf-8")) if d["kind"] == "ConfigMap")
        for name, text in config["data"].items():
            (tmp_path / name).write_text(text.replace("/etc/sigma-rules", str(tmp_path)), encoding="utf-8")
        res = subprocess.run(
            [sys.executable, str(tmp_path / "sigma_logsql_engine.py")], capture_output=True, text=True,
            env={"VICTORIALOGS_QUERY_URL": f"{url}/query", "SIEM_CENTRAL_TAILSCALE_ENDPOINT": f"{url}/logs"},
        )
        return res.returncode, json.loads(res.stdout.strip().splitlines()[-1])

    def test_healthy_scan(self, tmp_path, siem_server):
        """ค้นได้ ไม่เจออะไร = สำเร็จ"""
        code, out = self.scan(tmp_path, siem_server["url"])
        assert (code, out["sigma_scan_status"], siem_server["posted"]) == (0, "completed", [])

    def test_match_is_posted(self, tmp_path, siem_server):
        """เจอเหตุ = ส่งแจ้งเตือน และยังถือว่าสำเร็จ"""
        siem_server["rows"] = [{"_msg": "cat /etc/shadow"}]
        code, out = self.scan(tmp_path, siem_server["url"])
        assert code == 0 and len(siem_server["posted"]) == out["rules_evaluated"]

    def test_victorialogs_down(self, tmp_path, siem_server):
        """VictoriaLogs ล่ม = failed"""
        siem_server["query"] = 503
        code, out = self.scan(tmp_path, siem_server["url"])
        assert (code, out["sigma_scan_status"]) == (1, "failed")
        assert len(out["failed_rules"]) == out["rules_evaluated"]

    def test_alert_not_delivered(self, tmp_path, siem_server):
        """เจอเหตุแต่ส่งเข้า backend ไม่ได้ = failed"""
        siem_server.update(rows=[{"_msg": "cat /etc/shadow"}], logs=500)
        code, out = self.scan(tmp_path, siem_server["url"])
        assert (code, out["sigma_scan_status"]) == (1, "failed")

    def test_job_shows_the_failure(self):
        """สแกนล้ม Job ต้องขึ้น Failed ไม่วนลองซ้ำจนบังรอบถัดไป"""
        cron = next(d for d in yaml.safe_load_all(SIGMA.read_text(encoding="utf-8")) if d["kind"] == "CronJob")
        job = cron["spec"]["jobTemplate"]["spec"]
        assert job["backoffLimit"] == 0 and job["template"]["spec"]["restartPolicy"] == "Never"
