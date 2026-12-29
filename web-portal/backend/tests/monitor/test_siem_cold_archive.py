"""ไฟล์ log ระยะยาว (cold storage) ต้องเปิดอ่านย้อนหลังได้จริง

รันโค้ด gateway จาก ConfigMap แล้วเปิดไฟล์ที่ได้ด้วย gzip + json ธรรมดา ไม่ใช้ตัวอ่านของ gateway เอง
"""
import contextlib
import gzip
import http.server
import json
import subprocess
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[4]
MANIFEST = REPO_ROOT / "k8s/siem/layer4-storage/01-aws-s3-cold-storage.yaml"
READER = REPO_ROOT / "script/read_siem_archive.py"

EVENTS = [
    {
        "timestamp": "2026-12-28T02:00:00Z",
        "severity": "CRITICAL",
        "category": "SECURITY_VIOLATION",
        "eventType": "FALCO_EBPF_ALERT",
        "source": "k3s-worker-1",
        "message": "อ่าน /etc/shadow\nบรรทัดสอง\u2028<script>alert(1)</script>",
        "metadata": {"ecs_version": "8.11.0", "ecs": {"threat": {"technique": {"id": "T1003"}}}},
        "clusterOrSubnet": "lab-1",
    },
    {"severity": "INFO", "message": "no timestamp"},
]


@pytest.fixture
def gateway_module(tmp_path, monkeypatch):
    """โค้ด gateway ตัวจริงที่เก็บลง tmp_path และไม่มี AWS credential จึงไม่อัปโหลด"""
    monkeypatch.delenv("AWS_ACCESS_KEY_ID", raising=False)
    monkeypatch.delenv("AWS_SECRET_ACCESS_KEY", raising=False)
    config = next(d for d in yaml.safe_load_all(MANIFEST.read_text(encoding="utf-8")) if d["kind"] == "ConfigMap")
    source = config["data"]["s3_parquet_gateway.py"]
    assert '"/s3-cold-archive"' in source
    module = {"__name__": "gateway"}
    exec(source.replace('"/s3-cold-archive"', repr(str(tmp_path))), module)
    return module


@pytest.fixture
def gateway(gateway_module, tmp_path):
    server = http.server.HTTPServer(("127.0.0.1", 0), gateway_module["S3ArchiveHandler"])
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}", tmp_path
    server.shutdown()
    server.server_close()


def request(url, body=None, accept="application/json"):
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers={"Accept": accept}), timeout=5) as res:
        return res.read().decode()


def read_with_script(*paths):
    result = subprocess.run(
        [sys.executable, str(READER), *map(str, paths)], capture_output=True, text=True, encoding="utf-8",
        env={"PYTHONIOENCODING": "utf-8"},
    )
    return result.returncode, [json.loads(line) for line in result.stdout.split("\n") if line], result.stderr


def write_legacy_archive(path: Path):
    """รูปแบบเดิมที่ยังอยู่ใน S3: JSON แบบแยกคอลัมน์ที่คั่นด้วย PAR1"""
    columns = {
        "timestamp": ["2026-11-01T00:00:00+00:00"],
        "severity": ["CRITICAL"],
        "message": ["เก่า"],
        "ecs_version": ["8.11.0"],
        "metadata_json": [json.dumps({"ecs_version": "8.11.0"})],
    }
    path.write_bytes(b"PAR1" + gzip.compress(json.dumps(columns).encode()) + b"PAR1")


def test_archived_events_come_back_complete(gateway):
    """ทุก field กลับมาครบ, 1 event = 1 บรรทัดแม้ข้อความมีขึ้นบรรทัดใหม่ และ event ที่ไม่มีเวลาได้เวลาที่เก็บ"""
    url, root = gateway
    out = json.loads(request(f"{url}/archive", EVENTS))
    assert out["records_archived"] == 2

    [path] = [p for p in root.rglob("*") if p.is_file()]
    assert path.name.endswith(".ndjson.gz")
    assert out["s3_uri"].endswith(path.name)
    lines = gzip.decompress(path.read_bytes()).decode("utf-8").split("\n")
    assert lines.pop() == ""
    records = [json.loads(line) for line in lines]
    assert records[0] == EVENTS[0]
    assert datetime.fromisoformat(records[1]["timestamp"]).tzinfo is not None
    assert records[1] == {**EVENTS[1], "timestamp": records[1]["timestamp"]}

    assert read_with_script(root) == (0, records, "")
    assert json.loads(request(f"{url}/buckets"))["latest_records"] == records


def test_failed_s3_upload_is_reported_so_the_sender_retries(gateway, gateway_module):
    """S3 ล่มต้องได้ 503 และไม่มีไฟล์ที่ดูเหมือนเก็บแล้ว พอ S3 กลับมาส่งซ้ำแล้วต้องขึ้นครบ"""
    url, root = gateway
    s3_up = False
    uploaded = []

    def fake_s3(req, timeout):
        if not s3_up:
            raise urllib.error.URLError("S3 is down")
        uploaded.append(req.data)
        return contextlib.nullcontext(SimpleNamespace(status=200))

    gateway_module.update(
        AWS_ACCESS_KEY_ID="test",
        AWS_SECRET_ACCESS_KEY="test",
        urllib=SimpleNamespace(
            parse=urllib.parse, request=SimpleNamespace(Request=urllib.request.Request, urlopen=fake_s3)
        ),
    )
    with pytest.raises(urllib.error.HTTPError) as failed:
        request(f"{url}/archive", EVENTS)
    assert failed.value.code == 503
    assert not [p for p in root.rglob("*") if p.is_file()]

    s3_up = True
    assert json.loads(request(f"{url}/archive", EVENTS))["status"] == "archived"
    [payload] = uploaded
    assert len(gzip.decompress(payload).splitlines()) == len(EVENTS)


def test_inspector_page_escapes_log_text(gateway):
    """ข้อความใน log มาจากคนนอก ต้องไม่กลายเป็น script ในหน้าเว็บ"""
    url, _ = gateway
    request(f"{url}/archive", EVENTS)
    page = request(url, accept="text/html")
    assert "<script>alert(1)" not in page
    assert "&lt;script&gt;alert(1)" in page


def test_reader_opens_legacy_archives(tmp_path):
    write_legacy_archive(tmp_path / "old.parquet")
    assert read_with_script(tmp_path) == (0, [{
        "timestamp": "2026-11-01T00:00:00+00:00",
        "severity": "CRITICAL",
        "message": "เก่า",
        "metadata": {"ecs_version": "8.11.0"},
    }], "")


def test_reader_reports_broken_files_and_reads_the_rest(tmp_path):
    (tmp_path / "a.ndjson.gz").write_bytes(gzip.compress(b'{"message": "x"}\n')[:-9])
    (tmp_path / "b.parquet").write_bytes(b"not an archive")
    (tmp_path / "c.ndjson.gz").write_bytes(gzip.compress(b'{"message": "ok"}\n'))
    code, records, errors = read_with_script(tmp_path)
    assert code == 1
    assert records == [{"message": "ok"}]
    assert "a.ndjson.gz" in errors and "b.parquet" in errors
