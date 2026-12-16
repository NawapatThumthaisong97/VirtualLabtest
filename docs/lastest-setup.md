# Setup Virtual Lab (ใช้ Tailscale IP)

ตั้งระบบจากเครื่องเปล่าจนเปิดเว็บและอัป lab image ได้ ทำตามลำดับ 1 → 6
ใช้โค้ดจาก branch `main`

ตอนนี้เข้าทุกอย่างด้วย **Tailscale IP** ยังไม่ใช้โดเมน `bell-lab.space`

## ภาพรวม

```
เครื่องเรา (เปิด Tailscale) ──► webservice ──► master ──► worker (คอมห้องแลป)
          │                        │            │
          │ อัปไฟล์ .tar            │            └─ สแกน image แล้ว push เข้า registry
          └──► Cloudflare R2 ◄─────┘
```

| Node | หน้าที่ | ขั้นต่ำ |
|---|---|---|
| **master** | K3s + SkyPilot + สแกน image | 4 vCPU / 6 GB / 25 GB |
| **registry** | เก็บ lab image | 2 vCPU / 2 GB / 25 GB |
| **webservice** | เว็บ + API + DB | 2 vCPU / 3 GB / 25 GB |
| **worker** (ไม่ทำก็ได้) | รัน lab | 4 vCPU / 8 GB / 25 GB |

ทุก node เป็น Ubuntu 24.04 (x86) แยกเครื่องกัน และอยู่ใน Tailscale เดียวกัน ใช้ VM ใน VirtualBox ได้

- **ดิสก์ 25 GB พอสำหรับเทส** ใช้จริงราว 16–18 GB ต่อเครื่อง ถ้าจะสแกน image ใหญ่หรือเก็บหลายตัว ให้เพิ่ม master กับ registry เป็น 40 GB
- **ไม่มี worker** ยังใช้เว็บ อัป และสแกน image ได้ครบ แต่เปิด lab ได้ทางเดียวคือ AWS (ดู [เปิด lab บน AWS](#เปิด-lab-บน-aws))

| Cloudflare | ใช้ account ของ | ตอนนี้ต้องใช้ไหม |
|---|---|---|
| **R2** (เก็บไฟล์ที่อัป) | ตัวเอง | ใช้ |
| **Tunnel** (ทางเข้าจากอินเทอร์เน็ต) | ฟิล์ม เพราะโดเมนอยู่ที่นั่น | แค่เตรียมไว้ ยังไม่เปิด route |

---

## 1. เตรียมเครื่อง

**โน้ตบุ๊กที่ใช้สั่ง Ansible**
```bash
sudo apt install ansible
ansible-galaxy collection install ansible.posix community.docker
```

**สร้าง VM ใน VirtualBox** (ข้ามได้ถ้าใช้เครื่องจริง)

| ตั้งค่า | เลือก |
|---|---|
| Network → Adapter 1 | **NAT** อันเดียวพอ ไม่ต้องใช้ Bridged หรือ Port Forwarding |
| Disk | 25 GB แบบ **Dynamically allocated** กินที่ในเครื่องเราเท่าที่ใช้จริง |
| ตอนลง Ubuntu | เอาติ๊ก **LVM** ออก ไม่งั้นอาจได้พื้นที่ใช้จริงแค่ครึ่งเดียว |

ทุก VM จะได้ IP `10.0.2.15` เหมือนกันหมด ไม่เป็นไร เพราะเราคุยกันผ่าน IP ของ Tailscale ซึ่งเจาะผ่าน NAT ให้เอง (hole punching)

**ทุก node** พิมพ์ในหน้าจอ VM ก่อน เพราะ NAT ยัง SSH เข้าไม่ได้จนกว่า Tailscale จะขึ้น
```bash
sudo apt install -y openssh-server curl
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
tailscale ip -4                      # จด IP ไว้
```

**กลับมาที่โน้ตบุ๊ก**
```bash
ssh-copy-id <user>@<tailscale-ip>    # ทำทุก node
tailscale ping <tailscale-ip>        # เช็กเส้นทาง
```
`via <ip>:<port>` = ต่อตรง ดีที่สุด / `via DERP(...)` = อ้อมผ่านเซิร์ฟเวอร์กลาง ใช้ได้แต่ช้า

Tailscale ต้องติด tag ให้ node ด้วย (master, webservice = `tag:vlab-server` / worker = `tag:vlab-worker` / registry = `tag:vlab-registry`)
ให้คนดูแล tailnet รันที่ root ของ repo
```bash
cp tailscale/vlab-acl.hujson.example tailscale/vlab-acl.hujson
cp tailscale/vlab-tags.tsv.example   tailscale/vlab-tags.tsv      # แก้ IP ให้ตรง
./script/tailscale-acl.sh plan          # ดูก่อนว่าจะเปลี่ยนอะไร
./script/tailscale-acl.sh apply
```

## 2. Cloudflare R2 (account ตัวเอง)

1. Dashboard → **R2** → สร้าง bucket เช่น `vlab-1`
2. bucket → **Settings → CORS Policy** วางอันนี้ แล้วแก้ IP
   ```json
   [{ "AllowedOrigins": ["http://<webservice-ip>"],
      "AllowedMethods": ["PUT"],
      "AllowedHeaders": ["Content-Type", "If-None-Match"],
      "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3600 }]
   ```
3. R2 → **Manage API tokens** → สร้าง token สิทธิ์ **Object Read & Write** เฉพาะ bucket นี้
   จด Access Key ID กับ Secret ไว้ (secret แสดงครั้งเดียว)
4. จด **Account ID** จากหน้า R2

## 3. Cloudflare Tunnel (account ของฟิล์ม)

1. ให้ฟิล์มเชิญเข้า account (Manage Account → Members) แล้วกดรับในเมล ต้องเป็นเมลเดียวกับที่ login Cloudflare
2. สลับไป account ของฟิล์มที่มุมซ้ายบน → **Networking → Tunnels → Create Tunnel** ตั้งชื่อ `vlab-<ชื่อเรา>`
3. เลือก **Docker** แล้ว copy เฉพาะ token ที่ขึ้นต้นด้วย `eyJ` **ไม่ต้องรันคำสั่งนั้น** master จะรันให้เองในข้อ 5
4. ปุ่ม Continue กดไม่ได้เพราะยังไม่มีเครื่องเชื่อมต่อ เปิดหน้า Tunnels อีกแท็บ ถ้าเห็นชื่อ tunnel ในรายการแล้วก็ใช้ได้

**ยังไม่ต้องเพิ่ม route** tunnel ที่ไม่มี route จะไม่เปิดอะไรออกอินเทอร์เน็ต

> ⚠️ หนึ่งคนหนึ่ง tunnel อย่าใช้ token ร่วมกัน ไม่งั้น Cloudflare จะส่งคนเข้าสลับเครื่องกัน
> และอย่าแก้ tunnel หรือ DNS ของคนอื่นใน account นี้

## 4. ใส่ค่า

```bash
cd ansible
cp inventory.yml.example      inventory.home.yml      # IP + user ของแต่ละ node
cp group_vars/all.yml.example group_vars/all.yml      # ค่าลับ
```
สองไฟล์นี้มีข้อมูลลับ **ห้าม commit** (อยู่ใน `.gitignore` แล้ว)

ใน `inventory.home.yml`
- ลบ group `aws_router` ออก
- มี worker: ใส่ `vlab_room: "LC-123"` ให้ worker / ไม่มี worker: ลบ group `workers` ออกทั้งก้อน

ค่าที่ต้องแก้ใน `all.yml`:

| ค่า | ใส่อะไร |
|---|---|
| `vault_r2_account_id`, `vault_r2_bucket_name`, `vault_r2_access_key_id`, `vault_r2_secret_access_key` | จากข้อ 2 |
| `vault_r2_webhook_secret` | `openssl rand -hex 32` |
| `cloudflare_tunnel_token` | จากข้อ 3 |
| `skypilot_domain` | `skypilot.local` (ยังไม่ใช้โดเมนจริง) |
| `skypilot_chart_version` | `"0.12.3+post.1"` |
| `vault_backend_secret_key`, `vault_admin_session_secret_key` | `openssl rand -hex 32` (คนละค่า) |
| `skypilot_admin_password`, รหัสของ `scanner` และ `ansible` ใน `registry_users` | `openssl rand -hex 16` (คนละค่า) |
| `skypilot_aws_access_key_id`, `skypilot_aws_secret_access_key` | key ของ IAM user `Skypilot-IAM` ขอจาก Pete (ห้ามใช้ root) |
| `skypilot_backend_token` | ได้ตอนข้อ 5 |

## 5. ติดตั้ง

เปิดทุกเครื่องก่อน แล้วรันจากโฟลเดอร์ `ansible/`

```bash
PB="ansible-playbook -i inventory.home.yml site.yml -K"     # -K = ถามรหัส sudo

$PB --limit master
```

**หยุดตรงนี้ก่อน** เปิด `http://<master-ip>:30880/dashboard` (user `admin`) → Users → Service Accounts
→ สร้าง token ชื่อ `vlab-backend` → ใส่ใน `skypilot_backend_token` แล้วรันต่อ

```bash
$PB --limit registry
$PB --limit workers                                # ไม่มี worker ข้ามบรรทัดนี้
$PB --limit webservice -e webservice_seed=true     # seed เฉพาะครั้งแรก รันซ้ำจะทับข้อมูล

# lab image ตัวแรก
ansible-playbook -i inventory.home.yml build-images.yml -K -e lab_image_filter=music-lab
```

เปิดระบบสแกน image: ตั้ง `webservice_scan_enabled: true` ใน `all.yml` แล้วรัน
```bash
$PB --tags scan,web-service
```

## 6. เช็กว่าใช้ได้

| เช็ก | ต้องได้ |
|---|---|
| `http://<webservice-ip>/` | หน้า login (บัญชีเทสอยู่ใน [SETUP_TEST.md](SETUP_TEST.md) ขั้น 6) |
| `http://<webservice-ip>:8000/health` | `healthy` |
| `http://<master-ip>:30880/dashboard` | ถามรหัส แล้วเข้าได้ |
| `http://<registry-ip>:5001/v2/_catalog` | เห็น `skypilot/music-lab` |
| `sudo k3s kubectl get nodes` บน master | ทุกเครื่อง `Ready` |
| หน้า Tunnels ใน Cloudflare | tunnel ของเราขึ้น **Healthy** |

ใช้ IP ของ Tailscale เสมอ `localhost:8000` บนเครื่องเว็บจะต่อไม่ได้ เพราะ backend เปิดรับเฉพาะ IP ของ Tailscale

---

## อัป image แล้วสั่งสแกน

ยังไม่มีโดเมน Cloudflare จึงแจ้ง backend เองไม่ได้ อัปผ่านเว็บเสร็จจะค้างที่ **PENDING** ให้แจ้งเองแบบนี้

```bash
aws configure --profile r2        # ครั้งแรกครั้งเดียว ใส่ key ของ R2 จากข้อ 2

# ดูไฟล์ที่เพิ่งอัป → ได้ Key, Size, ETag
aws s3api list-objects-v2 --profile r2 --region auto --bucket <bucket> --prefix lab-images/ \
  --endpoint-url https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com \
  --query 'Contents[].[Key,Size,ETag]' --output text

curl -X POST http://<webservice-ip>:8000/api/webhook/upload-trigger \
  -H "Webhook-Secret: <vault_r2_webhook_secret>" -H "Content-Type: application/json" \
  -d '{"object_key": "<Key>", "size": <Size>, "etag": "<ETag ไม่เอาเครื่องหมายคำพูด>"}'
```
ได้ `"updated": true` = เข้าคิวสแกนแล้ว

## เปิด lab บน AWS

VPC, AMI และ ECR มีอยู่แล้ว ไม่ต้องรัน Terraform แต่ต้องเปิด router `vlab-ts-router` ก่อน เพราะเป็นทางเข้าเดียวของ EC2

```bash
export AWS_PROFILE=<profile ของเรา> AWS_REGION=ap-southeast-1
ID=$(aws ec2 describe-instances --filters Name=tag:Name,Values=vlab-ts-router \
     Name=instance-state-name,Values=running,stopped \
     --query 'Reservations[].Instances[].InstanceId' --output text)

aws ec2 start-instances --instance-ids $ID      # ก่อนใช้
aws ec2 stop-instances  --instance-ids $ID      # เลิกใช้แล้วปิด
```
lab บน AWS เสียเงินตามเวลา ใช้เสร็จ**กดปิดทุกครั้ง**

## เปลี่ยนค่าทีหลัง

แก้ `all.yml` อย่างเดียวยังไม่มีผล ต้องส่งค่าไปที่เครื่องด้วย

**R2** แก้ 5 ค่า `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT_URL` บน webservice
```bash
cd /opt/web-service
cp -p backend/.env ~/env-backup-r2       # ถ้าพัง copy กลับแล้วรันคำสั่งสุดท้ายซ้ำ
nano backend/.env                        # ENDPOINT ไม่ต้องมีชื่อ bucket ต่อท้าย
docker compose -f docker-compose.prod.yml up -d --no-build --no-deps --force-recreate backend
```

**Tunnel token** รันจากโน้ตบุ๊ก แล้ว restart pod บน master เพราะมันไม่โหลด token ใหม่เอง
```bash
$PB --limit master --tags skypilot-node
sudo k3s kubectl -n skypilot-ingress rollout restart deploy/cloudflare-tunnel      # บน master
```

## เจอปัญหาบ่อย

| อาการ | สาเหตุ |
|---|---|
| เปิดเว็บไม่ได้เลย | เครื่องเราไม่ได้เปิด Tailscale หรือ VM ปิดอยู่ |
| role `registry` ล้มตั้งแต่ต้น | ไม่ได้ใส่ `registry_users` หรือรหัสสั้นกว่า 12 ตัว |
| `--limit webservice` ขึ้น `UNREACHABLE` | master ปิดอยู่ |
| อัป image แล้วขึ้น CORS error | IP ใน CORS ไม่ตรงกับ URL ที่เปิดเว็บ |
| อัปแล้วค้าง PENDING | ยังไม่ได้แจ้ง webhook |
| log ของ tunnel ขึ้น `Tunnel not found` | token เป็นของ tunnel ที่ถูกลบไปแล้ว ไม่กระทบการเข้าด้วย IP |
| `df -h /` ได้ไม่ถึงขนาดดิสก์ที่ตั้ง | ลง Ubuntu แบบ LVM ขยายด้วย `sudo lvextend -r -l +100%FREE /dev/ubuntu-vg/ubuntu-lv` |
| สแกนล้มเพราะดิสก์เต็ม | image ใหญ่เกินพื้นที่ว่างของ master เพิ่มดิสก์ |

## ไว้ทีหลัง: เปิดใช้โดเมน

ทำเมื่ออยากให้สแกนเริ่มเองหลังอัป เพิ่ม route ใน tunnel ของเรา (Routes → Add route → Published application)

| ช่อง | ใส่ |
|---|---|
| Subdomain / Domain | `hook-<ชื่อเรา>` / `bell-lab.space` |
| Path | `api/webhook/upload-trigger` (**ห้ามเว้นว่าง** ไม่งั้น API ทั้งหมดจะเปิดออกอินเทอร์เน็ต) |
| Service | `http://<webservice-ip>:8000` |

แล้วต้องตั้งตัวแจ้งเตือนของ R2 (Queue + Worker) เพิ่มใน account ที่มี bucket ใช้ Terraform ใน [r2-event-pipeline](../terraform/cloudflare/r2-event-pipeline/)
ก่อนรันให้เพิ่ม `"http://<webservice-ip>"` ใน `origins` ของ `r2.tf` และใช้ชื่อ bucket ใหม่ เพราะ Terraform จะสร้าง bucket เองและเขียนทับ CORS
