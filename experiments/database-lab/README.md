# Database lab + grader — คู่มือของปูอัด

เป้าหมาย: ทำ image จากไฟล์ Database + grader ที่มีอยู่ แล้ว**รู้เองที่บ้านว่าใช้ได้ไหม**
ใช้แค่ Docker ในเครื่อง ไม่ต้องมี VM, Tailscale หรือรหัสของระบบ

> ⚠️ repo นี้เป็น **public** อย่า push เฉลยหรือ grader ที่ใช้ให้คะแนนจริง นักศึกษาเปิดดูได้
> เก็บไว้ใน `d0-ok/private/` (อยู่ใน `.gitignore` แล้ว) แล้ว push เฉพาะ Dockerfile กับตัวอย่างที่เปิดเผยได้

## 1. เตรียม

ต้องมี Docker, git และ bash (Windows ใช้ WSL) ที่ว่างราว 10 GB

```bash
git clone https://github.com/NawapatThumthaisong97/VirtualLabtest.git
cd VirtualLabtest/experiments
docker run --rm hello-world          # เช็กว่า Docker ใช้ได้
```

## 2. สร้าง image ตัวปกติ (D0)

วางไฟล์ไว้ใน `database-lab/d0-ok/` ดูตัวอย่างจริงได้ที่ [music-lab/skypilot/](../../music-lab/skypilot/)

```
d0-ok/
├── Dockerfile
├── run.sh        # เปิดทุกอย่างใน lab
└── ...           # ไฟล์ Database และ grader ของปูอัด
```

กฎที่ image ต้องทำตาม:

| กฎ | ถ้าไม่ทำ |
|---|---|
| ทุกอย่างอยู่ใน **image เดียว** (ฐานข้อมูล + เครื่องมือ + grader) | ระบบเปิดได้ lab ละ 1 container ใช้ docker compose ไม่ได้ |
| ทุกตัวฟังที่ `0.0.0.0` ไม่ใช่ `localhost` | เข้าจากข้างนอกไม่ได้ |
| `EXPOSE` ตรงกับพอร์ตที่เปิดจริง | เข้าไม่ได้ แต่สแกนผ่าน |
| `run.sh` ต้องค้างอยู่ และดับเมื่อมีตัวไหนตาย (จบด้วย `wait -n`) | lab ดับทันที หรือดูเหมือนปกติทั้งที่ฐานข้อมูลตาย |
| `run.sh` เซฟแบบ LF | Linux หาไฟล์ไม่เจอ |
| ใส่ข้อมูลตั้งต้นตอน **build** ไม่ใช่ตอนเปิด | เปิดช้า หรือพังถ้าไม่มีเน็ต |
| ไม่มีรหัสจริงใน image | สแกนไม่ผ่าน |

โครงของ `run.sh`:
```bash
#!/bin/bash
<คำสั่งเปิดฐานข้อมูล ให้ฟัง 0.0.0.0> &
<คำสั่งเปิดเครื่องมือที่นักศึกษาใช้> &
wait -n        # ตัวไหนตาย ให้ lab หยุดทั้งตัว จะได้เห็นว่าพัง
exit $?
```

ท้าย `Dockerfile`:
```dockerfile
COPY run.sh /run.sh
RUN sed -i 's/\r$//' /run.sh && chmod +x /run.sh
EXPOSE <พอร์ตทั้งหมด>
CMD ["/run.sh"]
```

Build (จากโฟลเดอร์ `experiments/`):
```bash
docker build --platform linux/amd64 -t vlab-test/db-d0-ok:1 database-lab/d0-ok
```

## 3. เทสว่าเปิดได้ไหม

```bash
ENTRY="/bin/bash /run.sh" ./check-image.sh vlab-test/db-d0-ok:1 <พอร์ต,พอร์ต>
```
ใช้เวลาราว 1–3 นาที ต้องขึ้น `ผล: ✅ ผ่าน` ถ้าไม่ผ่านจะบอกว่าพอร์ตไหนพังและ log ที่น่าสงสัย

| ขึ้นว่า | แก้ที่ |
|---|---|
| ฟังแค่ localhost | ให้โปรแกรมนั้นฟัง `0.0.0.0` (PostgreSQL: `listen_addresses='*'` และเพิ่มสิทธิ์ใน `pg_hba.conf` / MySQL: `bind-address=0.0.0.0`) |
| ไม่มีใครฟัง | พอร์ตไม่ตรง หรือโปรแกรมนั้นตาย ดูบรรทัดที่น่าสงสัย |
| lab ดับตอนเปิด | path ของ `run.sh` หรือไฟล์เป็น CRLF |
| lab ดับทีหลัง | มีตัวหนึ่งตายระหว่างรัน |

## 4. เทส grader

สคริปต์แค่รัน grader ให้ ส่วนคะแนนถูกไหม**ต้องดูเอง**
```bash
ENTRY="/bin/bash /run.sh" GRADER="<คำสั่งรัน grader>" ./check-image.sh vlab-test/db-d0-ok:1 <พอร์ต,พอร์ต>
```

แล้วเปิด lab ค้างไว้ลองให้ครบ 4 แบบ
```bash
docker run -d --name db-lab --entrypoint /bin/sh vlab-test/db-d0-ok:1 -c "/bin/bash /run.sh"
docker exec -it db-lab bash          # ใส่คำตอบ แล้วรัน grader
docker rm -f db-lab                  # เสร็จแล้วลบ
```

| ลอง | ควรได้ | ได้จริง |
|---|---|---|
| ยังไม่ทำอะไรเลย | 0 คะแนน | |
| ตอบถูกหมด | เต็ม | |
| ตอบถูกบางข้อ | ได้เฉพาะข้อที่ถูก | |
| SQL เขียนผิดจน error | ข้อนั้น 0 และ grader ไม่ล้ม | |

เช็กด้วยว่านักศึกษาเปิดอ่านเฉลยใน image ได้ไหม ทุกอย่างที่อยู่ใน image นักศึกษามีโอกาสเห็น

## 5. ทำตัวพังไว้เทียบ (แบบ M1–M7)

คัดลอก `d0-ok` แล้วทำให้พัง**ทีละจุด** เพื่อดูว่าเราจับได้ไหม ดูวิธีทำจาก [music-lab-broken/](../music-lab-broken/)

| ตัว | ทำให้พังยังไง | ผลที่ควรได้ |
|---|---|---|
| `d1-db-localhost` | ฐานข้อมูลฟังแค่ `localhost` | check ไม่ผ่าน |
| `d2-no-seed` | ไม่ใส่ตารางหรือข้อมูลตั้งต้น | check **ผ่าน** แต่ grader ต้องฟ้อง |
| `d3-slow-db` | หน่วงฐานข้อมูล 90 วิ | ผ่านพร้อมคำเตือนว่าเปิดช้า |
| `d4-db-dies` | ฐานข้อมูลตาย แต่ `run.sh` จบด้วย `sleep infinity` | check ไม่ผ่าน |

`d2` สำคัญที่สุด เพราะการเช็กพอร์ตอย่างเดียวมองไม่เห็น

## 6. สแกนในเครื่อง

```bash
docker save vlab-test/db-d0-ok:1 -o /tmp/d0.tar
./image-test-set/scan-local.sh /tmp/d0.tar <พอร์ต,พอร์ต> "/bin/bash /run.sh"
```
ครั้งแรกนาน เพราะต้อง build ตัวสแกนและโหลดฐานข้อมูลช่องโหว่ ต้องได้ `"verdict": "PASS"`

ถ้าได้ `FAIL` ให้ดู `top` จะบอกว่า package ไหน (`pkg`) ต้องอัปเดตเป็นรุ่นอะไร (`fixed`)
ไม่ต้องตกใจ music-lab ของ Pete เองก็ยังไม่ผ่านข้อนี้

## 7. ส่งผล

เปิด PR หรือส่งให้ Pete ตามนี้ (ไม่ต้องแนบเฉลย)

- พอร์ตที่ใช้ และแต่ละพอร์ตคืออะไร
- คำสั่งเปิด (ENTRY) และคำสั่งรัน grader
- ขนาดไฟล์ `.tar`
- ผล `check-image.sh` ของ D0–D4 และตาราง grader 4 แบบ
- ผลสแกน `PASS` หรือ `FAIL` เพราะอะไร

ถ้า D0 ผ่านทั้งข้อ 3, 4 และ 6 ก็พร้อมเอาไปลองบนระบบจริงต่อ
