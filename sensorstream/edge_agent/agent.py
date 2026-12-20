"""edge-agent: ดึงค่าของทุก stack จาก S3 แล้วเขียนไฟล์ที่ Mosquitto กับ bridge ใช้

backend เขียน control/stacks.json (ดู docs/SENSORSTREAM_EDGE.md) agent ดึงทุก POLL_SECONDS แล้วเขียนลง /control:
- passwd       รหัส MQTT (hash) ของ bridge + อุปกรณ์ของ stack ที่ไม่ stopped ให้ Mosquitto
- stacks.json  รายการ stack แบบไม่มี hash ให้ bridge
- generation   เขียนเป็นอย่างสุดท้าย Mosquitto เห็นเลขเปลี่ยนแล้วโหลด passwd ใหม่ (SIGHUP)

ไม่มีไฟล์ control = แบบเดิม: รหัสอุปกรณ์ตัวเดียวจาก MQTT_USER / MQTT_PASSWORD และ stacks ว่าง
ไฟล์ control เสีย = ใช้ค่าล่าสุดที่ใช้ได้ต่อ ไม่แตะไฟล์ใน /control
"""

import base64
import hashlib
import json
import logging
import os
import re
import secrets
import sys
import time
from pathlib import Path

log = logging.getLogger("edge-agent")

SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,19}$")
# อยู่ใน topic sensors/<mqtt_user>/bear ผ่าน %u ของ ACL ห้ามมี / + # หรือช่องว่าง
MQTT_USER = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
DEVICE = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")
MOSQUITTO_HASH = re.compile(r"^\$7\$\d+\$[A-Za-z0-9+/]+=*\$[A-Za-z0-9+/]+=*$")
STATUSES = {"running", "paused", "stopped"}
MIN_INTERVAL_SECONDS = 300
RESERVED_USERS = {"bridge"}


class ControlError(ValueError):
    pass


def mosquitto_hash(password, iterations=20000, salt=None):
    """hash แบบ $7$ ของ mosquitto_passwd (PBKDF2-SHA512, salt 64 ไบต์)"""
    salt = salt if salt is not None else secrets.token_bytes(64)
    digest = hashlib.pbkdf2_hmac("sha512", password.encode(), salt, iterations, 64)
    return f"$7${iterations}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def parse_control(data):
    """ตรวจไฟล์ control ทั้งไฟล์ ผิดข้อเดียวไม่ใช้ทั้งไฟล์ (backend เป็นคนเขียนคนเดียว ผิดแปลว่ามีบั๊ก)"""
    if not isinstance(data, dict) or data.get("version") != 1:
        raise ControlError("version ต้องเป็น 1")
    generation = data.get("generation")
    if not isinstance(generation, int) or generation < 0:
        raise ControlError("generation ต้องเป็นจำนวนเต็มไม่ติดลบ")
    stacks = data.get("stacks")
    if not isinstance(stacks, list):
        raise ControlError("stacks ต้องเป็น list")

    slugs, users, out = set(), set(), []
    for i, stack in enumerate(stacks):
        where = f"stacks[{i}]"
        slug = stack.get("slug")
        if not isinstance(slug, str) or not SLUG.match(slug) or slug in slugs:
            raise ControlError(f"{where}.slug ผิดหรือซ้ำ")
        slugs.add(slug)
        if stack.get("status") not in STATUSES:
            raise ControlError(f"{where}.status ต้องเป็น {sorted(STATUSES)}")
        interval = stack.get("interval_seconds")
        if not isinstance(interval, int) or interval < MIN_INTERVAL_SECONDS:
            raise ControlError(f"{where}.interval_seconds ต้องไม่ต่ำกว่า {MIN_INTERVAL_SECONDS}")
        if not isinstance(stack.get("payload_url"), str) or not stack["payload_url"]:
            raise ControlError(f"{where}.payload_url ว่าง")
        if not isinstance(stack.get("workflow"), dict):
            raise ControlError(f"{where}.workflow ต้องเป็น object")

        devices = []
        for j, device in enumerate(stack.get("devices", [])):
            dwhere = f"{where}.devices[{j}]"
            name, user, pw_hash = device.get("name"), device.get("mqtt_user"), device.get("password_hash")
            if not isinstance(name, str) or not DEVICE.match(name):
                raise ControlError(f"{dwhere}.name ผิด")
            if not isinstance(user, str) or not MQTT_USER.match(user) or user in RESERVED_USERS or user in users:
                raise ControlError(f"{dwhere}.mqtt_user ผิด ซ้ำ หรือเป็นชื่อสงวน")
            if not user.startswith(f"{slug}-"):
                raise ControlError(f"{dwhere}.mqtt_user ต้องขึ้นต้นด้วย {slug}-")
            if not isinstance(pw_hash, str) or not MOSQUITTO_HASH.match(pw_hash):
                raise ControlError(f"{dwhere}.password_hash ไม่ใช่ hash แบบ $7$")
            users.add(user)
            devices.append({"name": name, "mqtt_user": user, "password_hash": pw_hash})

        out.append({
            "slug": slug,
            "status": stack["status"],
            "interval_seconds": interval,
            "payload_url": stack["payload_url"],
            "workflow": stack["workflow"],
            "devices": devices,
        })
    return {"generation": generation, "stacks": out}


def render(control, bridge_password, legacy_user=None, legacy_password=None):
    """คืน (passwd, stacks ที่ไม่มี hash) control เป็น None = แบบเดิม"""
    lines = [f"bridge:{mosquitto_hash(bridge_password)}"]
    if control is None:
        if legacy_user and legacy_password:
            lines.append(f"{legacy_user}:{mosquitto_hash(legacy_password)}")
        return "\n".join(lines) + "\n", []

    view = []
    for stack in control["stacks"]:
        if stack["status"] != "stopped":
            lines += [f"{d['mqtt_user']}:{d['password_hash']}" for d in stack["devices"]]
        view.append({**stack, "devices": [{"name": d["name"], "mqtt_user": d["mqtt_user"]} for d in stack["devices"]]})
    return "\n".join(lines) + "\n", view


def write_atomic(path, text, mode):
    tmp = path.with_name(f".{path.name}.tmp")
    tmp.write_text(text)
    tmp.chmod(mode)
    os.replace(tmp, path)


def apply(out_dir, passwd, stacks_view, generation):
    """เขียน generation เป็นอย่างสุดท้าย Mosquitto จะได้ไม่โหลดไฟล์ที่เขียนไม่ครบ"""
    write_atomic(out_dir / "passwd", passwd, 0o600)
    write_atomic(out_dir / "stacks.json", json.dumps({"stacks": stacks_view}, ensure_ascii=False, indent=2), 0o644)
    write_atomic(out_dir / "generation", f"{generation}\n", 0o644)


class S3Source:
    """อ่าน control จาก S3 ใช้ ETag ไม่ต้องโหลดซ้ำถ้าไม่เปลี่ยน"""

    def __init__(self, env):
        import boto3

        self.bucket = env["S3_BUCKET"]
        self.key = env.get("CONTROL_KEY", "control/stacks.json")
        self.s3 = boto3.client("s3", region_name=env["S3_REGION"],
                               aws_access_key_id=env["S3_ACCESS_KEY"], aws_secret_access_key=env["S3_SECRET_KEY"])
        self.etag = None

    def fetch(self):
        """คืน ("missing", None) / ("same", None) / ("changed", dict)"""
        from botocore.exceptions import ClientError

        kwargs = {"Bucket": self.bucket, "Key": self.key}
        if self.etag:
            kwargs["IfNoneMatch"] = self.etag
        try:
            obj = self.s3.get_object(**kwargs)
        except ClientError as e:
            code = e.response.get("Error", {}).get("Code")
            if code in ("304", "NotModified"):
                return "same", None
            if code in ("NoSuchKey", "404"):
                self.etag = None
                return "missing", None
            raise
        self.etag = obj["ETag"]
        return "changed", json.loads(obj["Body"].read())


class FileSource:
    """อ่าน control จากไฟล์ในเครื่อง ใช้เทส"""

    def __init__(self, path):
        self.path = Path(path)
        self.mtime = None

    def fetch(self):
        if not self.path.exists():
            self.mtime = None
            return "missing", None
        mtime = self.path.stat().st_mtime_ns
        if mtime == self.mtime:
            return "same", None
        self.mtime = mtime
        return "changed", json.loads(self.path.read_text())


class Agent:
    def __init__(self, source, out_dir, env):
        self.source = source
        self.out_dir = Path(out_dir)
        self.env = env
        self.mode = None  # "legacy" หรือ generation ของ control ที่ใช้อยู่
        self.counter = int(time.time())  # เลข generation ที่ Mosquitto เห็น เพิ่มทุกครั้งที่เขียน

    def _write(self, control):
        passwd, view = render(control, self.env["BRIDGE_PASSWORD"], self.env.get("MQTT_USER"), self.env.get("MQTT_PASSWORD"))
        self.counter += 1
        apply(self.out_dir, passwd, view, self.counter)

    def step(self):
        """ดึงหนึ่งครั้ง คืนว่าเขียนไฟล์ใหม่ไหม"""
        if self.source is None:
            state, data = "missing", None
        else:
            try:
                state, data = self.source.fetch()
            except Exception as e:  # S3 ล่มหรือเน็ตหลุด ใช้ของเดิมต่อ
                log.warning("ดึง control ไม่ได้ ใช้ค่าเดิมต่อ: %s", e)
                return False

        if state == "missing":
            if self.mode == "legacy":
                return False
            self._write(None)
            self.mode = "legacy"
            log.info("ไม่มีไฟล์ control ใช้รหัสจาก .env")
            return True
        if state == "same":
            return False

        try:
            control = parse_control(data)
        except ControlError as e:
            log.error("ไฟล์ control ใช้ไม่ได้ ใช้ค่าเดิมต่อ: %s", e)
            return False
        if self.mode == control["generation"]:
            return False
        self._write(control)
        self.mode = control["generation"]
        log.info("ใช้ control generation %s (%d stack)", control["generation"], len(control["stacks"]))
        return True


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S", stream=sys.stdout)
    env = os.environ
    if env.get("CONTROL_FILE"):
        source = FileSource(env["CONTROL_FILE"])
    elif env.get("S3_BUCKET"):
        source = S3Source(env)
    else:
        source = None  # โน้ตบุ๊ก: ไม่มี S3 ใช้ .env อย่างเดียว
    agent = Agent(source, env.get("CONTROL_DIR", "/control"), env)
    seconds = int(env.get("POLL_SECONDS", "30"))
    while True:
        agent.step()
        time.sleep(seconds)


if __name__ == "__main__":
    main()
