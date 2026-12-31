# VIRTUAL LAB Key Archive

เอกสารนี้มีแบบของทั้งระบบ v1 ถึง v4 แต่ **งานรอบนี้คือ v1 เท่านั้น** ส่วน v2-v4 ใส่ไว้ให้เห็นปลายทาง จะได้ไม่ออกแบบ v1 จนต่อยอดไม่ได้ ห้ามเขียนโค้ด คำสั่งเปล่า หรือ config ของ v2-v4 ล่วงหน้า

## ทำไมถึงทำ

ทีมใช้ key หลายตัว (AWS, Cloudflare, Tailscale) ที่เปิดดูได้ครั้งเดียว แต่ละคนเก็บใน `.env` ของตัวเอง พอมีคนเปลี่ยน key เพื่อนที่ถือไฟล์เก่าก็รันงานไม่ได้

เป้าหมายคือส่ง key ให้กันผ่าน GitHub โดยที่ GitHub อ่านไม่ออก และคนที่รันแอปได้ key ล่าสุดเสมอโดยไม่ต้องถามใคร

## หลักการ

- **Git ย้ายไฟล์ ส่วน SOPS เปิดปิดไฟล์** สองตัวนี้เจอกันที่สำเนาในเครื่องเท่านั้น
- ล็อกด้วย public key ของทุกคน ไขด้วย private key ของตัวเอง
- เราไม่เขียนการเข้ารหัสเอง ใช้ SOPS กับ age ผ่านคำสั่งของมัน

```
เครื่องของแต่ละคน                                   GitHub: vlab-keys (private)
vlab CLI ── ค่าจริง ── SOPS ── ล็อก/ไข ── สำเนา repo ── git push/pull ── dev.env
   │                    │                                             .sops.yaml
runner ── env ── แอป    private key (ไม่ออกจากเครื่อง)                  members.yaml
```

`vlab-keys` แยกจาก repo โค้ด เพราะ key ต้องล่าสุดเสมอ ไม่ว่าคนรันจะอยู่ branch ไหน และการ pull ต้องไม่แตะโค้ดที่เขาแก้ค้างไว้

---

# งานรอบนี้: v1

## เสร็จเมื่อ

สถานการณ์นี้ผ่านเป็นเทสต์อัตโนมัติ โดยใช้ bare Git repo ในเครื่องแทน GitHub และจำลองคนด้วยโฟลเดอร์ `VLAB_HOME` คนละอัน:

1. pete รัน `init` แล้ว `keys set dev/r2-secret` ใส่ `abc123`
2. mon รัน `join` ตอนนี้ยังไขไม่ได้ พอ PR merge แล้ว pete รัน `approve mon` mon จึง `run` แล้วแอปเห็น `R2_SECRET=abc123`
3. pete เปลี่ยนค่าเป็น `xyz789` แล้ว mon รันคำสั่งเดิมอีกครั้ง ได้ `xyz789` ทันที
4. คนที่ไม่มีชื่อไขไม่ได้
5. มีคนรออนุมัติ 2 คน pete approve คนเดียว อีกคนต้องยังไขไม่ได้
6. ค้นหา `abc123` และ `xyz789` ใน repo, Git history และ `VLAB_HOME` ของทุกคนแล้วไม่เจอ

## คำสั่ง

ข้อความใน CLI เป็นภาษาอังกฤษ สั้น และถ้าพลาดต้องบอกว่าทำอะไรต่อ

### `vlab version`

```
$ vlab version
VIRTUAL LAB CLI version 1.0.1
```

### `vlab init <git-url>`

ใช้ครั้งเดียวโดยคนแรกของทีม กับ repo ที่ว่างอยู่ สร้างกุญแจของตัวเอง, `members.yaml`, `.sops.yaml` และ `dev.env` ที่ล็อกแล้ว จากนั้น push ถ้า repo มีไฟล์พวกนี้อยู่แล้วให้หยุดและแนะนำ `vlab join`

### `vlab join <git-url>`

```
$ vlab join git@github.com:<org>/vlab-keys.git
✓ Created your key pair
✓ Opened a pull request to add you
  Your public key:
  age1<ตัวเต็ม ไม่ตัดท้าย>
  Next: send this key to a teammate on Discord or in person,
        and ask them to merge the pull request and approve you
```

- สร้างกุญแจ age ในเครื่อง ถ้ามีอยู่แล้วให้ใช้ของเดิม ห้ามเขียนทับ
- เพิ่มตัวเองใน `members.yaml` และ `.sops.yaml` บน branch ใหม่ แล้วเปิด PR ด้วย `gh` ถ้าไม่มี `gh` ให้ push branch แล้วบอกวิธีเปิด PR เอง
- ขอสิทธิ์แค่ `dev`
- ถามชื่อในทีม หรือระบุด้วย `--name` (เหมือนกันใน `init`)
- ถ้าสองคน join พร้อมกันจน PR ชนกัน ให้คนหลังรัน `join` ซ้ำ จะเอา `main` ล่าสุดเข้า branch เดิมโดยไม่ force push
- แสดง public key เต็ม ให้คนขอส่งทาง Discord หรือต่อหน้า ไม่ใช่ทาง PR เพราะคน approve ต้องมีของจากอีกทางไว้เทียบ

### `vlab approve <name>`

```
$ vlab approve mon
  mon  age1<ตัวเต็ม ไม่ตัดท้าย>
Is this the key mon sent you? [y/N] y
✓ mon can now open dev.env
  Still waiting: friend
```

- ใช้หลัง PR merge แล้ว โดยคนที่ไขไฟล์ได้อยู่ก่อน ถ้ายังไม่ merge ให้บอกตรงๆ
- ล็อกไฟล์ใหม่ให้คนที่ไขได้อยู่แล้วบวกคนที่ระบุ แล้ว push ขั้นนี้จำเป็น เพราะ `.sops.yaml` เป็นแค่รายชื่อ การแก้รายชื่อไม่เปลี่ยนไฟล์ที่ล็อกไปแล้ว
- แสดง public key เต็ม ให้คน approve เทียบกับที่ได้รับทาง Discord หรือต่อหน้าก่อนตอบ `y`
- ให้สิทธิ์เฉพาะคนที่ระบุ และแสดงคนที่ยังรออยู่ คนที่รอคือ public key ที่อยู่ใน `members.yaml` แต่ยังไม่อยู่ในรายชื่อที่ล็อกไว้ใน `dev.env` จริง
- ห้ามใช้ `sops updatekeys` กับ `.sops.yaml` ตรงๆ เพราะจะให้สิทธิ์ทุกคนในรายชื่อ รวมคนที่ยังไม่ได้ approve

### `vlab keys set <env>/<name>`

```
$ vlab keys set dev/r2-secret
Value (hidden):
✓ Locked for 2 people
✓ Pushed to vlab-keys
```

- ใช้ทั้งเพิ่มใหม่และเปลี่ยนค่า ถ้ามีชื่อนี้อยู่แล้วให้ถามยืนยันก่อนทับ
- "Locked for 2 people" นับจากคนที่ไขไฟล์ได้จริง ไม่ใช่จาก `members.yaml`
- ถ้า push ไม่สำเร็จ ให้คืนสำเนาในเครื่องกลับเหมือนก่อนรันคำสั่ง
- commit message บอกชื่อ key และการกระทำ เช่น `Set dev/r2-secret` ห้ามมีค่า key
- ถ้าเพื่อน push ก่อนพอดี ต้องได้ของทั้งสองคน: ดึงล่าสุด ใส่ค่าของเราใหม่ แล้ว push อีกครั้ง ห้าม merge ไฟล์ที่ล็อกแล้วทีละบรรทัด และห้าม force push

### `vlab run <env> -- <command>`

```
$ vlab run dev -- uvicorn main:app
VIRTUAL LAB  Key Archive
✓ Pulled the latest keys
✓ Loaded 1 key from dev
INFO:  Uvicorn running on http://127.0.0.1:8000
```

- pull ก่อนทุกครั้ง ถ้าต่อเน็ตไม่ได้ให้ใช้สำเนาล่าสุด พร้อมเตือนชัดๆ ว่าอาจไม่ใช่ค่าล่าสุด แต่ถ้า GitHub ปฏิเสธสิทธิ์ให้หยุด ไม่ใช้สำเนาเก่า
- ใส่ key เป็น env แล้วเปิดแอป โดยไม่เขียน `.env` ลงดิสก์
- ข้อความของ vlab ออกทาง stderr เพื่อไม่ปนกับ output ของแอป
- Ctrl+C ต้องถึงแอป และ exit code ต้องเป็นของแอป ใช้ `os.execve`

## ไฟล์ใน `vlab-keys`

| ไฟล์ | หน้าที่ |
|---|---|
| `members.yaml` | ชื่อ, public key และ env ที่เข้าได้ของแต่ละคน เป็นข้อมูลต้นทาง |
| `.sops.yaml` | สร้างจาก `members.yaml` ให้ SOPS อ่าน ถ้าสองไฟล์ไม่ตรงกัน คำสั่งที่ล็อกไฟล์ต้องหยุดและบอก |
| `dev.env` | ชื่อ key อ่านได้ ค่าถูกล็อก |

โครงสร้างต้องรองรับ `prod.env` ที่มีรายชื่อคนละชุดได้ แต่ v1 สร้างให้แค่ `dev`

ในเครื่องเก็บไว้ที่ `~/.vlab` (เปลี่ยนได้ด้วย `VLAB_HOME`): สำเนา repo และ private key ที่เจ้าของอ่านได้คนเดียว (0600)

ชื่อ key ใช้ตัวเล็ก ตัวเลข และ `-` แปลงเป็น env ด้วยตัวใหญ่และ `_` เช่น `r2-secret` เป็น `R2_SECRET`

ไม่รับชื่อที่จะทับตัวแปรของระบบหรือทำให้แอปรันโค้ดอื่นได้ เช่น `PATH`, `HOME`, `LD_*`, `DYLD_*`, `PYTHONPATH`, `NODE_OPTIONS`, `BASH_ENV` ตรวจทั้งตอน `keys set` และตอน `run` เพราะไฟล์อาจถูกแก้โดยไม่ผ่าน CLI

## กฎความปลอดภัย

- ค่า key ห้ามไปอยู่ใน argument ของ process, ไฟล์ชั่วคราว, log, ข้อความ error หรือ commit
- private key ห้ามออกจากเครื่อง และห้ามพิมพ์ออกจอ
- ใช้ key ปลอมในเทสต์และตัวอย่างทั้งหมด อย่าขอ key จริงจากผม และอย่าอ่าน `.env` ที่มีอยู่ในเครื่อง
- ข้อความ "ไม่มีสิทธิ์" ใน CLI มีไว้ให้อ่านง่าย ตัวที่กันจริงคือการไขไฟล์ไม่ออก
- v1 ยอมรับว่าคนที่มีสิทธิ์เขียน `vlab-keys` แก้ `members.yaml` ได้โดยไม่ผ่าน PR เพราะ `keys set` ต้อง push ตรงเข้า `main` ด่านจริงคือ `approve` ไม่ใช่การ merge

## พฤติกรรมของ SOPS ที่ลองมาแล้ว

ลองกับ SOPS 3.11.0 และ age บน Linux:

- `sops set --value-stdin dev.env '["R2_SECRET"]'` รับค่าทาง stdin เป็น JSON string ใช้แบบนี้แทนการส่งค่าเป็น argument ซึ่งคนอื่นในเครื่องเห็นได้จากรายการ process
- `sops decrypt --output-type json dev.env` อ่านค่าที่มีเครื่องหมายพิเศษและหลายบรรทัดได้ครบ
- `sops encrypt --filename-override dev.env --input-type dotenv --output-type dotenv /dev/stdin` ล็อกไฟล์ว่างได้
- age 1.4 ขึ้นไปสร้างกุญแจ post-quantum ยาวเกือบ 2,000 ตัวเป็นค่าเริ่มต้น ซึ่ง SOPS 3.11 ต้องมี plugin ถึงใช้ได้ v1 จึงใช้ `age-keygen -pq=false` ได้ public key 62 ตัวที่คนเทียบด้วยตาได้ ข้อแลกเปลี่ยนคือคนที่เก็บไฟล์ล็อกไว้วันนี้อาจไขได้ในอนาคตถ้ามี quantum computer
- `sops --config <ไฟล์ที่มีเฉพาะคนที่ approve แล้ว> updatekeys -y dev.env` ให้สิทธิ์เฉพาะคนได้ โดยข้อความล็อกของ key ไม่เปลี่ยน
- ค่าว่างไม่ถูกล็อก `keys set` จึงไม่รับค่าว่าง
- `sops set` เปลี่ยนเฉพาะ key ที่แก้ ค่าอื่นยังเป็นข้อความล็อกเดิม และ**ไม่**ปรับรายชื่อคนตาม `.sops.yaml`
- `sops updatekeys -y dev.env` ปรับรายชื่อคนตาม `.sops.yaml` ทั้งหมด แต่ใช้ data key ตัวเดิม ส่วน `sops rotate -i` สร้าง data key ใหม่ (สำคัญกับ v4)

## ขอบเขตทางเทคนิค

- รองรับ Linux และ macOS ส่วน Windows ใช้ผ่าน WSL
- Python 3.11 ขึ้นไป ติดตั้งด้วย `pipx` ใช้ dependency เท่าที่จำเป็น
- เรียก `sops`, `age-keygen`, `git` และ `gh` เป็นโปรแกรมภายนอก ถ้าขาดตัวที่จำเป็นให้บอกชื่อและวิธีติดตั้ง
- แยกโค้ดตามหน้าที่: ส่วน Git, ส่วน SOPS, ส่วนเปิดแอป และส่วนรับคำสั่ง
- ถ้าเปิดเอกสารนี้ใน repo ที่มีโค้ดอยู่แล้ว ให้ทำตามโครงและเครื่องมือของ repo นั้น และวางไว้ในโฟลเดอร์ของตัวเอง

## ไม่อยู่ใน v1

`check`, `rotate`, `leave`, หน้าเว็บ, Discord, GitHub Actions, การต่อ API ของ AWS/Cloudflare/Tailscale และ Push Guard

## วิธีทำงานกับผม

ผมออกแบบและตัดสินใจ คุณเขียนโค้ด ผมต้องเข้าใจและอธิบายทุกส่วนได้เอง คุยกับผมเป็นภาษาไทยสุภาพ ใช้คำง่ายๆ

ทำเป็น PR เดียวทั้ง v1 แล้วแยก commit ตามขั้น เทสต์ของแต่ละส่วนอยู่ใน commit เดียวกับโค้ดของมัน:

1. เอกสารแบบ
2. โครง CLI และ `vlab version`
3. ส่วน SOPS และกุญแจ age
4. กติกาชื่อ key และกันชื่ออันตราย
5. ส่วนเปิดแอป
6. ส่วนรายชื่อคนและส่วน Git
7. `vlab init`, `vlab keys set` และ `vlab run`
8. `vlab join` และ `vlab approve`
9. เทสต์สถานการณ์เต็มในหัวข้อ "เสร็จเมื่อ" และ README สำหรับเพื่อนใหม่

เริ่มด้วยการดู repo แล้วบอกแผนสั้นๆ กับจุดที่แบบนี้ขัดกันเองหรือมีช่องโหว่ จากนั้นทำต่อจนครบ v1 แล้วหยุดรอผมก่อน push พร้อมบอกว่า ทำอะไรไป, ทำไมเลือกแบบนี้, ผมลองเองด้วยคำสั่งไหน และผลเทสต์จริงเป็นอย่างไร

ถามผมก่อนถ้าต้องเปลี่ยนแบบ, เพิ่มความสามารถนอกเหนือจากนี้, หรือสร้าง/push ไป GitHub จริง เรื่องเล็กที่แก้ทีหลังได้ เลือกแล้วบอกผมในสรุปก็พอ

---

# ภาพปลายทาง: v2-v4 (อ่านอย่างเดียว ยังไม่ทำ)

## v2 `vlab check`: รู้ก่อนพัง

ไข key แล้วถามเจ้าของแต่ละตัวว่ายังใช้ได้ไหม และดูอายุจาก Git

```
$ vlab check dev
NAME            WORKS   AGE       STATUS
aws-key         yes     12 days   ok
r2-secret       no      40 days   ✗ dead
tailscale-key   yes     85 days   ! change soon
db-password     -       20 days   ? can't test
```

- มี `--age` (ไม่ต้องไข key) และ `--notify discord` (ส่งแค่ชื่อ key กับวิธีแก้)
- GitHub Actions รันวันละครั้ง มีกุญแจ age ของตัวเอง ไขได้แค่ dev
- แยก "key ตาย" ออกจาก "ตรวจไม่ได้" เสมอ
- ต่อไปเทียบ log ของ AWS, Cloudflare และ Tailscale กับ Git log เพื่อจับว่ามีคนเปลี่ยน key แล้วลืมใส่ vlab

## v3 `vlab keys rotate`: เลิกพึ่งความจำ

สั่งเจ้าของ key สร้างตัวใหม่ ลองใช้ ล็อก และ push ให้ในคำสั่งเดียว key เก่ายังใช้ได้จนกว่าจะรัน `--finish`

สิทธิ์สร้างและลบ key อยู่ในไฟล์แยก เช่น `admin/cloudflare.env` ที่ไขได้เฉพาะผู้ดูแล ควรมีอย่างน้อย 2 คนต่อเจ้า

## v4 `vlab leave <name>`: คนออกจากทีม

เอาชื่อออกและล็อกใหม่ด้วย data key ใหม่ก่อน แล้วไล่ Git history ว่าคนนั้นเคยไข key ไหนได้และตัวไหนยังไม่เปลี่ยน เพราะเขาอาจยังมีไฟล์เก่าอยู่

```
$ vlab leave friend
✓ Removed friend and locked the files again
friend could open 5 keys
✓ 2 already changed
✗ 3 to change
```

## สิ่งที่ v1 ต้องเผื่อไว้ให้

v1 รองรับทั้งหมดนี้ได้โดยไม่ต้องเขียนอะไรเพิ่ม ขอแค่รักษา 3 ข้อ:

- แต่ละ commit เปลี่ยนเรื่องเดียว และบอกชื่อ key (v2 ดูอายุ, v4 ไล่ประวัติ)
- รายชื่อคนแยกตามไฟล์ได้ (v3 ใช้กับ `admin/`)
- การอ่านและล็อก key เรียกใช้จากโค้ดส่วนอื่นได้ ไม่ผูกกับหน้าจอ
