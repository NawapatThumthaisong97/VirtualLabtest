# Sensorstream

webcam ตรวจหาตุ๊กตาด้วย YOLOv8n ส่งผลเป็น JSON เข้า MQTT แล้ว workflow ของ FaaSr สรุปให้ทุก 5 นาที
ว่าตุ๊กตาอยู่กี่ % ขยับกี่ครั้ง และหายช่วงไหน ภาพไม่ถูกบันทึกและไม่ออกจากเครื่อง

```
camera.py → Mosquitto → bridge.py → data/raw/<วันที่>.csv
                            └─ ทุก 5 นาที → fetch_data → summarize → report → data/out/
```

## เริ่มใช้

```bash
cd sensorstream
cp .env.example .env            # แล้วตั้ง MQTT_PASSWORD กับ BRIDGE_PASSWORD
docker compose up -d --build    # Mosquitto ที่ 127.0.0.1:1883 + edge-agent
docker build -t sensorstream-faasr-local:2.0.0 faasr-local
python3 -m venv camera/.venv
camera/.venv/bin/pip install -r camera/requirements.txt

set -a; . ./.env; set +a
camera/.venv/bin/python camera/camera.py --probe   # ดูว่ากล้องเห็นตุ๊กตาเป็นอะไร
camera/.venv/bin/python camera/camera.py           # ส่งเข้า MQTT ทุก 5 วินาที
```

ถ้า `--probe` เห็นตุ๊กตาเป็นคลาสอื่น ให้แก้ `DETECT_LABELS` ใน `.env`

เปิดอีก terminal ให้ bridge เก็บ CSV และสั่ง workflow:

```bash
python3 -m venv bridge/.venv
bridge/.venv/bin/pip install -r bridge/requirements.txt
set -a; . ./.env; set +a
bridge/.venv/bin/python bridge/bridge.py
```

ปิด bridge ชั่วคราวได้ Mosquitto เก็บข้อความไว้ให้ ไม่เกิน 1,000 ข้อความ (ราว 80 นาทีที่ส่งทุก 5 วินาที)

## ย้าย Mosquitto + bridge ขึ้น VM (Phase 2)

VM: Ubuntu 24.04 ที่มี Docker และอยู่ใน Tailscale ส่วนกล้องยังรันบนโน้ตบุ๊ก แล้วส่งข้าม Tailscale มา

```bash
# บนโน้ตบุ๊ก: ส่งโค้ด (ไม่ส่ง .env, data, .venv)
rsync -a --delete --exclude .venv --exclude __pycache__ --exclude data --exclude .env --exclude '*.pt' \
  sensorstream/ <user>@<vm>:sensorstream/
# .env ของ VM ใช้รหัสชุดเดียวกับโน้ตบุ๊ก เพิ่ม MQTT_BIND=<Tailscale IP ของ VM> และไม่ต้องมี TRIGGER_COMMAND

# บน VM: ให้ Docker รอ Tailscale ก่อน ไม่งั้นรีบูตแล้ว Mosquitto จะ bind IP ไม่ได้
sudo install -D -m 644 edge/docker-wait-tailscale.conf /etc/systemd/system/docker.service.d/wait-tailscale.conf
sudo systemctl daemon-reload
docker compose --profile edge up -d --build
```

บนโน้ตบุ๊กตั้ง `MQTT_HOST=<Tailscale IP ของ VM>` แล้วรัน `camera.py` ตามเดิม

- Mosquitto รับเฉพาะ Tailscale IP ของ VM อินเทอร์เน็ตเข้าไม่ถึง
- ACL: กล้องส่งได้แค่ `sensors/<ชื่อ user>/bear` ส่วน bridge อ่านได้อย่างเดียว
- CSV อยู่ที่ `~/sensorstream/data/raw/` บน VM

## S3 (Phase 2)

bucket `sensorstream-<account>` ใน us-east-1 ปิดสาธารณะ `raw/` ลบเองใน 7 วัน `FaaSrLog/` 30 วัน
user `sensorstream-edge` เข้าได้แค่ bucket นี้ ใช้บน VM เท่านั้น

```bash
cd terraform
terraform init -backend-config="profile=sensorstream"
AWS_PROFILE=sensorstream terraform plan
AWS_PROFILE=sensorstream terraform apply

# access key สร้างนอก Terraform ไม่ให้ secret ไปค้างใน state แล้วเอาไปใส่ .env บน VM
# (S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY)
aws iam create-access-key --user-name sensorstream-edge --profile sensorstream
```

profile `sensorstream` คือ IAM user `sensorstream-deployer` ที่จัดการได้แค่ของที่ชื่อขึ้นต้นด้วย `sensorstream`

## OpenWhisk (Phase 2)

workflow รันทุก 5 นาที `fetch-data` อยู่บน OpenWhisk standalone ใน VM, `summarize` บน Lambda, `report` บน GitHub Actions (หัวข้อถัดไป) bridge เรียก `start_workflow.py` ซึ่ง:
1. อัป CSV ของวันขึ้น `raw/` ใน S3
2. ลงทะเบียน action ของ OpenWhisk ใหม่ (standalone เก็บไว้ใน RAM รีสตาร์ตแล้วหาย)
3. สั่ง `sensorstream-bear-fetch-data` แล้ว FaaSr เรียกตัวถัดไปเอง ผลอยู่ใน S3 (`summary.json`, `report.html`)

FaaSr ใน action โหลด workflow กับโค้ด R จาก GitHub ทุกรอบ:
- `PAYLOAD_URL` ใน `.env` และ `FunctionGitRepo` ใน `workflows/teddy-bear-watch-edge.json` ชี้ commit SHA
  (FaaSr แยกส่วนของ URL ด้วย `/` จึงใช้ชื่อ branch ที่มี `/` ไม่ได้) แก้ฟังก์ชันแล้วต้อง push และเลื่อน SHA ทั้งสองจุด
- ต้องมี `GH_PAT` (fine-grained, อ่าน public repo อย่างเดียว) ไม่งั้นโควตา 60 ครั้ง/ชม. ไม่พอ (รอบละ 6 ครั้ง)

ตั้งค่าเพิ่มบน VM:

```bash
sudo install -m 644 edge/docker-min-api.conf /etc/systemd/system/docker.service.d/min-api.conf
sudo systemctl daemon-reload && sudo systemctl restart docker
# .env: OW_APIKEY (key ของ guest ใน standalone), PAYLOAD_URL, GH_PAT, S3_*
#       TRIGGER_COMMAND=python /app/start_workflow.py
docker compose --profile edge up -d --build
```

- OpenWhisk เปิดพอร์ตแค่ `172.17.0.1` (docker0) เพราะ key ของ guest เป็นค่าสาธารณะ
- OpenWhisk ขึ้นสถานะ `action developer error` ทุกครั้ง เพราะตัวรันของ FaaSr ไม่ส่งค่ากลับ ให้ดูผลจริงที่
  `FaaSrLog/sensorstream-bear/<เวลา>/<InvocationID>/function_completions/*.done` ใน S3
- รอบหนึ่งใช้ราว 80 วินาที (action ละ 25 วินาที ส่วนใหญ่คือเปิด container R)

## Lambda (Phase 3)

`summarize` รันบน Lambda `sensorstream-bear-summarize`
FaaSr ไม่มี image Lambda สาธารณะ จึง build เองจาก `lambda/Dockerfile` (ล็อกให้ตรงกับ `faasr/openwhisk-r:2.1.0`)

```bash
cd terraform
# 1) สร้าง ECR ก่อน เพราะ Lambda ต้องมี image อยู่แล้ว
AWS_PROFILE=sensorstream terraform apply -var lambda_image_tag= -target=aws_ecr_repository.lambda -target=aws_ecr_lifecycle_policy.lambda
# 2) build บน ThinkPad แล้ว push (ECR เป็น IMMUTABLE ใช้ tag ซ้ำไม่ได้)
../lambda/build.sh 2.1.0-2
# 3) GH_PAT ที่ FaaSr บน Lambda อ่านทุกครั้ง (ชื่อตายตัว) พิมพ์เองไม่ขึ้นจอ ไม่ค้างใน state
read -rs GH_PAT && aws secretsmanager create-secret --profile sensorstream --region us-east-1 \
  --name GH_PAT --secret-string "$GH_PAT" --query Name && unset GH_PAT
# 4) ตั้ง default ของ lambda_image_tag ใน lambda.tf เป็น tag นั้น แล้วสร้าง role, log group, Lambda
AWS_PROFILE=sensorstream terraform apply
```

- key ของ `sensorstream-edge` ใช้ทั้ง S3 และสั่ง Lambda ถูกเติมใน `start_workflow.py` ที่เดียว ไม่อยู่ใน repo
- Lambda ใช้ role ของตัวเองแค่อ่าน `GH_PAT` กับเขียน log (เก็บ 14 วัน)
- ล้มแล้วไม่ลองซ้ำ (รอบถัดไปสรุปใหม่ทั้งวันอยู่แล้ว)
- ถอยกลับ: เปลี่ยน `FaaSServer` ของ `summarize` เป็น `OW` เลื่อน SHA ใน `PAYLOAD_URL` แล้ว `terraform destroy` ส่วน Lambda ได้
- RAM ตั้ง 512 MB (ใช้จริงราว 260 MB) ปรับได้ที่ `lambda_memory_mb` ดู `Max Memory Used` ใน CloudWatch

## GitHub Actions (Phase 3)

`report` รันบน GitHub Actions ของ repo public [Petewresker/sensorstream-faasr](https://github.com/Petewresker/sensorstream-faasr)
ซึ่งมีแค่ `.github/workflows/sensorstream-bear-report.yml` (ต้นฉบับอยู่ที่ `actions/`)

- repo เป็น public ใครก็เปิด log ได้ จึงตั้ง compute server `GH` เป็น `UseSecretStore: true`
  FaaSr จะตัด key ออกจากคำสั่งรัน แล้ว job อ่าน key จาก GitHub Secrets ของ repo (log แสดงเป็น `***`)
- secret ของ repo: `S3_AccessKey`, `S3_SecretKey` (user sensorstream-edge), `GH_PAT` (อ่าน public repo)
  ตั้งด้วย pipe จาก `.env` บน VM ค่าไม่ขึ้นจอ:
  `ssh <vm> 'grep ^S3_ACCESS_KEY= sensorstream/.env | cut -d= -f2-' | gh secret set S3_AccessKey -R Petewresker/sensorstream-faasr`
- `GH_ACTIONS_TOKEN` ใน `.env` บน VM = token `sensorstream-actions` (fine-grained, Actions: write เฉพาะ repo นี้)
  `summarize` บน Lambda ใช้สั่ง `workflow_dispatch`
- ถอยกลับ: เปลี่ยน `FaaSServer` ของ `report` เป็น `AWS` แล้วเพิ่ม `report` กลับใน `lambda_actions`

## หลาย stack (Phase 4)

`edge-agent` ดึง `control/stacks.json` จาก bucket ทุก 30 วินาที (เว็บเป็นคนเขียน) แล้วสร้าง `/control/passwd`
ให้ Mosquitto พอ `generation` เปลี่ยน Mosquitto โหลดรหัสใหม่เอง (HUP) กล้องที่ต่ออยู่ไม่หลุด

- ไม่มีไฟล์ หรือไม่ได้ตั้ง `S3_BUCKET` (โน้ตบุ๊ก) = ใช้ `MQTT_USER`/`MQTT_PASSWORD` ใน `.env` แบบเดิม
- ไฟล์ผิดรูปแบบ = ใช้ชุดล่าสุดที่ถูกต่อ ไม่ทิ้งทั้งหมด
- stack ที่ `stopped` ไม่มีรหัสใน passwd กล้องของ stack นั้นต่อใหม่ไม่ได้
- bridge อ่าน `/control/stacks.json` ที่ edge-agent เขียน: CSV ไปที่ `data/raw/<slug>/<วัน>.csv`
  สั่งรอบของแต่ละ stack ตาม `interval_seconds` ด้วย `start_workflow.py` (อัป CSV ไป `stacks/<slug>/raw/`)
  stack `paused` ยังเก็บ CSV แต่ไม่สั่งรอบ / ระหว่างมี stack รอบแบบเดิม (`TRIGGER_COMMAND`) ไม่สั่ง
- ถอยกลับ: ลบ `control/stacks.json` ใน bucket ภายใน 30 วินาทีกลับไปใช้ `.env`
- รูปแบบไฟล์: `docs/SENSORSTREAM_EDGE.md`

## ผลลัพธ์

ดูที่ `data/out/report.html` และ `data/out/summary.json` (ย้อนหลังรายวันที่ `data/out/history/`)
สั่งสรุปทันทีไม่ต้องรอรอบ: `./faasr-local/run.sh`

- **หาย** = ไม่เห็นติดกันอย่างน้อย 3 ครั้ง (ราว 15 วินาที)
- **ไม่มีข้อมูล** = ไม่มีข้อความเกิน 30 วินาที เช่น ปิดกล้อง ไม่เอามาคิด %

## เทส

```bash
(cd camera && python3 -m unittest)
(cd bridge && python3 -m unittest)
(cd edge_agent && python3 -m unittest)
./faasr-local/run.sh test
```
