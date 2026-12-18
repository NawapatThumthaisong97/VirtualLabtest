"""อ่าน webcam ตรวจหาตุ๊กตาด้วย YOLOv8n แล้วส่งผลเป็น JSON เข้า MQTT

ภาพอยู่ใน RAM เท่านั้น ไม่เขียนลงไฟล์และไม่ส่งออกจากเครื่อง
"""

import argparse
import json
import logging
import math
import os
import time
from datetime import datetime
from pathlib import Path

log = logging.getLogger("camera")

MOVE_PIXELS = 30
MODEL_PATH = Path(__file__).with_name("yolov8n.pt")


def build_message(detections, labels, min_conf, last_center, now):
    """แปลงผลตรวจหนึ่งเฟรมเป็นข้อความ คืน (ข้อความ, จุดกึ่งกลางล่าสุดที่เจอ)

    detections คือ list ของ (label, conf, x, y) โดย x, y เป็นจุดกึ่งกลางกรอบ
    """
    found = [d for d in detections if d[0] in labels and d[1] >= min_conf]
    ts = now.isoformat(timespec="seconds")
    if not found:
        # ต้องส่ง false ด้วย ฝั่งสรุปจะได้แยก "หาย" ออกจาก "กล้องไม่ส่งข้อมูล"
        msg = {"ts": ts, "bear": False, "conf": 0.0, "x": None, "y": None, "moved": False}
        return msg, last_center

    _, conf, x, y = max(found, key=lambda d: d[1])
    moved = last_center is not None and math.dist((x, y), last_center) > MOVE_PIXELS
    msg = {"ts": ts, "bear": True, "conf": round(conf, 2), "x": round(x), "y": round(y), "moved": moved}
    return msg, (x, y)


def load_model():
    from ultralytics import YOLO, settings

    settings.update({"sync": False})  # ปิดการส่งสถิติการใช้งานออกไปข้างนอก
    return YOLO(str(MODEL_PATH))


def detect(model, frame, min_conf):
    result = model.predict(frame, conf=min_conf, device="cpu", save=False, verbose=False)[0]
    return [
        (result.names[int(b.cls)], float(b.conf), float(b.xywh[0][0]), float(b.xywh[0][1]))
        for b in result.boxes
    ]


class Camera:
    def __init__(self, index):
        self.index = index
        self.cap = None

    def read(self):
        """คืนเฟรมล่าสุด หรือ None ถ้ากล้องมีปัญหา (รอบหน้าจะลองเปิดใหม่)"""
        import cv2

        if self.cap is None:
            self.cap = cv2.VideoCapture(self.index, cv2.CAP_V4L2)
        # ทิ้งเฟรมเก่าที่ค้างใน buffer ไม่งั้นจะได้ภาพของรอบที่แล้ว
        for _ in range(5):
            self.cap.grab()
        ok, frame = self.cap.read()
        if ok:
            return frame
        self.close()
        return None

    def close(self):
        if self.cap is not None:
            self.cap.release()
            self.cap = None


def connect_mqtt(host, port, user, password):
    import paho.mqtt.client as mqtt

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.username_pw_set(user, password)
    client.on_connect = lambda c, u, f, reason, p: log.info("MQTT: %s", reason)
    client.on_disconnect = lambda c, u, f, reason, p: log.warning("MQTT หลุด: %s", reason)
    client.connect_async(host, port)
    client.loop_start()  # ต่อใหม่เองถ้าหลุด
    return client


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe", action="store_true", help="พิมพ์ทุกอย่างที่กล้องเห็น ไม่ส่ง MQTT")
    parser.add_argument("--count", type=int, default=0, help="หยุดหลังทำครบกี่เฟรม (0 = ไม่หยุด)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")

    env = os.environ
    device = env.get("DEVICE_NAME", "home-cam")
    labels = {s.strip() for s in env.get("DETECT_LABELS", "teddy bear").split(",")}
    min_conf = float(env.get("MIN_CONFIDENCE", "0.5"))
    interval = 1.0 if args.probe else float(env.get("INTERVAL_SECONDS", "5"))
    topic = f"sensors/{device}/bear"

    model = load_model()
    unknown = labels - set(model.names.values())
    if unknown:
        parser.error(f"โมเดลไม่มีคลาส {', '.join(sorted(unknown))}")

    camera = Camera(int(env.get("CAMERA_INDEX", "0")))
    client = None
    if not args.probe:
        client = connect_mqtt(
            env.get("MQTT_HOST", "127.0.0.1"), int(env.get("MQTT_PORT", "1883")),
            env["MQTT_USER"], env["MQTT_PASSWORD"],
        )

    last_center = None
    done = 0
    try:
        while not args.count or done < args.count:
            started = time.monotonic()
            frame = camera.read()
            if frame is None:
                log.warning("อ่านกล้องไม่ได้ ข้ามรอบนี้")
            elif args.probe:
                seen = detect(model, frame, 0.1)
                log.info("เห็น: %s", ", ".join(f"{d[0]} {d[1]:.2f}" for d in seen) or "ไม่เจออะไร")
            else:
                msg, last_center = build_message(
                    detect(model, frame, min_conf), labels, min_conf, last_center,
                    datetime.now().astimezone(),
                )
                client.publish(topic, json.dumps(msg), qos=1)
                log.info("%s %s", topic, json.dumps(msg))
            del frame
            done += 1
            time.sleep(max(0.0, interval - (time.monotonic() - started)))
    except KeyboardInterrupt:
        pass
    finally:
        camera.close()
        if client is not None:
            client.disconnect()
            client.loop_stop()


if __name__ == "__main__":
    main()
