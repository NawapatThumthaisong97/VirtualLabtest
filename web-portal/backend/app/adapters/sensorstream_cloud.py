"""ของจริงที่ deploy ของ Sensorstream แตะ: Lambda / CloudWatch Logs / ECR / S3 (user sensorstream-backend) + GitHub

ทุกเมธอดทำซ้ำได้ (มีอยู่แล้ว = อัปเดต / ไม่มีแล้ว = ไม่ error) เทสใช้ FakeCloud ใน tests แทนตัวนี้
"""
import base64
import time
from typing import Optional

import httpx

from app.configs.settings import settings

GITHUB_API = "https://api.github.com"
LOG_RETENTION_DAYS = 14
LAMBDA_TIMEOUT_SECONDS = 300


class CloudError(RuntimeError):
    """ของจริงตอบผิด ข้อความต้องไม่มี key / token"""


def _safe_prefix(prefix: str) -> str:
    """อ่าน / ลบได้แค่ของ stack (stacks/<slug>/, FaaSrLog/sensorstream-<slug>/) ห้าม raw/ และของ bear"""
    ok = (prefix.startswith(("stacks/", "FaaSrLog/sensorstream-")) and ".." not in prefix
          and not prefix.startswith(("stacks/bear/", "FaaSrLog/sensorstream-bear/")))
    if not ok:
        raise CloudError(f"Refusing to touch S3 path {prefix!r}")
    return prefix


class SensorstreamCloud:
    def __init__(self):
        import boto3

        session = boto3.session.Session(
            aws_access_key_id=settings.SENSORSTREAM_AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.SENSORSTREAM_AWS_SECRET_ACCESS_KEY,
            region_name=settings.SENSORSTREAM_LAMBDA_REGION,
        )
        self.lambda_ = session.client("lambda")
        self.logs = session.client("logs")
        self.ecr = session.client("ecr")
        self.s3 = session.client("s3", region_name=settings.SENSORSTREAM_S3_REGION)
        self.gh = httpx.Client(base_url=GITHUB_API, timeout=30, headers={
            "Authorization": f"Bearer {settings.SENSORSTREAM_GH_TOKEN}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        })

    # ---------- Lambda ----------

    def lambda_image_uri(self) -> str:
        """image ของ Lambda อ้างด้วย digest (เหมือน Terraform ของ Phase 3) push tag ใหม่แล้ว deploy ใหม่จะได้ตัวใหม่"""
        repo_uri = settings.SENSORSTREAM_LAMBDA_IMAGE
        name = repo_uri.split("/", 1)[1]
        res = self.ecr.describe_images(repositoryName=name, imageIds=[{"imageTag": settings.SENSORSTREAM_LAMBDA_IMAGE_TAG}])
        return f"{repo_uri}@{res['imageDetails'][0]['imageDigest']}"

    def ensure_log_group(self, function_name: str) -> None:
        group = f"/aws/lambda/{function_name}"
        try:
            self.logs.create_log_group(logGroupName=group)
        except self.logs.exceptions.ResourceAlreadyExistsException:
            pass
        self.logs.put_retention_policy(logGroupName=group, retentionInDays=LOG_RETENTION_DAYS)

    def ensure_lambda(self, function_name: str, image_uri: str) -> None:
        config = dict(Role=settings.SENSORSTREAM_LAMBDA_ROLE_ARN, MemorySize=settings.SENSORSTREAM_LAMBDA_MEMORY_MB,
                      Timeout=LAMBDA_TIMEOUT_SECONDS)
        try:
            current = self.lambda_.get_function(FunctionName=function_name)
        except self.lambda_.exceptions.ResourceNotFoundException:
            current = None
        if current is None:
            self.lambda_.create_function(FunctionName=function_name, PackageType="Image", Code={"ImageUri": image_uri},
                                         Architectures=["x86_64"], Tags={"Project": "sensorstream"}, **config)
            self.lambda_.get_waiter("function_active_v2").wait(FunctionName=function_name)
        else:
            if current["Code"].get("ImageUri") != image_uri:
                self.lambda_.update_function_code(FunctionName=function_name, ImageUri=image_uri)
                self.lambda_.get_waiter("function_updated_v2").wait(FunctionName=function_name)
            self.lambda_.update_function_configuration(FunctionName=function_name, **config)
            self.lambda_.get_waiter("function_updated_v2").wait(FunctionName=function_name)
        # FaaSr สั่งแบบ Event: ไม่ลองซ้ำเอง (รอบซ้ำจะเขียนผลทับกัน) ค้างเกิน 10 นาทีทิ้ง
        self.lambda_.put_function_event_invoke_config(FunctionName=function_name, MaximumRetryAttempts=0,
                                                      MaximumEventAgeInSeconds=600)

    def delete_lambda(self, function_name: str) -> None:
        try:
            self.lambda_.delete_function(FunctionName=function_name)
        except self.lambda_.exceptions.ResourceNotFoundException:
            pass
        try:
            self.logs.delete_log_group(logGroupName=f"/aws/lambda/{function_name}")
        except self.logs.exceptions.ResourceNotFoundException:
            pass

    # ---------- S3 ----------

    def put_control(self, body: bytes) -> None:
        self.s3.put_object(Bucket=settings.SENSORSTREAM_S3_BUCKET, Key=settings.SENSORSTREAM_CONTROL_KEY, Body=body,
                           ContentType="application/json")

    def list_prefixes(self, prefix: str) -> list[str]:
        """ชื่อโฟลเดอร์ชั้นถัดไปใต้ prefix (ไม่มี prefix นำหน้า ไม่มี / ท้าย)"""
        names = []
        for page in self.s3.get_paginator("list_objects_v2").paginate(
                Bucket=settings.SENSORSTREAM_S3_BUCKET, Prefix=_safe_prefix(prefix), Delimiter="/"):
            names += [p["Prefix"][len(prefix):].rstrip("/") for p in page.get("CommonPrefixes", [])]
        return names

    def list_keys(self, prefix: str) -> list[str]:
        keys = []
        for page in self.s3.get_paginator("list_objects_v2").paginate(
                Bucket=settings.SENSORSTREAM_S3_BUCKET, Prefix=_safe_prefix(prefix)):
            keys += [o["Key"] for o in page.get("Contents", [])]
        return keys

    def get_object(self, key: str, tail_bytes: Optional[int] = None) -> Optional[bytes]:
        """ไม่มีไฟล์ = None, tail_bytes = อ่านแค่ท้ายไฟล์ (log ยาว)"""
        _safe_prefix(key)
        kw = {"Range": f"bytes=-{tail_bytes}"} if tail_bytes else {}
        try:
            return self.s3.get_object(Bucket=settings.SENSORSTREAM_S3_BUCKET, Key=key, **kw)["Body"].read()
        except self.s3.exceptions.NoSuchKey:
            return None
        except self.s3.exceptions.ClientError as e:
            if e.response.get("Error", {}).get("Code") == "InvalidRange":   # ไฟล์ว่าง
                return b""
            raise

    def delete_prefix(self, prefix: str) -> int:
        """ลบทุกไฟล์ใต้โฟลเดอร์ของ stack คืนจำนวนที่ลบ (ไม่มีแล้ว = 0)"""
        if not prefix.endswith("/") or prefix.count("/") < 2:   # stacks/capy ไม่มี / จะโดน stacks/capybara ด้วย
            raise CloudError(f"Refusing to delete S3 path {prefix!r}")
        keys = self.list_keys(prefix)
        for i in range(0, len(keys), 1000):
            res = self.s3.delete_objects(Bucket=settings.SENSORSTREAM_S3_BUCKET, Delete={
                "Objects": [{"Key": k} for k in keys[i:i + 1000]], "Quiet": True})
            if res.get("Errors"):
                raise CloudError(f"S3 delete {prefix}: {len(res['Errors'])} objects failed "
                                 f"({res['Errors'][0].get('Code')})")
        return len(keys)

    # ---------- GitHub ----------

    def _gh(self, method: str, path: str, **kw) -> httpx.Response:
        for attempt in range(3):
            res = self.gh.request(method, path, **kw)
            # 409 = commit ชนกับอีกตัวที่เขียน branch เดียวกันพร้อมกัน ลองใหม่
            if res.status_code != 409 or attempt == 2:
                return res
            time.sleep(1 + attempt)
        return res

    def _file_sha(self, repo: str, path: str) -> tuple[Optional[str], Optional[bytes]]:
        res = self._gh("GET", f"/repos/{repo}/contents/{path}")
        if res.status_code == 404:
            return None, None
        if res.status_code != 200:
            raise CloudError(f"GitHub GET {repo}/{path}: {res.status_code} {res.json().get('message', '')}")
        data = res.json()
        return data["sha"], base64.b64decode(data["content"])

    def put_file(self, repo: str, path: str, content: bytes, message: str) -> str:
        """วางไฟล์ใน branch หลัก คืน commit ที่มีไฟล์นี้ (ไฟล์เหมือนเดิม = ไม่ commit ใหม่ คืน commit ล่าสุด)"""
        sha, current = self._file_sha(repo, path)
        if current == content:
            res = self._gh("GET", f"/repos/{repo}/commits", params={"path": path, "per_page": 1})
            if res.status_code == 200 and res.json():
                return res.json()[0]["sha"]
        body = {"message": message, "content": base64.b64encode(content).decode()}
        if sha:
            body["sha"] = sha
        res = self._gh("PUT", f"/repos/{repo}/contents/{path}", json=body)
        if res.status_code not in (200, 201):
            raise CloudError(f"GitHub PUT {repo}/{path}: {res.status_code} {res.json().get('message', '')}")
        return res.json()["commit"]["sha"]

    def delete_file(self, repo: str, path: str, message: str) -> None:
        sha, _ = self._file_sha(repo, path)
        if not sha:
            return
        res = self._gh("DELETE", f"/repos/{repo}/contents/{path}", json={"message": message, "sha": sha})
        if res.status_code not in (200, 404):
            raise CloudError(f"GitHub DELETE {repo}/{path}: {res.status_code} {res.json().get('message', '')}")
