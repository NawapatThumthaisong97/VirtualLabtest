---
name: pr-gate
description: ด่านตรวจก่อนเปิด PR รัน run-checks แล้วให้ security-reviewer (และ infra-reviewer ถ้าแตะ CI หรือ infra) รีวิว diff สรุปเป็นตาราง ผ่าน / ไม่ผ่าน / ยังไม่ได้ทดสอบ ใช้เมื่อแก้เสร็จและก่อนเสนอ commit หรือ PR
---

ด่านนี้ตรวจอย่างเดียว ไม่แก้โค้ด ไม่ commit และไม่ push

## 1. รัน run-checks

ใช้ skill `run-checks` กับ diff ทั้งหมดของ branch

## 2. บันทึก diff ไว้นอก repo

ใช้โฟลเดอร์ scratchpad ของ session ถ้ามี ถ้าไม่มีให้ใช้ `python -c "import tempfile;print(tempfile.mkdtemp())"`
ต้องเป็น path แบบเต็มของระบบ (Windows ใช้ `C:/...` ไม่ใช่ `/tmp/...`) เพราะ reviewer เปิดด้วย Read

```bash
out="<โฟลเดอร์ชั่วคราว>/pr-gate.diff"
git fetch -q origin main
git diff "$(git merge-base origin/main HEAD)" > "$out"
git ls-files --others --exclude-standard -z |
  while IFS= read -r -d '' f; do git diff --no-index -- /dev/null "$f" >> "$out"; done
wc -l "$out"
```

ถ้า diff ว่าง ให้หยุดและบอกว่าไม่มีอะไรให้ตรวจ

## 3. ส่งให้ reviewer

ส่ง path ของไฟล์ diff, path ของ repo และเป้าหมายของงานหนึ่งประโยค อย่าส่งความเห็นของตัวเองว่าโค้ดถูกแล้ว

- `security-reviewer`: ทุกครั้ง
- `infra-reviewer`: เมื่อ diff แตะ `.github/`, `ansible/`, `terraform/`, `k8s/`, `skypilot/`, `tailscale/`, `docker/`, `cloudflare-worker/`, `script/`, `scan-runner/`, `sensorstream/`, `web-portal/siem/`, `web-portal/backend/migrations/`, `Dockerfile` หรือ `docker-compose*`

เรียกสองตัวพร้อมกันได้เพราะอ่านอย่างเดียว

## 4. ตรวจข้อที่รายงานมา

เปิด `path:line` ของข้อที่ "ต้องแก้ก่อน merge" ทุกข้อ ข้อที่โค้ดจริงไม่ตรงให้ตัดออกพร้อมบอกเหตุผล

## 5. สรุป แล้วลบไฟล์ diff

ตาราง: รายการ | สถานะ | หลักฐาน

- **ผ่าน**: รันจริงและ exit 0 หรือ reviewer ตรวจครบและไม่มีข้อที่ต้องแก้
- **ไม่ผ่าน**: มี test fail หรือมีข้อที่ต้องแก้ก่อน merge
- **ยังไม่ได้ทดสอบ**: รันไม่ได้, ถูก skip หรือต้องดูบนเครื่องจริง พร้อมเหตุผล

บรรทัดสุดท้ายบอกผลรวม: มี "ไม่ผ่าน" แม้ข้อเดียวคือ gate ไม่ผ่าน ส่วน "ยังไม่ได้ทดสอบ" ให้ผู้ใช้ตัดสิน ห้ามนับเป็นผ่าน
ช่องโหว่ที่มีอยู่ก่อนแล้วให้บอกผู้ใช้ในแชทเท่านั้น ห้ามเขียนลง PR, issue หรือไฟล์ใน repo
