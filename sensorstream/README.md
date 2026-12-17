# Sensorstream

webcam ตรวจหาตุ๊กตาด้วย YOLOv8n แล้วส่งผลเป็น JSON เข้า MQTT ภาพไม่ถูกบันทึกและไม่ออกจากเครื่อง

## เริ่มใช้

```bash
cd sensorstream
cp .env.example .env            # แล้วตั้ง MQTT_PASSWORD
docker compose up -d            # Mosquitto ที่ 127.0.0.1:1883
python3 -m venv camera/.venv
camera/.venv/bin/pip install -r camera/requirements.txt

set -a; . ./.env; set +a
camera/.venv/bin/python camera/camera.py --probe   # ดูว่ากล้องเห็นตุ๊กตาเป็นอะไร
camera/.venv/bin/python camera/camera.py           # ส่งเข้า MQTT ทุก 5 วินาที
```

ถ้า `--probe` เห็นตุ๊กตาเป็นคลาสอื่น ให้แก้ `DETECT_LABELS` ใน `.env`

## เทส

```bash
cd camera && python3 -m unittest
```
