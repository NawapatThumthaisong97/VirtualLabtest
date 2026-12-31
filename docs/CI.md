# CI

`.github/workflows/ci.yml` รันทุก PR และทุก push เข้า `main` แล้วเรียก workflow ย่อยตามไฟล์ที่ PR แก้ push ใหม่ใน PR เดิมยกเลิกรอบเก่า
สั่ง `ci.yml` เองไม่ได้ สั่ง workflow ย่อยเองได้ (ยกเว้น Lint) แต่ไม่ได้ผล `ci-ok`
ไม่มี workflow ไหน deploy ส่วนเทสความปลอดภัยรายคืนแยกอยู่ใน [NIGHTLY_SECURITY.md](NIGHTLY_SECURITY.md)

| check | รันบน PR เมื่อแก้ | push `main` |
|---|---|---|
| Changed paths (รวมเทสของสคริปต์ CI) | ทุกครั้ง | รัน |
| Secrets (ดู [SECRET_SCANNING.md](SECRET_SCANNING.md)) | ทุกครั้ง | รัน |
| Backend (`backend-tests.yml`) | backend, ไฟล์ SIEM, `k8s/auth`, `sensorstream` | รัน |
| Frontend (`frontend-tests.yml`) | `web-portal/frontend` | รัน |
| Scan runner | `scan-runner` | รัน |
| vlab CLI (Linux และ macOS) | `vlab-cli` | รัน |
| Infra (Terraform, Worker, Ansible, K8s) | `terraform`, `sensorstream/terraform`, `cloudflare-worker`, `ansible`, `k8s` | รัน |
| Ansible (รัน playbook จริงบน runner) | `ansible`, `k8s/siem` | รัน |
| Lint | `.py` หรือไฟล์ `.ts/.tsx/.js/.jsx` ของ frontend | ข้าม (ไม่มีรายการไฟล์) |

- ยังไม่มี job รัน unittest ของ `sensorstream/{camera,bridge,edge_agent}` ต้องรันเอง
- path จริงอยู่ใน `.github/scripts/ci.py` แก้อะไรใน `.github/` = รันทุกหมวด
- หารายการไฟล์ไม่ได้ (เช่นไม่เจอ base) = `Changed paths` fail ไม่ถือว่าไม่มีอะไรเปลี่ยน
- Lint ตรวจเฉพาะไฟล์ที่ PR แก้: flake8 (error จริง) และ oxlint (warning ก็ fail แม้เป็นของเดิมในไฟล์นั้น)

## ci-ok

ตั้ง `ci-ok` เป็น required check **ตัวเดียว** ใน branch protection (check อื่นถูกข้ามได้ จึงไม่ควรตั้งเป็น required)
ผ่านเมื่อ `Changed paths` และ `Secrets` สำเร็จ และหมวดที่ต้องรันสำเร็จ
ข้ามได้เฉพาะหมวดที่ไม่ต้องรัน ส่วน fail, cancel หรือค่าที่ไม่รู้จัก = ไม่ผ่าน

## เปิดใช้ / rollback

เปิดใช้ตามลำดับ: merge → ให้ PR ที่เปิดค้างอยู่มีผล `ci-ok` (update branch จาก `main`) → ตั้ง required check เป็น `ci-ok` ตัวเดียว
rollback ตามลำดับ: ถอด `ci-ok` ออกจาก required check ก่อน → แล้วจึง revert ไม่อย่างนั้น PR จะรอ check ที่ไม่มีวันมา

## เพิ่ม job / หมวด

- เทสโฟลเดอร์ใหม่ของ backend: เพิ่ม job ใน `backend-tests.yml`
- root ของ Terraform ใหม่: เพิ่มใน matrix ของ `infra-checks.yml`
- เทสเริ่มอ่านไฟล์นอกหมวดของตัวเอง: เพิ่ม path ใน `CATEGORIES` ของ `ci.py`
- หมวดใหม่: เพิ่มใน `CATEGORIES` และ `GATED` ของ `ci.py`, สร้าง workflow ที่มี `on: workflow_call`,
  แล้วใน `ci.yml` เพิ่ม output ของ `changes`, job ที่เรียก และชื่อ job ใน `needs` ของ `ci-ok`

ลองในเครื่อง: `python -m unittest discover -s .github/scripts`
