# Developer Console

หน้าเว็บในเครื่องเรา ดูว่าเครื่องไหนถือ key อะไร และ key ยังใช้ได้ไหม

**ดูอย่างเดียว** ไม่มีปุ่มแก้ ไม่โชว์ค่า key และเห็นเฉพาะเครื่องของตัวเอง จะส่ง key ใช้ `vlab push`

## ก่อนเริ่ม

- เข้าตู้ key ได้แล้ว และ ssh เข้าเครื่องได้โดยไม่ถามรหัส: [VLAB_GUIDE.md](VLAB_GUIDE.md) ข้อ 1–6
- ถ้า `vlab console` ขึ้น `invalid choice` แปลว่า vlab เก่า ให้อัปเดต:

  ```bash
  cd VirtualLabtest
  git pull
  pipx install --force ./vlab-cli
  ```

## 1. เพิ่มเครื่อง (ครั้งเดียวต่อเครื่อง)

```bash
vlab machines add
```

| ถามว่า | ตอบ |
|---|---|
| `Machine name` | ตั้งเอง ตัวเล็ก เช่น `webserver` |
| `SSH (user@host)` | เช่น `web@100.64.0.5` |
| `Which one?` | เลือกเลขแอป ถามเฉพาะตอนเจอหลายแอป |
| `Registry address` | IP ของเครื่อง register ตามด้วย `:5002` ไม่มีก็กด Enter ถามเฉพาะเครื่องที่มี registry login |
| `Is this your machine, and add it?` | ดูชื่อแอปและ IP ให้ถูก แล้วตอบ `y` |

หรือพิมพ์รวดเดียว: `vlab machines add webserver web@100.64.0.5`

vlab เข้าไปดูเองว่าแอปไหนใช้ key ชื่ออะไร แล้วบันทึกลง `machines/<ชื่อเรา>.yaml` ใน `vlab-keys` อ่านแค่ชื่อ key ไม่ส่งค่ากลับมา

✅ เห็น `Saved webserver to ...` มีหลายเครื่องก็รันซ้ำทีละเครื่อง

ต้องแก้อีกเมื่อไหร่: IP เปลี่ยน, แอปใช้ key ชื่อใหม่ หรือเลิกใช้เครื่อง ให้แก้ไฟล์นั้นบน GitHub ส่วนการเปลี่ยน**ค่า** key ไม่ต้องแก้

## 2. เปิดหน้าเว็บ

```bash
vlab console
```

เบราว์เซอร์จะเปิด http://localhost:5190 ให้เอง เปิด terminal นี้ทิ้งไว้ เลิกใช้กด Ctrl+C

- กดที่เครื่องเพื่อดู key
- กด **Check again** เพื่อตรวจใหม่

## 3. อ่านผล

| เห็นว่า | แปลว่า | ทำอะไร |
|---|---|---|
| Active | ใช้ได้ และเป็นตัวล่าสุด | ไม่ต้องทำอะไร |
| Deprecated | ยังใช้ได้ แต่เป็นตัวเก่า | `vlab push` |
| Dead | key ใช้ไม่ได้แล้ว | `vlab push` ถ้ายัง Dead แปลว่าตัวในตู้ก็ตาย ต้อง[เปลี่ยน key](VLAB_GUIDE.md#ส่วน-c-เปลี่ยน-key) |
| Can't check | ยังไม่รู้ผล เช่น เครื่องปิด ไม่ได้แปลว่า key ตาย | อ่านเหตุผลข้างๆ แก้แล้วกด Check again |

3 อย่างนี้ console **ดูให้อย่างเดียว** `vlab push` ไม่แก้ให้ ต้องแก้ที่เครื่องนั้นเอง: Cloudflare tunnel, registry login และ ECR sync

## 4. ส่ง key แล้วดูผล

เปิดอีก terminal:

```bash
vlab push
```

✅ กลับไปที่หน้าเว็บ กด **Check again** แล้วเป็น Active

## ถ้าติด

| ขึ้นว่า | ทำอะไร |
|---|---|
| `Found nothing on ...` | เปิดแอปบนเครื่องนั้นก่อน |
| `don't take them from vlab` | เครื่องเว็บยังไม่มี `docker-compose.vlab.yml` ทำข้อ 6 ใน [VLAB_GUIDE.md](VLAB_GUIDE.md) หรือเพิ่ม key ที่ขาดลงไฟล์นั้น |
| `ssh to ... failed` | ลอง `ssh` เข้าเครื่องเองหนึ่งครั้งก่อน |
| `Port 5190 is in use` | เปิด console ค้างไว้ใน terminal อื่น หรือใช้ `vlab console --port 5195` |
| `Your machines file changed` | ปิดแล้วเปิด `vlab console` ใหม่ ดูจุดที่เปลี่ยนก่อนตอบ `y` |
| `Are these your machines?` ทั้งที่ไม่ได้แก้ไฟล์ | ตอบ `n` แล้วถามในทีมว่าใครแก้ |
