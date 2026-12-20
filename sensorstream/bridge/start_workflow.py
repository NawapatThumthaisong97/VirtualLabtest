"""เริ่ม workflow หนึ่งรอบ: อัป CSV ขึ้น S3 ลงทะเบียนฟังก์ชันบน OpenWhisk แล้วสั่งฟังก์ชันแรก

ฟังก์ชันบน Lambda ลงทะเบียนด้วย Terraform (terraform/lambda.tf) ไม่ใช่ที่นี่

ไม่ใช้ FAASR INVOKE ของ FaaSr เพราะมันบังคับให้ฟังก์ชันแรกดึง key จากที่เก็บ secret
ซึ่ง OpenWhisk ไม่มี จึงส่ง key ไปกับคำสั่งเรียกเอง (คุยกันภายใน VM เท่านั้น)
"""

import base64
import json
import logging
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

from bridge import THAI_TIME

log = logging.getLogger("start_workflow")


def workflow_date(now):
    """วันที่ของรอบนี้ ถอยไป 5 นาทีให้รอบแรกหลังเที่ยงคืนปิดวันเมื่อวานให้ครบ (ตรงกับ fetch_data.R)"""
    return (now.astimezone(THAI_TIME) - timedelta(minutes=5)).strftime("%Y-%m-%d")


def action_name(workflow, action):
    return f"{workflow['WorkflowName']}-{action}"  # รูปแบบที่ FaaSr ใช้เรียกฟังก์ชันถัดไป


def ow_actions(workflow, memory, timeout_ms):
    """ฟังก์ชันที่ต้องลงทะเบียนกับ OpenWhisk: [(ชื่อ action, เนื้อคำขอ)]"""
    actions = []
    for action, spec in workflow["ActionList"].items():
        if workflow["ComputeServers"][spec["FaaSServer"]]["FaaSType"] != "OpenWhisk":
            continue
        body = {
            "exec": {"kind": "blackbox", "image": workflow["ActionContainers"][action]},
            "limits": {"memory": memory, "timeout": timeout_ms},
        }
        actions.append((action_name(workflow, action), body))
    return actions


def overwritten(workflow, env):
    """ส่วนที่ทับ workflow บน GitHub: เติม key ที่ห้ามอยู่ใน repo

    key ทุกตัวเติมที่นี่ที่เดียว ใช้ IAM user sensorstream-edge ตัวเดียวทั้ง S3 และสั่ง Lambda
    ส่วน GitHub Actions ใช้ token sensorstream-actions ที่สั่งรันได้แค่ repo ของมัน
    """
    servers = json.loads(json.dumps(workflow["ComputeServers"]))
    for server in servers.values():
        if server["FaaSType"] == "OpenWhisk":
            server["APIkey"] = env["OW_APIKEY"]
        elif server["FaaSType"] == "Lambda":
            server["AccessKey"] = env["S3_ACCESS_KEY"]
            server["SecretKey"] = env["S3_SECRET_KEY"]
        elif server["FaaSType"] == "GitHubActions":
            # ฟังก์ชันก่อนหน้าใช้สั่ง workflow_dispatch ตัว job อ่าน key ของตัวเองจาก GitHub Secrets
            server["Token"] = env["GH_ACTIONS_TOKEN"]
    stores = json.loads(json.dumps(workflow["DataStores"]))
    for store in stores.values():
        store["AccessKey"] = env["S3_ACCESS_KEY"]
        store["SecretKey"] = env["S3_SECRET_KEY"]
    return {"ComputeServers": servers, "DataStores": stores}


class OpenWhisk:
    def __init__(self, endpoint, namespace, api_key):
        self.base = f"{endpoint.rstrip('/')}/api/v1/namespaces/{namespace}/actions/"
        self.auth = "Basic " + base64.b64encode(api_key.encode()).decode()

    def request(self, method, path, body):
        req = urllib.request.Request(
            self.base + path, method=method, data=json.dumps(body).encode(),
            headers={"Authorization": self.auth, "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"OpenWhisk {method} {path}: {e.code} {e.read().decode()[:500]}") from e

    def put_action(self, name, body):
        self.request("PUT", f"{name}?overwrite=true", body)

    def invoke(self, name, params):
        return self.request("POST", f"{name}?blocking=false&result=false", params)


def raw_key(env, name):
    """ที่เก็บ CSV ใน bucket: raw/<วัน>.csv หรือ stacks/<slug>/raw/<วัน>.csv (ตรงกับ fetch_data.R)"""
    prefix = env.get("S3_PREFIX", "").strip("/")
    return f"{prefix}/raw/{name}" if prefix else f"raw/{name}"


def load_workflow(env):
    """หลาย stack: bridge ส่ง JSON มาทาง WORKFLOW_JSON / แบบเดิม: อ่านจาก WORKFLOW_FILE"""
    if env.get("WORKFLOW_JSON"):
        return json.loads(env["WORKFLOW_JSON"])
    return json.loads(Path(env["WORKFLOW_FILE"]).read_text())


def upload_csv(env, date):
    import boto3

    path = Path(env.get("RAW_DIR", "data/raw")) / f"{date}.csv"
    if not path.exists():
        log.info("ยังไม่มี %s ข้ามการอัป", path)
        return
    s3 = boto3.client("s3", region_name=env["S3_REGION"],
                      aws_access_key_id=env["S3_ACCESS_KEY"], aws_secret_access_key=env["S3_SECRET_KEY"])
    key = raw_key(env, path.name)
    s3.upload_file(str(path), env["S3_BUCKET"], key)
    log.info("อัป %s แล้ว", key)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S", stream=sys.stdout)
    env = os.environ
    workflow = load_workflow(env)
    entry = workflow["FunctionInvoke"]
    server = workflow["ComputeServers"][workflow["ActionList"][entry]["FaaSServer"]]

    upload_csv(env, workflow_date(datetime.now(THAI_TIME)))

    ow = OpenWhisk(env.get("OW_ENDPOINT", server["Endpoint"]), server["Namespace"], env["OW_APIKEY"])
    for name, body in ow_actions(workflow, int(env.get("OW_MEMORY_MB", "512")), int(env.get("OW_TIMEOUT_MS", "300000"))):
        ow.put_action(name, body)

    params = {"OVERWRITTEN": overwritten(workflow, env), "PAYLOAD_URL": env["PAYLOAD_URL"]}
    if env.get("GH_PAT"):
        params["GH_PAT"] = env["GH_PAT"]
    result = ow.invoke(action_name(workflow, entry), params)
    log.info("สั่ง %s แล้ว activation %s", action_name(workflow, entry), result.get("activationId"))


if __name__ == "__main__":
    main()
