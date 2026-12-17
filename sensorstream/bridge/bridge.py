"""รับข้อความจากเซ็นเซอร์ทาง MQTT ต่อท้าย CSV แยกไฟล์ตามวัน (เวลาไทย) และสั่งเริ่ม workflow ตามรอบ"""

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


def trigger_loop(command, seconds, stop):
    """สั่ง command ทุก seconds วินาที รอให้รอบก่อนจบก่อนเสมอ รอบที่เลยเวลาไปแล้วจะถูกข้าม"""
    while not stop.wait(seconds - time.time() % seconds):
        started = time.monotonic()
        try:
            done = subprocess.run(command, capture_output=True, text=True, timeout=seconds)
        except (OSError, subprocess.TimeoutExpired) as e:
            log.error("workflow ล้มเหลว: %s", e)
            continue
        if done.returncode:
            log.error("workflow ล้มเหลว (%s): %s", done.returncode, (done.stderr or done.stdout)[-2000:])
        else:
            log.info("workflow เสร็จใน %.1f วินาที", time.monotonic() - started)


def main():
    import paho.mqtt.client as mqtt

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    env = os.environ
    raw_dir = Path(env.get("RAW_DIR", "data/raw"))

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
        append(raw_dir, row)
        log.info("%s %s bear=%s", row["ts"], row["device"], row["bear"])

    # session ค้างไว้ที่ broker ข้อความที่เข้ามาตอน bridge ปิดอยู่จะถูกส่งให้ตอนกลับมา
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="bridge", clean_session=False)
    client.username_pw_set(env["MQTT_USER"], env["MQTT_PASSWORD"])
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(env.get("MQTT_HOST", "127.0.0.1"), int(env.get("MQTT_PORT", "1883")))

    stop = threading.Event()
    command = shlex.split(env.get("TRIGGER_COMMAND", ""))
    if command:
        seconds = int(env.get("TRIGGER_SECONDS", "300"))
        threading.Thread(target=trigger_loop, args=(command, seconds, stop), daemon=True).start()
    try:
        client.loop_forever()
    except KeyboardInterrupt:
        client.disconnect()
    finally:
        stop.set()


if __name__ == "__main__":
    main()
