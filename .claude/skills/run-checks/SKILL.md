---
name: run-checks
description: เลือก test, build, lint ตามไฟล์ที่แก้ แล้วให้ agent test-runner รันและสรุปผล ใช้หลังแก้โค้ดใน repo นี้ ก่อนบอกว่างานเสร็จ หรือเมื่อผู้ใช้ขอให้รันเทส
argument-hint: "[path หรือส่วนของระบบ ถ้าไม่ใส่จะดูจาก diff]"
---

ขอบเขตที่ผู้ใช้ระบุ (ว่างได้): $ARGUMENTS

## 1. หาไฟล์ที่แก้

ถ้าผู้ใช้ระบุขอบเขต ให้ใช้ตามนั้น ถ้าไม่ระบุ ให้รวมผลของสองคำสั่งนี้

```bash
git diff --name-only "$(git merge-base origin/main HEAD)"
git ls-files --others --exclude-standard
```

## 2. เลือกคำสั่ง

`PY` คือ `web-portal/backend/.venv/Scripts/python` บน Windows หรือ `.venv/bin/python` บน macOS/Linux ให้แทนเป็น absolute path

| ไฟล์ที่แก้ | รันที่ | คำสั่ง |
|---|---|---|
| `web-portal/backend/**` | `web-portal/backend` | `PYTHONUTF8=1 TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/virtual_lab_test PY -m pytest --no-case-table` |
| `web-portal/frontend/**` | `web-portal/frontend` | `npm run build`, `npm test`, `npm run lint` |
| `scan-runner/**` | root | `PY -m pytest scan-runner/tests` |
| `sensorstream/{camera,bridge,edge_agent}/**` | โฟลเดอร์นั้น | `python3 -m unittest` (Windows: รันใน WSL) |
| `sensorstream/{workflows,actions}/**` | `sensorstream/bridge` | `python3 -m unittest` (Windows: รันใน WSL) |
| `sensorstream/{camera,functions,workflows}/**` | `web-portal/backend` | คำสั่ง backend ข้างบน ต่อท้ายด้วย `tests/sensorstream` |
| `k8s/siem/**`, `web-portal/siem/**`, `web-portal/docker-compose*.yml`, `ansible/roles/{web-service,siem-layer1-collector}/**` | `web-portal/backend` | คำสั่ง backend ข้างบน ต่อท้ายด้วย `tests/monitor` |
| `k8s/auth/**` | `web-portal/backend` | คำสั่ง backend ข้างบน ต่อท้ายด้วย `tests/auth/test_auth_infra.py` |
| `k8s/**/*.yaml` | root | `PYTHONUTF8=1 PY -c "import sys,yaml;[list(yaml.safe_load_all(open(f))) for f in sys.argv[1:]]" <ไฟล์ที่แก้>` (ตรวจแค่ว่าเป็น YAML ถูกต้อง) |
| `ansible/**` | root | `bash .claude/skills/run-checks/check-infra.sh ansible` (Windows: เติม `wsl -d <distro> --` ข้างหน้า) ไม่ได้ตรวจ `templates/`, ไฟล์ใน `files/` ที่ไม่ใช่ `.sh` หรือ `.py` และค่าตัวแปร ถ้าแก้ส่วนนั้นให้รายงานว่า "ยังไม่ได้ทดสอบ" |
| `terraform/**`, `sensorstream/terraform/**`, `cloudflare-worker/**` | root | `bash .claude/skills/run-checks/check-infra.sh terraform` |
| `.claude/hooks/**`, `.claude/settings.json` | root | `python -m unittest discover -s .claude/hooks` |
| เอกสารอย่างเดียว | | ไม่ต้องรัน ให้บอกว่าไม่มีอะไรให้ทดสอบ |

- ต้องใส่ `TEST_DATABASE_URL` เสมอ ถ้าไม่ใส่ เทสจะใช้ host จาก `.env` ของผู้ใช้ และล้างตารางใน DB เทสที่นั่น
- ถ้าแก้ `web-portal/backend/tests/` แล้วเพิ่มโฟลเดอร์ใหม่ ต้องมี job ใหม่ใน `.github/workflows/backend-tests.yml` ด้วย
- ห้ามรัน `script/test_*` เพราะ deploy, จำลองการโจมตี หรือยิง event ปลอมเข้าระบบจริง
- ไฟล์ที่ไม่เข้าแถวไหนเลย ให้รายงานว่า "ยังไม่ได้ทดสอบ"

## 3. ให้ test-runner รัน

เรียก agent `test-runner` ตัวเดียว ส่งรายการคำสั่งพร้อมโฟลเดอร์ที่ต้องรัน
ชุดที่ไม่เกี่ยวกันให้รันพร้อมกันได้ แต่ห้ามรันสองชุดกับ DB เดียวกันพร้อมกัน

## 4. สรุป

ตาราง: ส่วน | คำสั่ง | passed | failed | skipped | ผล

- ผล "ผ่าน" ใช้ได้เมื่อ exit 0 และไม่มี test ที่เกี่ยวกับไฟล์ที่แก้ถูก skip
- backend ที่ต่อ DB ไม่ได้จะ skip หลายร้อยข้อแต่ exit 0 ได้ ให้ผลเป็น "ยังไม่ได้ทดสอบ"
- ข้อที่ fail อยู่แล้วบน main ให้แยกบอก พร้อมหลักฐานว่า fail ก่อนแก้จริง
