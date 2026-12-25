# experiments — ลอง lab image ก่อนเอาขึ้นระบบจริง

ระบบตอนนี้สแกนแค่ว่า image **มีช่องโหว่ไหม** ไม่เคยลองเปิดดูว่า **ใช้งานได้ไหม**
image ที่พังจึงขึ้น Approved ได้ แล้วไปรู้ตอนนักศึกษากด Start lab

โฟลเดอร์นี้ไว้หาว่า image พังแบบไหนได้บ้าง และเช็กเองก่อนอัป ทั้งหมดรันในเครื่องตัวเองด้วย Docker **ไม่แตะระบบจริง**

| อยู่ตรงไหน | คืออะไร |
|---|---|
| [check-image.sh](check-image.sh) | ลองเปิด image ไหนก็ได้ แล้วบอกว่าผ่านหรือพังตรงไหน |
| [database-lab/](database-lab/) | **ของปูอัด** เล่าวิธีคิดเคส M1–M7 แล้วชวนคิดเคสของ Database กับ Grader |
| [music-lab-broken/](music-lab-broken/) | ตัวอย่างของ Pete: music-lab ปกติ 1 ตัว (M0) + พังคนละแบบ 7 ตัว (M1–M7) |
| [image-test-set/](image-test-set/) | image เล็ก 6 ตัว (A ปกติ, B–F พัง) และ `scan-local.sh` ไว้สแกนในเครื่อง |
| [lab-runtime/](lab-runtime/) | เทียบ runc / user namespace / gVisor ว่าอันไหนเหมาะกับ lab (ใช้ cluster ทดลอง) |
| [prewarm/](prewarm/) | image เล็กไว้วัดเวลา pull ล่วงหน้า (งานเก่า ไม่เกี่ยวกับชุดนี้) |

## ลองใช้เร็ว ๆ

ต้องมี Docker และ bash (Windows ใช้ WSL) รันจากโฟลเดอร์ `experiments/`

```bash
docker build -t vlab-test/a-ok:1            image-test-set/a-ok
docker build -t vlab-test/b-port-mismatch:1 image-test-set/b-port-mismatch

HOLD=5 ./check-image.sh vlab-test/a-ok:1 3001                       # ผ่าน
WAIT=10 ./check-image.sh vlab-test/b-port-mismatch:1 3001           # ไม่ผ่าน: แอปเปิดที่ 3000 จริง
```

ผล 2026-12-16: แยกถูกทั้ง 14 ตัว (A–F และ M0–M7) ตัวปกติผ่าน ตัวพังไม่ผ่าน
ส่วน M4 ที่แค่เปิดช้า ผ่านพร้อมคำเตือน
