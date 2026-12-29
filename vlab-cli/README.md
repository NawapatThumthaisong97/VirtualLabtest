# vlab CLI

ส่ง key ให้กันในทีมผ่าน GitHub โดยที่ GitHub อ่านไม่ออก และเปิดแอปด้วย key ล่าสุดเสมอ ไม่ต้องมี `.env`

ใช้ได้บน Linux และ macOS ส่วน Windows ใช้ผ่าน WSL แบบเต็มอยู่ที่ [docs/vlab-key-archive.md](../docs/vlab-key-archive.md)

คู่มือทีละขั้นตั้งแต่ลงโปรแกรมจนส่ง key เข้าเครื่อง: [docs/VLAB_GUIDE.md](../docs/VLAB_GUIDE.md)

## เพื่อนใหม่เริ่มตรงนี้

**1. ลงโปรแกรมที่ต้องใช้**

| | macOS | Ubuntu / WSL |
|---|---|---|
| pipx, age, gh | `brew install pipx age gh` | `sudo apt install pipx age gh` |
| sops 3.11 ขึ้นไป | `brew install sops` | โหลดจาก [หน้า release](https://github.com/getsops/sops/releases) แล้ววางใน `~/.local/bin/sops` และ `chmod +x` |

`gh` ไม่บังคับ ถ้าไม่มี vlab จะบอกวิธีเปิด pull request เอง ถ้ามีให้ `gh auth login` ก่อน

**2. ลง vlab** จากโฟลเดอร์ repo นี้

```bash
pipx install ./vlab-cli
vlab version
```

**3. ขอเข้าทีม** บัญชี GitHub ต้องมีสิทธิ์เขียนใน repo `vlab-keys` ก่อน

```bash
vlab join <git-url ของ vlab-keys>
```

คำสั่งจะแสดง public key ของคุณ ส่งให้เพื่อนทาง Discord หรือต่อหน้า public key ไม่ใช่ความลับ แต่เพื่อนต้องใช้เทียบว่าเป็นของคุณจริง

**4. รอเพื่อน** กด merge pull request แล้วรัน `vlab approve <ชื่อคุณ>`

**5. เปิดแอป**

```bash
vlab run dev -- uvicorn main:app
```

## ใช้ประจำวัน

```bash
vlab run dev -- <command>              # ดึง key ล่าสุดแล้วเปิดแอป
vlab keys set dev/r2-secret            # เพิ่มหรือเปลี่ยน key (แอปเห็นเป็น R2_SECRET)
vlab keys set dev/some-cert < cert.pem # ค่าหลายบรรทัด (ใช้ได้เฉพาะตอนเพิ่มใหม่)
vlab approve mon                       # ให้ mon ไข key ได้
```

ก่อนตอบ `y` ใน `approve` ให้เทียบ public key **ทั้งตัว** กับที่เพื่อนส่งมาเอง ไม่ใช่กับที่อยู่ใน pull request

ชื่อ key ต้องตรงกับตัวแปรที่แอปอ่าน เช่น `R2_SECRET_ACCESS_KEY` คือ `dev/r2-secret-access-key`

## ส่ง key เข้าเครื่องของตัวเอง

```bash
vlab push --dry-run    # ดูว่าอะไรจะเปลี่ยน ยังไม่ส่ง
vlab push              # ส่งทุกเครื่อง
vlab push webserver    # ส่งเครื่องเดียว
```

เพิ่มเครื่องก่อนด้วย `vlab machines add` ([วิธีใช้](../docs/DEVELOPER_CONSOLE.md)) มันเขียน `machines/<ชื่อเรา>.yaml` ใน `vlab-keys` ให้ จะแก้เองก็ได้ ไฟล์นี้บอกว่าเครื่องไหนใช้ key ชื่ออะไร (มีแค่ชื่อ ไม่มีค่า key):

```yaml
r2_bucket: https://<account-id>.r2.cloudflarestorage.com/<bucket>   # ไม่ใส่ก็ได้ ใช้ลอง key ของ R2 ก่อนส่ง
machines:
  webserver:
    ssh: web@webserver
    type: compose
    folder: /opt/web-service
    files: [docker-compose.prod.yml, docker-compose.vlab.yml]
    service: backend
    keys: [R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY]
  master:
    ssh: user@master
    type: k8s-secret
    secrets:
      - name: skypilot/aws-credentials             # namespace/ชื่อ Secret
        restart: deploy/skypilot-api-api-server
        keys: {AWS_ACCESS_KEY_ID: aws_access_key_id, AWS_SECRET_ACCESS_KEY: aws_secret_access_key}
    watch: [tunnel, registry-push: 100.64.0.5:5002]   # ดูอย่างเดียว ไม่ส่ง key
  register:
    ssh: user@register
    watch: [ecr-sync]
```

- ต้อง `ssh` เข้าเครื่องได้โดยไม่ถามรหัส และเครื่องมี `python3`
- ไฟล์ compose ต้องรับค่าเองด้วย `${R2_ACCESS_KEY_ID:?missing from vlab}` ใน `environment:`
- key ที่มีแค่เครื่องเราใช้ เช่น tunnel ให้เก็บด้วย `vlab keys set <ชื่อเรา>/<key>` เปิดได้เฉพาะเรา
- แอปไม่ขึ้นด้วย key ใหม่ vlab จะใส่ตัวเดิมคืนให้ แล้วหยุด ไม่ไปเครื่องถัดไป

## คนแรกของทีม

สร้าง private repo ว่างชื่อ `vlab-keys` แล้วรัน `vlab init <git-url>` ครั้งเดียว อย่าเปิด branch protection ที่บังคับ pull request บน `main` เพราะ `keys set` และ `approve` ต้อง push ตรง

ควรมีคนไขได้อย่างน้อย 2 คนเสมอ ถ้ามีคนเดียวแล้ว private key หาย จะเปิดไฟล์ไม่ได้อีก

## ถ้าติด

| อาการ | ทำอะไร |
|---|---|
| `nobody has approved you` | ส่ง public key ที่แสดงให้เพื่อน แล้วขอให้รัน `vlab approve` |
| pull request ของ `join` ชนกับของคนอื่น | รัน `vlab join` เดิมอีกครั้ง จะอัปเดต branch ให้ |
| `OFFLINE` | ใช้ key จากสำเนาล่าสุดในเครื่อง อาจเก่า ต่อเน็ตแล้วรันใหม่ |
| เปลี่ยนเครื่อง | `vlab join <git-url> --name <ชื่อ>-laptop` แล้วให้เพื่อน approve |
| แอปใน `docker compose` ไม่เห็น key | compose ไม่ส่ง env ของเครื่องเข้า container เอง ต้องระบุชื่อตัวแปรใน `environment:` |

## สิ่งที่ vlab กันไม่ได้

- คนที่เคยไขได้อาจจำหรือเก็บ key ไว้ ถ้ามีคนออกจากทีมต้องเปลี่ยน key ที่เจ้าของ key ด้วย
- key ที่เคยส่งในแชทถือว่าหลุดแล้ว ให้สร้างใหม่ก่อนใส่ vlab
- แอปที่เปิดด้วย `vlab run` เห็น key ทุกตัวของ env นั้น

## แก้โค้ด

```bash
cd vlab-cli
python3 -m venv .venv && .venv/bin/pip install -e ".[test]"
.venv/bin/pytest
```

| ไฟล์ใน `src/vlab/` | หน้าที่ |
|---|---|
| `cli.py`, `commands/`, `ui.py` | รับคำสั่ง ถาม และพิมพ์ผล |
| `archive.py` | รวม Git กับ SOPS เป็นงานหนึ่งอย่าง: อ่าน เปลี่ยนค่า approve |
| `setup.py` | `init` และ `join` |
| `gitrepo.py` | ส่วน Git |
| `sops.py`, `identity.py` | ส่วน SOPS และกุญแจ age |
| `members.py`, `names.py` | รายชื่อคน และกติกาชื่อ |
| `runner.py` | เปิดแอป |
| `machines.py`, `verify.py` | รายการเครื่อง และลอง key กับเจ้าของก่อนส่ง |
| `commands/machines.py` | `vlab machines add` ดูเครื่องแล้วเขียนรายการให้ |
| `health.py`, `commands/console.py`, `web/` | หน้า `vlab console` |
| `remote.py`, `remote_agent.py` | ส่งงานผ่าน ssh และส่วนที่รันบนเครื่องปลายทาง |

เทสต์ใช้ bare repo ในเครื่องแทน GitHub และ key ปลอมทั้งหมด
