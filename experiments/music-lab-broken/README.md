# music-lab ที่พัง (M0–M7) — อาการที่ระบบตอนนี้ตรวจไม่เจอ

M = Music-lab / M0 คือตัวปกติไว้เทียบ M1–M7 พังตัวละจุด

ที่มา: "Uncertainty Waiting Problem" (2026-12-13) — validation ตอนนี้เป็นแบบ static (ดูไฟล์ / config / Trivy)
ไม่เคยเปิด container จริง image ที่ผ่านสแกนจึงอาจเปิดไม่ขึ้นตอนนักศึกษากด Start

ต่างจาก [image-test-set](../image-test-set/) (A–F, image เล็ก 1 พอร์ต): ชุดนี้ใช้ **music-lab ตัวจริง** (3 process / 3 พอร์ต)
แต่ละตัวพังจุดเดียว ใช้ base เดียวกับ music-lab ที่ใช้อยู่ (amd64, EXPOSE 8080 5173 8443 ตรงฟอร์ม)

## ชุด image

| Image | แก้อะไรจาก music-lab | อาการที่นักศึกษาเจอ | ทำไม static ไม่เห็น |
|---|---|---|---|
| `m0-ok` | ไม่แก้ | ใช้ได้ (ตัวเทียบ) | – |
| `m1-vite-localhost` | `vite.config.js` ใช้ `host: "localhost"` | เปิด IDE / API ได้ แต่หน้าเว็บ 5173 ไม่ขึ้น | พังเฉพาะ 1 ใน 3 พอร์ต / EXPOSE ยังครบ |
| `m2-flask-port` | flask ไม่ใส่ `--port` (ฟัง 5000) | หน้าเว็บขึ้น แต่โหลดเพลงไม่ได้ (API ตาย) | EXPOSE 8080 เป็นแค่ป้าย |
| `m3-crlf` | `run.sh` เป็น CRLF (แก้บน Windows) | กด Start แล้วล้มทันที | ไฟล์อยู่ครบ แค่ปลายบรรทัดผิด |
| `m4-slow-start` | `npm install` ตอนเปิด (ไม่มี cache) + ขั้นเตรียมข้อมูลจำลอง 90 วิ | หน้าเว็บขึ้นหลัง ~90 วิ / ไม่มีเน็ต = ไม่ขึ้นเลย | ใช้ได้จริง แค่ช้า |
| `m5-late-crash` | process เบื้องหลังล้มที่ ~60 วิ | ใช้ได้แป๊บเดียวแล้วหลุด วนไป (CrashLoop) | ตอนเปิดทุกอย่างปกติ |
| `m6-zombie` | flask ต้องการ env `MUSIC_API_KEY` + script จบด้วย `sleep infinity` | pod Running แต่ API ตาย | สถานะ pod หลอก / env เป็นค่าที่กรอก ไม่ใช่ image |
| `m7-entrypoint-mismatch` | script ชื่อ `/start.sh` (CMD ถูก) | ฟอร์มใส่ `/bin/bash /run.sh` ให้ → ล้มทันที | image ถูก แต่ค่าในฟอร์มผิด |

## วิธีใช้

เช็ก image ตัวเดียวให้ใช้ [../check-image.sh](../check-image.sh) ส่วน `check-local.sh` ในนี้รันทั้งชุดแล้วออกมาเป็นตาราง

```bash
./build.sh                     # build base (music-lab จริง) + M0–M7
SAVE=1 ./build.sh              # + docker save เป็น out/<name>.tar ไว้อัปผ่านหน้าเว็บ (out/ ไม่เข้า git)

./check-local.sh               # smoke test หยาบด้วย docker: entrypoint "/bin/bash /run.sh", รอ 30 วิ, ยิง 3 พอร์ต
ENTRY= ./check-local.sh        # entrypoint ว่าง = ใช้ CMD ของ image
WAIT=90 ./check-local.sh m5-late-crash m4-slow-start
```
ผลลง [results/](results/) เป็นตาราง markdown

ลบทุกอย่าง:
```bash
docker images 'vlab-test/music-lab*' -q | xargs -r docker rmi -f
rm -rf out results
```

## ผล check-local 2026-12-14 (ThinkPad, docker 29.5.3)

✓ = มีคนฟัง (8080 ได้ 404 เพราะ Flask ไม่มี route `/` / 8443 ได้ 302 ไปหน้า login ของ code-server) ✗ = ต่อไม่ได้
ไฟล์ดิบ: [results/](results/)

| image | ฟอร์ม `/bin/bash /run.sh` รอ 30 วิ | entrypoint ว่าง (CMD) | รอ 120 วิ | ตรงที่คาด |
|---|---|---|---|---|
| m0-ok | running ✓ ✓ ✓ | running ✓ ✓ ✓ | running ✓ ✓ ✓ | ✅ |
| m1-vite-localhost | running ✓ **✗** ✓ | – | – | ✅ (หลังแก้ ดูข้อ 3) |
| m2-flask-port | running **✗** ✓ ✓ | – | – | ✅ |
| m3-crlf | exited 2 ✗ ✗ ✗ | exited 255 ✗ ✗ ✗ | – | ✅ |
| m4-slow-start | running ✓ **✗** ✓ | – | running ✓ ✓ ✓ | ✅ ช้าแต่ใช้ได้ |
| m5-late-crash | running ✓ ✓ ✓ (**ผ่านผิด**) | – | **exited 1** ✗ ✗ ✗ | ✅ |
| m6-zombie | **running** **✗** ✓ ✓ | – | – | ✅ |
| m7-entrypoint-mismatch | exited 127 ✗ ✗ ✗ | running ✓ ✓ ✓ | – | ✅ |

**8/8 แยกอาการได้** แต่ต้องใช้สัญญาณหลายอย่างพร้อมกัน (สถานะ + ทุกพอร์ต + เวลา + entrypoint ที่ใช้)

### ข้อค้นพบ
1. **log ท้ายใช้ไม่ได้กับ image หลาย process** — M6 ล้มเพราะ `MUSIC_API_KEY is not set` แต่บรรทัดท้ายเป็นข้อความของ code-server
   ที่พิมพ์ทีหลัง → smoke test ต้องค้น error ทั้ง log (Error / Traceback / not set / No such file) ไม่ใช่ดูบรรทัดท้าย
2. **ข้อความ error หลอกได้** — M3 แบบใช้ CMD บอก `exec /run.sh: no such file or directory` ทั้งที่ไฟล์อยู่
   (ที่หาไม่เจอคือ `/bin/bash\r` ใน shebang) → ต้องมีกฎเฉพาะ: exit 127/255 + "no such file" → เช็ก `\r` ใน script
3. **อ่าน Dockerfile แล้วเดาผลไม่ได้** — รอบแรก 2 ตัวออกแบบพลาด ไม่พังตามที่ตั้งใจ:
   - M1 เอา `--host` ออกจาก run.sh แล้วยังใช้ได้ เพราะ `vite.config.js` ของ music-lab ตั้ง `host: true` ไว้ → แก้ที่ config แทน
   - M4 `npm install` เสร็จใน 0.7 วิไม่ใช้เน็ต เพราะ base มี npm cache (`/root/.npm`) ค้าง และ client มีแค่ 63 package
     → ลบ cache + จำลองขั้นเตรียมข้อมูล 90 วิ (เป็นการจำลอง ไม่ใช่อาการจาก music-lab เอง)
   = หลักฐานเดียวกับเหตุผลที่ต้องมี smoke test: config ใน image กลบสิ่งที่เห็นใน script ได้ ต้องรันจริงถึงรู้
4. **M5 ผ่านที่ 30 วิ / M4 ไม่ผ่านที่ 30 วิ** — รอสั้นปล่อย M5 รอยาวเสียเวลาทุก image
   → น่าจะต้อง "รอจนทุกพอร์ตตอบ (เพดาน N วิ) แล้วดูต่ออีกช่วง" แทนเวลาตายตัว

### สแกน 2026-12-16 (ในเครื่อง ด้วย `../image-test-set/scan-local.sh`)
**FAIL ทั้ง 8 ตัว รวม M0** (ตอนแรกคาดว่าจะผ่าน) เพราะช่องโหว่ CRITICAL ที่มีตัวแก้แล้วใน package ของ music-lab เอง
(`cross-spawn`, `tar`, Go `stdlib`) M4 เจอ 2 จุด ตัวอื่น 4 จุด

- เหตุผลที่ตก**ไม่เกี่ยวกับจุดที่ตั้งใจทำให้พัง** M0 กับ M1 ได้ข้อความเดียวกัน อาจารย์อ่านแล้วไม่รู้ว่าแอปเปิดไม่ขึ้น
- หลักฐานว่า image พังผ่านสแกนได้ ดู `b-port-mismatch` ใน [image-test-set](../image-test-set/) ซึ่งขึ้น Approved บนระบบจริง
- ต้องอัปเดต package ของ music-lab ก่อน ชุดนี้ถึงจะผ่านสแกน

### คำถามที่ชุดนี้ช่วยตอบ (สำหรับ doc smoke test)
1. smoke test ต้องรอกี่วินาที — M4 (ช้าแต่ใช้ได้) กับ M5 (ใช้ได้แป๊บแล้วตาย) ดึงคนละทาง
2. ต้องเช็ก **ทุกพอร์ต** ไม่ใช่แค่ pod Running — M1, M2, M6
3. smoke test ต้องรันด้วย **ค่าที่อาจารย์กรอก** (entrypoint / env) ไม่ใช่แค่ CMD ของ image — M6, M7
4. ปิดเน็ตขาออกตอน smoke test แล้ว M4 จะพัง — ต้องตัดสินใจว่า lab ที่ต้องโหลดของตอนเปิด "ผ่าน" ไหม
