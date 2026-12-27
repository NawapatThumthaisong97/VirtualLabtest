# SIEM test stack ของ CI

`siem-stack.sh` เปิด NATS, VictoriaLogs, S3 gateway (local-only) และ Grafana บนเครื่องเดียว และตรวจ config กับ VRL ด้วย Vector
image tag อ่านจาก manifest ใน `k8s/siem`
สิ่งที่ทดสอบและไม่ได้ทดสอบดู [`docs/SIEM.md`](../../../docs/SIEM.md) ข้อ 5

| คำสั่ง | ทำอะไร |
|---|---|
| `bash web-portal/siem/ci/siem-stack.sh up` | ตรวจ config, เปิดทุก service, รอจนพร้อม |
| `bash web-portal/siem/ci/siem-stack.sh health` | ตรวจว่าทุก service ยังรันและตอบ health |
| `bash web-portal/siem/ci/siem-stack.sh down` | ลบ container ที่สคริปต์สร้าง และหยุด gateway |

## รันในเครื่อง

ใช้เครื่องหรือ VM ที่ทิ้งได้เท่านั้น: service ใช้ host network, NATS / VictoriaLogs / gateway ไม่มีการยืนยันตัวตน และ Grafana เปิด anonymous สิทธิ์ Viewer

- Linux ที่มี Docker, `sudo`, `curl`, `python3` ที่ลง `web-portal/backend/requirement.txt` แล้ว
- port 3000, 4222, 8222, 9000, 9428 ต้องว่าง
- `up` ลบ `/tmp/siem-ci` แล้วสร้างใหม่ทุกครั้ง
- สคริปต์สร้าง `/s3-cold-archive`, `/etc/sigma-rules`, `/tmp/siem-ci` และ `down` ไม่ลบโฟลเดอร์เหล่านี้
- เทสต้องมี Postgres ที่ `localhost:5432` มี DB `virtual_lab_test`

```bash
bash web-portal/siem/ci/siem-stack.sh up
cd web-portal/backend
TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/virtual_lab_test SIEM_CI_LIVE=1 pytest tests/monitor
cd ../..
bash web-portal/siem/ci/siem-stack.sh down
```
