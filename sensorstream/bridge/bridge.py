"""รับข้อความจากเซ็นเซอร์ทาง MQTT ต่อท้าย CSV แยกไฟล์ตามวัน (เวลาไทย) และสั่งเริ่ม workflow ตามรอบ

มี /control/stacks.json (edge-agent เขียนจาก control บน S3) = หลาย stack:
  CSV ไปที่ <RAW_DIR>/<slug>/<วัน>.csv สั่งรอบของแต่ละ stack ตาม interval_seconds ข้าม stack ที่ paused
ไม่มีไฟล์นั้น = แบบเดิมจาก .env ทุกอย่าง (TRIGGER_COMMAND / TRIGGER_SECONDS)
"""

import csv
import json
import logging
import math
import os
import re
import shlex
import subprocess
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

log = logging.getLogger("bridge")

THAI_TIME = timezone(timedelta(hours=7))
COLUMNS = ["ts", "device", "bear", "conf", "x", "y", "moved"]
TOPIC = re.compile(r"^sensors/([A-Za-z0-9_-]+)/bear$")


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def parse(topic, payload):
    """ตรวจข้อความแล้วคืนแถว CSV ถ้ารูปแบบผิดจะ raise ValueError"""
    match = TOPIC.match(topic)
    if not match:
        raise ValueError("topic ไม่ใช่ sensors/<device>/bear")
    data = json.loads(payload)  # JSONDecodeError กับ UnicodeDecodeError เป็น ValueError อยู่แล้ว
    if not isinstance(data, dict):
        raise ValueError("ต้องเป็น JSON object")
    if not isinstance(data.get("ts"), str):
        raise ValueError("ts ต้องเป็นข้อความ")
    ts = datetime.fromisoformat(data["ts"])
    if ts.tzinfo is None:
        raise ValueError("ts ต้องมี timezone")
    if not isinstance(data.get("bear"), bool) or not isinstance(data.get("moved"), bool):
        raise ValueError("bear และ moved ต้องเป็น true/false")
    if not _number(data.get("conf")) or not 0 <= data["conf"] <= 1:
        raise ValueError("conf ต้องอยู่ระหว่าง 0 ถึง 1")
    for key in ("x", "y"):
        if not (_number(data.get(key)) or (data.get(key) is None and not data["bear"])):
            raise ValueError(f"{key} ต้องเป็นตัวเลข")
    return {
        "ts": ts.astimezone(THAI_TIME).isoformat(timespec="seconds"),
        "device": match[1],
        "bear": int(data["bear"]),
        "conf": data["conf"],
        "x": data.get("x"),
        "y": data.get("y"),
        "moved": int(data["moved"]),
    }


def append(raw_dir, row):
    """ต่อแถวลงไฟล์ของวันนั้น คืน path"""
    raw_dir.mkdir(parents=True, exist_ok=True)
    path = raw_dir / f"{row['ts'][:10]}.csv"
    with open(path, "a+b") as f:
        size = f.seek(0, os.SEEK_END)
        if size:
            # ถ้าโปรแกรมตายกลางบรรทัด ให้ขึ้นบรรทัดใหม่ก่อน แถวใหม่จะได้ไม่ติดกับแถวที่ขาด
            f.seek(-1, os.SEEK_END)
            if f.read(1) != b"\n":
                f.write(b"\n")
        else:
            f.write((",".join(COLUMNS) + "\n").encode())
    with open(path, "a", newline="") as f:
        csv.DictWriter(f, COLUMNS, lineterminator="\n").writerow(row)
    return path


def trigger_loop(command, seconds, stop, skip=lambda: False):
    """สั่ง command ทุก seconds วินาที รอให้รอบก่อนจบก่อนเสมอ รอบที่เลยเวลาไปแล้วจะถูกข้าม
    skip() เป็นจริง = ไม่สั่งรอบนั้น (มีไฟล์ control แล้ว stack เป็นคนสั่งเอง)"""
    while not stop.wait(seconds - time.time() % seconds):
        if skip():
            continue
        run_once(command, None, seconds, "workflow")


class Stacks:
    """รายการ stack จาก <CONTROL_DIR>/stacks.json อ่านใหม่เมื่อไฟล์ generation เปลี่ยน"""

    def __init__(self, control_dir):
        self.dir = Path(control_dir) if control_dir else None
        self.generation = None
        self.by_slug = {}
        self.slug_of_user = {}

    @property
    def active(self):
        """มีไฟล์ control ที่มี stack = โหมดหลาย stack"""
        return bool(self.by_slug)

    def refresh(self):
        """คืน True ถ้าอ่านใหม่ อ่านไม่ได้ = ใช้ชุดเดิมต่อ"""
        if not self.dir:
            return False
        try:
            generation = (self.dir / "generation").read_text().strip()
        except OSError:
            generation = None
        if generation == self.generation:
            return False
        try:
            stacks = json.loads((self.dir / "stacks.json").read_text())["stacks"] if generation else []
        except (OSError, ValueError, KeyError) as e:
            log.error("อ่าน stacks.json ไม่ได้ ใช้ชุดเดิมต่อ: %s", e)
            return False
        self.generation = generation
        self.by_slug = {s["slug"]: s for s in stacks}
        self.slug_of_user = {d["mqtt_user"]: s["slug"] for s in stacks for d in s["devices"]}
        log.info("stack: %s", ", ".join(f"{s['slug']}={s['status']}" for s in stacks) or "ไม่มี (ใช้ .env)")
        return True

    def raw_dir_for(self, base, device):
        """โฟลเดอร์ CSV ของข้อความนี้ None = ทิ้ง (อุปกรณ์ไม่อยู่ใน stack ไหน หรือ stack หยุดแล้ว)"""
        if not self.active:
            return base
        slug = self.slug_of_user.get(device)
        if not slug or self.by_slug[slug]["status"] == "stopped":
            return None
        return base / slug


def due_stacks(stacks, last_slot, now):
    """stack ที่ถึงรอบ (running เท่านั้น) รอบแรกที่เห็น stack รอถึงรอบถัดไปก่อน เหมือน trigger_loop"""
    due = []
    for slug, stack in stacks.by_slug.items():
        interval = int(stack["interval_seconds"])
        slot = int(now // interval)
        if stack["status"] != "running":
            last_slot.pop(slug, None)
            continue
        if slug not in last_slot:
            last_slot[slug] = slot
        elif slot > last_slot[slug]:
            last_slot[slug] = slot
            due.append(slug)
    for slug in set(last_slot) - set(stacks.by_slug):
        del last_slot[slug]
    return due


def stack_env(env, stack, raw_base):
    """env ของ start_workflow สำหรับ stack นี้ (key มาจาก env ของ bridge เหมือนเดิม)"""
    return {**env,
            "WORKFLOW_JSON": json.dumps(stack["workflow"]),
            "PAYLOAD_URL": stack["payload_url"],
            "RAW_DIR": str(raw_base / stack["slug"]),
            "S3_PREFIX": f"stacks/{stack['slug']}"}


def run_once(command, env, seconds, label):
    started = time.monotonic()
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=seconds, env=env)
    except (OSError, subprocess.TimeoutExpired) as e:
        log.error("%s ล้มเหลว: %s", label, e)
        return
    if done.returncode:
        log.error("%s ล้มเหลว (%s): %s", label, done.returncode, (done.stderr or done.stdout)[-2000:])
    else:
        log.info("%s เสร็จใน %.1f วินาที", label, time.monotonic() - started)


def stack_loop(stacks, command, env, raw_base, stop, tick=5):
    """ทุก tick วินาที: อ่าน control ใหม่ถ้าเปลี่ยน แล้วสั่ง stack ที่ถึงรอบ stack เดียวกันไม่ซ้อนรอบ"""
    last_slot, running = {}, {}
    while not stop.wait(tick):
        stacks.refresh()
        for slug in due_stacks(stacks, last_slot, time.time()):
            if running.get(slug) and running[slug].is_alive():
                log.warning("%s รอบก่อนยังไม่จบ ข้ามรอบนี้", slug)
                continue
            stack = stacks.by_slug[slug]
            t = threading.Thread(target=run_once, daemon=True, args=(
                command, stack_env(env, stack, raw_base), int(stack["interval_seconds"]), f"workflow {slug}"))
            running[slug] = t
            t.start()


def main():
    import paho.mqtt.client as mqtt

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    env = os.environ
    raw_dir = Path(env.get("RAW_DIR", "data/raw"))
    stacks = Stacks(env.get("CONTROL_DIR"))
    stacks.refresh()

    def on_connect(client, userdata, flags, reason, properties):
        log.info("MQTT: %s", reason)
        if not reason.is_failure:
            client.subscribe("sensors/#", qos=1)

    def on_message(client, userdata, message):
        try:
            row = parse(message.topic, message.payload)
        except ValueError as e:
            log.warning("ข้ามข้อความจาก %s: %s", message.topic, e)
            return
        target = stacks.raw_dir_for(raw_dir, row["device"])
        if target is None:
            log.warning("ข้ามข้อความจาก %s: ไม่อยู่ใน stack ที่รับข้อมูล", row["device"])
            return
        append(target, row)
        log.info("%s %s bear=%s", row["ts"], row["device"], row["bear"])

    # session ค้างไว้ที่ broker ข้อความที่เข้ามาตอน bridge ปิดอยู่จะถูกส่งให้ตอนกลับมา
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="bridge", clean_session=False)
    client.username_pw_set("bridge", env["BRIDGE_PASSWORD"])
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(env.get("MQTT_HOST", "127.0.0.1"), int(env.get("MQTT_PORT", "1883")))

    stop = threading.Event()
    command = shlex.split(env.get("TRIGGER_COMMAND", ""))
    if stacks.dir:
        # หลาย stack: สั่งด้วย start_workflow ต่อ stack (ยังไม่มีไฟล์ control = ไม่มี stack ไม่สั่งอะไร)
        stack_command = shlex.split(env.get("STACK_TRIGGER_COMMAND", "python /app/start_workflow.py"))
        threading.Thread(target=stack_loop, args=(stacks, stack_command, dict(env), raw_dir, stop), daemon=True).start()
    if command:
        seconds = int(env.get("TRIGGER_SECONDS", "300"))
        threading.Thread(target=trigger_loop, args=(command, seconds, stop, lambda: stacks.active), daemon=True).start()
    try:
        client.loop_forever()
    except KeyboardInterrupt:
        client.disconnect()
    finally:
        stop.set()


if __name__ == "__main__":
    main()
