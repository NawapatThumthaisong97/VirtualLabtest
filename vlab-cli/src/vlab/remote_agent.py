"""ส่วนที่รันบนเครื่องปลายทาง vlab ส่งไฟล์นี้ไปทาง ssh ไม่ต้องติดตั้งอะไรนอกจาก python3

รับงานเป็น JSON ทาง stdin ตอบ JSON หนึ่งบรรทัดที่ขึ้นต้นด้วย VLAB
ไม่ส่งค่า key กลับ: ส่งแค่ sha256 ไว้เทียบ กับ 4 ตัวท้ายของช่องที่เป็น key ID
ห้าม import ของ vlab และห้ามใช้ฟีเจอร์ใหม่กว่า Python 3.8
"""

import base64
import datetime
import hashlib
import hmac
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

APP_TIMEOUT = 240
ASK_TIMEOUT = 8
# เจ้าของ key ตอบแบบนี้ = key ตาย นอกนั้นถือว่ายังไม่รู้
REFUSED = {"InvalidClientTokenId", "InvalidAccessKeyId", "SignatureDoesNotMatch", "UnrecognizedClientException", "Unauthorized"}


class Failed(Exception):
    pass


def call(args, stdin="", env=None, cwd=None, hide=()):
    try:
        done = subprocess.run(args, input=stdin, stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding="utf-8",
                              env=env, cwd=cwd, timeout=APP_TIMEOUT + 30)
    except FileNotFoundError:
        raise Failed(args[0] + " is not installed")
    except OSError as error:
        raise Failed(args[0] + " could not start: " + str(error.strerror))
    except subprocess.TimeoutExpired:
        raise Failed(args[0] + " took too long")
    if done.returncode != 0:
        lines = done.stderr.strip().splitlines() or ["exit code %d" % done.returncode]
        text = " ".join(lines[-2:])
        for value in filter(None, hide):
            text = text.replace(value, "***")
        raise Failed(args[0] + ": " + text[:300])
    return done.stdout


class Compose:
    def __init__(self, place):
        self.place = place

    def container(self):
        labels = {"com.docker.compose.project.working_dir": self.place["folder"], "com.docker.compose.service": self.place["service"],
                  "com.docker.compose.oneoff": "False"}
        filters = [part for name, value in labels.items() for part in ("--filter", "label=%s=%s" % (name, value))]
        found = call(["docker", "ps", "-aq"] + filters).split()
        if len(found) != 1:
            raise Failed("found %d containers for %s, expected 1" % (len(found), self.place["service"]))
        return json.loads(call(["docker", "inspect", found[0]]))[0]

    def read(self):
        return dict(line.partition("=")[::2] for line in self.container()["Config"]["Env"])

    def write(self, values):
        files = [part for file in self.place["files"] for part in ("-f", file)]
        # ค่าไปทาง env ของ compose ไฟล์ compose อ้างถึงด้วย ${ชื่อ}
        call(["docker", "compose"] + files + ["up", "-d", "--no-deps", "--no-build", self.place["service"]],
             env=dict(os.environ, **values), cwd=self.place["folder"], hide=values.values())

    def wait(self):
        end = time.time() + APP_TIMEOUT
        steady = 0
        while time.time() < end:
            state = self.container()["State"]
            health = (state.get("Health") or {}).get("Status")
            if health == "healthy":
                return
            if health == "unhealthy":
                raise Failed(self.place["service"] + " is unhealthy")
            # ไม่มี healthcheck: ต้องรันนิ่งๆ ติดกันสักพักโดยไม่ restart
            steady = steady + 1 if health is None and state["Status"] == "running" else 0
            if steady >= 5:
                return
            time.sleep(2)
        raise Failed(self.place["service"] + " did not become ready")


class K8sSecret:
    def __init__(self, place):
        self.place = place
        self.kubectl = ["kubectl", "-n", place["namespace"]]

    def read(self):
        data = json.loads(call(self.kubectl + ["get", "secret", self.place["secret"], "-o", "json"])).get("data") or {}
        return {name: base64.b64decode(value).decode("utf-8", "replace") for name, value in data.items()}

    def write(self, values):
        data = {name: base64.b64encode(value.encode()).decode() for name, value in values.items()}
        call(self.kubectl + ["patch", "secret", self.place["secret"], "--type", "merge", "--patch-file", "/dev/stdin"],
             stdin=json.dumps({"data": data}), hide=list(values.values()) + list(data.values()))
        call(self.kubectl + ["rollout", "restart", self.place["deploy"]])

    def wait(self):
        call(self.kubectl + ["rollout", "status", self.place["deploy"], "--timeout=%ds" % APP_TIMEOUT])


def describe(current, names):
    shown = {}
    for name in names:
        value = current.get(name)
        if value is not None:
            is_id = name.upper().endswith("ACCESS_KEY_ID") and len(value) >= 16
            shown[name] = {"sha256": hashlib.sha256(value.encode()).hexdigest(), "tail": value[-4:] if is_id else ""}
    return shown


def differ(current, values):
    return sorted(name for name in values if current.get(name) != values[name])


def push(place, values):
    before = place.read()
    changed = differ(before, values)
    if not changed:
        return {"result": "same"}
    old = {name: before[name] for name in values if name in before}
    try:
        place.write(values)
        place.wait()
        if differ(place.read(), values):
            raise Failed("the app started without the new keys. Check that the compose files use them")
        return {"result": "updated"}
    except Failed as error:
        why = str(error)
    # แอปไม่ขึ้น: ใส่ตัวเดิมคืน ทำได้เฉพาะเมื่อเครื่องเคยมีครบทุกตัว
    if set(old) != set(values):
        return {"result": "broken", "why": why}
    try:
        place.write(old)
        place.wait()
    except Failed as error:
        return {"result": "broken", "why": why + "; putting the old keys back also failed: " + str(error)}
    return {"result": "restored", "why": why}


# --- ลอง key กับเจ้าของ ---


def sign(url, region, service, key_id, secret, now):
    """AWS Signature v4 สำหรับ GET ที่ไม่มี body (R2 ใช้แบบเดียวกัน) query ใน url ต้องเรียงชื่อมาแล้ว"""
    parts = urlsplit(url)
    stamp, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    empty = hashlib.sha256(b"").hexdigest()
    headers = {"host": parts.netloc, "x-amz-content-sha256": empty, "x-amz-date": stamp}
    signed = ";".join(headers)
    request = "\n".join(["GET", parts.path, parts.query, *(f"{k}:{v}" for k, v in headers.items()), "", signed, empty])
    scope = f"{day}/{region}/{service}/aws4_request"
    text = f"AWS4-HMAC-SHA256\n{stamp}\n{scope}\n{hashlib.sha256(request.encode()).hexdigest()}"
    key = f"AWS4{secret}".encode()
    for part in (day, region, service, "aws4_request"):
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, text.encode(), hashlib.sha256).hexdigest()
    headers["Authorization"] = f"AWS4-HMAC-SHA256 Credential={key_id}/{scope}, SignedHeaders={signed}, Signature={signature}"
    return headers


def send(url, headers):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=ASK_TIMEOUT) as answer:
            return answer.status, ""
    except urllib.error.HTTPError as error:
        return error.code, error.read(4000).decode(errors="replace")


def ask_owner(url, region, service, key_id, secret):
    """ok = ใช้ได้, refused = key ตาย, อย่างอื่นคือเหตุผลที่ยังสรุปไม่ได้"""
    try:
        status, body = send(url, sign(url, region, service, key_id, secret, datetime.datetime.now(datetime.timezone.utc)))
    except (OSError, ValueError):
        return "could not reach the provider"
    if status == 200:
        return "ok"
    # นาฬิกาเพี้ยนก็ได้ SignatureDoesNotMatch เหมือนกัน ต่างกันที่ข้อความ
    if re.search(r"expired|not yet current|too skewed|TimeTooSkewed", body, re.IGNORECASE):
        return "this machine's clock is wrong"
    found = re.search(r"<Code>(\w{1,60})</Code>", body)
    code = found.group(1) if found else str(status)
    return "refused" if code in REFUSED else "the provider answered " + code


def try_keys(current, pairs):
    """ลอง key ที่เครื่องถืออยู่จริง ไม่ใช่ตัวในตู้"""
    results = {}
    for name, pair in pairs.items():
        key_id, secret = current.get(pair["id"]), current.get(pair["secret"])
        results[name] = ask_owner(*pair["ask"], key_id, secret) if key_id and secret else "not on this machine yet"
    return results


# --- ดูอย่างเดียว (watch) ---


def watch_tunnel(_):
    ready = call(["kubectl", "-n", "skypilot-ingress", "get", "deploy", "cloudflare-tunnel", "-o", "jsonpath={.status.readyReplicas}"])
    return "ok" if ready.strip() not in ("", "0") else "the tunnel is not running"


def watch_registry_push(address):
    login = K8sSecret({"namespace": "vlab-scan", "secret": "registry-push"}).read()
    pair = "%s:%s" % (login.get("username", ""), login.get("password", ""))
    try:
        status, _ = send("http://%s/v2/" % address, {"Authorization": "Basic " + base64.b64encode(pair.encode()).decode()})
    except (OSError, ValueError):
        return "could not reach the registry"
    return {200: "ok", 401: "refused"}.get(status, "the registry answered %d" % status)


def watch_ecr_sync(_):
    """key อ่านได้เฉพาะ root จึงดูผลรอบล่าสุดแทน ล้มได้หลายเหตุ จึงไม่ฟันธงว่า key ตาย"""
    for _ in range(8):  # กำลังรันอยู่จะยังไม่มีเวลาจบ
        lines = call(["systemctl", "show", "vlab-ecr-sync.service", "-p", "LoadState,ActiveState,Result,ExecMainExitTimestampMonotonic"])
        unit = dict(line.partition("=")[::2] for line in lines.splitlines())
        if unit.get("ActiveState") != "activating":
            break
        time.sleep(2)
    if unit.get("LoadState") != "loaded":
        return "ECR sync is not installed"
    if unit.get("Result") != "success":
        return "the last sync failed"
    age = time.clock_gettime(time.CLOCK_MONOTONIC) - int(unit.get("ExecMainExitTimestampMonotonic") or 0) / 1e6
    return "ok" if age < 900 else "no sync in the last 15 minutes"


WATCH = {"tunnel": watch_tunnel, "registry-push": watch_registry_push, "ecr-sync": watch_ecr_sync}


def work(job):
    if job["do"] == "watch":
        return {"result": WATCH[job["what"]](job["address"])}
    place = {"compose": Compose, "k8s-secret": K8sSecret}[job["kind"]](job["place"])
    if job["do"] == "push":
        return push(place, job["values"])
    current = place.read()
    return {"has": describe(current, job["names"]), "works": try_keys(current, job.get("pairs", {}))}


def main():
    try:
        answer = work(json.load(sys.stdin))
    except Failed as error:
        answer = {"error": str(error)}
    print("VLAB " + json.dumps(answer))


if __name__ == "__main__":
    main()
