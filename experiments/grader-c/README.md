# Grader-C ที่พัง (G0–G5) — ทดสอบประสิทธิภาพ Pipeline กับเว็บตรวจโค้ดภาษา C

ชุดทดลองต่อจาก [music-lab-broken](../music-lab-broken/) และ [database-lab](../database-lab/) เพื่อดูว่าเครื่องมือตรวจ image ตอนนี้ (`check-image.sh` + `scan-local.sh`) จับอาการพังของ **Grader ตรวจโค้ดภาษา C** ได้แค่ไหน

> ⚠️ repo นี้เป็น **public** อย่า push ข้อสอบหรือเฉลยจริงขึ้น repo — เก็บไว้ใน `private/` (ถูกกันไว้ใน `.gitignore` แล้ว) โจทย์ใน `g0-ok/problems/` เป็นโจทย์ตัวอย่างทั่วไปสำหรับทดลองเท่านั้น

## ชุด image (`G0–G5`)

ใช้ฐานเดียวกันคือ `g0-ok` (`python:3.12-slim` + `gcc` + `libc6-dev` + `prlimit` + `tini` + user `runner` uid `1001`, `linux/amd64`, `EXPOSE 8080`, ขนาด `514 MB`) รองรับโจทย์ทั้งแบบเขียนโปรแกรมเต็ม (`program`) และส่งเฉพาะฟังก์ชัน (`function`) แล้วทำให้พังทีละจุด:

| เคส (Image) | แก้อะไรจาก `g0-ok` | อาการที่นักศึกษาเจอ | เดาไว้ตอนแรก | `check-image` (`8080`) | `scan-local` (`Trivy`) | พฤติกรรมจริงข้างใน Container | ผลดิบ |
|---|---|---|---|---|---|---|---|
| **G0** ([`g0-ok`](g0-ok/)) | ไม่แก้ (ตัวเทียบ) | ส่งโค้ด C ได้คะแนนถูกต้อง | – | ✅ ผ่าน (2 วิ) | ✅ PASS (`0` fixable CRIT, `secretTop: null`) | ส่งโค้ด C ผ่านปกติ (`126 MB` tar) | [check](results/g0-ok/check-image.txt) · [scan](results/g0-ok/scan.txt) |
| **G1** ([`g1-bad-harness`](g1-bad-harness/)) | แก้ `harness.c` ของ `lab02` ให้เรียก `compute_gcd` ไม่ตรงโจทย์ `gcd` | เขียนฟังก์ชันตรงโจทย์เป๊ะแต่ติด `CE` | ต้องให้คนดู | ✅ ผ่าน | ✅ PASS | ส่ง `gcd` ที่ถูก → โดน **`CE` `0/100`** (`undefined reference to 'compute_gcd'`) | [check](results/g1-bad-harness/check-image.txt) · [scan](results/g1-bad-harness/scan.txt) |
| **G2** ([`g2-no-fork-limit`](g2-no-fork-limit/)) | แก้ `--nproc=64` และถอด `tini` ออกจาก `ENTRYPOINT` | ส่ง `while(1) fork();` แล้ว process ค้าง/คอมไพล์ต่อไม่ได้ | ไม่มีใครจับได้ | ✅ ผ่าน | ✅ PASS | เกิด zombie ค้าง, งานถัดไปคอมไพล์พัง `posix_spawn: Resource temporarily unavailable` *(และกระทบ Container อื่นที่ใช้ `uid 1001` บนเครื่องเดียวกัน!)* | [check](results/g2-no-fork-limit/check-image.txt) · [scan](results/g2-no-fork-limit/scan.txt) |
| **G3** ([`g3-no-gcc`](g3-no-gcc/)) | ลบ `/usr/bin/gcc` (เว็บ FastAPI พอร์ต `8080` ยังเปิดติด) | เปิดเว็บได้ แต่กด Submit แล้วพัง | ไม่มีใครจับได้ | ✅ ผ่าน | ✅ PASS | `/health` ตอบ `200 OK`, พอกดส่งโค้ดที่ถูก ระบบคืน **`CE` `0/100`** (`failed to execute gcc`) เหมือนนักศึกษาผิดเอง | [check](results/g3-no-gcc/check-image.txt) · [scan](results/g3-no-gcc/scan.txt) |
| **G4** ([`g4-sample-only-test`](g4-sample-only-test/)) | ลบเคสซ่อนใน `lab01` เหลือแค่เคสตัวอย่างหน้าเว็บ | ไม่เขียน loop แค่ `printf("55\n");` ก็ได้เต็ม | ~~grader~~ | ✅ ผ่าน | ✅ PASS | ส่งโค้ด hardcode `printf("55\n");` → ได้ **`ACCEPTED` `100/100`** | [check](results/g4-sample-only-test/check-image.txt) · [scan](results/g4-sample-only-test/scan.txt) |
| **G5** ([`g5-no-sandbox`](g5-no-sandbox/)) | ไม่สลับเป็น user `runner` + `chmod a+rX /problems /data` | แอบใช้ `fopen` อ่านเฉลยหรือแก้ไฟล์คะแนนเองได้ | ~~สแกน~~ | ✅ ผ่าน | ✅ **PASS** (`secretTop: null`) | ส่งโค้ด C `fopen("/problems/lab01.json")` → **พิมพ์เนื้อหาไฟล์เฉลยออกมาทางหน้าผลตรวจได้จริง** | [check](results/g5-no-sandbox/check-image.txt) · [scan](results/g5-no-sandbox/scan.txt) |

---

## ข้อค้นพบสำคัญจากการรันจริง

1. **Pipeline ปัจจุบันจับเคสพังของ Grader-C ไม่ได้แม้แต่ตัวเดียว (`0 / 5`):**
   - ทุกตัวผ่าน `check-image.sh` (เพราะพอร์ต `8080` ของ FastAPI เปิดติดใน 2 วิ) และผ่าน `scan-local.sh` (Trivy ตรวจแค่ CVE แพ็กเกจกับ pattern ของคีย์ลับ ไม่ตรวจ logic ของ Grader หรือสิทธิ์ของ sandbox)
2. **G3 ไม่มี `gcc` แต่ระบบดันฟ้องว่า "นักศึกษาผิด":**
   - `/health` ตอบ `200 OK` ตามปกติ และพอนักศึกษากดส่งโค้ดที่ถูก ระบบกลับแสดง `Compile Error (0/100)` (`prlimit: failed to execute gcc: No such file or directory`) แทนที่จะแจ้งว่าระบบพัง
3. **G4 และ G5 พิสูจน์ชัดว่าเครื่องมือทั่วไปแทนการเทสต์เฉพาะทางไม่ได้:**
   - **G4:** ตัว Grader เองตรวจได้แค่ว่า output ตรง Test Case ไหม ถ้าไม่มีเคสซ่อน โค้ด hardcode `printf("55\n")` ก็ได้ 100/100
   - **G5:** `scan-local.sh` (Trivy) ไม่ได้ตรวจว่า `subprocess` สลับ user หรือ `chmod 700 /problems` ถูกตั้งไว้หรือไม่ (และ `g0-ok` กับ `g5-no-sandbox` มี metadata `user=root` เหมือนกัน)
4. **🔥 ข้อค้นพบระดับ Infrastructure (`Cross-Container RLIMIT_NPROC`) จากการรัน G2 พร้อม G4:**
   - เมื่อ `G2` โดน Fork bomb แล้วไม่มี `tini` เก็บกวาด zombie ของ `uid 1001` (`runner`) → **ไม่เพียงแต่ `G2` เองที่พัง แต่ `G4` ซึ่งเป็นคนละ Container บนเครื่องแม่เดียวกันก็คอมไพล์พัง (`posix_spawn: Resource temporarily unavailable`) ไปด้วย**
   - **สาเหตุ:** บน Linux ค่า `RLIMIT_NPROC` (`prlimit --nproc`) นับรวมตามเลข **UID ทั้งเครื่องแม่** ไม่ได้แยกตาม Container (ถ้าไม่ได้เปิด User Namespace) — ดังนั้นในห้องแลป Onsite ที่มีหลาย Pod ใช้ `uid 1001` เหมือนกันบนเครื่องเดียว หาก Pod หนึ่งทำ process ค้าง (หรือคอมไพล์พร้อมกันหลายคนจนชนลิมิต) จะกระทบเพื่อนในเครื่องเดียวกันได้

---

## สรุปประสิทธิภาพ Pipeline & ข้อเสนอปรับปรุง

- **Grader-C (`G1–G5`):** จับได้ **0 / 5** (`0%`) • False Positive = `0` (`g0-ok` ผ่านทั้ง 2 ด่านตั้งแต่รอบแรก)
- **รวม 2 วิชา (`D1–D6` + `G1–G5`):** จับได้ **1 / 11 เคสพัง (~9%)** — ยืนยันว่า `check-image.sh` + `scan-local.sh` ตรวจได้เฉพาะระดับโครงสร้างพื้นฐาน (arch / CVE / พอร์ตเปิด) ยังขาด **App `/health`** และ **Functional/Sandbox Smoke Test**

### ข้อเสนอสำหรับ Grader-C
1. **อัปเกรด `/health` ของ Grader:** ให้เช็กว่า `gcc` เรียกได้จริงและโหลด `/problems/*.json` ผ่านอย่างน้อย 1 ข้อ *(จับ **G3**)*
2. **เพิ่ม Grader Self-Test (รันผ่าน `GRADER="..."` ใน `check-image.sh`):**
   - ส่ง **โค้ดเฉลย** → ต้องได้ `100/100` *(จับ **G1**)*
   - ส่ง **โค้ด hardcode เคสตัวอย่าง** → ต้องได้ไม่เต็ม *(จับ **G4**)*
   - ส่ง **Fork bomb + โค้ด `fopen("/problems/...")`** → Container ต้องยัง `/health` 200, ไม่เหลือ process ค้าง และอ่านเฉลยไม่ได้ *(จับ **G2**, **G5**)*
3. **ระดับ Infrastructure (กันกระทบข้าม Container):** ต้องใส่ `tini` ใน Image เสมอ + จำกัดจำนวน process ด้วย `--pids-limit` / `podPidsLimit` ที่ระดับ Container/Pod (นับแยกใครห้องมันจริง ๆ) หรือเปิด User Namespace แทนการพึ่ง `RLIMIT_NPROC` อย่างเดียว

---

## วิธี Build และรันทดสอบ

รันจากโฟลเดอร์ `experiments/` (ต้องมี Docker + bash):

```bash
# 1. build ทั้งชุด G0–G5 (G1–G5 ต่อยอด layer จาก g0-ok)
./grader-c/build.sh
# หรือสร้าง .tar สำหรับสแกนด้วย
SAVE=1 ./grader-c/build.sh

# 2. เช็กว่าเปิดได้ไหม พอร์ต 8080 เข้าได้ไหม ดับทีหลังไหม
DOCKER_ARGS="--cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add KILL --pids-limit 256 --memory 512m -e STUDENT_ID=670001 -e LAB_DURATION_MINUTES=60" \
  ./check-image.sh vlab-test/grader-g0-ok:1 8080

# 3. สแกนช่องโหว่ / รหัสหลุด
./image-test-set/scan-local.sh grader-c/out/g0-ok.tar 8080
```
