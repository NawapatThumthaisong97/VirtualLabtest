# Lab Image Upload: แผนและบันทึกการทำงาน

> ที่มา: issue "Container Image Upload: แผนปรับปรุง" ของ Pete (ส่วนที่ 1 UX/UI และส่วนที่ 2.1–2.5) และคอมเมนต์เรื่อง Redis ใต้ issue
> เอกสารนี้รวมแผน การตัดสินใจ และบันทึกการทำงานของทุก Phase ไว้ที่เดียว (เดิมแยกเป็น `LAB_IMAGE_UPLOAD_PLAN.md` กับ `LAB_IMAGE_UPLOAD_WORKING.md` รวมกันเมื่อ 2026-12-08)
> ระบบสแกนที่เอกสารนี้ต่อยอดอธิบายไว้ใน [archive/LAB_IMAGE_SCAN_GUIDE.md](archive/LAB_IMAGE_SCAN_GUIDE.md)
>
> **วิธีอ่าน:** อ่านส่วน A ก่อนเพื่อเห็นภาพรวมและสถานะ แล้วค่อยเข้าไปดู Phase ที่สนใจ แต่ละ Phase มีโครงเดียวกัน คือ ปัญหา → ผลหลังแก้ → ไฟล์ที่แก้ → รายละเอียดและเหตุผล → เทส → deploy → ข้อจำกัด → บทเรียน → คำถามทบทวน
> กล่อง **💡** คือหลักคิดที่ใช้กับงานอื่นได้ กล่อง **⚠️** คือสิ่งที่ยังไม่เสร็จหรือต้องระวัง
> หัวข้อของ Phase 2 เป็นต้นไปขึ้นต้นด้วย `P2-`, `P3-`, … จะได้ไม่ชนกับเลขข้อของ Phase 1

## สารบัญ

| ส่วน | เรื่อง |
|---|---|
| A-1 | [สถานะและสรุปทุก Phase](#a-1-สถานะและสรุปทุก-phase) |
| A-2 | [ปัญหาที่แก้](#a-2-ปัญหาที่แก้) |
| A-3 | [หลักที่ใช้ทุก Phase](#a-3-หลักที่ใช้ทุก-phase) |
| A-4 | [เรื่องที่ไม่ทำ: Redis](#a-4-เรื่องที่ไม่ทำ-redis) |
| A-5 | [การตัดสินใจ](#a-5-การตัดสินใจ) |
| A-6 | [สภาพแวดล้อมปัจจุบันและวิธีทดสอบ](#a-6-สภาพแวดล้อมปัจจุบันและวิธีทดสอบ) |
| Phase 1 | [ฟอร์มอัปโหลดและการอัปโหลดเบื้องหลัง](#phase-1-ฟอร์มอัปโหลดและการอัปโหลดเบื้องหลัง) |
| Phase 2 | [รันเหมือนกันทุกที่ และแจ้งเมื่อพร้อมจริง](#phase-2-รันเหมือนกันทุกที่-และแจ้งเมื่อพร้อมจริง) |
| Phase 3 | [scanner อ่าน config ของ image](#phase-3-scanner-อ่าน-config-ของ-image) |
| Phase 4 | [แยก port บนเครื่องออกจาก port ของ app (ข้าม)](#phase-4-แยก-port-บนเครื่องออกจาก-port-ของ-app-ข้าม) |
| Phase 5 | [Preview (ผู้สอนทดลองเปิด lab บน AWS)](#phase-5-preview-ผู้สอนทดลองเปิด-lab-บน-aws) |
| Phase 6 | [Hardening ของ lab ที่รันเป็น root (ร่าง)](#phase-6-hardening-ของ-lab-ที่รันเป็น-root-ร่าง) |

---

# ส่วน A: ภาพรวม

## A-1. สถานะและสรุปทุก Phase

| Phase | เรื่อง | ข้อใน issue | แก้ตรงไหน | Ansible | สถานะ |
|---|---|---|---|---|---|
| 1 | ฟอร์มอัปโหลด: Advanced ว่างได้ + อัปโหลดเบื้องหลัง | ส่วนที่ 1, คอมเมนต์ Redis | frontend, schema, migration `20261118_01` | – | ✅ เสร็จ |
| 2 | ห้องแลปกับ AWS รันเหมือนกัน, รอ app พร้อม, เติม port จาก EXPOSE | 2.2, 2.5, ครึ่งแรกของ 2.1 | backend | – | ✅ เสร็จ |
| 3 | scanner 1.2.0 อ่าน Cmd / Entrypoint / WorkingDir / ประเภท port | ครึ่งหลังของ 2.1 | runner, backend, frontend | รัน `scan-runner-image` ซ้ำ (เลขเวอร์ชัน) | ✅ เสร็จ, ขึ้น registry แล้ว |
| 4 | port บนเครื่องแลปไม่ชนกัน | 2.4 | – | – | ⏭️ ข้าม |
| 5 | ~~smoke test ก่อน approve~~ → **Preview บน AWS** | 2.3 | backend, frontend, migration `20261120_01` | – | ✅ เสร็จ |
| 6 | hardening ของ lab ที่รันเป็น root | ไม่อยู่ใน issue | backend (+ Ansible ในชั้น 3) | ชั้น 3 เท่านั้น | 📝 ร่าง |

- **ไม่มี Phase ไหนแก้ Terraform, AMI หรือ K8s manifest** และไม่เพิ่ม Redis (A-4)
- โค้ดทั้งหมดอยู่บน branch `feature/course-system` (commit `59aa2ed` Phase 1, `661a011` Phase 2, `1049438` Phase 3, `c1b84b9` Phase 5)
- **ทดสอบบนของจริงยังไม่ครบ** ดูสิ่งที่เหลือใน A-6.4

```
Phase 1 ──► Phase 2 ──► Phase 3 ──► (Phase 4 ข้าม) ──► Phase 5 ──► Phase 6 (ร่าง)
  └──── ประโยชน์มากสุด ────┘
```

---

## A-2. ปัญหาที่แก้

| # | อาการ | สาเหตุในโค้ดเดิม | แก้ใน Phase |
|---|---|---|---|
| 1 | อาจารย์ต้องกรอก Entrypoint ทุกครั้ง และค่าที่ระบบใส่ไว้ให้ใช้กับ image ส่วนใหญ่ไม่ได้ | ฟอร์มบังคับกรอก ค่าเริ่มต้น `/bin/bash /run.sh` และ port `8080, 5173, 8443`, schema `min_length=1`, คอลัมน์ `NOT NULL` | 1 |
| 2 | ระหว่างอัปโหลด (~3 นาที) อาจารย์ต้องค้างอยู่หน้าเดิม เปลี่ยนหน้าแล้วอัปโหลดหยุด | สถานะการอัปโหลดเก็บไว้ใน component พอ component ถูกปิด การอัปโหลดก็หายไปด้วย | 1 |
| 3 | image ที่ตั้ง `ENTRYPOINT` ไว้ (เช่น code-server) เปิดในห้องแลปได้ แต่บน AWS พัง | AWS เอา `/bin/bash -c "<entrypoint>"` ไปต่อท้าย `docker run <image>` ทำให้คำสั่งกลายเป็น argument ของ ENTRYPOINT เดิม ส่วนห้องแลปใช้ `command:` ซึ่งทับ ENTRYPOINT จริง | 2 |
| 4 | นักศึกษาได้ลิงก์ตั้งแต่ app ยังไม่พร้อม | ห้องแลป: pod ไม่มี readinessProbe / AWS: backend รอแค่ให้ job เป็น RUNNING | 2 |
| 5 | อาจารย์ไม่กรอก port = ไม่มีลิงก์ | ไม่มีใครเอา `EXPOSE` ของ image มาใช้ | 2 |
| 6 | ช่องที่เว้นว่างไม่รู้ว่า image จะรันอะไร, image ที่ไม่มีคำสั่งผ่านการสแกนเงียบ ๆ, `EXPOSE 53/udp` กลายเป็น tcp | runner 1.1.0 อ่านแค่ User / ExposedPorts และตัด `/proto` ทิ้ง | 3 |
| 7 | lab สองตัวที่ใช้ port 8080 เปิดบนเครื่องเดียวกันไม่ได้ | `hostPort` = `containerPort` | 4 (ข้าม) |
| 8 | image ที่สแกนผ่านอาจเปิดไม่ขึ้นเลย และกว่าจะรู้ก็ตอนนักศึกษากดเปิดในคาบ อาจารย์ลองเปิด lab ของตัวเองไม่ได้ | การสแกนตรวจแค่ความปลอดภัย และ Start ต้อง published + ต้องเป็นนักศึกษา | 5 |
| 9 | lab ส่วนใหญ่รันเป็น root, pod มี token ของ K8s ติดมา, ห้องแลปไม่ได้ใช้ seccomp | pod ของ lab ไม่ได้ตั้ง securityContext เลย | 6 (ร่าง) |

---

## A-3. หลักที่ใช้ทุก Phase

1. **ช่องว่าง = ใช้ค่าจาก image** ระบบไม่เดาค่าแทนอาจารย์ และไม่เอาค่าที่อ่านจาก image ไปเขียนทับช่องที่อาจารย์กรอกเอง
2. **ห้องแลปกับ AWS ต้องรันแบบเดียวกัน** ถ้าเปิดในห้องแลปได้ บน AWS ก็ต้องเปิดได้ ทั้งสองที่ใช้ `/bin/sh -c` ทับ entrypoint เหมือนกัน
3. **สถานะอยู่ใน Postgres** ไม่เพิ่ม middleware ใหม่ ([ARCHITECTURE.md](../ARCHITECTURE.md) CONSTRAINT 2) งานเบื้องหลังใช้ reconciler loop แบบที่ scan ใช้อยู่แล้ว
4. **backend ไม่รู้รหัสของ registry** (หลักข้อ 6 ของ scan guide) งานไหนต้อง push หรือลบใน registry ต้องทำใน pod ที่ mount Secret `registry-push`
5. **ทุก Phase ต้องมีเทส** โดยเฉพาะ manifest ที่สร้างจากฟังก์ชันล้วน (`build_*`) ซึ่งเทสได้โดยไม่ต้องมี cluster

---

## A-4. เรื่องที่ไม่ทำ: Redis

คำถามใน issue: "ควรมี Redis ไหม เพราะตอนอัปโหลดต้องรอค้างหน้าเดิม 3 นาที"

**ไม่ต้องมี**
- **เวลาที่รอคือช่วงที่ไฟล์วิ่งจาก browser ขึ้น R2** ผ่าน presigned URL ไฟล์อยู่บนเครื่องอาจารย์ Redis หรือ server ตัวไหนก็ส่งแทนไม่ได้ ข้อนี้แก้ที่ frontend ใน Phase 1 (ข้อ 6)
- **การสแกนรันเป็น background อยู่แล้ว** (webhook → `QUEUED` → reconciler → K8s Job) ไม่ต้องมีใครมารับช่วงต่อ

งานที่ปกติคนเอา Redis มาทำ ระบบเรามีตัวทำแทนอยู่แล้ว:

| ปกติใช้ Redis ทำ | ระบบเราใช้ |
|---|---|
| คิวงาน | แถว `QUEUED` ใน Postgres + reconciler |
| worker | K8s Job |
| lock กันงานซ้อนเมื่อมี backend หลายตัว | `pg_try_advisory_lock` |
| กันกด Launch ซ้ำ | partial unique index ([thesis/scaling-redis-notes.md](../thesis/scaling-redis-notes.md)) |
| แจ้งสถานะไปหน้าเว็บ | polling |

ถ้าเพิ่ม Redis เราได้ service ใหม่ที่ต้องลง ต้องตั้งรหัส ต้องตั้ง ACL และต้องดูแลตอนมันล่ม และถ้า Redis restart แล้วข้อมูลหาย งานในคิวจะหายไปด้วย ซึ่งผิดหลัก "สถานะอยู่ใน DB" ที่ทำให้ backend ล่มแล้วกลับมาทำต่อได้

Redis จะจำเป็นก็ต่อเมื่อรัน backend หลาย replica แล้วต้องการ **rate limit** ร่วมกัน (ตามที่ทีมสรุปไว้ในโน้ตเดียวกัน)

**ของค้างที่ลบได้ (ยังไม่ได้ลบ):** `REDIS_URL` ใน [settings.py](../web-portal/backend/app/configs/settings.py) และ [.env.example](../web-portal/backend/.env.example), `redis==5.2.1` ใน [requirement.txt](../web-portal/backend/requirement.txt) ไม่มีโค้ดไหนใช้เลย

---

## A-5. การตัดสินใจ

| # | คำถาม | ตัดสินใจ | รายละเอียด |
|---|---|---|---|
| 1 | Phase 4 (แยก port บนเครื่องแลป) ทำไหม | **ข้าม** (2026-11-19) | ห้องแลป 1 เครื่อง = 1 นักศึกษา = 1 lab และ AWS 1 EC2 = 1 lab ดู Phase 4 |
| 2 | Phase 5 ทำแบบไหน | **Preview บน AWS** แทน smoke test (2026-11-20) | ตัวเลือกทั้งหมดอยู่ใน P5-1 |
| 3 | Preview ใครกดได้ | Instructor ของวิชา + admin ยังไม่ทำ TA | TA มีในตาราง `enrollments` แต่ยังไม่มีฟีเจอร์ไหนใช้ |
| 4 | ยังไม่เคย Preview แล้วจะ publish | **เตือน** แต่ยัง publish ได้ | |
| 5 | อายุของ Preview | **10 นาที** (`LAB_PREVIEW_MINUTES`) | ปรับทาง `.env` ได้ |
| 6 | Preview นับใน billing ไหม | **นับ** (เสียเงิน AWS จริง) แต่ไม่นับในสถิติของนักศึกษา | เปลี่ยนจากที่คุยไว้ตอนแรก ดู P5-12.2 |
| 7 | readiness เช็กกี่ port | ห้องแลป: port แรก / AWS: ทุก port | probe หนึ่งตัวเช็กได้ port เดียว |
| 8 | root / non-root | ไม่บังคับ non-root แต่จำกัดสิ่งที่ root ทำได้ | Phase 6 (ร่าง) |
| 9 | ทางเก่า `_build_k8s_task` (SkyPilot บน K3s) | **ยังไม่ตัดสินใจ** | ยังเติม `/bin/bash /run.sh` เมื่อ entrypoint ว่าง และไม่มี readiness ถ้าไม่มีใครใช้ควรลบ |

---

## A-6. สภาพแวดล้อมปัจจุบันและวิธีทดสอบ

### A-6.1 เครื่อง (2026-12-08)

| host ใน inventory | ชื่อเครื่อง | Tailscale IP | หน้าที่ | หมายเหตุ |
|---|---|---|---|---|
| `master-1` | masterlab2 | 100.77.79.61 | K3s server + Job สแกน | |
| `registry-host` | (ใหม่) | **100.105.120.38** | camp registry 5001/5002 + build scanner | **ลงใหม่ 2026-12-08** เดิม `100.91.238.2` |
| `webservice-1` | webserverlab2 | 100.124.148.97 | backend + frontend | **เข้าได้เฉพาะใน Tailscale** ยังรันโค้ดก่อน Phase 1 |
| workers | – | – | เครื่องแลป | **ปิดอยู่ใน inventory** (offline) |

### A-6.2 ย้าย registry ไปเครื่องใหม่ (ทำแล้ว)
1. ใส่ SSH key: `ssh-copy-id -i ~/.ssh/id_ed25519.pub panupong@100.105.120.38`
2. แก้ `ansible/inventory.yml`: `registry-host` → `100.105.120.38` (ทุก role ดึง IP ของ registry จากตรงนี้ที่เดียว)
3. เพิ่ม `registry_users` (`scanner`, `ansible` รหัส ≥ 12 ตัว) ใน `ansible/group_vars/all.yml`
4. `ansible-playbook -i inventory.yml site.yml -K --limit registry`
   - เครื่องใหม่รอบแรกจะชน **unattended-upgrades** ที่ล็อก apt อยู่ (`Could not get lock /var/lib/dpkg/lock-frontend`) ให้รอจนจบแล้วรันซ้ำ **ห้าม kill**
5. `ansible-playbook -i inventory.yml site.yml -K --limit master --tags k3s-server` (registry mirror, NetworkPolicy + Secret ของ `vlab-scan`)

ผลที่ตรวจแล้ว: `vlab/scan-runner` มีแท็ก `1.2.0`, port 5002 ไม่ login ได้ 401, master ต่อ 5001 ได้ 200 / 5002 ได้ 401 (ACL ถูก), NetworkPolicy `restrict-egress` อนุญาต `100.105.120.38/32` port 5001+5002, Secret `registry-push` มี user `scanner`

### A-6.3 ทดสอบ scan pipeline ด้วย backend ในเครื่อง (WSL)
webserver เปิดให้เข้าเฉพาะใน Tailscale (`BIND_IP` = Tailscale IP) แต่ webhook มาจาก **Cloudflare Worker บนอินเทอร์เน็ต** ซึ่งเข้า Tailscale ไม่ได้ จึงทดสอบด้วย backend ในเครื่อง + ngrok

| ต้องมี | ค่า |
|---|---|
| `web-portal/backend/.env` | `DOCKER_REGISTRY_HOST=100.105.120.38:5001`, `LAB_IMAGE_SCAN_ENABLED=True`, `K8S_ENABLED=True`, `R2_WEBHOOK_SECRET` = `WEBHOOK_SECRET` ของ Worker (= `vault_r2_webhook_secret`) |
| `web-portal/backend/kubeconfig.yaml` | ของ master (`/etc/rancher/k3s/k3s.yaml` ต้องใช้ sudo) แก้ `server:` เป็น `https://100.77.79.61:6443` (อยู่ใน `.gitignore`) |
| DB ในเครื่อง | `.venv/bin/alembic upgrade head` |
| webhook | `ngrok http 8000` แล้วตั้ง `WEBHOOK_URL` ของ Worker เป็น `https://<ngrok>/api/webhook/upload-trigger` (**เปลี่ยนกลับหลังเทส**) |
| CORS ของ R2 | อนุญาต origin ของ frontend ในเครื่อง |
| ⚠️ backend บน webserver | **หยุดระหว่างเทส** ไม่งั้น scan reconciler สองตัวจะลบ Job สแกนของกันและกัน (`_delete_orphan_jobs`) |

image ทดสอบอยู่ใน [lab-image-testing/python-web-lab/](../lab-image-testing/python-web-lab/) (`passed/` และ `failed/*`) ดู Job บน master ด้วย `sudo k3s kubectl -n vlab-scan get pods -o wide -w`

### A-6.4 สิ่งที่ยังไม่ได้ทดสอบบนของจริง
| เรื่อง | ต้องมี |
|---|---|
| scan pipeline ครบวงจร (Phase 1 + 2 + 3) | A-6.3 |
| readinessProbe ในห้องแลป vs NetworkPolicy (P2-9) **สำคัญที่สุด** | worker ออนไลน์ |
| AWS `--entrypoint` + รอ port (Phase 2) และ Preview (Phase 5) | `ecr_sync_enabled: true` + key ของ ecr-sync (AWS ดึง image จาก ECR) |
| metadata ของ EC2 (`169.254.169.254`) จาก container (Phase 6) | lab หรือ Preview บน AWS |

### A-6.5 Ansible ที่ต้องรันของแต่ละ node
| node | ต้องรันอะไร | เมื่อไหร่ |
|---|---|---|
| registry | `--limit registry` (ทั้ง play) | ✅ ทำแล้ว ต้องรันซ้ำทุกครั้งที่ขึ้นเวอร์ชัน scanner |
| master | `--limit master --tags k3s-server` | ✅ ทำแล้ว ต้องรันซ้ำเมื่อ registry เปลี่ยน IP หรือรหัสของ `scanner` เปลี่ยน |
| webserver | `--limit webservice` (role `web-service`: sync โค้ด + `.env` + migration ผ่าน `init_db.py`) | ⏳ หลังเทสผ่าน ต้องรัน**หลัง** registry มี scanner 1.2.0 แล้ว |
| worker / aws-router | ไม่ต้องแตะ | – |

---

# Phase 1: ฟอร์มอัปโหลดและการอัปโหลดเบื้องหลัง

> ส่วนหนึ่งของเอกสารนี้ (ปัญหา A-2 ข้อ 1–2) · branch `feature/lab-image-upload-p1` (รวมเข้า `feature/course-system` แล้ว)
> เอกสารนี้บันทึกทุกอย่างที่แก้ใน Phase 1 พร้อมเหตุผลของแต่ละจุด เขียนไว้ให้อ่านทบทวนทีหลังได้โดยไม่ต้องไล่ diff เอง
> กล่อง **💡** คือหลักคิดที่ใช้กับงานอื่นได้ กล่อง **⚠️** คือสิ่งที่ยังไม่เสร็จหรือต้องระวัง

## สารบัญ

| ข้อ | เรื่อง |
|---|---|
| 1 | [ปัญหาก่อนแก้](#1-ปัญหาก่อนแก้) |
| 2 | [ผลหลังแก้ (มุมมองอาจารย์)](#2-ผลหลังแก้-มุมมองอาจารย์) |
| 3 | [ไฟล์ที่แก้ทั้งหมด](#3-ไฟล์ที่แก้ทั้งหมด) |
| 4 | [Backend: ให้ entrypoint ว่างได้](#4-backend-ให้-entrypoint-ว่างได้) |
| 5 | [Frontend: ฟอร์มและส่วน Advanced](#5-frontend-ฟอร์มและส่วน-advanced) |
| 6 | [Frontend: อัปโหลดเบื้องหลัง](#6-frontend-อัปโหลดเบื้องหลัง) |
| 7 | [Frontend: หน้า Lab images และ Lab Builder](#7-frontend-หน้า-lab-images-และ-lab-builder) |
| 8 | [เทส](#8-เทส) |
| 9 | [ทดลองด้วยมือ (ไม่ต้องเปิดเครื่องแลป)](#9-ทดลองด้วยมือ-ไม่ต้องเปิดเครื่องแลป) |
| 10 | [Deploy](#10-deploy) |
| 11 | [ข้อจำกัดที่ยังเหลือ](#11-ข้อจำกัดที่ยังเหลือ) |
| 12 | [บทเรียนระหว่างทำ](#12-บทเรียนระหว่างทำ) |
| 13 | [คำศัพท์และแนวคิด](#13-คำศัพท์และแนวคิด) |
| 14 | [คำถามทบทวน](#14-คำถามทบทวน) |

---

## 1. ปัญหาก่อนแก้

### 1.1 ฟอร์มบังคับกรอก และใส่ค่าเดาไว้ให้
| จุด | โค้ดเดิม | ผล |
|---|---|---|
| ฟอร์ม | Entrypoint เป็น `required` ค่าเริ่มต้น `/bin/bash /run.sh`, ports `8080, 5173, 8443`, workdir `/workspace` (Lab Builder) | อาจารย์ต้องรู้ว่า image ตัวเองมี `/run.sh` ไหม ถ้าไม่มี lab เปิดไม่ขึ้น |
| API (`lab_image_schema.py`) | `entrypoint_script: str = Field("/bin/bash /run.sh", min_length=1)` | ต่อให้ client ไม่ส่งมา ก็ยังถูกเติม `/bin/bash /run.sh` |
| DB (`lab_image.py`) | `entrypoint_script` เป็น `NOT NULL` | เก็บค่าว่างไม่ได้ |

ประเด็นสำคัญคือโค้ดฝั่งรัน lab **รองรับ entrypoint ว่างอยู่แล้ว** (ว่าง = ไม่ทับคำสั่งของ image) ทั้ง [warm_pod_service.py](../web-portal/backend/app/services/warm_pod_service.py) และ `_build_aws_task` ใน [session_service.py](../web-portal/backend/app/services/session_service.py) ที่ใช้ไม่ได้เป็นเพราะฟอร์ม, API และ DB ไม่ยอมให้ค่าว่างผ่านเข้ามาเลย

### 1.2 อัปโหลดแล้วต้องค้างอยู่หน้าเดิม
- ไฟล์ .tar วิ่งจาก browser ขึ้น R2 ตรง ๆ ผ่าน **presigned PUT URL** ไม่ได้ผ่าน backend
- โค้ดที่สั่ง PUT อยู่ใน component (`LabImageTab` และ `CreateLabModal`) และสถานะความคืบหน้าก็อยู่ใน `useState` ของ component
- `LabImageTab` ยังมี `useEffect(() => () => abort.current?.abort(), [])` ซึ่งหมายถึง **ถ้า component ถูกถอด (unmount) ให้ยกเลิก PUT**
- ผลคือพอเปลี่ยนหน้า การอัปโหลดหยุดทันที อาจารย์ต้องนั่งรอ ~3 นาทีกับไฟล์ใหญ่

---

## 2. ผลหลังแก้ (มุมมองอาจารย์)

```
กรอก Repository / Tag / ไฟล์ .tar / (Description, CPU, RAM, Lifespan มีค่าเริ่มต้นแล้ว)
  └─ Advanced settings พับไว้ ไม่ต้องเปิดก็ได้
กด Upload image
  └─ "Preparing upload…" ไม่กี่วินาที (ขอ presigned URL)
  └─ ฟอร์มปิด แถวใหม่โผล่ในรายการพร้อม "Uploading 12%"
  └─ ถาดความคืบหน้ามุมขวาล่าง ตามไปทุกหน้า
ไปหน้าอื่นในเว็บได้ อัปโหลดเดินต่อ
ปิด / reload แท็บ → browser ถามยืนยันก่อน
อัปเสร็จ → toast "Upload complete" → แถวเปลี่ยนเป็น Queued → Scanning → Ready
ล้ม → toast + ปุ่ม Retry ในถาด (ไม่ต้องกรอกฟอร์มใหม่)
```

---

## 3. ไฟล์ที่แก้ทั้งหมด

| ไฟล์ | สถานะ | แก้อะไร |
|---|---|---|
| [lab_image_schema.py](../web-portal/backend/app/schemas/lab_image_schema.py) | แก้ | entrypoint ว่างได้, `""` → `None`, workdir ต้องเป็น path เต็ม |
| [lab_image.py](../web-portal/backend/app/models/lab_image.py) | แก้ | `entrypoint_script` nullable ไม่มีค่าเริ่มต้น |
| [20261118_01_lab_image_optional_entrypoint.py](../web-portal/backend/migrations/versions/20261118_01_lab_image_optional_entrypoint.py) | ใหม่ | migration `DROP NOT NULL` |
| [test_lab_image_upload.py](../web-portal/backend/tests/lab_image/test_lab_image_upload.py) | แก้ | เทสค่าว่าง / trim / workdir / response เป็น null |
| [test_direct_pod.py](../web-portal/backend/tests/session/test_direct_pod.py) | แก้ | entrypoint `None` → pod ไม่มี `command` |
| [test_task_builder.py](../web-portal/backend/tests/session/test_task_builder.py) | แก้ | entrypoint `None` บน AWS → ไม่ต่อคำสั่งท้าย image |
| [labImage.ts](../web-portal/frontend/src/services/labImage.ts) | แก้ | type: `entrypointScript: string \| null`, field ของ Advanced เป็น optional |
| [labImageUploads.ts](../web-portal/frontend/src/services/labImageUploads.ts) | ใหม่ | store และ logic ของการอัปโหลดเบื้องหลัง |
| [UploadTray.tsx](../web-portal/frontend/src/components/UploadTray.tsx) | ใหม่ | ถาดความคืบหน้า + เตือนก่อนปิดแท็บ |
| [App.tsx](../web-portal/frontend/src/App.tsx) | แก้ | mount `<UploadTray />` นอก router |
| [LabImageForm.tsx](../web-portal/frontend/src/components/instructor/LabImageForm.tsx) | แก้ | เอาค่าเดาออก, ส่วน Advanced พับได้, hint, ส่ง `null` เมื่อว่าง |
| [LabImageTab.tsx](../web-portal/frontend/src/components/instructor/LabImageTab.tsx) | แก้ | ใช้ `startUpload`, แสดง % ในแถว, แสดง "from image" |
| [CreateLabModal.tsx](../web-portal/frontend/src/components/lab-builder/CreateLabModal.tsx) | แก้ | เลิกส่งค่าเดา, ผูก image ก่อนแล้วอัปเบื้องหลัง |
| [labImageUploads.test.ts](../web-portal/frontend/src/__tests__/labImageUploads.test.ts) | ใหม่ | เทส store (8 ข้อ) |
| [LabImageForm.test.tsx](../web-portal/frontend/src/__tests__/LabImageForm.test.tsx) | ใหม่ | เทสฟอร์มและถาด (7 ข้อ) |

**ไม่แตะ:** Ansible, Terraform, K8s manifest, scan-runner, Cloudflare Worker

---

## 4. Backend: ให้ entrypoint ว่างได้

### 4.1 Schema ของ request
```python
entrypoint_script: str | None = Field(None, max_length=255)
workdir: str | None = Field(None, max_length=255)

@field_validator("entrypoint_script", "workdir", mode="before")
@classmethod
def _blank_to_none(cls, value):
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value

@field_validator("workdir")
@classmethod
def _check_workdir(cls, workdir):
    if workdir is not None and not workdir.startswith("/"):
        raise PydanticCustomError("workdir_not_absolute", "workdir must be an absolute path (start with /)")
    return workdir
```

**ทำไมต้องแปลง `""` เป็น `None`**
ฝั่งรันเช็กแบบ `(entrypoint or "").strip()` จึงรับ `""` ได้อยู่แล้ว แต่ใน DB "ว่าง" ควรมีความหมายเดียว ถ้าปล่อยให้มีทั้ง `NULL` และ `""` โค้ดที่เขียนทีหลังอาจเช็กแค่ `is None` แล้วเผลอส่ง `""` ไปเป็นคำสั่ง ซึ่ง `/bin/sh -c ""` จะจบทันทีและ lab ตาย

**ทำไมใช้ `mode="before"`**
validator แบบ `before` รันก่อน pydantic ตรวจ type และ `max_length` จึง trim ช่องว่างก่อนนับความยาว และค่า `"   "` จะกลายเป็น `None` ก่อนถูกตรวจอะไรต่อ

**ทำไม workdir ต้องขึ้นต้นด้วย `/`**
`docker run -w workspace` ล้มด้วย "the working directory 'workspace' is invalid, it needs to be an absolute path" ตรวจตั้งแต่ตอนอัปโหลดดีกว่าไปเจอตอนนักศึกษาเปิด lab

**ทำไมใช้ `PydanticCustomError` ไม่ใช้ `ValueError`**
คอมเมนต์เดิมในไฟล์อธิบายไว้แล้ว: handler ใน `main.py` ใส่ `exc.errors()` ลง response ตรง ๆ ถ้าเป็น `ValueError` จะติดไปใน `ctx` ซึ่ง serialize เป็น JSON ไม่ได้ แล้วกลายเป็น 500 แทน 400

### 4.2 Schema ของ response
`LabImageResponse.entrypoint_script: str | None` ถ้าไม่แก้จุดนี้ แถวที่เป็น `NULL` จะทำให้ GET รายการ image ล้ม (pydantic ไม่ยอมแปลง `None` เป็น `str`) มีเทส `test_list_returns_null_entrypoint` กันไว้

### 4.3 Model
```python
# NULL = ใช้ ENTRYPOINT / CMD ของ image เอง มีค่า = รันผ่าน /bin/sh -c ทับคำสั่งของ image
entrypoint_script = Column(String(255), nullable=True)
```
เอา `default="/bin/bash /run.sh"` ออกด้วย ไม่งั้นโค้ดที่สร้าง `LabImage(...)` โดยไม่ใส่ field นี้จะได้ค่าเดาเหมือนเดิม

### 4.4 Migration `20261118_01`
```python
def upgrade():
    op.alter_column("lab_images", "entrypoint_script", existing_type=sa.String(255), nullable=True)

def downgrade():
    op.execute(UPDATE lab_images SET entrypoint_script = '/bin/bash /run.sh' WHERE entrypoint_script IS NULL)
    op.alter_column(..., nullable=False)
```
- **upgrade ไม่แปลงข้อมูลเดิม:** image เก่าที่เก็บ `/bin/bash /run.sh` ไว้ถูกอัปโหลดมาโดยรู้ว่าจะรันแบบนั้น จึงให้รันแบบเดิมต่อ
- **downgrade ต้องเติมค่าก่อน:** `SET NOT NULL` จะล้มถ้ามีแถวไหนเป็น `NULL` จึงต้องเติมค่าเดิมให้ก่อน แถวพวกนั้นจะรันไม่เหมือนเดิม (คอมเมนต์ในไฟล์บอกไว้)
- `existing_type` ต้องใส่ เพราะ alembic บาง dialect ต้องรู้ type เดิมตอน `ALTER COLUMN`

> **💡** migration ที่ดีต้องถามสองคำถาม: "ข้อมูลเดิมต้องแปลงไหม" และ "ถอยกลับได้จริงไหม" ข้อสองมักถูกลืม
> จนวันที่ต้อง rollback จริงแล้ว downgrade ล้มกลางทาง

### 4.5 ฝั่งรัน lab เมื่อ entrypoint เป็น `None`
| ที่รัน | โค้ด | ผล |
|---|---|---|
| ห้องแลป (direct pod / warm pod) | `_lab_container`: `if entrypoint: container["command"] = ["/bin/sh","-c",...]` | ไม่มี `command` → K8s รัน ENTRYPOINT / CMD ของ image |
| AWS | `_build_aws_task`: `command = ... if entrypoint else ""` | ไม่ต่อคำสั่งท้าย `docker run <image>` → Docker รัน ENTRYPOINT / CMD ของ image |
| ห้องแลปผ่าน SkyPilot (ทางเก่า `_build_k8s_task`) | `"run": lab_image.entrypoint_script or "/bin/bash /run.sh"` | **ยังเติม `/bin/bash /run.sh`** เพราะ SkyPilot ต้องมี `run` เสมอ ดูข้อ 11 |

ไม่ต้องแก้โค้ดฝั่งรัน แค่เพิ่มเทสยืนยันว่า `None` ทำงานเหมือน `""`

---

## 5. Frontend: ฟอร์มและส่วน Advanced

### 5.1 ค่าเริ่มต้น
```ts
exposedPorts: '',
entrypointScript: '',
workdir: '',
envVars: [],       // เดิมมีแถว IDE_PASSWORD ว่างไว้ให้
```
หลักคือ **ระบบไม่เดาค่าแทนอาจารย์** ค่าเดาที่ผิดแย่กว่าค่าว่าง เพราะค่าว่างยังตกไปใช้ค่าของ image ซึ่งคนสร้าง image ตั้งไว้เอง

### 5.2 ส่วน Advanced พับได้
```tsx
<button aria-expanded={advancedOpen} aria-controls="img-advanced" onClick={toggle}>
  Advanced settings {advancedFilled > 0 && <span>{advancedFilled} set</span>}
</button>
<div id="img-advanced" className={cn('gap-4 md:col-span-2 md:grid-cols-2', advancedOpen ? 'grid' : 'hidden')}>
  ...Entrypoint, Working directory, Exposed ports, Environment variables
</div>
```
- **ซ่อนด้วย class ไม่ใช่ไม่ render:** ถ้าเขียน `{advancedOpen && <div>…</div>}` ช่องจะถูกถอดออกจาก DOM ตอนพับ react-hook-form จะเลิกติดตาม (หรือลบค่าทิ้ง ขึ้นกับ option `shouldUnregister`) ค่าที่อาจารย์กรอกไว้แล้วพับจึงอาจหาย การใช้ class `hidden` ทำให้ช่องยังอยู่ แค่มองไม่เห็น
- **ใช้ `advancedOpen ? 'grid' : 'hidden'` ไม่ใช้ `'grid' + (open ? '' : 'hidden')`:** ทั้ง `grid` และ `hidden` ตั้งค่า `display` ถ้าใส่สอง class พร้อมกัน ตัวไหนชนะขึ้นกับลำดับใน CSS ที่ Tailwind สร้าง ไม่ใช่ลำดับที่เราเขียน
- **ป้าย "2 set":** ช่องที่พับอยู่มองไม่เห็น ถ้าไม่มีป้าย อาจารย์อาจลืมว่าเคยกรอกอะไรทิ้งไว้ ฟังก์ชัน `countAdvancedFilled` แยก export ไว้ให้เทสได้
- **`aria-expanded` / `aria-controls`:** screen reader จะบอกได้ว่าปุ่มนี้เปิด/ปิดส่วนไหน และตอนนี้เปิดอยู่หรือไม่

### 5.3 Error ในส่วนที่พับอยู่
```ts
const onValid = handleSubmit(submit, (formErrors) => {
  if (!file) setFileError('Attach the image .tar file')
  if (ADVANCED_FIELDS.some((field) => formErrors[field])) setAdvancedOpen(true)
})
```
ถ้าอาจารย์กรอก workdir ผิดแล้วพับ Advanced ไว้ กด Upload แล้วจะเหมือนไม่มีอะไรเกิดขึ้น เพราะข้อความ error ถูกซ่อนอยู่ จึงเปิดส่วนนั้นให้เองเมื่อมี error อยู่ข้างใน

### 5.4 Hint ใต้แต่ละช่อง
| ช่อง | placeholder | hint | ทำไม |
|---|---|---|---|
| Entrypoint | Empty = use the image's ENTRYPOINT / CMD | Runs with /bin/sh -c. It must keep running in the foreground… | คำสั่งที่จบเอง (เช่น `npm install` แล้วจบ) ทำให้ container ปิด lab ตาย |
| Working directory | Empty = use the image's WORKDIR | Full path, e.g. /workspace | ตรงกับ validator ฝั่ง backend |
| Exposed ports | Empty = use the image's EXPOSE | …The app must listen on 0.0.0.0, not 127.0.0.1… | app ที่ฟัง 127.0.0.1 รับได้แค่ภายใน container นักศึกษาเข้าไม่ได้ เป็นปัญหาที่เจอบ่อยที่สุด |
| Environment variables | – | …visible to students; never put real passwords here. | env ส่งเข้า container นักศึกษาพิมพ์ `env` ก็เห็น และ scanner FAIL ถ้าเจอ secret ระดับ HIGH |

UI ทั้งเว็บเป็นภาษาอังกฤษ hint จึงเป็นภาษาอังกฤษตาม แต่เนื้อหาตรงกับที่ Pete เสนอใน issue

### 5.5 ค่าที่ส่งไป API
```ts
entrypointScript: values.entrypointScript.trim() || null,
workdir: values.workdir.trim() || null,
exposedPorts: ports,            // [] ถ้าว่าง
envVars: Object.keys(envVars).length ? envVars : null,
```
ส่ง `null` ตรง ๆ แทน `""` แม้ backend จะแปลงให้อยู่แล้ว ฝั่งไหนก็ไม่ควรพึ่งอีกฝั่งในการทำความสะอาดข้อมูล

---

## 6. Frontend: อัปโหลดเบื้องหลัง

### 6.1 ทำไม component เก็บสถานะการอัปโหลดไม่ได้
React Router เปลี่ยนหน้าด้วยการ **ถอด component ของหน้าเดิมออก** (unmount) แล้วใส่ของหน้าใหม่ state ใน `useState` ของหน้าเดิมจะหายไปด้วย โค้ดที่ยังรอ `await` อยู่ก็ยังรันต่อได้ แต่ `setState` ใส่ component ที่ไม่มีแล้วไม่มีผลอะไร และโค้ดเดิมยังสั่ง `abort()` ตอน unmount ด้วย

ทางแก้คือย้ายสถานะไปไว้ที่ที่**อายุยาวกว่าหน้า** มี 2 ทาง:

| ทาง | ข้อดี | ข้อเสีย |
|---|---|---|
| React Context + Provider ห่อ router | เป็นแนวทางของ React เอง | ต้องเพิ่ม Provider, โค้ดนอก React (เช่น callback ของ axios) เรียกยาก |
| **zustand store ระดับโมดูล** (เลือกทางนี้) | โปรเจกต์ใช้อยู่แล้ว (`useToast`), เรียกได้ทั้งใน component และนอก React (`useUploadStore.getState()` / `setState`) ไม่ต้องมี Provider | สถานะเป็น global ต้องระวังตอนเทส (มี `resetUploads()`) |

โมดูล JavaScript ถูกโหลดครั้งเดียวต่อแท็บ ตัวแปรระดับโมดูลจึงอยู่จนกว่าจะปิดหรือ reload แท็บ ไม่ว่าจะเปลี่ยนหน้ากี่ครั้ง

### 6.2 โครงของ `labImageUploads.ts`
```
useUploadStore  (zustand)      ← UI subscribe: ถาด, แถวในรายการ
  uploads: UploadItem[]          { id, courseId, label, fileName, percent, status, error, retryable }

jobs: Map<imageId, Job>        ← ไม่อยู่ใน store
  { file: File, payload, controller: AbortController | null }

startUpload(upload, file, payload)   เริ่ม PUT (เรียกหลัง createUpload สำเร็จ)
retryUpload(id)                      ขอ URL ใหม่ แล้ว PUT ไฟล์เดิม
cancelUpload(id)                     abort
dismissUpload(id)                    เอาออกจากถาด (ห้ามถ้ายังอัปอยู่)
```

**ทำไมแยก `jobs` ออกจาก store**
- `File` กับ `AbortController` ไม่ใช่ข้อมูลธรรมดา (เทียบค่าหรือ copy ไม่ได้) store ควรเก็บแค่สิ่งที่ UI ใช้แสดง
- ถ้า `File` (ขนาดหลาย GB) อยู่ใน store ทุกครั้งที่ % เปลี่ยน zustand จะสร้าง object ใหม่ที่อ้างถึงมัน ถึงจะไม่ได้ copy ไฟล์จริง แต่ก็ทำให้ debug tool พยายามแสดงมัน
- พออัปเสร็จ `jobs.delete(id)` ปล่อยไฟล์ออกจากหน่วยความจำได้ทันที

### 6.3 ลำดับการอัปโหลด
```
LabImageForm ── submit ──► LabImageTab.handleUpload
                             │ 1. labImageService.createUpload(payload)   ← รอในฟอร์ม ("Preparing upload…")
                             │    ล้ม (409 ชื่อซ้ำ, 403) → toast, ฟอร์มยังเปิดให้แก้
                             │ 2. startUpload(upload, file, payload)      ← ไม่ await
                             │ 3. ปิดฟอร์ม, กางแถวของ image นี้, โหลดรายการใหม่
                             ▼
                      runPut (เบื้องหลัง)
                             │ axios PUT ไป R2 พร้อม AbortSignal
                             │ onUploadProgress → patch({ percent }) เฉพาะตอนเลขเปลี่ยน
                             ├─ สำเร็จ → status 'done', toast success, ลบออกจากถาดใน 8 วินาที
                             ├─ abort  → status 'canceled' (ไม่มี toast)
                             └─ ล้ม    → status 'failed' + ข้อความ + retryable, toast error
```

**ทำไมขั้นที่ 1 ยังรอในฟอร์ม** error ของขั้นนี้ (ชื่อซ้ำ, ไม่มีสิทธิ์, ไฟล์ใหญ่เกิน) ต้องแก้ที่ฟอร์ม ถ้าปิดฟอร์มไปก่อน อาจารย์ต้องกรอกใหม่หมด ขั้นนี้ใช้เวลาไม่กี่วินาทีอยู่แล้ว

**ทำไมอัปเดต % เฉพาะตอนเลขเปลี่ยน** axios ยิง event `onUploadProgress` ถี่มาก (หลายร้อยครั้งต่อไฟล์) ถ้าทุกครั้ง `setState` ทุก component ที่ subscribe จะ render ใหม่โดยไม่จำเป็น ปัดเป็นจำนวนเต็มแล้วเทียบกับค่าก่อน ทำให้ render สูงสุดแค่ ~100 ครั้งต่อไฟล์

### 6.4 ข้อความเมื่อล้ม
| HTTP จาก R2 | ความหมาย | retry ได้ไหม |
|---|---|---|
| 412 | URL ถูกเซ็นด้วย `If-None-Match: *` และมีไฟล์ของ image นี้อยู่แล้ว | ไม่ (ต้องใช้ tag ใหม่) |
| 403 | presigned URL หมดอายุ (`R2_PRESIGN_EXPIRES_SECONDS`) | ได้ (retry จะขอ URL ใหม่) |
| อื่น ๆ / ไม่มี response | เน็ตหลุด | ได้ |

### 6.5 Retry
```ts
upload = await labImageService.createUpload(job.payload)   // ขอ URL ใหม่ด้วย payload เดิม
await runPut(id, upload)                                    // PUT ไฟล์เดิมที่ยังอยู่ใน jobs
```
ทำได้เพราะ backend มี `_find_reusable_draft`: ขอ presign ซ้ำด้วย `repository:tag` เดิมจากคนเดิมที่ยังไม่มีไฟล์ จะได้**แถว draft เดิม** (imageId เดิม) กลับมา ไม่ใช่ 409 ส่วน `CreateLabModal` ผูก imageId นี้กับ lab ไว้แล้ว retry จึงไม่ทำให้ lab ชี้ผิดแถว

**กรณีที่ retry ได้ 409:** ไฟล์ขึ้น R2 ครบแล้วจริง แต่เน็ตหลุดตอน browser รอคำตอบ browser เลยเห็นเป็น error พอ webhook เติม `archive_uploaded_at` แถวนั้นก็ไม่ใช่ draft ว่างอีกต่อไป ขอ presign ซ้ำจึงได้ 409 ทุกครั้ง ในกรณีนี้ถาดจะเลิกแสดงปุ่ม retry และบอกให้ไปดูสถานะในหน้า Lab images แทน

### 6.6 อัปไฟล์ของ image เดิมซ้ำระหว่างที่รอบก่อนยังไม่จบ
```ts
const previous = jobs.get(id)
jobs.set(id, { file, payload, controller: null })   // ตั้งรอบใหม่ก่อน
previous?.controller?.abort()                       // แล้วค่อยยกเลิกรอบเก่า
```
และใน `runPut` ทุกจุดที่จะเขียนผล เช็กก่อนว่า `jobs.get(id)?.controller === controller` ของตัวเอง ถ้าไม่ใช่แปลว่ามีรอบใหม่มาแทนแล้ว ให้เงียบไป ไม่งั้นรอบเก่าที่ถูก abort จะเขียนทับสถานะของรอบใหม่เป็น 'canceled'

> **💡** นี่คือ race condition แบบเดียวกับ "etag ไม่ตรง" ใน scan reconciler: งานเก่าที่จบทีหลังต้องไม่ไปเขียนทับผลของงานใหม่
> วิธีแก้มาตรฐานคือให้งานแต่ละรอบถือ "ตั๋ว" ของตัวเอง (ที่นี่คือ `controller`) และเขียนผลได้เฉพาะตอนตั๋วยังเป็นตัวปัจจุบัน

### 6.7 ถาด `UploadTray` และ `beforeunload`
- mount ใน `App.tsx` **นอก `RouterProvider`** จึงไม่ถูกถอดเมื่อเปลี่ยนหน้า
- อยู่มุมขวาล่าง**ใน**คอลัมน์เดียวกับ toast: `ToastContainer` รับ `children` แล้ววางถาดไว้ล่างสุด toast ซ้อนขึ้นไปข้างบน (เดิมแยกไว้มุมซ้ายล่างเพื่อไม่ให้ทับกัน ซึ่งไกลจากจุดที่ผู้ใช้มองหา toast) ถาดไม่อยู่ใน `aria-live` ของ toast เพราะ `aria-atomic` จะทำให้ screen reader อ่านทั้งก้อนใหม่ทุกครั้งที่ % เปลี่ยน
- ในถาดไม่มีลิงก์ไปหน้า Lab images เพราะอยู่นอก router ใช้ `<Link>` ไม่ได้ และถ้าใช้ `<a href>` ธรรมดาจะ reload ทั้งหน้า ซึ่งทำให้การอัปโหลดหาย
- `useWarnBeforeUnload(active)`:
  ```ts
  const warn = (event) => { event.preventDefault(); event.returnValue = '' }
  window.addEventListener('beforeunload', warn)
  ```
  - ลงทะเบียนเฉพาะตอนมีการอัปโหลดค้าง ถ้าลงทะเบียนตลอด browser จะถามทุกครั้งที่ปิดแท็บ
  - browser สมัยใหม่**ไม่แสดงข้อความของเรา** จะแสดงข้อความมาตรฐานของ browser เอง (กันเว็บหลอกผู้ใช้) จึงตั้ง `returnValue = ''`
  - `preventDefault()` คือวิธีตามมาตรฐานใหม่ ส่วน `returnValue` มีไว้รองรับ browser รุ่นเก่า

---

## 7. Frontend: หน้า Lab images และ Lab Builder

### 7.1 `LabImageTab`
| เปลี่ยน | เหตุผล |
|---|---|
| ลบ `abort.current` และ effect ที่ abort ตอน unmount | ตัวการที่ทำให้เปลี่ยนหน้าแล้วอัปโหลดหยุด |
| `UploadPhase` → `submitting: boolean` | ฟอร์มรอแค่ขั้นขอ URL แล้ว ไม่ต้องรู้ % อีก |
| แถวแสดง "Uploading 45% ·" | เห็นความคืบหน้าในรายการด้วย ไม่ใช่แค่ในถาด |
| ซ่อน "No file received yet…" ระหว่างอัป / เพิ่งอัปเสร็จ | ข้อความนี้มีไว้สำหรับการอัปที่ค้างกลางทาง ระหว่างที่อัปอยู่ถ้ายังโชว์จะทำให้เข้าใจผิด |
| `finishedKey` + effect โหลดรายการใหม่ | การอัปที่จบตอนอาจารย์อยู่หน้าอื่น พอกลับมาที่หน้านี้รายการจะอัปเดตเอง |
| `hasInProgress` นับการอัปที่ uploading / done ด้วย | **webhook จาก R2 มาช้ากว่า PUT ไม่กี่วินาที** ถ้าดึงรายการทันทีที่ PUT จบ แถวยังไม่มี `archiveUploadedAt` และ `isInProgress` เดิมจะคืน false การถามซ้ำทุก 10 วินาทีจึงหยุด แถวจะค้างจนกว่าจะกด refresh |
| ช่องที่ว่างแสดง *from image* | แยกให้เห็นว่า "ว่างเพราะใช้ค่าของ image" ไม่ใช่ "ไม่มีค่า" |

### 7.2 `CreateLabModal` (Virtual Lab Builder)
```ts
const upload = await labImageService.createUpload(payload)
await labService.update(lab.id, { imageId: upload.imageId })   // ผูกก่อน
void startUpload(upload, form.image, payload)                  // แล้วอัปเบื้องหลัง
```
- **เลิกส่ง ports / entrypoint / workdir** (เดิมส่ง 8080/5173/8443 และ `/bin/bash /run.sh`)
- **ผูก image กับ lab ก่อนอัปไฟล์:** เดิมผูกหลังอัปเสร็จ แต่ตอนนี้ modal ปิดไปก่อนที่ไฟล์จะอัปเสร็จ จะไม่มีใครผูกให้ ผูกก่อนได้เพราะ `lab_service` ตรวจแค่ว่า image อยู่ในวิชาเดียวกัน และไม่ให้ publish lab จนกว่า image จะ approved

---

## 8. เทส

### 8.1 Backend (`web-portal/backend/tests`)
| เทส | ตรวจอะไร |
|---|---|
| `test_defaults_when_only_required_fields` (แก้) | ไม่ส่ง entrypoint → `None` (เดิมคาด `/bin/bash /run.sh`) |
| `test_blank_entrypoint_and_workdir_are_stored_as_null` ×3 | `""`, `"   "`, `null` → `NULL` ทั้งคู่ |
| `test_entrypoint_and_workdir_are_trimmed` | ช่องว่างหัวท้ายถูกตัด |
| `test_list_returns_null_entrypoint` | GET รายการไม่ล้มเมื่อ entrypoint เป็น `NULL` |
| `test_invalid_body_is_400` (+3 กรณี) | workdir `workspace`, `./app` และ entrypoint ยาว 256 ตัว → 400 |
| `test_null_entrypoint_keeps_image_command` | pod ห้องแลปไม่มี `command` |
| `test_null_entrypoint_uses_image_entrypoint` | AWS ไม่ต่อคำสั่งท้าย image |

รัน (ใน WSL ต้องมี Postgres `virtual_lab_db` ใน Docker Desktop):
```bash
wsl -d Ubuntu-24.04 -- bash -lc 'cd /mnt/c/Users/Panup/VirtualLabtest/web-portal/backend && .venv/bin/python -m pytest tests -q'
```
**ดูตัวเลข skipped ทุกครั้ง** ถ้า Postgres ไม่ขึ้น เทสที่ใช้ DB จะถูก skip ไม่ใช่ fail

### 8.2 Frontend (`web-portal/frontend/src/__tests__`)
| ไฟล์ | เทส |
|---|---|
| `labImageUploads.test.ts` | % เดินและจบเป็น done + toast / done หายจากถาดเอง / cancel ไม่มี toast error / 412 ไม่มีปุ่ม retry / retry ขอ URL ใหม่และส่งไฟล์เดิม / retry ที่ได้ 409 (ไฟล์ขึ้น R2 ไปแล้วจริง) เลิกให้กดซ้ำ / อัปซ้ำแทนที่รอบเดิมไม่เพิ่มแถว / ยังอัปอยู่ปิดจากถาดไม่ได้ |
| `LabImageForm.test.tsx` | Advanced พับไว้ตอนเริ่ม / ไม่แตะ Advanced → ส่ง `[]` และ `null` / ค่าใน Advanced ถูก trim / error ใน Advanced ที่พับอยู่ทำให้เปิดเอง / นับช่องที่กรอก / ถาดว่างไม่ render / `beforeunload` เตือนเฉพาะตอนอัปอยู่ |

รัน (**ต้องใช้ PowerShell และ path ที่ขึ้นต้นด้วย `C:\` ตัวใหญ่** ดูข้อ 12.1):
```powershell
Set-Location 'C:\Users\Panup\VirtualLabtest\web-portal\frontend'
npx vitest run
npx tsc -b
```

### 8.3 ผลที่รันได้ (2026-11-18/19)
| ชุด | ผล |
|---|---|
| Frontend `vitest run` | **69 passed** (15 ไฟล์ ของใหม่ 15 ข้อ) |
| Frontend `tsc -b` / `oxlint src` | ผ่าน / ไม่มี error (warning เดิมใน `runbook.ts` ไม่เกี่ยว) |
| Backend `pytest tests` | **713 passed, 3 failed, 3 skipped** |
| Migration up → down → up บน DB ชั่วคราว | ผ่าน `nullable` เป็น YES → NO → YES |

3 ตัวที่ล้ม **ไม่เกี่ยวกับ Phase 1**:
- `test_vector_agent_config_passes_strict_binary_validation` และ `test_vector_aggregator_config_passes_strict_binary_validation` (SIEM) ต้องเรียก `docker` ภายใน WSL ซึ่งไม่ได้เปิด WSL integration ของ Docker Desktop ไว้ ล้มแบบเดียวกันก่อนเริ่ม Phase 1
- `test_activity.py::test_instructor_feed_for_taught_courses` ล้มเพราะเวลา ดูข้อ 12.4 รันเดี่ยวผ่าน 5/5

### 8.4 ตรวจ migration โดยไม่แตะ DB จริง
สร้าง database ชั่วคราว `vlab_migration_check` ใน Postgres เดียวกัน ชี้ `DATABASE_URL` ไปที่มัน แล้วรัน
`alembic upgrade head` → `alembic downgrade 20261111_01` → `alembic upgrade head` ตรวจ `information_schema.columns.is_nullable` ทุกขั้น เสร็จแล้ว `DROP DATABASE`
เทสของ backend ใช้ `Base.metadata.create_all` ไม่ได้รัน migration จึงต้องตรวจ migration แยกแบบนี้

---

## 9. ทดลองด้วยมือ (ไม่ต้องเปิดเครื่องแลป)

Phase 1 ไม่แตะ K3s หรือ AWS จึงทดสอบบนเครื่องตัวเองได้ทั้งหมด ต้องมี backend + Postgres + frontend dev server และ R2 ที่ตั้งค่าใน `.env` แล้ว

1. `alembic upgrade head` แล้วเปิด backend และ `npm run dev`
2. เข้าหน้าอาจารย์ → วิชา → แท็บ Lab images → Upload image
3. **ฟอร์ม:** Advanced ต้องพับอยู่ / กรอก workdir `abc` แล้วพับ → กด Upload ต้องเปิดเองพร้อม error / กรอก entrypoint แล้วพับ → ต้องเห็นป้าย "1 set"
4. **อัปเบื้องหลัง:** เปิด DevTools → Network → Throttling เป็น "Slow 4G" ให้อัปช้าพอจะทดสอบ แล้ว
   - ฟอร์มปิดทันทีหลัง "Preparing upload…"
   - ถาดมุมขวาล่างแสดง % และแถวในรายการแสดง "Uploading xx%"
   - เปลี่ยนไปหน้าอื่นในเว็บ → ถาดยังอยู่และ % เดินต่อ
   - กด reload → browser ต้องถามยืนยัน (กด Cancel เพื่ออยู่ต่อ)
   - กด X ในถาด → Canceled
5. **ล้มแล้ว retry:** ตั้ง Throttling เป็น "Offline" กลางทาง → failed + ปุ่ม retry → กลับ "No throttling" แล้วกด retry
6. **Lab Builder:** สร้าง lab พร้อมไฟล์ .tar → modal ปิดเร็ว, lab ผูก image ทันที, ถาดแสดงการอัป

⚠️ ถ้า backend รันบนเครื่องตัวเองที่ Cloudflare Worker เรียกไม่ถึง webhook จะไม่มา แถวจะค้างที่ "not started" หลังอัปเสร็จ เป็นเรื่องปกติของการทดสอบ local ไม่ใช่บั๊กของ Phase 1

---

## 10. Deploy

1. merge branch
2. backend: `alembic upgrade head` แล้ว restart
3. frontend: build ใหม่
4. ไม่ต้องรัน Ansible ไม่ต้องแตะ Terraform

ถอยกลับ: deploy โค้ดเดิม แล้ว `alembic downgrade 20261111_01` (แถวที่ entrypoint ว่างจะถูกเติม `/bin/bash /run.sh`)

---

## 11. ข้อจำกัดที่ยังเหลือ

| # | เรื่อง | ผลกระทบ | แก้ใน |
|---|---|---|---|
| 1 | **ports ว่างยังไม่ถูกเติมจาก EXPOSE** | image ที่อาจารย์ไม่กรอก ports (รวมทุก image ที่สร้างจาก Lab Builder) **lab เปิดได้แต่ไม่มีลิงก์ให้นักศึกษา** placeholder "Empty = use the image's EXPOSE" จะเป็นจริงหลัง Phase 2 | Phase 2 — **ควร release Phase 1 พร้อม Phase 2** หรือบอกอาจารย์ให้กรอก ports ไปก่อน (**แก้แล้วใน Phase 2** ดูข้อ P2-7) |
| 2 | `_build_k8s_task` (ทางเก่าผ่าน SkyPilot บน K3s) ยังเติม `/bin/bash /run.sh` เมื่อ entrypoint ว่าง | ถ้ายังมีการใช้ทางนี้ image ที่ไม่มี `/run.sh` จะเปิดไม่ขึ้น ห้องแลปตอนนี้ใช้ direct pod / warm pod เป็นหลัก | การตัดสินใจ A-5 ข้อ 9 |
| 3 | reload / ปิดแท็บ การอัปโหลดหาย | มีคำเตือนแล้ว แต่กันไม่ได้ 100% (เช่นเครื่องดับ) | ถ้าจำเป็นค่อยทำ R2 multipart upload |
| 4 | ไม่มีหน้าแก้ไข config ของ image หลังอัปโหลด | กรอกผิดต้องอัปใหม่ด้วย tag ใหม่ | ยังไม่อยู่ในแผน |
| 5 | อัปพร้อมกันหลายไฟล์ไม่มีการจำกัด | อัป 3 ไฟล์พร้อมกันจะแบ่งแบนด์วิดท์กัน ไม่พัง แค่ช้า | ไม่จำเป็นต้องแก้ |

---

## 12. บทเรียนระหว่างทำ

### 12.1 vitest บน Windows ล้มทุกไฟล์ถ้า path ขึ้นต้นด้วย `c:\` ตัวเล็ก
อาการ: เทสทุกไฟล์ (แม้แต่ไฟล์ที่ไม่ได้แก้) ล้มด้วย `TypeError: Cannot read properties of undefined (reading 'config')` ที่บรรทัด `describe(`
สาเหตุ: terminal ของ VS Code ส่ง cwd เป็น `c:\Users\...` (ตัวเล็ก) ส่วน Node resolve module บางตัวเป็น `C:\...` (ตัวใหญ่) vitest จึงถูกโหลดสองครั้งเป็นคนละ instance และตัวที่ไฟล์เทส import มาไม่มี config ของตัวที่กำลังรัน
แก้: `Set-Location 'C:\Users\...'` (ตัวใหญ่) ก่อน `npx vitest run`
> **💡** error ที่เกิดกับ "ทุกเทส รวมของที่ไม่ได้แตะ" เกือบทุกครั้งคือปัญหาสภาพแวดล้อม ไม่ใช่โค้ด
> อย่าเริ่มจากการแก้โค้ด ให้รันเทสไฟล์ที่ง่ายที่สุดบน branch หลักก่อน ถ้าก็ยังล้มแปลว่าปัญหาไม่ได้อยู่ที่ diff ของเรา

### 12.2 `node_modules` ของ frontend ไม่ครบ
มีแค่ ~100 package และไม่มี `vitest` / `tsc` แก้ด้วย `npm ci` (ติดตั้งตาม `package-lock.json` เป๊ะ ๆ ไม่แก้ lockfile) ต่างจาก `npm install` ที่อาจอัปเดต lockfile

### 12.3 เทส backend ต้องมี Docker Desktop
เปิดไม่ทัน = 510 เทสถูก skip และรายงานว่า "passed" ได้ทั้งที่เทสสำคัญไม่ได้รันเลย

### 12.4 เทสที่ล้มเพราะรันข้ามเที่ยงคืน (บั๊กเดิม ไม่ได้แก้ใน Phase 1)
`test_instructor_feed_for_taught_courses` สร้าง session ที่ `NOW - 5 นาที` โดย `NOW = datetime.now()` ถูกคำนวณ**ครั้งเดียวตอน import ไฟล์เทส** ส่วน `activity_service` นับ `launch_count` เฉพาะ session ตั้งแต่ **เที่ยงคืนเวลาไทย** ของเวลาจริงตอนที่เรียก API
รอบนี้ชุดเทสเริ่มก่อนเที่ยงคืนไม่กี่นาทีแล้วรันข้ามเที่ยงคืน session ในเทสจึงตกไปอยู่ "เมื่อวาน" และไม่ถูกนับ
แก้ได้โดยให้เทสสร้าง session ที่เวลา "เที่ยงคืนวันนี้ + 1 นาที" แทน หรือ freeze เวลาในเทส
> **💡** เทสที่ใช้ `datetime.now()` จะเปราะเสมอเมื่อโค้ดมีขอบเขตของวัน / เดือน ถ้าเทสล้มแบบสุ่ม ๆ ให้ดูเวลาที่รันก่อน

---

## 13. คำศัพท์และแนวคิด

| คำ | ความหมาย |
|---|---|
| presigned URL | URL ที่ backend เซ็นด้วย key ของ R2 ไว้ล่วงหน้า ให้ browser ใช้ PUT ไฟล์ตรงเข้า bucket ได้ภายในเวลาที่กำหนด โดย browser ไม่ต้องรู้ key |
| unmount | React ถอด component ออกจากหน้า state ใน `useState` หายตาม |
| client-side routing | เปลี่ยนหน้าโดยไม่โหลดหน้าใหม่จาก server (JavaScript และหน่วยความจำของแท็บยังอยู่) ต่างจากการกด reload |
| zustand | library จัดการ state ขนาดเล็ก สร้าง store ด้วย `create()` อ่านใน component ด้วย hook และอ่าน/เขียนนอก React ด้วย `getState()` / `setState()` |
| `AbortController` | ตัวสั่งยกเลิก request ส่ง `signal` ให้ axios แล้วเรียก `abort()` axios จะ reject ด้วย `CanceledError` |
| `beforeunload` | event ที่ browser ยิงก่อนปิด / reload แท็บ ใช้ถามยืนยันได้แต่กำหนดข้อความเองไม่ได้ |
| `field_validator(mode="before")` | validator ของ pydantic ที่รันก่อนตรวจ type ใช้แปลงค่าดิบ เช่น trim, `""` → `None` |
| `alembic alter_column` | เปลี่ยนคุณสมบัติของคอลัมน์ที่มีอยู่ (type, nullable, default) ใน migration |
| draft row | แถว `lab_images` ที่สร้างตอนขอ presigned URL ก่อนไฟล์จะขึ้น R2 webhook เติม etag / ขนาดเมื่อไฟล์มาถึง |

---

## 14. คำถามทบทวน

1. ถ้าเอา validator `_blank_to_none` ออก แล้วอาจารย์ส่ง entrypoint เป็น `"  "` lab บนห้องแลปจะเป็นยังไง และบน AWS จะเป็นยังไง
2. ทำไม migration ไม่เปลี่ยน `/bin/bash /run.sh` ของแถวเดิมเป็น `NULL` ไปด้วยเลย
3. ถ้าส่วน Advanced ใช้ `{advancedOpen && <div>…</div>}` แทน class `hidden` จะเกิดปัญหาอะไร และเทสข้อไหนจะจับได้
4. ทำไม `File` ไม่อยู่ใน zustand store
5. ถ้าลบเงื่อนไข `jobs.get(id)?.controller !== controller` ใน `runPut` เทสข้อไหนจะล้ม และผู้ใช้จะเห็นอะไร
6. ทำไม `UploadTray` ต้องอยู่นอก `RouterProvider` และทำไมในถาดถึงไม่มีลิงก์ไปหน้า Lab images
7. ถ้า `hasInProgress` ไม่นับการอัปที่ `done` แถวในรายการจะค้างที่สถานะไหน เพราะอะไร
8. หลัง Phase 1 อาจารย์อัป image ที่มี `EXPOSE 8080` โดยไม่กรอก ports นักศึกษาจะเปิด lab ได้ไหม ได้ลิงก์ไหม (ดูข้อ 11)

---
---

# Phase 2: รันเหมือนกันทุกที่ และแจ้งเมื่อพร้อมจริง

> ส่วนหนึ่งของเอกสารนี้ (ปัญหา A-2 ข้อ 3–5) · branch `feature/lab-image-upload-p2` (รวมเข้า `feature/course-system` แล้ว)
> หัวข้อของ Phase นี้ขึ้นต้นด้วย **P2-** จะได้ไม่ชนกับเลขข้อของ Phase 1 ข้างบน

## สารบัญ Phase 2

| ข้อ | เรื่อง |
|---|---|
| P2-1 | [ปัญหาก่อนแก้](#p2-1-ปัญหาก่อนแก้) |
| P2-2 | [ผลหลังแก้](#p2-2-ผลหลังแก้) |
| P2-3 | [ไฟล์ที่แก้ทั้งหมด](#p2-3-ไฟล์ที่แก้ทั้งหมด) |
| P2-4 | [AWS: `--entrypoint /bin/sh`](#p2-4-aws---entrypoint-binsh) |
| P2-5 | [AWS: เปิด container ใน setup แล้วรอ port](#p2-5-aws-เปิด-container-ใน-setup-แล้วรอ-port) |
| P2-6 | [ห้องแลป: readinessProbe](#p2-6-ห้องแลป-readinessprobe) |
| P2-7 | [เติม port จาก EXPOSE ตอนสแกนผ่าน](#p2-7-เติม-port-จาก-expose-ตอนสแกนผ่าน) |
| P2-8 | [เทส](#p2-8-เทส) |
| P2-9 | [สิ่งที่ต้องลองบนเครื่องจริง](#p2-9-สิ่งที่ต้องลองบนเครื่องจริง) |
| P2-10 | [Deploy](#p2-10-deploy) |
| P2-11 | [ข้อจำกัดที่ยังเหลือ](#p2-11-ข้อจำกัดที่ยังเหลือ) |
| P2-12 | [บทเรียนระหว่างทำ](#p2-12-บทเรียนระหว่างทำ) |
| P2-13 | [คำศัพท์และแนวคิด](#p2-13-คำศัพท์และแนวคิด) |
| P2-14 | [คำถามทบทวน](#p2-14-คำถามทบทวน) |

---

## P2-1. ปัญหาก่อนแก้

| # | อาการ | ต้นเหตุในโค้ดเดิม |
|---|---|---|
| 1 | image ที่ตั้ง `ENTRYPOINT` ไว้ (เช่น code-server) + อาจารย์กรอก Entrypoint: ห้องแลปเปิดได้ แต่ AWS พัง | AWS ต่อ `/bin/bash -c "<entrypoint>"` **ท้ายชื่อ image** ซึ่ง Docker ถือเป็น `CMD` ใหม่ แล้วส่งเป็น argument ให้ `ENTRYPOINT` เดิม ส่วนห้องแลปใช้ `command:` ของ pod ซึ่ง**ทับ** `ENTRYPOINT` |
| 2 | ห้องแลปใช้ `/bin/sh` แต่ AWS ใช้ `/bin/bash` | image เล็ก ๆ (busybox, alpine) ไม่มี bash เปิดในห้องแลปได้ แต่บน AWS พัง |
| 3 | นักศึกษาได้ลิงก์ตั้งแต่ app ยังไม่พร้อม | ห้องแลป: pod ไม่มี readinessProbe จึง Ready ทันทีที่ container เริ่ม / AWS: `docker run` อยู่ใน `run` และ backend ถือว่าสำเร็จทันทีที่ job เป็น RUNNING (ก่อน app ขึ้น) |
| 4 | app ตายทันทีหลังเริ่ม (คำสั่งจบเอง, ไฟล์หาย) บน AWS ไม่มีใครรู้ | job จบไปเงียบ ๆ session ยังเป็น RUNNING จนหมดอายุ |
| 5 | อาจารย์ไม่กรอก port = ไม่มีลิงก์ (ช่องโหว่ที่ Phase 1 ทิ้งไว้) | ไม่มีใครเอา `EXPOSE` ของ image มาใช้ |

---

## P2-2. ผลหลังแก้

```
อาจารย์อัป image (ไม่กรอก port) ──► สแกนผ่าน ──► exposed_ports = EXPOSE ของ image ──► APPROVED
                                              └─ ไม่มี EXPOSE เลย: approve แต่ขึ้น warning "No ports …"

นักศึกษากด Start
  ห้องแลป: pod ขึ้น ─► readinessProbe ต่อ TCP port แรกได้ ─► Ready ─► ส่งลิงก์
  AWS:     setup: pull ─► docker run -d ─► รอทุก port ตอบ ─► setup จบ ─► job RUNNING ─► ส่งลิงก์
           app ไม่ขึ้นใน 180 วินาที / container ตาย ─► setup ล้ม ─► session FAILED + ลบเครื่อง + เก็บ log ไว้
```

---

## P2-3. ไฟล์ที่แก้ทั้งหมด

| ไฟล์ | แก้อะไร |
|---|---|
| [session_service.py](../web-portal/backend/app/services/session_service.py) | `_build_aws_task`: `--entrypoint /bin/sh`, `docker run -d` ย้ายไป `setup`, `run` เหลือ `docker logs -f` + `docker wait` / ฟังก์ชันใหม่ `_aws_wait_ready_script` / ค่าคงที่ `AWS_LAB_CONTAINER` |
| [settings.py](../web-portal/backend/app/configs/settings.py) | `AWS_LAB_READY_TIMEOUT = 180` |
| [warm_pod_service.py](../web-portal/backend/app/services/warm_pod_service.py) | `_lab_container` ใส่ `readinessProbe` (tcpSocket port แรก) |
| [scan_reconciler.py](../web-portal/backend/app/services/scan_reconciler.py) | `_collect` เรียก `_fill_ports_from_image` ตอน PASS / ฟังก์ชันใหม่ `ports_from_exposed`, `NO_PORTS_WARNING` |
| [labImage.ts](../web-portal/frontend/src/services/labImage.ts) / [LabImageTab.tsx](../web-portal/frontend/src/components/instructor/LabImageTab.tsx) | `scanSummary.portsFromImage` → แสดง *from image* ข้าง port |
| [test_task_builder.py](../web-portal/backend/tests/session/test_task_builder.py) | เทส AWS ชุดใหม่ + รันสคริปต์รอ port จริงด้วย bash |
| [test_direct_pod.py](../web-portal/backend/tests/session/test_direct_pod.py) | เทส readinessProbe |
| [test_scan_collect.py](../web-portal/backend/tests/lab_image/test_scan_collect.py) | ใหม่: เทสการเก็บผลสแกนและเติม port (เดิม `_collect` ไม่มีเทสเลย) |
| [test_lab_gateway.py](../web-portal/backend/tests/session/test_lab_gateway.py) | อ่าน env ของ container จาก `setup` แทน `run` (P2-12.3) |

**ไม่แตะ:** Ansible, Terraform, K8s manifest, scan-runner, AMI, DB schema (ไม่มี migration)

---

## P2-4. AWS: `--entrypoint /bin/sh`

### Docker รันอะไรเมื่อมีทั้ง ENTRYPOINT และ CMD
คำสั่งที่ container รันจริง = `ENTRYPOINT` ต่อด้วย `CMD`

| คำสั่ง `docker run` | image code-server (`ENTRYPOINT ["code-server"]`) รันจริง |
|---|---|
| `docker run img` | `code-server <CMD เดิม>` ✅ |
| `docker run img /bin/bash -c "x"` (**แบบเดิม**) | `code-server /bin/bash -c "x"` ❌ คำสั่งของเรากลายเป็น argument ของ code-server |
| `docker run --entrypoint /bin/sh img -c "x"` (**แบบใหม่**) | `/bin/sh -c "x"` ✅ |

ใน K8s, `command:` ของ container = ทับ `ENTRYPOINT` และ `args:` = ทับ `CMD` ห้องแลปใช้ `command: ["/bin/sh", "-c", x]` จึงตรงกับแบบใหม่ทุกอย่าง

### โค้ด
```python
entrypoint = (lab_image.entrypoint_script or "").strip()
if entrypoint:
    docker_args += ["--entrypoint", "/bin/sh"]   # option ต้องอยู่ก่อนชื่อ image
docker_args.append(image)
if entrypoint:
    docker_args += ["-c", entrypoint]            # หลังชื่อ image = CMD = argument ของ /bin/sh
```
- entrypoint ว่าง: ไม่มีทั้ง `--entrypoint` และ `-c` Docker ใช้ของ image เอง (เหมือนเดิม)
- ทุก argument ผ่าน `shlex.quote` entrypoint หลายบรรทัดจึงยังเป็นก้อนเดียวอยู่ใน `-c`
- `--entrypoint` ของ Docker รับได้แค่ executable ตัวเดียว (ไม่รับ argument) จึงต้องแยก `-c` ไปไว้หลังชื่อ image

---

## P2-5. AWS: เปิด container ใน setup แล้วรอ port

### ทำไมต้องย้ายไป `setup`
SkyPilot มี 2 ช่วง: `setup` (รันครั้งเดียว ต้องจบ) แล้วตามด้วย `run` (งานหลัก) สถานะ job เป็น `SETTING_UP` ระหว่าง setup และเป็น `RUNNING` เมื่อเริ่ม `run`
backend มี `_wait_job_running` ([session_service.py](../web-portal/backend/app/services/session_service.py)) ที่รอจน job เป็น `RUNNING` แล้วถือว่าเปิด lab สำเร็จ

| | setup | run | backend เห็น RUNNING ตอน |
|---|---|---|---|
| เดิม | login + pull | `docker run` (foreground) | container **เพิ่งเริ่ม** (app ยังไม่ฟัง) |
| ใหม่ | login + pull + `docker run -d` + **รอ port** | `docker logs -f` + `docker wait` | app **ตอบ TCP ทุก port แล้ว** |

ข้อดีคือไม่ต้องแก้ `_wait_job_running` เลย และถ้าสคริปต์รอ `exit 1` job จะเป็น `FAILED_SETUP` ซึ่ง `_wait_job_running` raise อยู่แล้ว → `create_session` ตั้ง FAILED, เก็บท้าย log ไว้ (`FAILED_LOG_TAIL_LINES`) แล้วลบเครื่อง **ทางล้มเหลวทั้งหมดเป็นโค้ดเดิมที่เทสกับ AWS จริงมาแล้ว**

### setup ใหม่
```bash
echo "$ECR_TOKEN" | sudo docker login -u AWS --password-stdin <ecr>
sudo docker pull <image>
sudo docker rm -f lab >/dev/null 2>&1 || true        # setup รันซ้ำบน cluster เดิมได้ ชื่อต้องไม่ชน
sudo docker run -d --name lab -p 8080:8080 -e ... [--entrypoint /bin/sh] <image> [-c '<entrypoint>'] >/dev/null
# ---- wait for the lab to be ready   (จาก _aws_wait_ready_script)
vlab_ip=$(sudo docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' lab)
vlab_deadline=$((SECONDS + 180))
for vlab_port in 8080; do
  until timeout 1 bash -c "</dev/tcp/$vlab_ip/$vlab_port"; do
    vlab_running || vlab_fail "lab container exited before port $vlab_port was ready"
    [ "$SECONDS" -lt "$vlab_deadline" ] || vlab_fail "port $vlab_port not ready after 180s"
    sleep 2
  done
done
sleep 3
vlab_running || vlab_fail "lab container exited right after start"
```

### run ใหม่
```bash
sudo docker logs -f lab &                 # log ของ app ไหลเข้า log ของ job (sky logs ดูได้)
exit "$(sudo docker wait lab)"            # job อยู่ใน RUNNING จน container จบ, exit code เดียวกับ container
```

### จุดที่ต้องเข้าใจ
- **ทำไมเช็กที่ IP ของ container ไม่ใช่ `127.0.0.1:8080`:** `-p 8080:8080` ทำให้ `docker-proxy` บน VM ฟัง port 8080 ทันทีตั้งแต่ container เริ่ม แม้ app ข้างในยังไม่ฟัง การต่อ localhost จึงสำเร็จเสมอและไม่ได้บอกอะไรเลย ส่วนการต่อ IP ของ container ตรง ๆ (บน bridge network) จะสำเร็จก็ต่อเมื่อ app ฟังจริง
- **`/dev/tcp/<ip>/<port>`:** ความสามารถของ bash (ไม่ใช่ไฟล์จริง) เปิด TCP connection ได้โดยไม่ต้องมี `nc` หรือ `curl` ใน AMI `timeout 1` กันการค้างถ้าปลายทางไม่ตอบ
- **`$SECONDS`:** ตัวแปรของ bash ที่นับวินาทีตั้งแต่ shell เริ่ม ใช้ทำ deadline รวมของทุก port (ไม่ใช่ 180 วินาทีต่อ port)
- **เช็กว่า container ยังรันอยู่ทุกรอบ:** คำสั่งที่จบเองหรือ app ที่ crash จะล้มทันที ไม่ต้องรอจนครบ 180 วินาที และพิมพ์ `docker logs --tail 50` ไว้ให้ดูว่าทำไม
- **`sleep 3` ท้ายสุด:** จับกรณีที่ app เปิด port แป๊บเดียวแล้วตาย และกรณี lab ที่ไม่มี port เลย (loop ไม่ทำงาน) ซึ่งยังต้องรู้ว่าคำสั่งไม่ได้จบเอง
- **เอา `--rm` ออก:** ถ้ามี `--rm` container ที่ตายจะถูกลบทันทีพร้อม log `vlab_fail` จะอ่าน log ไม่ได้ VM ทั้งเครื่องถูกลบตอน session จบอยู่แล้ว จึงไม่มีขยะค้าง
- **`{{{{ }}}}` ในโค้ด Python:** template ของ `docker inspect` ใช้ `{{ }}` ซึ่งใน f-string ต้อง escape เป็น `{{{{ }}}}`
- **งบเวลา:** `JOB_START_TIMEOUT` (10 นาที) ต้องครอบทั้ง pull (~1 นาที) + รอ app (`AWS_LAB_READY_TIMEOUT` 180 วินาที)
- **prelaunch ได้ผลนี้ด้วย** เพราะ [prelaunch_service.py](../web-portal/backend/app/services/prelaunch_service.py) ใช้ `_run_sky_launch` และ task ตัวเดียวกัน
- **lab gateway ไม่กระทบ:** ยังใช้ `-p port:port` เหมือนเดิม Traefik ส่งต่อไปที่ IP ของ VM

---

## P2-6. ห้องแลป: readinessProbe

```python
if ports:
    container["readinessProbe"] = {
        "tcpSocket": {"port": int(ports[0])},
        "periodSeconds": 2,
        "timeoutSeconds": 1,
    }
```

| probe | ล้มแล้วเกิดอะไร | ใช้ไหม |
|---|---|---|
| readiness | pod ไม่ Ready (ไม่ส่ง traffic / ไม่นับว่าพร้อม) แต่**ไม่ฆ่า** container | ✅ |
| liveness | kubelet **ฆ่าและ restart** container | ❌ app ที่เริ่มช้า (code-server, Vite) จะถูก restart วน |
| startup | กัน liveness ไว้จนกว่าจะผ่านครั้งแรก | ไม่ต้องใช้ เพราะไม่มี liveness |

- **ใครใช้ผล Ready:** direct pod วน `is_ready(pod)` จนครบ `DIRECT_POD_READY_TIMEOUT` (180 วินาที) อยู่แล้ว ([session_service.py](../web-portal/backend/app/services/session_service.py) `_launch_direct_pod`) ส่วน warm pod แจกเฉพาะตัวที่ Ready และมีทาง "รอ warm pod ที่กำลังขึ้น" อยู่แล้ว ไม่ต้องแก้ทั้งสองที่
- **ทำไมแค่ port แรก:** probe หนึ่งตัวเช็กได้ port เดียว ส่วนการเช็กหลาย port ต้องใช้ `exec` ซึ่ง image อาจไม่มี `nc` หรือ `bash` port แรกเกือบทุก image คือ app หลัก (การตัดสินใจ A-5 ข้อ 7)
- **ไม่ใส่ `failureThreshold`:** readiness ที่ล้มไม่ทำอะไรกับ container ระยะเวลาที่รอรวมคุมด้วย `DIRECT_POD_READY_TIMEOUT` อยู่แล้ว
- **NetworkPolicy `vlab-lab-isolation` ปิดขาเข้าทั้งหมด** แต่ kubelet ต่อ pod IP จากเครื่องตัวเอง และ kube-router ของ k3s ปล่อย traffic จาก node ตัวเองผ่าน ([lab-isolation-networkpolicy.yaml](../k8s/lab-isolation-networkpolicy.yaml) บรรทัด 7-11) **ข้อนี้ต้องยืนยันบนเครื่องจริง** (P2-9)
- **hostPort ไม่สนใจ readiness:** traffic ที่เข้า hostPort วิ่งตรงไป container ไม่ผ่าน Service จึงไม่ถูกกันเมื่อไม่ Ready ประโยชน์ของ probe ในระบบเราคือ **"backend จะไม่ส่งลิงก์จนกว่าจะ Ready"**
- DaemonSet ของ warm pod ที่สร้างไว้ก่อน deploy ยังไม่มี probe จะได้ probe เมื่อ prewarm scheduler สร้างใหม่ในคาบถัดไป

---

## P2-7. เติม port จาก EXPOSE ตอนสแกนผ่าน

```python
if verdict == "PASS" and outcome.get("digest"):
    _fill_ports_from_image(image, summary)                              # ใหม่
    self._finish(image, ScanStatus.PASSED, summary, now, digest=...)   # commit ทั้ง port และ summary
    self._approve_and_drop_archive(image)
```

### `_fill_ports_from_image(image, summary)`
| อาจารย์กรอก port | image มี EXPOSE | ผล |
|---|---|---|
| กรอก | (อะไรก็ได้) | ไม่แตะ **ค่าที่อาจารย์กรอกชนะเสมอ** |
| ไม่กรอก | มี | `exposed_ports = EXPOSE`, `summary.portsFromImage = True` |
| ไม่กรอก | ไม่มี | ยัง approve แต่เพิ่ม `NO_PORTS_WARNING` ลง `summary.warnings` (lab ที่ไม่ต้องมีหน้าเว็บก็มีได้) |

- **ทำตอน PASS เท่านั้น:** image ที่ FAIL ใช้ไม่ได้อยู่แล้ว ไม่ต้องเติมหรือเตือน
- **ทำก่อน `_finish`:** `_finish` เป็นตัว commit จึงบันทึก port กับ summary พร้อมกันใน transaction เดียว และเติมก่อน `approve_image` เพื่อให้ image ที่ APPROVED มี port แล้วเสมอ (ถ้า Phase 4 จองเลข port ตอน approve จะได้เห็น port ครบ)
- **`image.exposed_ports = ports` (list ใหม่) ไม่ใช่ `.append`:** SQLAlchemy ตรวจการเปลี่ยนแปลงของคอลัมน์ JSONB จากการ**กำหนดค่าใหม่** ถ้าแก้ list เดิมในที่ มันจะไม่รู้และไม่ save
- **หน้าเว็บ:** แสดง *from image* ข้าง port เมื่อ `portsFromImage` เป็นจริง และ warning ขึ้นในกล่อง Warnings เดิมของแถวนั้น

### `ports_from_exposed(exposed)`
runner 1.1.0 ส่ง `summary.image.exposedPorts` เป็น **int ที่เรียงแล้วและตัด `/proto` ทิ้ง** ([runner.py](../scan-runner/runner.py) `step_validate`) เช่น `EXPOSE 8080 53/udp` ได้ `[53, 8080]` **แยก udp ไม่ได้** ฟังก์ชันจึงรับทั้ง `8080` และ `"8080/tcp"` ถ้า runner รุ่นหน้า (Phase 3) ส่ง proto มา จะข้าม udp ได้เองโดยไม่ต้องแก้ backend

---

## P2-8. เทส

### Backend
| กลุ่ม | เทส |
|---|---|
| AWS task | entrypoint → `--entrypoint /bin/sh` อยู่ก่อน image และ `-c` อยู่หลัง / entrypoint ว่าง & `NULL` → ไม่มี `--entrypoint` / entrypoint หลายบรรทัดอยู่ใน `-c` / ลำดับใน setup: login → pull → rm → run -d → รอ port / run มีแค่ logs + wait / `bash -n` ผ่านทั้ง setup และ run / SkyPilot โหลด task ได้ |
| สคริปต์รอ port (**รันจริงด้วย bash**) | ทุก port เปิด → 0 / port ไม่เปิด → 1 หลังหมดเวลา พร้อม log / container ตาย → 1 ทันที / ไม่มี port แต่ container ตาย → 1 |
| Pod ห้องแลป | probe อยู่ที่ port แรก ไม่มี liveness / ไม่มี port → ไม่มี probe |
| เก็บผลสแกน (ไฟล์ใหม่) | port ว่าง → ได้ EXPOSE + approve / port ที่กรอกไม่ถูกทับ / ไม่มีทั้งคู่ → approve + warning / summary ถูกตัดจนไม่มี `image` → warning ไม่ crash / FAIL → ไม่แตะ port / `ports_from_exposed` 7 แบบ |

เทสสคริปต์รอ port ใช้ **docker ปลอม**: ใส่โฟลเดอร์ที่มีสคริปต์ `sudo` (ส่งต่อคำสั่ง) และ `docker` (ตอบ IP = 127.0.0.1 และสถานะ running จากไฟล์) ไว้หน้า `PATH` แล้วเปิด socket จริงใน Python ให้สคริปต์ต่อ ทำให้เทส logic ของ bash ได้โดยไม่ต้องมี Docker

### ลองกับ Docker จริง (ครั้งเดียว ไม่ได้อยู่ในชุดเทส)
รันสคริปต์ที่สร้างจาก `_aws_wait_ready_script` จริง ใน container `docker:cli` ที่ mount `docker.sock` ของ Docker Desktop ให้เปิด container `busybox:1.36` จริง 3 แบบ:

| แบบ | entrypoint | ผล |
|---|---|---|
| ปกติ | `httpd -f -p 8080` | `port 8080 ready`, exit 0, 3 วินาที |
| คำสั่งจบเอง | `echo starting; exit 3` | `exited before port 8080 was ready` + log `starting`, exit 1, 2 วินาที |
| ฟังแค่ 127.0.0.1 | `httpd -f -p 127.0.0.1:8080` | `port 8080 not ready after 12s`, exit 1 |

แบบที่ 3 คือปัญหาที่ hint ในฟอร์ม Phase 1 เตือนไว้ ("must listen on 0.0.0.0") ตอนนี้ระบบจับได้แล้ว แทนที่จะส่งลิงก์ที่เปิดไม่ได้ให้นักศึกษา

### ผล
| ชุด | ผล |
|---|---|
| Backend ทั้งหมด | **737 passed, 2 failed, 3 skipped** (2 ตัวที่ล้มคือเทส SIEM ที่ต้องมี docker ใน WSL เหมือน Phase 1) |
| Frontend `vitest run` / `tsc -b` | 69 passed / ผ่าน |

รอบแรกที่รันทั้งชุดมีอีก 3 ตัวล้ม ซึ่งเป็นเทสที่ต้องแก้ตามโค้ดใหม่ ดู P2-12.3

---

## P2-9. สิ่งที่ต้องลองบนเครื่องจริง

เทสข้างบนพิสูจน์ logic แล้ว แต่ 3 เรื่องนี้ขึ้นกับสภาพแวดล้อมจริง ต้องลองตอนเปิดเครื่อง

| # | ลองอะไร | ต้องเปิด | ดูอะไร |
|---|---|---|---|
| 1 | กด Start lab จากเครื่องแลปที่เปิด `LAB_ISOLATION_ENABLED` | mn, wn1, rn | pod เป็น Ready (ถ้า NetworkPolicy บล็อก probe จะค้าง 0/1 แล้ว timeout ใน 180 วินาที) `kubectl get pod -o wide` และ `describe pod` ดู Events `Readiness probe failed` |
| 2 | เปิด lab AWS ด้วย image ที่มี ENTRYPOINT (code-server) + กรอก entrypoint | AWS | ขึ้นได้ และ session เป็น RUNNING หลัง app พร้อมจริง |
| 3 | เปิด lab AWS ด้วย image ที่ app ฟัง 127.0.0.1 | AWS | session FAILED ภายใน ~4 นาที, เครื่องถูกลบ, log มีข้อความ `vlab: port ... not ready` |
| 4 | อัป image ที่มี `EXPOSE` โดยไม่กรอก port | mn, rn, R2 webhook | หลังสแกนผ่าน หน้า Lab images แสดง port + *from image* |

ข้อ 1 สำคัญที่สุด ถ้าไม่ผ่าน lab ในห้องแลปจะเปิดไม่ได้เลย ทางถอยคือเอา probe ออก (ลบ 7 บรรทัดใน `_lab_container`)

---

## P2-10. Deploy

1. merge (พร้อม Phase 1)
2. backend restart (ไม่มี migration ใหม่ใน Phase 2)
3. frontend build ใหม่
4. ไม่ต้องรัน Ansible ไม่ต้องแตะ Terraform / AMI
5. (ถ้าต้องการให้ warm pod ที่สร้างไว้แล้วได้ probe ทันที) ลบ DaemonSet ของ warm pod ปัจจุบัน ให้ scheduler สร้างใหม่ ไม่ทำก็ได้ คาบถัดไปจะได้เอง

---

## P2-11. ข้อจำกัดที่ยังเหลือ

| # | เรื่อง | ผลกระทบ | แก้ใน |
|---|---|---|---|
| 1 | ห้องแลปเช็กแค่ port แรก | port ที่ 2, 3 ของ image อาจยังไม่พร้อมตอนส่งลิงก์ (AWS เช็กครบทุก port แล้ว) | Phase 5 (smoke test) หรือ sidecar |
| 2 | runner 1.1.0 ตัด `/udp` ทิ้ง | image ที่ `EXPOSE 53/udp` จะได้ port 53 เป็น tcp | Phase 3 ให้ runner ส่ง proto (**แก้แล้วใน Phase 3** ดูข้อ P3-4) |
| 3 | app ที่ใช้เวลาเริ่ม > 180 วินาที | เดิมเปิดได้ (แค่ลิงก์ใช้ไม่ได้ช่วงแรก) ตอนนี้ล้ม | ปรับ `DIRECT_POD_READY_TIMEOUT` / `AWS_LAB_READY_TIMEOUT` |
| 4 | image ที่อนุมัติไปแล้วก่อน Phase 2 และ port ว่าง | ไม่ถูกเติมย้อนหลัง (เติมตอนสแกนผ่านเท่านั้น) | ไม่น่ามี เพราะก่อน Phase 1 ฟอร์มบังคับใส่ port ไว้แล้ว |
| 5 | `_build_k8s_task` (ทางเก่าผ่าน SkyPilot) ไม่มี readiness | ถ้ายังใช้ทางนี้ จะส่งลิงก์ก่อนพร้อมเหมือนเดิม | การตัดสินใจ A-5 ข้อ 9 |
| 6 | **AWS รอทุก port แต่ห้องแลปรอแค่ port แรก** ([session_service.py](../web-portal/backend/app/services/session_service.py) ส่ง `ports` ทั้งหมดให้ `_aws_wait_ready_script`) | lab ที่มี port เปิดเฉพาะตอนนักศึกษาสั่งเอง (เช่น "เขียน Flask แล้วรันที่ 5000") เปิดในห้องแลปได้ แต่บน AWS จะ FAILED ทุกครั้ง ผิดหลักข้อ 2 ของแผน ("รันเหมือนกันทุกที่") music-lab ไม่โดน เพราะ `run.sh` เปิดครบทั้ง 8080 / 5173 / 8443 ตั้งแต่เริ่ม | ยังไม่แก้ ทางที่เสนอ: ให้ AWS รอแค่ `ports[:1]` เหมือนห้องแลป (แก้บรรทัดเดียว + `test_task_builder.py`) **ต้องแก้ก่อนทดสอบบน AWS หรือเอาขึ้นใช้จริง** |
| 7 | **EXPOSE ที่ติดมาจาก base image** ถูกเติมเป็น port ของ lab ด้วย (P2-7 อ่าน `ExposedPorts` ทั้งหมดใน config ซึ่งรวมของ base image) | เช่น `FROM nginx` ได้ `EXPOSE 80` มาแม้ lab ไม่ได้ใช้ ถ้าเป็นเลขน้อยสุดจะกลายเป็น port แรก ทั้งห้องแลปและ AWS รอ port ที่ไม่มีใครฟังจนหมดเวลา อาจารย์อาจไม่รู้ตัวเพราะไม่ได้กรอก port เอง | ตอนนี้กันได้แค่ให้อาจารย์เห็น port *from image* ในหน้า Lab images แล้วกรอกทับใน Advanced ทางแก้จริงคือให้เลือก "port หลัก" ได้ หรือให้ smoke test (Phase 5) จับ |

---

## P2-12. บทเรียนระหว่างทำ

### P2-12.1 เทสไปอยู่ผิด class
ตอนแทรก class ใหม่ `TestAwsWaitReadyScript` กลางไฟล์ เทส `test_secret_is_accepted_and_not_in_envs` ที่อยู่ถัดไปกลายเป็น method ของ class ใหม่โดยไม่ตั้งใจ (Python ดูจากการเยื้อง) เทสยังผ่าน แต่ไปโผล่ในกลุ่มผิดในตารางสรุป
จับได้เพราะรันด้วย `-k WaitReady` แล้วเห็นเทสที่ไม่เกี่ยวโผล่มาด้วย
> **💡** หลังแก้ไฟล์เทส ให้ดูรายชื่อเทสที่รันจริง (`-v` หรือตารางสรุป) ไม่ใช่แค่ดูว่า "passed"

### P2-12.2 PowerShell กินเครื่องหมายคำพูดของคำสั่งที่ซ้อนกัน
`docker run ... sh -c '... "$c" ...'` จาก PowerShell ทำให้ `"` หายไปบางตัว แก้ด้วยการเขียนคำสั่งลงไฟล์ `.sh` แล้วรันไฟล์แทน
> **💡** ถ้าคำสั่งต้องผ่าน shell มากกว่า 1 ชั้น (PowerShell → docker → sh → bash) ให้เขียนเป็นไฟล์ อย่าพยายาม escape

### P2-12.3 ย้าย `docker run` แล้วเทสของ lab gateway ล้ม / เกือบผ่านแบบหลอก
[test_lab_gateway.py](../web-portal/backend/tests/session/test_lab_gateway.py) อ่าน env ของ container จาก `task["run"]` / `task.run` พอ `docker run` ย้ายไป `setup` มี 2 ตัวล้ม (ดี เพราะรู้ทันที) แต่อีกตัวเช็กว่า `"VLAB_PUBLIC_URL_" not in task.run` ซึ่ง**ยังผ่าน** ทั้งที่ตอนนี้ `run` ไม่มี `docker run` แล้ว เทสตัวนี้จึงไม่ได้ทดสอบอะไรเลย แก้ให้เช็กทั้ง `setup` และ `run`
อีกตัวคือเทสใหม่ของเราเองที่ล้มด้วย `KeyError: 'setup'` เพราะ `sky.Task.from_yaml_config` **ดึง key ออกจาก dict ที่ส่งเข้าไป** ต้องเก็บค่าไว้ก่อนเรียก
> **💡** เวลาย้ายของจากที่หนึ่งไปอีกที่ ให้ค้นทุกเทสที่อ่านจากที่เดิม (`grep 'task.run'`) ไม่ใช่แค่ดูตัวที่ล้ม
> เทสแบบ "X ต้องไม่อยู่ใน Y" จะผ่านเงียบ ๆ เมื่อ Y ว่างหรือย้ายที่ไปแล้ว

### P2-12.4 docker-proxy ทำให้ "port เปิด" ไม่ได้แปลว่า "app พร้อม"
เป็นเหตุผลที่ต้องเช็กที่ IP ของ container (P2-5) ยืนยันได้จากเคส `httpd -p 127.0.0.1:8080` ใน P2-8 ถ้าเช็กที่ localhost ของ VM เคสนี้จะผ่านทั้งที่ไม่มีใครเข้าได้

---

## P2-13. คำศัพท์และแนวคิด

| คำ | ความหมาย |
|---|---|
| `ENTRYPOINT` / `CMD` | คำสั่งของ image: container รัน `ENTRYPOINT + CMD` อาร์กิวเมนต์ท้าย `docker run <image>` ทับแค่ `CMD` ส่วน `--entrypoint` ทับ `ENTRYPOINT` |
| `command` / `args` (K8s) | `command` ทับ `ENTRYPOINT`, `args` ทับ `CMD` |
| readinessProbe | การเช็กว่า container พร้อมรับงานหรือยัง ล้ม = ไม่ Ready แต่ไม่ถูกฆ่า |
| livenessProbe | การเช็กว่า container ยังไม่ค้าง ล้ม = ถูก restart |
| `tcpSocket` probe | probe ที่ผ่านเมื่อต่อ TCP ได้ ไม่สนว่า app ตอบอะไร ใช้ได้กับทุก image (ไม่ต้องมีเครื่องมือใน image) |
| docker-proxy | process ของ Docker ที่ฟัง host port ของ `-p` แทน container รับ connection ได้ตั้งแต่ container เริ่ม |
| `/dev/tcp/host/port` | ความสามารถของ bash เปิด TCP connection ผ่านการ redirect |
| `$SECONDS` | ตัวแปรของ bash: วินาทีตั้งแต่ shell เริ่ม |
| `FAILED_SETUP` | สถานะ job ของ SkyPilot เมื่อ `setup` จบด้วย exit code ไม่ใช่ 0 |
| JSONB mutation | SQLAlchemy ไม่รู้ว่า list / dict ในคอลัมน์ JSONB ถูกแก้ในที่ ต้องกำหนดค่าใหม่ (หรือใช้ `MutableList`) |

---

## P2-14. คำถามทบทวน

1. ถ้า AWS ยังต่อ `/bin/sh -c "<entrypoint>"` ท้ายชื่อ image (ไม่ใช้ `--entrypoint`) image ที่ **ไม่มี** ENTRYPOINT จะทำงานไหม แล้ว image code-server ล่ะ
2. ทำไมการรอ port ต้องอยู่ใน `setup` ไม่ใช่ต้น `run`
3. ถ้าเปลี่ยนสคริปต์ให้เช็ก `127.0.0.1:$port` แทน IP ของ container เทสข้อไหนใน P2-8 (Docker จริง) จะเปลี่ยนผล
4. ทำไมไม่ใส่ livenessProbe คู่กับ readinessProbe
5. ถ้า `_fill_ports_from_image` ใช้ `image.exposed_ports.extend(ports)` จะเกิดอะไรขึ้น
6. image ที่ `EXPOSE 8080 53/udp` หลัง Phase 2 จะได้ port อะไร และ Phase ไหนจะแก้
7. ถ้า probe ถูก NetworkPolicy บล็อกจริงบนเครื่องแลป อาการที่นักศึกษาเห็นคืออะไร ใช้เวลานานแค่ไหนถึงจะรู้

---
---

# Phase 3: scanner อ่าน config ของ image

> ส่วนหนึ่งของเอกสารนี้ (ปัญหา A-2 ข้อ 6) · ทำบน branch `feature/course-system` (ต่อจาก Phase 1–2)
> หัวข้อของ Phase นี้ขึ้นต้นด้วย **P3-**

## สารบัญ Phase 3

| ข้อ | เรื่อง |
|---|---|
| P3-1 | [ปัญหาก่อนแก้](#p3-1-ปัญหาก่อนแก้) |
| P3-2 | [ผลหลังแก้](#p3-2-ผลหลังแก้) |
| P3-3 | [ไฟล์ที่แก้ทั้งหมด](#p3-3-ไฟล์ที่แก้ทั้งหมด) |
| P3-4 | [Runner: `image_info()`](#p3-4-runner-image_info) |
| P3-5 | [Runner: ผลต้องไม่เกิน 4 KB](#p3-5-runner-ผลต้องไม่เกิน-4-kb) |
| P3-6 | [ขึ้นเวอร์ชันเป็น 1.2.0](#p3-6-ขึ้นเวอร์ชันเป็น-120) |
| P3-7 | [Backend: เตือนเมื่อไม่มีคำสั่งให้รัน](#p3-7-backend-เตือนเมื่อไม่มีคำสั่งให้รัน) |
| P3-8 | [Frontend: แสดงค่าจาก image](#p3-8-frontend-แสดงค่าจาก-image) |
| P3-9 | [เทส](#p3-9-เทส) |
| P3-10 | [Deploy (ลำดับสำคัญ)](#p3-10-deploy-ลำดับสำคัญ) |
| P3-11 | [ข้อจำกัดที่ยังเหลือ](#p3-11-ข้อจำกัดที่ยังเหลือ) |
| P3-12 | [บทเรียนระหว่างทำ](#p3-12-บทเรียนระหว่างทำ) |
| P3-13 | [คำศัพท์และแนวคิด](#p3-13-คำศัพท์และแนวคิด) |
| P3-14 | [คำถามทบทวน](#p3-14-คำถามทบทวน) |

---

## P3-1. ปัญหาก่อนแก้

| # | อาการ | ต้นเหตุ |
|---|---|---|
| 1 | ช่องที่อาจารย์เว้นว่างแสดงแค่ *from image* แต่ไม่รู้ว่า image จะรัน**อะไร** | runner 1.1.0 อ่านแค่ `os`, `architecture`, `User`, `ExposedPorts` ไม่ได้อ่าน `Entrypoint`, `Cmd`, `WorkingDir` |
| 2 | image ที่ไม่มีคำสั่งให้รันเลย (ไม่มีทั้ง `ENTRYPOINT` และ `CMD`) ผ่านการสแกนเงียบ ๆ แล้วไปตายตอนนักศึกษาเปิด | ไม่มีใครรู้ข้อมูลนี้ |
| 3 | `EXPOSE 53/udp` ถูกนับเป็น port 53 แบบ tcp | runner 1.1.0 ตัด `/proto` ทิ้ง (ข้อจำกัดที่ 2 ของ Phase 2) |

---

## P3-2. ผลหลังแก้

หน้า Lab images (แถวที่อาจารย์เว้นว่าง):
```
Ports        8080 from image
Entrypoint   /bin/sh -c "httpd -f -p 8080 -h /www" from image
Workdir      /www from image
```
image ที่ไม่มีคำสั่งให้รันเลย:
```
Entrypoint   (none) from image
Warnings     • No command: the image has no ENTRYPOINT or CMD and no Entrypoint was entered, so the lab stops right after it starts
```

---

## P3-3. ไฟล์ที่แก้ทั้งหมด

| ไฟล์ | แก้อะไร |
|---|---|
| [runner.py](../scan-runner/runner.py) | `image_info()`, `tcp_ports()`, `_command()` ใหม่ / `step_validate` ใช้ `image_info` / `encode_result` ตัดคำสั่งก่อน port / `RUNNER_VERSION = "1.2.0"` |
| [Dockerfile](../scan-runner/Dockerfile) | `ARG RUNNER_VERSION=1.2.0` |
| [scan-runner-image/defaults/main.yml](../ansible/roles/scan-runner-image/defaults/main.yml) | `scan_runner_version: "1.2.0"` (**Ansible ไฟล์เดียวที่แก้ใน Phase 3**) |
| [settings.py](../web-portal/backend/app/configs/settings.py) | `SCAN_RUNNER_VERSION = "1.2.0"` |
| [scan_reconciler.py](../web-portal/backend/app/services/scan_reconciler.py) | `_warn_if_no_command()` + `NO_COMMAND_WARNING` / docstring ของ `ports_from_exposed` |
| [labImage.ts](../web-portal/frontend/src/services/labImage.ts) | type `ScannedImageInfo` |
| [LabImageTab.tsx](../web-portal/frontend/src/components/instructor/LabImageTab.tsx) | `FromImage` แสดงค่าจริง / `imageCommand()` |
| [tests/test_image_info.py](../scan-runner/tests/test_image_info.py) | ใหม่: เทส `image_info` และ `encode_result` (13 ข้อ) |
| [test_scan_collect.py](../web-portal/backend/tests/lab_image/test_scan_collect.py) | เทสรูปแบบ 1.2.0 และคำเตือนไม่มีคำสั่ง |
| [test_scan_launch.py](../web-portal/backend/tests/lab_image/test_scan_launch.py) | ชื่อ image ของ scanner เป็น `:1.2.0` |
| [imageCommand.test.ts](../web-portal/frontend/src/__tests__/imageCommand.test.ts) | ใหม่ |

**ไม่แตะ:** Terraform, K8s manifest, migration (ค่าใหม่อยู่ใน `scan_summary` ซึ่งเป็น JSONB อยู่แล้ว)

---

## P3-4. Runner: `image_info()`

```python
def image_info(config: dict) -> dict:
    runtime = config.get("config") or {}
    ...
    return {
        "os": ..., "architecture": ..., "user": ...,
        "exposedPorts": ["53/udp", "8080/tcp"],     # เดิม [53, 8080]
        "entrypoint": ["/bin/sh", "-c"],              # ใหม่
        "cmd": ["httpd -f -p 8080 -h /www"],          # ใหม่
        "workingDir": "/www",                         # ใหม่
    }
```
`config` คือผลของ `skopeo inspect --config` ซึ่งเป็น JSON ตามสเปก OCI image config ค่าที่ต้องใช้อยู่ใต้ key `config` (ตัวเล็ก) ได้แก่ `Entrypoint`, `Cmd`, `WorkingDir`, `ExposedPorts`, `User`

### ทำไมแยกเป็นฟังก์ชันล้วน
เดิม logic นี้อยู่ใน `step_validate` ปนกับการเรียก skopeo เทสไม่ได้ถ้าไม่มี skopeo และไฟล์ tar จริง พอแยกเป็น `image_info(config)` ที่รับ dict คืน dict ก็เทสได้ด้วย dict ตัวอย่างล้วน ๆ (หลัก "functional core, imperative shell" แบบเดียวกับ `evaluate_report` ใน scan guide ข้อ 6.3)

### กติกาของแต่ละค่า
| ค่า | กติกา | ทำไม |
|---|---|---|
| `exposedPorts` | `"<port>/<proto>"` เรียงตามเลข ไม่มี proto = tcp, ตัดเลขนอก 1–65535, สูงสุด 20 ตัว | เก็บ proto ไว้ให้ backend ข้าม udp ได้ |
| `entrypoint` / `cmd` | **list เสมอ** (ว่าง = image ไม่ได้ตั้ง) สูงสุด 10 argument ตัวละ ≤ 120 ตัวอักษร | ให้ backend แยก "ไม่มีคำสั่ง" ออกจาก "ไม่รู้" ได้ (P3-7) |
| `workingDir` | `""` = ไม่ได้ตั้ง | |
| ค่าที่ไม่ใช่ list (`"npm start"`, `null`, ตัวเลข) | ถือว่าไม่ได้ตั้ง | config ที่ tool อื่นสร้างอาจแปลก ต้องไม่ทำให้ runner พัง |

### shell form vs exec form
| ใน Dockerfile | ใน config ของ image |
|---|---|
| `CMD ["httpd", "-f"]` (exec form) | `"Cmd": ["httpd", "-f"]` |
| `CMD httpd -f` (shell form) | `"Cmd": ["/bin/sh", "-c", "httpd -f"]` ← Docker แปลงให้ตอน build |

runner จึงต้องรองรับแค่ list ส่วนหน้าเว็บใส่เครื่องหมายคำพูดครอบ argument ที่มีช่องว่าง (`/bin/sh -c "httpd -f"`) จะได้อ่านออกว่าเป็นก้อนเดียว

### `tcp_ports()` และคำเตือนเดิม
คำเตือน "declared ports … not all EXPOSEd" (ช่อง port ที่อาจารย์กรอกไม่ตรงกับ EXPOSE) ตอนนี้เทียบเฉพาะ port tcp เดิมเทียบกับทุก port ซึ่งรวม udp ด้วย

---

## P3-5. Runner: ผลต้องไม่เกิน 4 KB

ผลของ Job ส่งกลับทาง **termination message** ของ container ซึ่ง K8s ตัดที่ 4,096 ไบต์ (runner ตั้งเพดานไว้ 3,500) ค่าใหม่ทำให้ผลใหญ่ขึ้น เช่น image ที่มีคำสั่งยาว 10 argument × 120 ตัว ก็กินไปแล้ว ~1.2 KB

`encode_result` ตัดของทีละชั้นจนพอดี ลำดับใหม่:
```
secretTop → top เหลือ 2 → ลบ top → ย่อ warnings → ย่อ reasons
→ ย่อคำสั่ง (≤ 4 argument ตัวละ ≤ 40 ตัว)        ← ใหม่
→ ลบ entrypoint / cmd / workingDir               ← ใหม่
→ ลบ image ทั้งก้อน (ทางสุดท้าย)
```
- **คำสั่งถูกตัดก่อน `exposedPorts`** เพราะ backend ใช้ `exposedPorts` เติม port ให้ lab (Phase 2) ส่วนคำสั่งใช้แค่แสดงผล
- **ลบ key ทิ้ง ไม่ใช่ตั้งเป็น `[]`** เพราะ `[]` แปลว่า "image ไม่มีคำสั่ง" ซึ่งจะทำให้ backend เตือนผิด การไม่มี key แปลว่า "ไม่รู้" (P3-7)
- `etag`, `verdict`, `digest` ไม่ถูกตัดเลย เพราะ reconciler ต้องใช้ตัดสินผล

> **💡** ทุกครั้งที่เพิ่มข้อมูลลงช่องทางที่มีขนาดจำกัด (termination message, header, cookie) ต้องคิดเสมอว่า
> "ถ้าเต็ม อะไรถูกตัดก่อน" และ "ฝั่งที่อ่านแยกออกไหมว่าข้อมูลถูกตัด หรือไม่มีตั้งแต่แรก"

---

## P3-6. ขึ้นเวอร์ชันเป็น 1.2.0

tag ของ scanner ใน registry เป็น **immutable** (ห้าม push ทับ เพราะ Job ที่กำลังรันอาจใช้ tag นั้นอยู่ และ role `scan-runner-image` จะไม่ยอม push ทับถ้าเนื้อหาต่าง) แก้โค้ด runner เมื่อไหร่ต้องขึ้นเวอร์ชัน และต้องแก้ให้ตรงกัน 4 ที่:

| ที่ | ใช้ทำอะไร |
|---|---|
| `RUNNER_VERSION` ใน `runner.py` | พิมพ์ใน `version` และใส่ใน `summary.runnerVersion` ของทุกผล |
| `ARG RUNNER_VERSION` ใน `Dockerfile` | ค่าเริ่มต้นตอน build เอง (role ส่งค่าทับทุกครั้ง) |
| `scan_runner_version` ใน role | tag ที่ role build และ push |
| `SCAN_RUNNER_VERSION` ใน `settings.py` | tag ที่ backend ใส่ใน manifest ของ Job สแกน |

**ไม่ได้แก้** `script/tailscale-acl.sh` ที่ใช้ `vlab/scan-runner:1.1.0` เป็น image ทดสอบเครือข่าย (`check`) เพราะใช้แค่ python3 ข้างใน และตอนนั้น 1.1.0 ยังอยู่ใน registry **⚠️ หลังย้าย registry ไปเครื่องใหม่ (2026-12-08) มีแค่ 1.2.0** ต้องส่ง `VLAB_PROBE_IMAGE=<rn>:5001/vlab/scan-runner:1.2.0` หรือแก้ค่าเริ่มต้นในสคริปต์

---

## P3-7. Backend: เตือนเมื่อไม่มีคำสั่งให้รัน

```python
def _warn_if_no_command(image, summary):
    if (image.entrypoint_script or "").strip():
        return                                    # อาจารย์กรอก Entrypoint = ทับคำสั่งของ image อยู่แล้ว
    info = summary.get("image")
    if not isinstance(info, dict) or "entrypoint" not in info or "cmd" not in info:
        return                                    # ไม่รู้ (runner 1.1.0 / ถูกตัดออก) = ไม่เตือน
    if not info["entrypoint"] and not info["cmd"]:
        summary["warnings"].append(NO_COMMAND_WARNING)
```
เรียกใน `_collect` ตอน PASS ต่อจาก `_fill_ports_from_image`

| image ตั้ง ENTRYPOINT/CMD | อาจารย์กรอก Entrypoint | runner | ผล |
|---|---|---|---|
| ไม่ทั้งคู่ | ไม่ | 1.2.0 | ⚠️ เตือน |
| ไม่ทั้งคู่ | กรอก | 1.2.0 | ไม่เตือน |
| ตั้งอย่างใดอย่างหนึ่ง | ไม่ | 1.2.0 | ไม่เตือน |
| ? | ไม่ | 1.1.0 / ถูกตัด | ไม่เตือน (ไม่รู้) |

**ทำไมเตือนที่ backend ไม่ใช่ใน runner:** runner ไม่รู้ว่าอาจารย์กรอก Entrypoint ไว้หรือเปล่า (backend ไม่ได้ส่งค่านั้นเข้า Job) ถ้า runner เตือนเอง image ที่อาจารย์กรอก Entrypoint ไว้ถูกต้องก็จะโดนเตือนผิด หลักคือ **runner รายงานข้อเท็จจริงของ image ส่วน backend ตัดสินโดยรวมกับสิ่งที่อาจารย์กรอก** เหตุผลเดียวกับที่คำเตือน "No ports" ใน Phase 2 อยู่ที่ backend

**ทำไมเป็นแค่ warning ไม่ใช่ FAIL:** การสแกนเป็นด่านความปลอดภัย image ที่ไม่มีคำสั่งไม่ได้อันตราย แค่ใช้ไม่ได้ อาจารย์แก้ได้โดยไม่ต้องอัปใหม่ถ้ามีหน้าแก้ไข (ยังไม่มี ดูข้อจำกัด Phase 1) การปฏิเสธ image แบบนี้เป็นหน้าที่ของ smoke test ใน Phase 5

---

## P3-8. Frontend: แสดงค่าจาก image

```tsx
<dd>{image.entrypointScript || <FromImage value={imageCommand(summary?.image)} />}</dd>
<dd>{image.workdir || <FromImage value={summary?.image?.workingDir || undefined} />}</dd>
```
`imageCommand(info)`:
| info | แสดง |
|---|---|
| `entrypoint: ["/usr/bin/entrypoint.sh", "--bind-addr", "0.0.0.0:8080"], cmd: ["."]` | `/usr/bin/entrypoint.sh --bind-addr 0.0.0.0:8080 .` |
| `entrypoint: [], cmd: ["/bin/sh", "-c", "npm run dev"]` | `/bin/sh -c "npm run dev"` |
| `entrypoint: [], cmd: []` | `(none)` |
| ไม่มี key (ยังไม่สแกน / runner 1.1.0) | แค่ *from image* |

ต่อ `ENTRYPOINT` ด้วย `CMD` ตามลำดับที่ Docker รันจริง อาจารย์จะเห็นคำสั่งที่ container จะรันจริง ๆ

---

## P3-9. เทส

### Runner (`scan-runner/tests`)
`test_image_info.py` (ใหม่ 13 ข้อ): image แบบ code-server อ่านครบ / ไม่ได้ตั้งอะไรได้ key ครบเป็นค่าว่าง / `config: null` ไม่พัง / port เก็บ proto และเรียง / port แปลกถูกทิ้ง / port เกิน 20 ถูกตัด / คำสั่งยาวถูกตัดและไม่มีขึ้นบรรทัด / คำสั่งที่ไม่ใช่ list (4 แบบ) / ผลเล็กไม่ถูกตัด / ผลใหญ่: คำสั่งถูกตัดก่อนและ `exposedPorts` ยังอยู่ครบ
รัน: `wsl -d Ubuntu-24.04 -- bash -lc 'cd /mnt/c/Users/Panup/VirtualLabtest && web-portal/backend/.venv/bin/python -m pytest scan-runner/tests -q'`

### Backend
`test_scan_collect.py`: รูปแบบ 1.2.0 (`["53/udp","8080/tcp"]` → `[8080]`) / กลุ่มใหม่ "No command" 7 ข้อตามตารางใน P3-7 + FAIL ไม่เตือน

### Frontend
`imageCommand.test.ts` (ใหม่ 4 ข้อ): ต่อ ENTRYPOINT + CMD / ใส่คำพูดเมื่อมีช่องว่าง / `(none)` / ไม่รู้ = `undefined`

### ลองกับ scanner image จริง (ครั้งเดียว ไม่ได้อยู่ในชุดเทส)
build `scan-runner` ด้วย Docker Desktop (`docker build -t vlab-scan-runner-local:1.2.0 scan-runner`) แล้ว:
1. `docker run --rm vlab-scan-runner-local:1.2.0 version` → `{"runner": "1.2.0", "python": "3.14.10", "trivy": "0.76.1", "skopeo": "1.20.1"}`
2. `docker save` image ทดสอบ 2 ตัวเป็น `/work/image.tar` แล้วรัน `validate` แบบ `--read-only --cap-drop=ALL` (วิธีจาก scan guide ข้อ 6.3)

| image ทดสอบ | `summary.image` ที่ได้จาก skopeo + `image_info` จริง |
|---|---|
| busybox + `WORKDIR /www`, `EXPOSE 8080 53/udp`, `ENTRYPOINT ["/bin/sh","-c"]`, `CMD ["httpd -f -p 8080 -h /www"]` | `exposedPorts: ["53/udp","8080/tcp"]`, `entrypoint: ["/bin/sh","-c"]`, `cmd: ["httpd -f -p 8080 -h /www"]`, `workingDir: "/www"` |
| `FROM scratch` + busybox binary (ไม่ตั้งอะไรเลย) | `exposedPorts: []`, `entrypoint: []`, `cmd: []`, `workingDir: "/"` |

ข้อสังเกต: image จาก BuildKit ได้ `WorkingDir: "/"` แม้ไม่ได้เขียน `WORKDIR` (ไม่ใช่ `""`) หน้าเว็บจึงแสดง `/ from image` ซึ่งตรงกับที่ Docker ใช้จริง

### ผล
| ชุด | ผล |
|---|---|
| Runner | 22 passed (เดิม 9 + ใหม่ 13) |
| Backend ทั้งหมด | **745 passed, 2 failed, 3 skipped** (2 ตัวที่ล้มคือเทส SIEM ที่ต้องมี docker ใน WSL เหมือน Phase 1–2) |
| Frontend | 73 passed, `tsc -b` ผ่าน |

---

## P3-10. Deploy (ลำดับสำคัญ)

**ต้อง build scanner บน rn ก่อน deploy backend เสมอ** ถ้าสลับลำดับ backend จะสร้าง Job ด้วย `vlab/scan-runner:1.2.0` ซึ่งยังไม่มีใน registry → Pod ค้าง `ErrImagePull` จนหมดเวลา แล้วแถวกลายเป็น ERROR

1. เปิด rn แล้วจาก WSL (`ansible/`):
   ```bash
   ansible-playbook -i inventory.yml site.yml -K --limit rn --tags scan-runner
   ```
   role จะตรวจ cosign ของ Trivy → build → smoke test (`version` ต้องรายงาน Trivy ตรง) → push เข้า :5002
2. ตรวจ: `curl -s http://100.105.120.38:5001/v2/vlab/scan-runner/tags/list` ต้องมี `1.2.0` (registry เครื่องใหม่ตั้งแต่ 2026-12-08 มีแค่ 1.2.0 เครื่องเก่ามีทั้ง `1.1.0` และ `1.2.0`)
3. แล้วค่อย restart backend (WSL หรือรัน role `web-service` ไปที่ webservice-1)
4. อัป image ทดสอบหนึ่งตัว → ใน `scan_summary.runnerVersion` ต้องเป็น `1.2.0` และหน้าเว็บแสดงคำสั่งจาก image

ถอยกลับ: ตั้ง `SCAN_RUNNER_VERSION=1.1.0` ใน `.env` ของ backend แล้ว restart backend รองรับผลของทั้งสองเวอร์ชันอยู่แล้ว **⚠️ registry เครื่องใหม่ไม่มี 1.1.0** ต้อง build 1.1.0 ขึ้นไปก่อน (checkout โค้ดเวอร์ชันนั้นแล้วรัน role `scan-runner-image` ด้วย `scan_runner_version: "1.1.0"`)

---

## P3-11. ข้อจำกัดที่ยังเหลือ

| # | เรื่อง | ผลกระทบ |
|---|---|---|
| 1 | image ที่สแกนด้วย 1.1.0 ไปแล้วไม่มีข้อมูลคำสั่ง | แสดงแค่ *from image* ต้องอัปใหม่ถึงจะเห็น ไม่มีผลกับการรัน |
| 2 | คำสั่งที่แสดงถูกตัดที่ 10 argument / 120 ตัวอักษร | ใช้แสดงผลเท่านั้น ตอนรันจริง Docker ใช้คำสั่งเต็มจาก image |
| 3 | "No command" เป็นแค่ warning | image ยัง approve ได้ การกันไม่ให้ approve เป็นงานของ Phase 5 |
| 4 | `User` ยังเป็นค่าเดียวที่ใช้ทำ warning "image runs as root" | ไม่เปลี่ยนจากเดิม |

---

## P3-12. บทเรียนระหว่างทำ

### P3-12.1 ทดสอบ runner ด้วย image จริงได้โดยไม่ต้องมี cluster
`scan-runner` เป็น image ธรรมดา build ด้วย Docker Desktop ได้ และขั้น `validate` ต้องการแค่ `/work/image.tar` จึงรันนอก K8s ได้ทั้งขั้น วิธีนี้จับปัญหาที่ unit test มองไม่เห็นได้ เช่น โค้ดใช้ syntax ที่ Python ใน alpine ไม่รองรับ หรือ skopeo ให้ JSON หน้าตาไม่เหมือนที่คิด (เช่น `WorkingDir: "/"` จาก BuildKit)
ใช้ `--user 0` เพราะ bind mount จาก Windows ไม่มี `fsGroup` แบบใน Pod ส่วนใน Pod จริงรันเป็น 10001 ตามเดิม

### P3-12.2 แยก "ไม่มี" ออกจาก "ไม่รู้"
`[]` กับ "ไม่มี key" ดูเหมือนกันแต่ความหมายต่างกัน ถ้าใช้ `info.get("cmd") or []` ตรง ๆ image ที่สแกนด้วย 1.1.0 ทุกตัวจะถูกเตือนว่า "No command" ทั้งที่มีคำสั่ง เทส `test_unknown_with_old_runner` กันจุดนี้ไว้
> **💡** เวลาเปลี่ยนรูปแบบข้อมูลระหว่างสองระบบที่ deploy ไม่พร้อมกัน (runner บน rn / backend บน webservice-1)
> ฝั่งที่อ่านต้องรองรับทั้งรูปแบบเก่าและใหม่เสมอ และต้องแยก "ค่าว่าง" ออกจาก "ไม่มีข้อมูล"

---

## P3-13. คำศัพท์และแนวคิด

| คำ | ความหมาย |
|---|---|
| image config | JSON ใน image ที่เก็บ `Entrypoint`, `Cmd`, `Env`, `ExposedPorts`, `WorkingDir`, `User` (ไม่ใช่ไฟล์ใน filesystem ของ image) |
| `skopeo inspect --config` | อ่าน image config จากไฟล์ tar โดยไม่ต้องแตกหรือรัน image |
| exec form / shell form | `CMD ["a","b"]` รันตรง / `CMD a b` Docker แปลงเป็น `["/bin/sh","-c","a b"]` |
| termination message | ข้อความที่ container เขียนลง `/dev/termination-log` ก่อนจบ K8s เก็บไว้ใน status ของ Pod (≤ 4 KB) |
| immutable tag | tag ที่ห้าม push ทับ เนื้อหาของ `:1.2.0` ต้องเป็นของเดิมตลอดไป |
| BuildKit | ตัว build ของ Docker รุ่นใหม่ ใส่ค่าเริ่มต้นบางอย่างใน config ให้เอง เช่น `WorkingDir: "/"` |

---

## P3-14. คำถามทบทวน

1. ทำไม `image_info` คืน `entrypoint: []` แทนที่จะไม่ใส่ key เมื่อ image ไม่ได้ตั้ง
2. ถ้า `encode_result` ลบ `image` ทั้งก้อนก่อนตัดคำสั่ง จะกระทบ Phase 2 อย่างไร
3. image ที่ Dockerfile เขียน `CMD npm start` (shell form) จะแสดงในหน้าเว็บว่าอะไร
4. ถ้า deploy backend ที่ตั้ง `SCAN_RUNNER_VERSION=1.2.0` ก่อนรัน Ansible บน rn จะเห็นอาการอะไร ที่ไหน
5. ทำไมคำเตือน "No command" อยู่ใน backend ไม่ใช่ใน runner
6. ทำไมไม่ต้องแก้ `script/tailscale-acl.sh` ที่ยังอ้าง `scan-runner:1.1.0`

---
---

# Phase 4: แยก port บนเครื่องออกจาก port ของ app (ข้าม)

> **ตัดสินใจข้าม (2026-11-19)** การใช้งานจริงคือ ห้องแลป: 1 เครื่อง = 1 นักศึกษา = 1 lab และ AWS: 1 EC2 = 1 lab
> port จึงไม่ชนกันในการใช้งานปกติ กรณีขอบที่ยังชนได้มีแค่ในห้องแลป:
> - นักศึกษาวิชาอื่นนั่งเครื่องที่ warm pod ของวิชาที่มีคาบจองไว้ แล้วเปิด lab ที่ใช้ port เดียวกัน → ได้ error "เครื่องเต็ม" ทันที (`pod_problem` จับ Unschedulable)
> - คาบติดกัน: warm pod ของคาบถัดไปรอ (Pending) จน lab ของคาบก่อนปิด แล้วขึ้นเอง
>
> ทั้งสองกรณีไม่พังเงียบ ถ้าเจอบ่อยจริงค่อยกลับมาทำตามแบบข้างล่าง

## P4-1. ปัญหา
pod ของ lab ใช้ `hostPort` เท่ากับ port ของ app ([warm_pod_service.py:94](../web-portal/backend/app/services/warm_pod_service.py#L94)) เครื่องหนึ่งจึงเปิด lab ที่ใช้ 8080 ได้ทีละตัวเท่านั้น lab ตัวที่สองจะ Pending (`pod_problem` จับได้ว่า Unschedulable)

## P4-2. วิธีแก้
```
Lab A:  เครื่อง :20001  →  app :8080
Lab B:  เครื่อง :20002  →  app :8080   ✅ ไม่ชนกัน
```
- ตอน APPROVED ระบบจองเลข port บนเครื่องจากช่วง `LAB_HOST_PORT_MIN`–`MAX` (20000–29999) **ทีละ port ของ app** (image ที่มี 2 port ได้ 2 เลข)
- app ข้างในยังฟัง 8080 เหมือนเดิม และอาจารย์ไม่ต้องรู้เรื่องนี้เลย

## P4-3. สิ่งที่ต้องแก้
| ส่วน | รายละเอียด |
|---|---|
| ตารางใหม่ `lab_image_host_ports` | `host_port INT PRIMARY KEY`, `lab_image_id FK ON DELETE CASCADE`, `container_port INT`, unique `(lab_image_id, container_port)` ใช้ PK กันเลขซ้ำแทนการ lock เอง ถ้าสองคนจองพร้อมกัน ตัวที่ชนจะได้ IntegrityError แล้วลองเลขถัดไป |
| migration | สร้างตาราง + **backfill** ให้ image ที่ APPROVED อยู่แล้วทุกตัว |
| จองเลข | ใน `approve_image` ([lab_image_service.py:307](../web-portal/backend/app/services/lab_image_service.py#L307)) หาเลขว่างตัวแรกในช่วง ถ้าเต็มให้ approve ไม่ผ่านพร้อมข้อความที่ชัดเจน |
| แก้ port หลัง approve | ถ้าอาจารย์แก้ `exposed_ports` ให้คืนเลขที่ไม่ใช้แล้ว และจองเลขให้ port ใหม่ |
| คืนเลข | reject / ลบ image → CASCADE คืนเลขเอง |
| pod | `_host_port()` รับ `(container_port, host_port)` แล้วสร้าง `{"containerPort": 8080, "hostPort": 20001}` (ยังผูก `127.0.0.1` เมื่อเปิด isolation) |
| ลิงก์ | endpoints ([warm_pod_service.py:403-409](../web-portal/backend/app/services/warm_pod_service.py#L403-L409)) เปลี่ยนเป็น `{"8080": "http://<host>:20001"}` key ยังเป็น port ของ app หน้าเว็บจึงไม่ต้องแก้ |
| warm pod | DaemonSet ใช้ `_lab_container` เดียวกัน ได้เลขใหม่ไปด้วยเลย ต้องสร้าง DaemonSet เดิมใหม่ครั้งหนึ่งหลัง deploy |

## P4-4. เรื่องที่ต้องระวัง
- **app ที่สร้าง URL เต็มเอง** (เช่น Vite HMR ที่ต่อ websocket กลับมาที่ `:5173`) อาจพัง เพราะ browser เห็น `:20001` แต่ app คิดว่าตัวเองอยู่ที่ `:5173` เป็นปัญหาเดียวกับที่เจอตอนทำ lab gateway (ดู [AWS_LAB_GATEWAY.md](AWS_LAB_GATEWAY.md) เรื่อง Vite) ทางแก้คือส่ง env `VLAB_PUBLIC_URL_<port>` เข้า container เหมือน `gateway_envs`
- image ตัวเดียวกันยังเปิดบนเครื่องเดียวกันได้แค่ 1 ตัว เพราะเลขผูกกับ image ไม่ได้ผูกกับ session ห้องแลปนั่งเครื่องละคน ข้อนี้จึงรับได้
- ช่วง 20000–29999 รองรับได้ 10,000 port ถ้าทุก image มี 3 port จะได้ประมาณ 3,300 image

## P4-5. ไม่ต้องแก้ infra เพราะ
- ไม่ชนกับ NodePort ของ K3s (30000–32767)
- Ansible ไม่มี ufw หรือ iptables ที่ปิด port บน worker
- ถ้าเปิด `LAB_ISOLATION_ENABLED` port จะผูกกับ `127.0.0.1` จึงไม่ผ่าน Tailscale อยู่แล้ว ถ้าไม่เปิด ACL ก็ให้ `autogroup:member` เข้าได้ทุก port อยู่แล้ว (จะเพิ่ม test ใน `vlab-acl.hujson` ว่า worker → worker:20001 ต้อง deny ก็ได้)

## P4-6. AWS ไม่ใช้ Phase นี้
บน AWS หนึ่ง session ได้ VM หนึ่งเครื่อง port จึงไม่มีทางชนกัน คง `-p 8080:8080` ไว้เหมือนเดิม
**ถ้าวันหนึ่งจะใช้ 2xxxx บน AWS ด้วย** ต้องแก้ Terraform 2 rule ([security_groups.tf:134-141](../terraform/security_groups.tf#L134-L141) และ [:157-164](../terraform/security_groups.tf#L157-L164)) และ `LAB_GATEWAY_PORT_MIN/MAX` ([settings.py:259](../web-portal/backend/app/configs/settings.py#L259)) ซึ่งไม่คุ้ม

## P4-7. เทส
- จองเลขแล้วไม่ซ้ำ / เต็มแล้ว approve ไม่ผ่าน / ลบ image แล้วเลขกลับมาว่าง / แก้ port หลัง approve
- manifest: `containerPort != hostPort`, endpoints ชี้ไปที่ host port

## P4-8. เสร็จเมื่อ
เปิด lab 2 ตัวที่ใช้ 8080 บนเครื่องเดียวกันได้พร้อมกัน และลิงก์ของแต่ละตัวพาไปถูก lab

---
---

# Phase 5: Preview (ผู้สอนทดลองเปิด lab บน AWS)

> ส่วนหนึ่งของเอกสารนี้ (ปัญหา A-2 ข้อ 8, การตัดสินใจ A-5 ข้อ 2–6) · branch `feature/course-system`
> หัวข้อของ Phase นี้ขึ้นต้นด้วย **P5-** เดิมแผนคือ "smoke test ก่อน approve" แต่ตัดสินใจเปลี่ยนเป็น Preview (ทางเลือกทั้งหมดอยู่ท้าย P5-1)

## สารบัญ Phase 5

| ข้อ | เรื่อง |
|---|---|
| P5-1 | [ปัญหาและทางที่เลือก](#p5-1-ปัญหาและทางที่เลือก) |
| P5-2 | [ผลหลังแก้ (มุมมองอาจารย์)](#p5-2-ผลหลังแก้-มุมมองอาจารย์) |
| P5-3 | [ไฟล์ที่แก้ทั้งหมด](#p5-3-ไฟล์ที่แก้ทั้งหมด) |
| P5-4 | [Backend: กติกาของ Preview](#p5-4-backend-กติกาของ-preview) |
| P5-5 | [Backend: เปิด / ดู / ปิด](#p5-5-backend-เปิด--ดู--ปิด) |
| P5-6 | [Backend: ไม่ปนกับ session ของนักศึกษา](#p5-6-backend-ไม่ปนกับ-session-ของนักศึกษา) |
| P5-7 | [Frontend](#p5-7-frontend) |
| P5-8 | [เทส](#p5-8-เทส) |
| P5-9 | [ทดสอบบนของจริง](#p5-9-ทดสอบบนของจริง) |
| P5-10 | [Deploy](#p5-10-deploy) |
| P5-11 | [ข้อจำกัดที่ยังเหลือ](#p5-11-ข้อจำกัดที่ยังเหลือ) |
| P5-12 | [บทเรียนระหว่างทำ](#p5-12-บทเรียนระหว่างทำ) |
| P5-13 | [คำถามทบทวน](#p5-13-คำถามทบทวน) |

---

## P5-1. ปัญหาและทางที่เลือก

หลัง Phase 1–3 image ที่**สแกนผ่านแต่เปิดไม่ขึ้น** (app crash, ฟัง 127.0.0.1, port ผิด, ขาดไฟล์ / env) ยังถูก approve และไปรู้ก็ตอนมีคนกด Start ครั้งแรก ถ้าคนนั้นเป็นนักศึกษาทั้งห้องในคาบ คือแย่ที่สุด

ตอนนี้อาจารย์**ลองเปิด lab ของตัวเองไม่ได้เลย** เพราะ Start (`create_session`) มีเงื่อนไขว่า lab ต้อง published **และ**คนกดต้องลงทะเบียนเป็นนักศึกษา

ทางที่เลือก: ให้ผู้สอน**กด Preview** แล้วระบบเปิด lab บน **AWS ผ่าน lab gateway** ที่มีอยู่แล้ว ดีกว่าทางอื่นเพราะ
- ใช้ของที่มีอยู่ทั้งหมด (launch บน AWS, lab gateway, การรอ port ของ Phase 2) ไม่แตะ Ansible / K8s / Terraform
- ไม่เพิ่มภาระให้เครื่องในบ้าน (master รับหลายงานอยู่แล้ว)
- อาจารย์**ลองใช้ lab จริง**ได้ ไม่ใช่แค่รู้ว่า "เปิดขึ้น"
- หลัง Phase 2 session จะ RUNNING ก็ต่อเมื่อ**ทุก port ตอบแล้ว** การ preview สำเร็จจึงเท่ากับผ่าน smoke test ไปในตัว

แลกกับค่า EC2 เล็กน้อยต่อครั้ง และต้องพึ่งให้อาจารย์กด (จึงมีคำเตือนตอน publish)

### ตัวเลือกที่พิจารณา

| ทาง | ทำอะไร | ผล |
|---|---|---|
| A | ไม่ทำ ให้อาจารย์ลองเปิดเอง | – |
| B | smoke อัตโนมัติหลัง approve แค่เตือน | เก็บไว้ |
| C | ปุ่มทดลองเปิด pod ชั่วคราวบน mn | **ตัด**: ต้องสร้างทางเข้าจากอินเทอร์เน็ตไป K3s ใหม่ (lab gateway ส่งต่อได้แค่ subnet ของ AWS) และเพิ่มภาระ master ที่คาดเดาไม่ได้ |
| D | smoke อัตโนมัติ + กันที่ publish (รันบน worker ที่ติด label) | เก็บไว้ ถ้าพบว่าอาจารย์ไม่ค่อย preview |
| E | ส่งอีเมลเตือนเมื่อ warm pod ช่วง prewarm ไม่ Ready | เก็บไว้ (งานเล็ก) |
| F | smoke เต็มรูปแบบตามแผนเดิม (staging / promote / GC) | **ตัด**: D ได้ผลเท่ากันด้วยงานไม่ถึงครึ่ง |
| **G** | **Preview: ผู้สอนกดทดลองเปิด lab บน AWS ผ่าน lab gateway** | **เลือก** ใช้ของที่มีอยู่ทั้งหมด ไม่แตะเครื่องในบ้าน อาจารย์ลองใช้ lab จริงได้ และหลัง Phase 2 การเปิดสำเร็จ = ทุก port ตอบแล้ว |

**รายละเอียดที่ตกลง**
- ใครกดได้: ผู้สร้างวิชา, ผู้สอนร่วม (`INSTRUCTOR`), admin (กติกาเดียวกับการแก้ lab `LabService.ensure_can_manage`) ยังไม่ทำ TA
- lab เป็น draft หรือ published ก็ได้ แต่ image ต้อง APPROVED
- เปิด AWS เสมอ อายุ `LAB_PREVIEW_MINUTES` = 10 นาที, 1 คน 1 preview ต่อ lab, ปิด burst = preview ปิดด้วย
- endpoint แยก `GET/POST/DELETE /labs/{id}/preview` (Start ของนักศึกษาไม่ถูกแตะ)
- ยังไม่เคย preview image ปัจจุบันแล้วจะ publish: **เตือน** แต่ยัง publish ได้
- ไม่นับใน activity / สถิติการเปิด lab ของนักศึกษา **แต่ยังนับใน billing** เพราะเสียค่า AWS จริง

แผนเดิมแบบเต็ม (ทาง F: staging → smoke → promote, registry GC) ไม่ได้ทำ ดูได้จาก git history: `git show c1b84b9:docs/LAB_IMAGE_UPLOAD_PLAN.md` ข้อ 7

---

## P5-2. ผลหลังแก้ (มุมมองอาจารย์)

```
หน้า Labs ของวิชา → แถวของ lab (draft ก็ได้) → ปุ่ม 👁 (Preview)
  └─ modal "Preview lab"
       ├─ image ยังสแกนไม่ผ่าน → ปุ่มกดไม่ได้ + บอกเหตุผล
       ├─ กด Start preview → "Starting the lab… ~3 minutes" (ปิด modal ได้ เครื่องยังเปิดต่อ)
       ├─ สำเร็จ → ลิงก์ Port 8080 / … (เปิดแท็บใหม่) + นับถอยหลัง 10:00 + ปุ่ม Stop preview
       └─ ล้ม → กล่องแดงพร้อมเหตุผลจาก backend + สาเหตุที่พบบ่อย

แก้ lab → เปลี่ยนสถานะเป็น Published → Save
  ├─ image นี้เคย preview สำเร็จแล้ว → บันทึกเลย
  └─ ยังไม่เคย → "Publish without a preview?" [Go back] [Publish anyway]
```

---

## P5-3. ไฟล์ที่แก้ทั้งหมด

| ไฟล์ | แก้อะไร |
|---|---|
| [settings.py](../web-portal/backend/app/configs/settings.py) | `LAB_PREVIEW_MINUTES = 10` |
| [session.py (model)](../web-portal/backend/app/models/session.py) | `is_preview` (Boolean, `server_default false`) |
| [20261120_01_session_is_preview.py](../web-portal/backend/migrations/versions/20261120_01_session_is_preview.py) | ใหม่: เพิ่มคอลัมน์ |
| [session_service.py](../web-portal/backend/app/services/session_service.py) | `get_preview` / `start_preview` / `stop_preview` + helper / `_new_sky_session(is_preview=…)` / `create_session` ไม่นับ preview ตอนเช็ก session ซ้ำ |
| [session_schema.py](../web-portal/backend/app/schemas/session_schema.py) | `PreviewSessionResponse`, `LabPreviewResponse` (camelCase) |
| [session_controller.py](../web-portal/backend/app/controllers/session_controller.py) / [session_route.py](../web-portal/backend/app/routes/session_route.py) | `GET/POST/DELETE /api/labs/{lab_id}/preview` |
| [activity_service.py](../web-portal/backend/app/services/activity_service.py) | ไม่นับ preview ใน feed ของนักศึกษาและ `launch_count` ของผู้สอน |
| [test_lab_preview.py](../web-portal/backend/tests/session/test_lab_preview.py) | ใหม่ 23 ข้อ |
| [labPreview.ts](../web-portal/frontend/src/services/labPreview.ts) | ใหม่: API client |
| [LabPreviewModal.tsx](../web-portal/frontend/src/components/instructor/LabPreviewModal.tsx) | ใหม่: modal ของ Preview |
| [LabsTab.tsx](../web-portal/frontend/src/components/instructor/LabsTab.tsx) | ปุ่ม Preview + `needsPublishWarning` + กล่องยืนยันตอน publish |
| [LabPreview.test.tsx](../web-portal/frontend/src/__tests__/LabPreview.test.tsx) | ใหม่ 11 ข้อ |

**ไม่แตะ:** Ansible, Terraform, K8s manifest, scan-runner, AMI

---

## P5-4. Backend: กติกาของ Preview

| # | กติกา | โค้ด |
|---|---|---|
| 1 | คนกดต้องเป็นผู้สร้างวิชา / ผู้สอนร่วม / admin | `LabService.ensure_can_manage(user, course_id)` (ตัวเดียวกับที่ใช้แก้ lab) |
| 2 | lab ต้องยังไม่ถูกลบ สถานะ draft / published ก็ได้ | `_preview_lab` |
| 3 | lab ต้องมี image และ image ต้อง **APPROVED** อยู่วิชาเดียวกัน | `start_preview` → `LabImageMissingError` / `LabImageNotReadyError` |
| 4 | admin ปิด burst (AWS) อยู่ = preview ปิดด้วย | `admin_billing_service.is_burst_enabled` → `CloudBurstDisabledError` |
| 5 | **AWS เสมอ** ไม่สนว่า lab ตั้งไว้เป็น K3s | `_new_sky_session(..., RunTarget.AWS, ...)` |
| 6 | อายุ `LAB_PREVIEW_MINUTES` ทั้ง autostop ของ SkyPilot และ `expires_at` | `autostop_minutes=` / `lifetime_minutes=` |
| 7 | 1 คน 1 preview ต่อ lab กดซ้ำได้ตัวเดิม | `_active_preview` |

**ทำไมใช้ `ensure_can_manage` แทนเขียนสิทธิ์ใหม่:** "คนที่แก้ lab ได้ = คนที่ลองเปิด lab ได้" เข้าใจง่าย และไม่ต้องเพิ่ม permission ใหม่ใน RBAC กติกาเดียวกันนี้ไม่รวม TA (ตามที่ตกลง) โดยอัตโนมัติ

**ทำไมตรวจสิทธิ์ใน service ไม่ใช่ `verify_permission` ของ route:** ต้องรู้ก่อนว่า lab อยู่วิชาไหนถึงจะตัดสินได้ เหมือน route สร้าง / แก้ lab ที่ตรวจใน service อยู่แล้ว

**ทำไมเป็น endpoint แยก ไม่ใช่ `POST /sessions` + flag:** ถ้ารวมกัน โค้ดตรวจสิทธิ์สองแบบจะอยู่ในฟังก์ชันเดียว วันหนึ่งอาจเผลอให้นักศึกษาส่ง flag มาข้ามเงื่อนไข "ต้อง published" ได้ แยก endpoint แล้ว `create_session` ของนักศึกษาไม่ถูกแตะเลย (มีเทส `test_student_start_on_draft_is_still_blocked` กันไว้) แต่เบื้องหลังยังใช้ `_new_sky_session` + `_run_sky_launch` ตัวเดียวกัน ส่วนเปิดเครื่อง / ล้มแล้ว down / เก็บ log จึงเป็นโค้ดเดิมที่เทสกับ AWS จริงมาแล้ว

---

## P5-5. Backend: เปิด / ดู / ปิด

| endpoint | ทำอะไร |
|---|---|
| `GET /api/labs/{id}/preview` | preview ที่ยังไม่จบของ**คนที่ถาม** + `lastSuccessAt` ของ image ปัจจุบัน + `minutes` |
| `POST /api/labs/{id}/preview` | เปิดแล้ว**รอจนพร้อม** (~3 นาที แบบเดียวกับ Start ของนักศึกษา) มีอยู่แล้ว = คืนตัวเดิม |
| `DELETE /api/labs/{id}/preview` | ปิด preview ของคนที่ถาม (ใช้ `delete_session` เดิม: down เครื่อง + soft delete) |

ทั้งสามตัวคืนรูปแบบเดียวกัน (`LabPreviewResponse`) หน้าเว็บจึงอัปเดต state จากผลของคำสั่งไหนก็ได้

### `_settle_preview`: เก็บกวาด preview ที่ไม่มีจริงแล้ว
| สภาพ | ทำอะไร |
|---|---|
| PENDING ค้างเกิน `PENDING_TIMEOUT` (backend ตายกลาง launch) | FAILED (`STALE_PENDING`) + เก็บกวาดเครื่อง |
| RUNNING แต่เลย `expires_at` แล้ว | STOPPED (`EXPIRED`) + down ซ้ำเผื่อ autostop ยังไม่ลบ |

เรียกทั้งตอน GET และ POST จึงกด Preview ใหม่ได้ทันทีหลังหมดเวลา ไม่ต้องรอ session reconciler

### `lastSuccessAt`: "เคย preview สำเร็จแล้วหรือยัง"
```python
max(started_at) ของ session ที่
  lab_id = lab นี้, lab_image_id = image ปัจจุบันของ lab, is_preview = true, endpoints IS NOT NULL
```
- **`endpoints IS NOT NULL`** = เคยถึง RUNNING (`_run_sky_launch` ตั้ง endpoints เฉพาะตอนสำเร็จ) preview ที่ล้มจึงไม่นับ
- **นับแม้ถูกลบ (soft delete) หรือหมดอายุไปแล้ว** ปิด preview แล้วคำเตือนตอน publish ก็ยังไม่กลับมา
- **ผูกกับ image ปัจจุบัน** เปลี่ยน image ของ lab = ต้อง preview ใหม่
- **ของใครก็ได้ที่มีสิทธิ์** ผู้สอนร่วมลองแล้วนับให้ทั้งวิชา แต่ preview **ที่กำลังเปิดอยู่**เป็นของคนที่เปิดเท่านั้น
- คำนวณจากตาราง sessions ที่มีอยู่ ไม่ต้องเพิ่มคอลัมน์ใน `labs`

---

## P5-6. Backend: ไม่ปนกับ session ของนักศึกษา

| ที่ | preview นับไหม | เหตุผล |
|---|---|---|
| เช็ก "มี session ของ lab นี้อยู่แล้ว" ใน `create_session` | **ไม่** | ผู้สอนที่ลงทะเบียนเป็นนักศึกษาด้วย (เช่น `world.user` ในเทส) จะไม่ถูกบล็อกตอนกด Start จริง |
| activity feed ของนักศึกษา | **ไม่** | preview ไม่ใช่การทำแลป |
| `launch_count` (จำนวนครั้งที่นักศึกษาเปิด lab วันนี้) ใน feed ของผู้สอน | **ไม่** | preview ของผู้สอนร่วม / admin ไม่ใช่นักศึกษาเปิด |
| billing / ค่า AWS / หน้า admin monitor | **นับ** | เครื่องเปิดจริงและเสียเงินจริง ถ้าไม่นับ ยอดเงินจะไม่ตรงกับบิลของ AWS |

ตอนวางแผนเคยเขียนว่า "ไม่นับใน billing" แต่เปลี่ยนเป็นนับ เพราะการซ่อนค่าใช้จ่ายจริงจาก admin เป็นเรื่องที่ไม่ควรทำ

---

## P5-7. Frontend

### `LabPreviewModal`
| สถานะ | แสดง |
|---|---|
| image ไม่มี / ยังสแกนไม่ผ่าน | ข้อความบอกเหตุผล ปุ่ม Start ถูกปิด |
| กำลังเปิด (`starting` หรือ `active.status = pending`) | "Starting the lab… about 3 minutes, you can close this window" |
| running | ลิงก์ของทุก port (เปิดแท็บใหม่ `noopener`), นับถอยหลังจาก `expiresAt`, ปุ่ม Stop |
| ล้ม | กล่องแดง: ข้อความจาก backend + สาเหตุที่พบบ่อย (exit ทันที / ฟัง 127.0.0.1 / port ไม่ตรง) |
| ว่าง | "Last successful preview of this image: …" หรือ "not been previewed yet" |

- **ปิด modal ระหว่างกำลังเปิดได้:** POST ยังทำงานต่อที่ backend เปิด modal ใหม่ GET จะได้ `pending` แล้ว modal ถามซ้ำทุก 5 วินาทีจนพร้อม
- **นับถอยหลังถึง 0 → ถามใหม่:** backend จะปิด preview ที่หมดอายุให้ (`_settle_preview`) modal กลับไปสถานะว่าง
- `secondsLeft` / `formatCountdown` แยกเป็นฟังก์ชันล้วนให้เทสได้

### `LabsTab`
- ปุ่ม 👁 แสดงเฉพาะ lab ที่มี image (lab อ่านอย่างเดียวไม่มีอะไรให้ preview) ขยายคอลัมน์ action จาก 84px เป็น 124px
- **คำเตือนตอน publish** (`needsPublishWarning`, ฟังก์ชันล้วน):

| สถานการณ์ | เตือน |
|---|---|
| สถานะไม่ใช่ published หรือ lab ไม่มี image | ไม่ |
| published อยู่แล้วด้วย image เดิม (แก้อย่างอื่น) | ไม่ |
| image นี้เคย preview สำเร็จ | ไม่ |
| lab ใหม่ที่ตั้ง published ทันที | เตือน |
| เปลี่ยน image (preview เก่าไม่นับ) | เตือน |
| เช็กสถานะ preview ไม่ได้ (เน็ต / สิทธิ์) | เตือน (เตือนไว้ก่อนปลอดภัยกว่า) |

กด "Publish anyway" แล้วบันทึกตามปกติ (เตือนแต่ไม่ห้าม ตามที่ตกลง)

---

## P5-8. เทส

### Backend (`test_lab_preview.py` 23 ข้อ)
| กลุ่ม | เทส |
|---|---|
| ใครกดได้ | ผู้สร้างวิชา / ผู้สอนร่วม / admin ได้ · นักศึกษา / TA / ผู้สอนวิชาอื่นได้ 403 และไม่มีเครื่องถูกเปิด · Start ของนักศึกษากับ lab draft ยังถูกกันเหมือนเดิม |
| การเปิด | lab K3s ไปเปิดบน AWS, `is_preview`, `expires_at` ≈ 10 นาที · lab published ก็ preview ได้ · กดซ้ำได้ตัวเดิม · หมดอายุแล้วเปิดใหม่ได้ · image ยังไม่ approved ไม่ได้ · lab ไม่มี image ไม่ได้ · ปิด burst ไม่ได้ · setup ล้ม → FAILED + down + ไม่นับว่าสำเร็จ |
| สถานะ | ยังไม่เคย · ปิดแล้วยังจำว่าเคยสำเร็จ · ผู้สอนร่วมลองแล้วนับให้ แต่ preview ที่เปิดอยู่เป็นของคนเปิด · เปลี่ยน image ต้อง preview ใหม่ · ปิดตอนไม่มี = ไม่ทำอะไร |
| ไม่ปนกับนักศึกษา | ผู้สอนที่เป็นนักศึกษาด้วยยังกด Start ได้ขณะ preview เปิดอยู่ · `launch_count` นับแค่ Start ของนักศึกษา (มี Start จริง 1 ครั้งเป็นตัวเทียบ) |
| API | GET / POST / DELETE ผ่าน app จริง, body เป็น camelCase, นักศึกษาได้ 403 |

### Frontend (`LabPreview.test.tsx` 11 ข้อ)
`needsPublishWarning` 4 ข้อ (ตามตารางใน P5-7) · modal: image ยังไม่ผ่าน = กดไม่ได้ / เปิดสำเร็จเห็นลิงก์ + ปุ่ม Stop / ล้มเห็นเหตุผล / pending ถูกถามซ้ำจน running / แสดงครั้งล่าสุดที่สำเร็จ · countdown 2 ข้อ

### Migration
up → down → up บน DB ชั่วคราวผ่าน (`sessions.is_preview` มี → ไม่มี → มี)

### ผล
| ชุด | ผล |
|---|---|
| Backend `test_lab_preview.py` | 23 passed |
| Backend ทั้งหมด | **768 passed, 2 failed, 3 skipped** (2 ตัวที่ล้มคือเทส SIEM ที่ต้องมี docker ใน WSL เหมือน Phase ก่อน ๆ) |
| Frontend | 84 passed, `tsc -b` ผ่าน, `oxlint` ไม่มี error |

---

## P5-9. ทดสอบบนของจริง

ต้องเปิดแค่ **AWS** (ไม่ต้องเปิดเครื่องแลป) ทดสอบด้วย backend ใน WSL ได้ ลิงก์จะเป็น private IP ของ EC2 (เปิดผ่าน Tailscale) เพราะ lab gateway เปิดเฉพาะบน `webservice-1`

| # | ทำอะไร | ผลที่ต้องเห็น |
|---|---|---|
| 1 | login เป็นผู้สอน → lab draft ที่ image approved → Preview → Start | ~3 นาทีได้ลิงก์, เปิดได้, นับถอยหลังจาก 10:00 |
| 2 | กด Stop | `sky status` ไม่มีเครื่องค้าง |
| 3 | ปล่อยครบ 10 นาที | เครื่องหายเอง (autostop), modal กลับเป็นว่าง, `sky status` ว่าง |
| 4 | Preview image ที่ app ฟัง 127.0.0.1 | ล้มใน ~4–5 นาที พร้อมข้อความ `port … not ready` |
| 5 | publish lab ที่ยังไม่เคย preview | มีกล่องเตือน / publish lab ที่ preview แล้ว = ไม่มี |
| 6 | login เป็นนักศึกษา เรียก `POST /api/labs/{id}/preview` เอง | 403 |
| 7 | (ถ้าเปิด gateway บน webservice-1) Preview จากที่บ้าน | ลิงก์เป็น `https://l-<token>-<port>.<domain>` เปิดได้จากอินเทอร์เน็ต |

---

## P5-10. Deploy
1. backend restart (migration `20261120_01` รันเองตอนเริ่มผ่าน `init_db.py` บน webservice-1 หรือ `alembic upgrade head` ใน WSL)
2. frontend build ใหม่
3. ไม่ต้องรัน Ansible ไม่ต้องแตะ Terraform / AMI
4. ปรับอายุได้ทาง `.env`: `LAB_PREVIEW_MINUTES=15`

ถอยกลับ: deploy โค้ดเดิม แล้ว `alembic downgrade 20261118_01`

---

## P5-11. ข้อจำกัดที่ยังเหลือ

| # | เรื่อง | ผลกระทบ |
|---|---|---|
| 1 | ขึ้นกับว่าอาจารย์กด Preview | ถ้าไม่กดและข้ามคำเตือน ปัญหาจะไปเจอตอน Start เหมือนเดิม ถ้าพบบ่อยค่อยทำทาง D (smoke อัตโนมัติ) |
| 2 | ทดสอบบน AWS ไม่ใช่ pod ในห้องแลป | ปัญหาของ image เจอเหมือนกัน (Phase 2 ทำให้สองที่รันคำสั่งแบบเดียวกันแล้ว) ส่วนปัญหาของระบบห้องแลป (probe / NetworkPolicy) ไม่ขึ้นกับ image ทดสอบครั้งเดียวในรอบทดสอบ |
| 3 | POST รอ ~3 นาทีใน request เดียว | แบบเดียวกับ Start ของนักศึกษา ถ้ามี proxy ที่ตัด request ยาวต้องตั้ง timeout ให้พอ |
| 4 | กด Stop ระหว่างกำลังเปิด | down เครื่องได้ แต่ POST ที่ยังรออยู่จะได้ error กลับ (เครื่องหายกลางทาง) ไม่มีเครื่องค้าง |
| 5 | เสียค่า EC2 ทุกครั้ง | ~10 นาที / ครั้ง นับใน billing ตามจริง admin ปิดได้ด้วยการปิด burst |

---

## P5-12. บทเรียนระหว่างทำ

### P5-12.1 เทสที่ผ่านเพราะไม่ได้ทดสอบอะไร (อีกแล้ว)
เทสแรกของ "preview ไม่ถูกนับใน `launch_count`" เรียก feed ในนามผู้สร้างวิชา (`world.user`) ซึ่ง**มี role เป็นนักศึกษา** feed ที่ได้จึงเป็นแบบนักศึกษาซึ่งไม่มี `launch_count` อยู่แล้ว เทสผ่านไม่ว่าโค้ดจะถูกหรือผิด
แก้โดยเรียกในนาม admin (ได้ feed แบบผู้สอน) และเพิ่ม Start ของนักศึกษาจริง 1 ครั้งเป็นตัวเทียบ แล้วเช็กว่านับได้ **1 พอดี** (ไม่ใช่แค่ "ไม่มี")
> **💡** เทสแบบ "X ต้องไม่ถูกนับ" ต้องมีตัวเทียบที่**ต้องถูกนับ**อยู่ด้วยเสมอ ไม่งั้นเทสผ่านได้เพราะไม่มีอะไรถูกนับเลย (เหมือน P2-12.3)

### P5-12.2 เปลี่ยนใจเรื่อง billing
ตอนคุยเสนอว่า "preview ไม่นับใน billing" แต่ตอนเขียนจริงเห็นว่า billing คือค่า AWS ที่จ่ายจริง ถ้าไม่นับ หน้า admin จะต่ำกว่าบิลจริง จึงนับใน billing และไม่นับเฉพาะสถิติที่บอกว่า "นักศึกษาใช้ lab แค่ไหน"

---

## P5-13. คำถามทบทวน

1. ถ้าเพิ่ม flag `preview: true` ใน `POST /sessions` แทนการทำ endpoint แยก จะเสี่ยงอะไร
2. ทำไม `lastSuccessAt` ดูจาก `endpoints IS NOT NULL` ไม่ใช่ `status = RUNNING`
3. อาจารย์ preview แล้วเปลี่ยน image ของ lab แล้วกด publish จะเห็นคำเตือนไหม เพราะอะไร
4. ทำไมการ preview สำเร็จถึงเท่ากับผ่าน smoke test (โยงกับ Phase 2)
5. ถ้า admin ปิด burst ระหว่างที่ preview เปิดอยู่ เครื่องนั้นจะเป็นอย่างไร (ดูว่าเช็ก burst ตอนไหน)
6. ทำไม preview ยังนับใน billing แต่ไม่นับใน `launch_count`

---
---

# Phase 6: Hardening ของ lab ที่รันเป็น root (ชั้น 1 ทำแล้ว)

> **สถานะ: ชั้น 1 ทำแล้ว (2026-12-24) ชั้น 2 มีสวิตช์ `LAB_USER_NAMESPACES` แล้วแต่ยังปิดไว้ (2026-12-25) ชั้น 3 ยังเป็นร่าง** (คุยกันเมื่อ 2026-11-19) ไม่อยู่ใน issue ของ Pete และ**ไม่เกี่ยวกับ Phase 5**
> Phase 5 ถามว่า image "เปิดขึ้นไหม" ส่วน Phase นี้ถามว่า "ถ้านักศึกษาทำอะไรใน container จะลามออกนอก container ได้ไหม"
> ข้อเสนอคือทำ**ก่อน**ขยาย Phase 5 ไปเป็น smoke อัตโนมัติ (ทาง D) เพราะ smoke pod ใช้ `_lab_container` ตัวเดียวกับ lab จริง

## P6-1. ปัญหา
- lab image ส่วนใหญ่รันเป็น root (scanner ขึ้น warning "image runs as root" บ่อย) นักศึกษาที่มี terminal ใน lab (เช่น code-server) จึงเป็น root ใน container
- **บังคับ non-root ตรง ๆ ไม่ได้:** `runAsNonRoot` ทำให้ image ที่ user เป็น root เปิดไม่ขึ้นเลย และ `runAsUser: 1000` ทำให้ app ที่เขียน `/root` หรือฟัง port < 1024 พัง อีกทั้งหลายวิชาต้องให้นักศึกษา `apt install` ได้จริง
- **เป้าหมายจึงเป็น:** เป็น root ใน container ได้ แต่ต้องไม่มีอำนาจนอก container

## P6-2. สิ่งที่เจอในโค้ดก่อนทำชั้น 1
pod ของ lab ในห้องแลป (`_lab_container` / `build_lab_pod` / DaemonSet ของ warm pod ใน [warm_pod_service.py](../web-portal/backend/app/services/warm_pod_service.py)) **ไม่ได้ตั้ง securityContext เลย**:
- **mount token ของ service account ในทุก pod** (ค่าเริ่มต้นของ K8s) ใครอยู่ใน lab ก็อ่าน `/var/run/secrets/kubernetes.io/serviceaccount/token` ได้ ไม่ว่าจะเป็น root หรือไม่ (token ของ `default` ปกติแทบไม่มีสิทธิ์ แต่ไม่ควรอยู่ใน pod ของนักศึกษา และ egress ของ lab เปิดอยู่ จึงเรียก kube API ได้)
- **ไม่ได้ใช้ seccomp** (kubelet ใช้ `Unconfined` ถ้าไม่ได้เปิด `--seccomp-default`) ขณะที่ Docker บน AWS ใช้ seccomp ค่าเริ่มต้นอยู่แล้ว **ห้องแลปจึงหลวมกว่า AWS**
- lab อยู่ใน namespace `default` ร่วมกับของอื่น

## P6-3. วิธีแก้ 3 ชั้น
| ชั้น | ทำอะไร | ได้อะไร | ความเสี่ยงว่า image พัง | แก้ตรงไหน |
|---|---|---|---|---|
| **1** | pod: `automountServiceAccountToken: false`, `enableServiceLinks: false` / container: `seccompProfile: RuntimeDefault` | ปิด token + ทำให้ห้องแลปเท่ากับ Docker บน AWS | **ต่ำมาก** image ทุกตัวรันใต้ seccomp แบบเดียวกันบน AWS อยู่แล้ว | backend ~10 บรรทัด |
| **1 (เพิ่ม)** | container: `resources.limits.memory` = 2 เท่าของ RAM ที่อาจารย์กรอก | lab เดียวกิน RAM หมดเครื่องไม่ได้ | ต่ำ: lab ที่ใช้ RAM เกิน 2 เท่าของที่กรอกจะถูก restart ให้กรอก RAM เพิ่ม | `_lab_container` |
| **2** | pod: `hostUsers: false` (user namespace) | root ใน container = uid ธรรมดา (เช่น 65536+) บนเครื่องจริง หลุดจาก container ได้ก็ไม่ใช่ root ของเครื่องแลป แต่ใน container ยังเป็น root, `apt install` ได้ปกติ **นี่คือวิธีแก้เรื่อง root ตัวจริง** | ต่ำ แต่ต้องลองบนเครื่องจริง | backend ~5 บรรทัด + flag `LAB_USER_NAMESPACES` (ค่าเริ่มต้นปิด) |
| **3** | ย้าย lab ไป namespace ของตัวเอง + Pod Security `baseline` | K8s ปฏิเสธ pod ที่ privileged / hostPath / hostNetwork เป็นด่านกันโค้ดสร้าง pod ผิด | ต่ำ | backend (namespace) + manifest + Ansible role `k3s-server` + NetworkPolicy `vlab-lab-isolation` ต้องย้ายตาม |

**ไม่ทำ:** `allowPrivilegeEscalation: false` (ทำให้ `sudo` ใน image ที่ user ไม่ใช่ root ใช้ไม่ได้ เช่น code-server ที่รันเป็น `coder`) และ drop `NET_RAW` (วิชาเครือข่ายต้องใช้ `ping`) ทั้งสองข้อแลกการใช้งานจริงมากเกินไป

## P6-4. เงื่อนไขของชั้น 2 (user namespace)
- K3s ที่ใช้คือ `v1.35.5+k3s1` (`ansible/group_vars/all.yml`) user namespace เปิดเป็นค่าเริ่มต้นตั้งแต่ K8s 1.33
- **kernel ของเครื่อง worker ต้อง ≥ 6.3** (ต้องการ idmap mount) Ubuntu 24.04 ใช้ 6.8 ต้องเช็ก `uname -r` บนเครื่องแลปจริง
- containerd ที่มากับ K3s 1.35 รองรับแล้ว
- hostPort ใช้ร่วมกับ user namespace ได้ (network ของ pod ไม่เปลี่ยน)
- ลองบน wn1 ก่อน: เปิด flag → เปิด lab เดิม 2–3 ตัว (code-server, busybox, image ที่ `apt install` ตอนเริ่ม) → ต้องเปิดได้ปกติ → ใน container `id` ต้องได้ `uid=0` แต่บนเครื่อง `ps -o uid` ของ process นั้นต้องไม่ใช่ 0

## P6-5. ฝั่ง AWS
- 1 EC2 ต่อ 1 session และเครื่องถูกลบเมื่อจบ หลุดจาก container ได้ก็เสียหายแค่เครื่องตัวเอง Docker ใส่ seccomp และตัด capability อันตรายให้แล้ว
- user namespace บน AWS ต้องตั้ง `userns-remap` ใน Docker daemon ของ AMI แล้ว bake ใหม่ งานใหญ่ ได้ประโยชน์น้อยกว่าห้องแลป **ยังไม่ทำ**
- ⚠️ **เรื่องที่ควรเช็กก่อนเรื่อง root:** process ใน container (ไม่ต้องเป็น root) อาจเรียก metadata ของ EC2 ที่ `169.254.169.254` แล้วได้ **credential ของ IAM role ของเครื่อง** Terraform ตั้ง IMDSv2 + `hop limit = 1` ให้ router กับเครื่อง experiment แต่**เครื่อง lab สร้างโดย SkyPilot** ยังไม่รู้ว่าตั้งแบบไหน
  - เช็ก: ใน lab บน AWS (หรือใน Preview) รัน `curl -m 2 http://169.254.169.254/latest/meta-data/`
  - ได้คำตอบ = ปัญหาจริง ต้องแก้ก่อน (ตั้ง IMDSv2 + hop limit 1 ใน config ของ SkyPilot / AMI หรือ iptables บล็อก `169.254.169.254` จาก `docker0`)
  - ไม่ได้คำตอบ (timeout / 401) = ปลอดภัย

## P6-6. ลำดับที่เสนอ
1. ชั้น 1 ทำได้ทันที ทดสอบพร้อมรอบทดสอบ Phase 1–3, 5 ได้ (ไม่ต้องเปิดเครื่องเพิ่ม)
2. ชั้น 2 ทำเป็น flag ปิดไว้ แล้วเปิดลองบน wn1 ในรอบทดสอบเดียวกัน
3. เช็ก IMDS บน AWS ในรอบเดียวกัน (คำสั่งเดียว)
4. ชั้น 3 ทำทีหลัง

## P6-7. เทสที่ต้องมีเมื่อทำ
- manifest ของ pod: `automountServiceAccountToken` เป็น `false`, มี `seccompProfile: RuntimeDefault`, `hostUsers: false` เฉพาะตอนเปิด flag, ไม่มี `allowPrivilegeEscalation` / capability ที่ทำให้ sudo พัง
- warm pod (DaemonSet) และ direct pod ได้ค่าเดียวกัน (ใช้ `_lab_container` / pod spec ร่วมกัน)

## P6-8. เพดาน process ต่อ lab
fork bomb ใน lab เดียวทำให้ทั้งเครื่องสร้าง process ใหม่ไม่ได้ จึงจำกัดที่ **4096 process + thread** ต่อ pod (ห้องแลป) และต่อ container (AWS) เกินแล้ว lab นั้นได้ `Resource temporarily unavailable` ส่วนเครื่องยังทำงานปกติ

| ที่ | ตั้งตรงไหน |
|---|---|
| ห้องแลปและ master | `k3s_pod_max_pids` (role `k3s-server` / `k3s-agent`) → `pod-max-pids` ของ kubelet **ใช้กับทุก pod บนเครื่อง** รวม SkyPilot และ SIEM |
| AWS | `AWS_LAB_PIDS_LIMIT` ใน `session_service.py` → `docker run --pids-limit` |

- เปิดใช้: `ansible-playbook -i inventory.yml site.yml -K --tags k3s-server,k3s-agent` K3s จะ restart หนึ่งครั้งต่อเครื่อง ทำนอกคาบ
- **pod ที่รันอยู่ก่อน restart ยังไม่ถูกจำกัด** ต้องปิดแล้วเปิด lab / warm pod ใหม่
- ดูว่า lab ใช้จริงเท่าไหร่ก่อนลดค่า: `cat /sys/fs/cgroup/pids.current` ใน lab (Ubuntu 24.04 ใช้ cgroup v2)
- รอบเดียวกันนี้ปิดสิทธิ์อ่าน `/etc/rancher/k3s/k3s.yaml` ให้เหลือ root คนเดียว `kubectl` บน master ต้องใช้ `sudo`
