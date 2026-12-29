# คู่มือ vlab

vlab คือตู้เก็บ key ของทีม ไม่ต้องส่ง key หรือ `.env` ในแชทอีก

- `set` = เก็บเข้าตู้
- `run` = หยิบมาใช้
- `console` = เปิดหน้าเว็บดูว่าเครื่องไหนถือ key อะไร
- `push` = เอาไปใส่เครื่อง

| คุณคือใคร | ทำส่วนไหน |
|---|---|
| แค่เขียนโค้ดในเครื่องตัวเอง | ส่วน A |
| มี VM / master ของตัวเอง | ส่วน A แล้วต่อส่วน B |
| จะเปลี่ยน key | ส่วน C |

## ส่วน A: เข้าทีมและเปิดแอป

### 1. ลงโปรแกรม (Ubuntu / WSL)

```bash
sudo apt install pipx age gh
pipx ensurepath
gh auth login
```

โหลด `sops` 3.11 ขึ้นไปจาก [หน้า release](https://github.com/getsops/sops/releases) วางที่ `~/.local/bin/sops` แล้วรัน:

```bash
chmod +x ~/.local/bin/sops
```

macOS ใช้ `brew install pipx age gh sops`

✅ เปิด terminal ใหม่ รัน `sops --version` แล้วเห็นเลขเวอร์ชัน

### 2. ลง vlab

```bash
cd VirtualLabtest
git pull
pipx install ./vlab-cli
```

✅ `vlab version` แล้วเห็นเลขเวอร์ชัน

### 3. ขอเข้าตู้

บัญชี GitHub ต้องมีสิทธิ์เขียนใน `vlab-keys` ก่อน ขอจากคนในทีมได้

```bash
vlab join https://github.com/Petewresker/vlab-keys.git --name <ชื่อเรา>
```

ส่ง public key ที่ขึ้นบนจอให้คนในทีม แล้วรอเขา 2 อย่าง: merge PR และรัน `vlab approve <ชื่อเรา>`

✅ `vlab run dev -- true` แล้วเห็น `Loaded ... keys from dev`

### 4. เปิดเว็บในเครื่อง

ครั้งแรก:

```bash
cd web-portal
docker compose up -d                      # ฐานข้อมูล
cd backend
cp .env.example .env                      # ค่าตั้งค่า ไม่ต้องใส่ key ของ AWS / R2
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirement.txt
python script/init_db.py                  # สร้างตาราง
PYTHONIOENCODING=utf-8 python script/run_seed.py   # ข้อมูลตัวอย่าง
```

ทุกครั้ง:

```bash
. .venv/bin/activate
vlab run dev -- uvicorn app.main:app --reload
```

✅ เปิด http://localhost:8000/health แล้วเห็น `"database":"connected"`

## ส่วน B: ส่ง key เข้าเครื่องตัวเอง

ต้องติดตั้งเครื่องเว็บ และ SkyPilot บน master ไว้แล้ว

### 5. ให้ ssh เข้าได้โดยไม่ถามรหัส

```bash
ssh-copy-id web@<IP เครื่องเว็บ>
ssh-copy-id <user>@<IP master>
```

✅ `ssh web@<IP เครื่องเว็บ>` แล้วเข้าได้เลย

### 6. เตรียมเครื่องเว็บให้รับ key

บนเครื่องเว็บ สร้าง `/opt/web-service/docker-compose.vlab.yml` ก๊อปไปทั้งอย่างนี้ **ไม่ต้องใส่ค่า key**

```yaml
services:
  backend:
    environment:
      R2_ACCESS_KEY_ID: ${R2_ACCESS_KEY_ID:?missing from vlab}
      R2_SECRET_ACCESS_KEY: ${R2_SECRET_ACCESS_KEY:?missing from vlab}
      AWS_ACCESS_KEY_ID: ${AWS_ACCESS_KEY_ID:?missing from vlab}
      AWS_SECRET_ACCESS_KEY: ${AWS_SECRET_ACCESS_KEY:?missing from vlab}
```

### 7. บอก vlab ว่าเรามีเครื่องอะไร

ไฟล์นี้เหมือนสมุดที่อยู่: เครื่องไหน เข้ายังไง ใช้ key ชื่ออะไร เครื่องใครคนนั้นแก้เอง

บนหน้า GitHub ของ `vlab-keys` กด **Add file → Create new file** ตั้งชื่อ `machines/<ชื่อเรา>.yaml` (ชื่อเดียวกับข้อ 3) แล้ววาง:

```yaml
r2_bucket: https://<account-id>.r2.cloudflarestorage.com/<bucket>   # ใช้ลอง key ของ R2 ก่อนส่ง
machines:
  webserver:                          # ชื่อที่เราตั้งเอง
    ssh: web@<IP เครื่องเว็บ>
    type: compose
    folder: /opt/web-service
    files: [docker-compose.prod.yml, docker-compose.vlab.yml]
    service: backend                  # แอปที่จะเปิดใหม่หลังได้ key
    keys: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY]
  master:
    ssh: <user>@<IP master>
    type: k8s-secret
    secrets:
      - name: skypilot/aws-credentials
        restart: deploy/skypilot-api-api-server
        keys:
          AWS_ACCESS_KEY_ID: aws_access_key_id
          AWS_SECRET_ACCESS_KEY: aws_secret_access_key
    watch: [tunnel, registry-push: <IP register>:5002]
  register:
    ssh: <user>@<IP register>
    watch: [ecr-sync]
```

แก้แค่ตรงที่มี `<...>` ในไฟล์นี้มีแค่ชื่อ key **ห้ามใส่ค่า key**

- `keys` = vlab ส่งให้และดูให้
- `watch` = ดูอย่างเดียว ไม่ส่ง ไม่มีเครื่องหรือบริการไหนก็ลบบรรทัดนั้นได้

### 8. เปิดหน้าเว็บดูก่อน

```bash
vlab console
```

เบราว์เซอร์จะเปิด http://localhost:5190 ให้เอง กดที่เครื่องเพื่อดู key กด **Check again** เพื่อตรวจใหม่ เปิด terminal นี้ทิ้งไว้ เลิกใช้กด Ctrl+C

ครั้งแรกจะถาม `Are these your machines?` ใน terminal ดู IP ให้ถูกก่อนตอบ `y`

| เห็นว่า | แปลว่า | ทำอะไร |
|---|---|---|
| Active | ใช้ได้ และเป็นตัวล่าสุด | ไม่ต้องทำอะไร |
| Deprecated | ยังใช้ได้ แต่เป็นตัวเก่า | `vlab push` |
| Dead | key ใช้ไม่ได้แล้ว | `vlab push` ถ้ายัง Dead แปลว่าตัวในตู้ก็ตาย ให้ทำส่วน C |
| Can't check | เครื่องปิดหรือต่อไม่ติด ไม่ได้แปลว่า key ตาย | เปิดเครื่อง แล้วกด Check again |

### 9. ส่ง

```bash
vlab push --dry-run      # ดูก่อน ยังไม่ส่ง
vlab push                # ส่งทุกเครื่อง ตอบ y
vlab push webserver      # ส่งเครื่องเดียว
```

ใช้อีก terminal หนึ่ง เพราะอันแรกเปิดหน้าเว็บอยู่ แอปที่ได้ key ใหม่จะ restart

✅ กลับไปที่หน้าเว็บ กด **Check again** แล้วเป็น Active ครบ

### Ansible

AWS กับ R2 มาจาก vlab แล้ว ถ้ารันตรงๆ จะหยุดและบอกว่า key ว่าง ให้รันแบบนี้:

```bash
vlab run dev -- ansible-playbook -i inventory.yml site.yml -K
```

ถ้ามี `group_vars/all.yml` อยู่ก่อนแล้ว ให้แก้ 4 บรรทัดของ AWS กับ R2 ตาม `all.yml.example`

## ส่วน C: เปลี่ยน key

1. สร้างตัวใหม่ที่ AWS หรือ Cloudflare **ยังไม่ปิดตัวเก่า**
2. เก็บเข้าตู้ให้ครบทั้งคู่ พิมพ์ค่าแล้วไม่ขึ้นจอเป็นเรื่องปกติ

   ```bash
   vlab keys set dev/r2-access-key-id
   vlab keys set dev/r2-secret-access-key
   ```

3. ทุกคนที่มีเครื่องเปิด `vlab console` จะเห็น Deprecated แล้วรัน `vlab push` จนกลับเป็น Active
4. ครบทุกคนแล้วค่อยปิดตัวเก่า

## คำสั่งทั้งหมด

| คำสั่ง | ทำอะไร |
|---|---|
| `vlab run dev -- <คำสั่ง>` | เปิดแอปด้วย key ล่าสุด |
| `vlab run <ชื่อเรา> -- <คำสั่ง>` | เหมือนกัน แต่ใช้ไฟล์ส่วนตัวของเรา |
| `vlab keys set dev/<key>` | เพิ่มหรือเปลี่ยน key กลาง |
| `vlab keys set <ชื่อเรา>/<key>` | เพิ่มหรือเปลี่ยน key ที่ใช้คนเดียว |
| `vlab console` | เปิดหน้าเว็บดู key ของทุกเครื่องเรา |
| `vlab push --dry-run` | ดูว่าอะไรจะเปลี่ยน ยังไม่ส่ง |
| `vlab push` | ส่ง key ให้ทุกเครื่องของเรา |
| `vlab push <เครื่อง>` | ส่งเครื่องเดียว |
| `vlab join <git-url> --name <ชื่อเรา>` | ขอเข้าทีม |
| `vlab approve <ชื่อเพื่อน>` | ให้เพื่อนเปิด key กลางได้ เทียบ public key ก่อนตอบ `y` |
| `vlab init <git-url>` | สร้างตู้ใหม่ คนแรกของทีมทำครั้งเดียว |
| `vlab version` | ดูเวอร์ชัน |

ชื่อ key พิมพ์ตัวเล็กคั่นด้วย `-` แอปจะเห็นเป็นตัวใหญ่ เช่น `dev/smtp-password` คือ `SMTP_PASSWORD`

ยังไม่มี: คำสั่งดูรายชื่อ key และคำสั่งดูว่าเพื่อนได้ key ใหม่ครบหรือยัง (`vlab status`)

## key ไหนอยู่ที่ไหน

ใน `.env` มีหลายสิบตัว แต่ส่วนใหญ่เป็นค่าตั้งค่า ไม่ใช่ความลับ

| key | เก็บที่ไหน |
|---|---|
| มาจาก provider และใช้ร่วมกัน: AWS, R2 | `dev` มีแล้ว |
| Google login, TU API, รหัสอีเมล | `dev` ยังไม่มี คนที่ถือ key ใส่ด้วย `vlab keys set` |
| ผูกกับเครื่องของคนเดียว เช่น Cloudflare tunnel | `vlab keys set <ชื่อเรา>/<key>` เปิดได้เฉพาะเรา |
| สร้างเองในเครื่อง เช่น `SECRET_KEY`, รหัสฐานข้อมูล | `.env` ของเครื่องนั้น ไม่ต้องใช้ร่วมกัน |

token ของ tunnel ห้ามใช้ร่วมกัน เพราะงานจะวิ่งสลับเครื่อง

## ถ้าติด

| ขึ้นว่า | ทำอะไร |
|---|---|
| `you are not in members.yaml` | รอคนในทีม merge PR ของเรา |
| `nobody has approved you` | ขอให้คนในทีมรัน `vlab approve <ชื่อเรา>` |
| `is off or can't be reached` | เปิด VM แล้วรันใหม่ |
| `Port 5190 is in use` | เปิด console ไว้แล้วในอีก terminal หรือใช้ `vlab console --port 5195` |
| `Your machines file changed` | ปิด `vlab console` แล้วเปิดใหม่ ดูจุดที่เปลี่ยนก่อนตอบ `y` |
| `ssh to ... failed` | ลอง ssh เข้าเองก่อน แล้วทำข้อ 5 ใหม่ |
| `refused the new key` | ID กับ secret อาจไม่ใช่คู่กัน ใส่ใหม่ทั้งคู่ แล้วเช็กนาฬิกาของเครื่อง |
| `The old keys are back` | แอปไม่ขึ้นด้วย key ใหม่ vlab ใส่ตัวเดิมคืนแล้ว ดู log ของแอป |
| `Are these your machines?` ทั้งที่ไม่ได้แก้ไฟล์ | ตอบ `n` แล้วถามในทีมว่าใครแก้ |

## ห้าม

- ส่งโฟลเดอร์ `~/.vlab` หรือค่า key ในแชท
- ใส่ค่า key ใน `machines/*.yaml`

สำรอง `~/.vlab/key.txt` ไว้ที่ปลอดภัยนอกเครื่อง ถ้าหายต้อง `join` ใหม่และให้คนในทีม approve อีกครั้ง

รายละเอียดเบื้องหลัง: [vlab-key-archive.md](vlab-key-archive.md) และ [vlab-push.md](vlab-push.md)
