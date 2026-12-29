#!/usr/bin/env python3
"""DEMO: ตรวจว่า key ที่แต่ละเครื่องถืออยู่ยังใช้ได้ไหม แล้วเขียนผลให้หน้า Infrastructure key

    KEY_MASTER=user@host KEY_WEB=user@host KEY_REGISTRY=host:5002 KEY_REGISTER=user@host vlab run dev -- python3 script/key_status_demo.py

อ่านอย่างเดียว ผลมีแค่ชื่อ สถานะ และ 4 ตัวท้ายของ key ID ไม่มีค่า key
ตัวจริงจะให้แต่ละเครื่องตรวจเองแล้วส่งผลมา ไม่ใช่ ssh เข้าไปจากเครื่องเดียวแบบนี้
"""
import datetime
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web-portal/frontend/public/dev/key-status.local.json"
SSH = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=6"]
MASTER, WEB, REGISTRY, REGISTER = (
    os.environ.get(name, "") for name in ("KEY_MASTER", "KEY_WEB", "KEY_REGISTRY", "KEY_REGISTER"))
POD = "kubectl -n skypilot exec -i deploy/skypilot-api-api-server -c skypilot-api -- sh -c 'exec $(command -v python3 || command -v python) -'"
BACKEND = "docker exec -i virtual_lab_backend python -"

# รันในเครื่องปลายทาง: ถามเจ้าของ key ว่ายังรับไหม พิมพ์แค่ 4 ตัวท้ายกับ error code
AWS_PROBE = """
import json, boto3
from botocore.config import Config
c = Config(connect_timeout=5, read_timeout=8, retries={"max_attempts": 1})
s = boto3.Session(); k = s.get_credentials(); code = "NoCredentials"
if k:
    try: s.client("sts", region_name="ap-southeast-1", config=c).get_caller_identity(); code = "ok"
    except Exception as e: code = (getattr(e, "response", None) or {}).get("Error", {}).get("Code", type(e).__name__)
print("RESULT" + json.dumps({"tail": k.access_key[-4:] if k else "", "code": code}))
"""
R2_PROBE = """
import json
from botocore.exceptions import ClientError
from app.adapters.r2_adapter import r2_adapter
from app.configs.settings import settings
code = "ok"
try: r2_adapter.client.list_objects_v2(Bucket=settings.R2_BUCKET_NAME, MaxKeys=1)
except ClientError as e: code = e.response["Error"]["Code"]
except Exception as e: code = type(e).__name__
print("RESULT" + json.dumps({"tail": (settings.R2_ACCESS_KEY_ID or "")[-4:], "code": code}))
"""
# รหัสเข้า curl ทาง stdin ไม่อยู่ใน argument
PUSH_PROBE = r"""
set -eu
get() { kubectl -n vlab-scan get secret registry-push -o "jsonpath={.data.$1}" | base64 -d; }
http=$(printf 'user = "%s:%s"\n' "$(get username)" "$(get password)" | curl -s -m 8 -o /dev/null -w '%{http_code}' -K - "http://REGISTRY/v2/" || true)
echo "RESULT{\"tail\": \"\", \"code\": \"$http\"}"
"""
TUNNEL_PROBE = r"""
ready=$(kubectl -n skypilot-ingress get deploy cloudflare-tunnel -o 'jsonpath={.status.readyReplicas}')
echo "RESULT{\"tail\": \"\", \"code\": \"${ready:-0}\"}"
"""
# key อ่านได้เฉพาะ root จึงดูผลรอบล่าสุดแทน (ทุก 2 นาที และล้มเมื่อ AWS ไม่รับ) ล้มได้หลายเหตุ จึงไม่ฟันธงว่า key ตาย
ECR_PROBE = r"""
unit=vlab-ecr-sync.service
# กำลังรันอยู่จะยังไม่มีเวลาจบ รอให้จบก่อน
for _ in 1 2 3 4 5 6 7 8; do [ "$(systemctl show $unit -p ActiveState --value)" = activating ] || break; sleep 2; done
result=$(systemctl show $unit -p Result --value)
ended=$(date -d "$(systemctl show $unit -p ExecMainExitTimestamp --value)" +%s 2>/dev/null || echo 0)
[ $(( $(date +%s) - ended )) -lt 900 ] || result=stale
echo "RESULT{\"tail\": \"\", \"code\": \"$result\"}"
"""

DEAD = {"InvalidClientTokenId", "UnrecognizedClientException", "SignatureDoesNotMatch", "InvalidAccessKeyId",
        "Unauthorized", "ExpiredToken", "401"}


def remote(host: str, command: str, script: str) -> dict:
    if not host:
        return {"tail": "", "code": "not configured"}
    try:
        done = subprocess.run([*SSH, host, command], input=script, capture_output=True, text=True, timeout=40)
    except subprocess.TimeoutExpired:
        return {"tail": "", "code": "timeout"}
    found = re.search(r"^RESULT(\{.*\})$", done.stdout, re.M)
    return json.loads(found[1]) if found else {"tail": "", "code": "unreachable"}


def local(profile: str = "") -> dict:
    """key ในเครื่องนี้: ที่ vlab ส่งมาให้โปรเซส หรือที่ค้างอยู่ใน profile ของ ~/.aws ถามผ่าน aws CLI"""
    env, extra = dict(os.environ), []
    key = env.get("AWS_ACCESS_KEY_ID", "")
    if profile:
        env = {name: value for name, value in env.items() if not name.startswith("AWS_")}
        extra = ["--profile", profile]
        # export-credentials รองรับทั้ง key ที่เขียนไว้ในไฟล์ และ profile ที่ดึงจาก vlab
        found = subprocess.run(["aws", "configure", "export-credentials", *extra], env=env, capture_output=True, text=True)
        key = json.loads(found.stdout)["AccessKeyId"] if found.returncode == 0 else ""
    if not key:
        return {"tail": "", "code": "NoCredentials"}
    done = subprocess.run(["aws", "sts", "get-caller-identity", "--region", "ap-southeast-1", *extra], env=env, capture_output=True, text=True, timeout=30)
    found = re.search(r"\((\w+)\)", done.stderr)
    return {"tail": key[-4:], "code": "ok" if done.returncode == 0 else found[1] if found else "unreachable"}


def status(result: dict, good: str, latest: str) -> str:
    if result["code"] in DEAD:
        return "Dead"
    if result["code"] != good:  # เครื่องปิด นาฬิกาเพี้ยน หรือตอบแปลก ห้ามสรุปว่า key ตาย
        return "Can't check"
    return "Deprecated" if latest and result["tail"] and result["tail"] != latest else "Active"


def main() -> None:
    aws, r2 = (os.environ.get(name, "")[-4:] for name in ("AWS_ACCESS_KEY_ID", "R2_ACCESS_KEY_ID"))
    if not aws or not r2:
        sys.exit("run this through: vlab run dev -- python3 script/key_status_demo.py")
    push = PUSH_PROBE.replace("REGISTRY", REGISTRY)
    # เครื่อง, key, ใช้ทำอะไร, วิธีตรวจ, code ที่แปลว่าดี, 4 ตัวท้ายล่าสุดใน vlab
    checks = [
        ("master", "AWS Key", "SkyPilot", lambda: remote(MASTER, POD, AWS_PROBE), "ok", aws),
        ("master", "Cloudflare tunnel", "Upload webhook", lambda: remote(MASTER, "sh -s", TUNNEL_PROBE), "1", ""),
        ("master", "Registry push", "Image scan", lambda: remote(MASTER, "sh -s", push), "200", ""),
        ("register", "AWS Key", "ECR sync", lambda: remote(REGISTER, "sh -s", ECR_PROBE), "success", ""),
        ("web", "Cloudflare R2", "File storage", lambda: remote(WEB, BACKEND, R2_PROBE), "ok", r2),
        ("web", "AWS Key", "Billing, ECR", lambda: remote(WEB, BACKEND, AWS_PROBE), "ok", aws),
        ("workstation", "AWS Key", "vlab dev", lambda: local(), "ok", aws),
        ("workstation", "AWS Key (profile)", "~/.aws skypilot", lambda: local("skypilot"), "ok", aws),
    ]
    with ThreadPoolExecutor() as pool:
        results = list(pool.map(lambda check: check[3](), checks))
    nodes: dict[str, list] = {}
    for (node, name, use, _, good, latest), result in zip(checks, results):
        nodes.setdefault(node, []).append(
            {"name": name, "use": use, "tail": result["tail"], "status": status(result, good, latest)})
        print(f"{node:<12}{name:<24}{result['tail'] or '-':<6}{result['code']:<24}{nodes[node][-1]['status']}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    checked = datetime.datetime.now(datetime.timezone.utc).isoformat()
    OUT.write_text(json.dumps({"checkedAt": checked, "nodes": nodes}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
