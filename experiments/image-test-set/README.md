# ชุด image ทดสอบ A–F (ขั้น 1: รันบน worker ตรง ๆ ไม่ใช้ registry / master)

ที่มา: แผน Test console ของ lab image ขั้น "ทดสอบระบบก่อนทดสอบกับคน"

ไม่มี worker ก็ลองได้: `docker build` แล้วใช้ [../check-image.sh](../check-image.sh) (ดู [../README.md](../README.md))

คำถามของขั้นนี้: ถ้า image พังคนละแบบ เครื่องจะ **มองเห็น** อาการไหม และอาการ **ต่างกันพอ** ให้บอกสาเหตุได้ไหม
(= ทดสอบ "ตาและสมอง" ของ Test console ก่อนทำหน้าจอ)

> ยังไม่ใช่เส้นทางจริงของ lab: ไม่มี k8s, ไม่มี restart อัตโนมัติ, ใช้ host network ของ worker

## ชุด image (แต่ละตัวพังจุดเดียว)

| Image | ทำอะไร | พังตรงไหน |
|---|---|---|
| `a-ok` | `python -m http.server 3001 --bind 0.0.0.0`, USER 1000 | ไม่พัง (ตัวเทียบ) |
| `b-port-mismatch` | EXPOSE 3001 แต่ฟัง 3000 | พอร์ตไม่ตรง |
| `c-localhost` | ฟัง `127.0.0.1:3001` | เข้าจากข้างนอกไม่ได้ |
| `d-crash` | `app.py` import flask ที่ไม่ได้ลง | ขาดไลบรารี |
| `e-no-cmd` | `FROM alpine` ไม่มี CMD ของแอป | ไม่มีคำสั่งเริ่มต้น |
| `f-needs-root` | USER 1000 แต่เขียน `/etc/app.conf` ก่อนเปิดแอป | ต้องใช้ root |

## วิธีใช้ (ต้องมี worker)

```bash
export WORKER=<user>@<tailscale-ip ของ worker>
./push-to-worker.sh          # build → scp → k3s ctr import (namespace containerd vlab-test)
./test-on-worker.sh          # รันทีละตัว: start → รอ 5 วิ → เก็บสัญญาณ → stop  ผลลง results/
./run-on-worker.sh start a-ok   # เปิดค้างไว้ลองเองด้วยมือ (stop ด้วย ./run-on-worker.sh stop a-ok)
```
ค่าใน [common.sh](common.sh): `WORKER` ต้องตั้งเอง, รหัส sudo อ่านจาก `~/.ansible/become-worker`

ลบทุกอย่างบน worker:
```bash
sudo k3s ctr -n vlab-test images ls -q | xargs -r sudo k3s ctr -n vlab-test images rm
sudo rm -rf /var/log/vlab-test
```
ไม่แตะ k8s (`k8s.io`), master, registry

## ผล 2026-12-08 (worker-pete-1: 3 CPU / 3 GB, Ubuntu 24.04, k3s v1.35.5)

ขนาด / เวลาส่ง: image ละ 18 MB (E 3.5 MB), scp ผ่าน Tailscale 8–11 วิ, import 2–3 วิ

ผลเหมือนกันทั้ง 3 รอบ ([results/](results/)):

| image | สถานะ | exit | ฟังอยู่ที่ | ข้างใน (worker) | ข้างนอก (ThinkPad) | log ท้าย | ตรงที่คาด |
|---|---|---|---|---|---|---|---|
| a-ok | RUNNING | – | 0.0.0.0:3001 | 200 | 200 | GET / 200 | ✅ |
| b-port-mismatch | RUNNING | – | **0.0.0.0:3000** | ✗ | ✗ | Serving … port 3000 | ✅ |
| c-localhost | RUNNING | – | **127.0.0.1:3001** | **200** | **✗** | GET / 200 | ✅ |
| d-crash | EXITED | 1 | – | ✗ | ✗ | `ModuleNotFoundError: flask` | ✅ |
| e-no-cmd | EXITED | **0** | – | ✗ | ✗ | **(ว่าง)** | ✅ (หลังแก้ตัวรัน ดูข้อ 1) |
| f-needs-root | EXITED | 1 | – | ✗ | ✗ | `Permission denied` | ✅ (log หาย 1 ใน 8 ครั้ง ดูข้อ 2) |

**สรุป: B–F แยกกันได้ 5/5, A ไม่โดนแจ้งผิด**

### กฎตั้งต้นของ Error detection (อ่านจากตาราง)
```
RUNNING + ข้างนอกได้                          → ผ่าน
RUNNING + ฟังที่ 127.0.0.1                     → "แอปฟังแค่ localhost เปลี่ยนเป็น 0.0.0.0"
RUNNING + พอร์ตที่ประกาศไม่มีใครฟัง แต่ฟังพอร์ตอื่น → "แอปฟังที่ <พอร์ตจริง> แต่ประกาศ <พอร์ต>"
EXITED + exit 0 + log ว่าง                     → "ไม่มีคำสั่งเริ่มแอป (CMD) container จบทันที"
EXITED + exit ≠ 0 + log มี ModuleNotFound/ImportError → "ขาดไลบรารี <ชื่อ> เพิ่มใน requirements"
EXITED + exit ≠ 0 + log มี Permission denied   → "image ตั้ง USER แล้วเขียนไฟล์ที่ต้องใช้ root"
EXITED + exit ≠ 0 + อย่างอื่น                  → แสดง log ท้ายให้อาจารย์ดู
```

### ข้อค้นพบ
1. **วิธีรันทำให้ผลผิดได้** รอบแรกใช้ `ctr run` แบบ foreground แล้ว E ขึ้นว่า RUNNING เพราะ ctr ต่อ stdin ค้างไว้
   `/bin/sh` เลยนั่งรอ input เปลี่ยนเป็น `ctr run -d` (ไม่ต่อ stdin เหมือน pod) แล้วถูก → ตัวตรวจจริงต้องรันแบบเดียวกับ lab เป๊ะ
2. **log ของ container ที่ดับเร็วมากหายได้** F ดับภายในไม่กี่มิลลิวินาที log หาย 1 ใน 8 ครั้ง (ctr `--log-uri`)
   → ต้องดูใหม่ตอนเป็น pod (kubelet เก็บ log คนละทาง) และควรมีกฎสำรอง "exit ≠ 0 + log ว่าง → ลองรันใหม่ / ดู exit code"
3. **D กับ F แยกกันได้เฉพาะจาก log** สถานะกับ exit code เหมือนกัน → ตัวตรวจต้องอ่าน log
4. **B กับ C ต้องใช้ "ฟังอยู่ที่"** curl อย่างเดียวบอกได้แค่ว่าเข้าไม่ได้ ไม่รู้ว่าเพราะอะไร สัญญาณนี้ได้จาก `ss` บน host
   ซึ่งตอนเป็น pod ต้องหาวิธีใหม่ (exec `ss`/อ่าน `/proc/net/tcp` ใน container) — image เล็ก ๆ อาจไม่มี `ss`

## ผลสแกนด้วย scanner ของ PR #143 (runner 1.2.0) — 2026-12-09

[scan-local.sh](scan-local.sh) รันขั้น validate + scan ของ runner จริงบน ThinkPad (ข้าม fetch / push, ไม่ใช้ R2 / backend / registry)
ค่า policy เดียวกับ backend: amd64, fail ที่ CRITICAL ที่แก้ได้ หรือเจอรหัสลับ

**A–F ผ่านการสแกนทั้ง 6 ตัว** (การสแกนไม่ได้รัน container จึงไม่เห็นปัญหาตอนรัน)
- E ไม่ได้ warning "No command" เพราะได้ `Cmd=["/bin/sh"]` จาก alpine — warning นี้ขึ้นเฉพาะ image `FROM scratch`
  (ยืนยันด้วย `failed/no-command` ของ PR ซึ่งได้ทั้ง No command + No ports)
- เบาะแสที่อยู่ในคำสั่งของ image แต่ยังไม่มีใครใช้: B `cmd` มี `3000` ≠ EXPOSE 3001, C `cmd` มี `127.0.0.1`

**ลำดับการรายงาน** (image ทดสอบชั่วคราว ไม่ได้เก็บไว้ ใช้รหัสปลอม):

| image | ผล | สังเกต |
|---|---|---|
| arm64 + รหัสลับ + root | FAIL: `platform is linux/arm64` | **หยุดที่ข้อแรก** ไม่บอกเรื่องรหัสลับ / root |
| แก้เป็น amd64 | FAIL: `3 embedded secrets (e.g. aws-access-key-id)` + warning root | เพิ่งเห็นปัญหาที่ 2 ตอนรอบที่ 2 |
| เอารหัสลับออก | PASS + warning root, 2 HIGH | รอบที่ 3 ถึงผ่าน |
| alpine 3.15.0 + รหัสลับ | FAIL: `1 fixable CRITICAL+ vulnerabilities; 3 embedded secrets` | ขั้น Trivy **รวมทุกข้อในรอบเดียว** |

→ ขั้นตรวจโครง/platform = แบบ interpreter (เจอข้อแรกหยุด), ขั้น Trivy + warning = แบบ compiler (รวมรายการ)

ผลที่ runner ส่งมีรายละเอียด (`top`: CVE + รุ่นที่แก้แล้ว, `secretTop`: ชื่อไฟล์ เช่น `/app/.env`)
แต่หน้า Lab images ([LabImageTab.tsx](../../web-portal/frontend/src/components/instructor/LabImageTab.tsx) ใน PR) แสดงแค่ `reasons` กับ `warnings`
อาจารย์จึงเห็น "3 embedded secrets" โดยไม่รู้ว่าอยู่ไฟล์ไหน

## ผลบนระบบจริง 2026-12-16 (R2 → webhook → scan Job บน master → registry, runner 1.1.0)

| image | ผล |
|---|---|
| a-ok | Approved (รอบแรกล้มเพราะดิสก์ master เต็มตอนสแกนพร้อมกัน 2 ตัว ผ่านรอบสอง) |
| b-port-mismatch | **Approved ไม่มีคำเตือน** ทั้งที่แอปเปิดที่ 3000 แต่ประกาศ 3001 |

อัปผ่าน API ยังไม่ได้ลองกดผ่านหน้าเว็บ และยังไม่ได้เปิด lab จาก image สองตัวนี้

## ขั้นต่อไป
- ขั้น 2: import image ชุดเดิมเข้า namespace `k8s.io` แล้วรันเป็น pod ผ่าน master (`imagePullPolicy: Never`, ยังไม่ต้องใช้ registry)
  ดูอาการรีสตาร์ตวน (CrashLoopBackOff, restartCount), log จาก kubelet (ข้อ 2) และวิธีหา "ฟังอยู่ที่" ใน pod (ข้อ 4)
- ขั้น 3: registry + namespace sandbox-test ตามเส้นทางจริง
