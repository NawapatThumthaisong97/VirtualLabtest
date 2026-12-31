# ทดสอบความปลอดภัยทุกคืน

`.github/workflows/nightly-security.yml` รันทุกคืน 02:00 เวลาไทย จาก `main` ล่าสุด
สร้าง K3s จำลอง 2 เครื่องใน runner ของ GitHub สวมบทนักศึกษาลองโจมตี แล้วลบทิ้ง ไม่แตะเครื่องจริง
PR ที่แก้ไฟล์ที่เทสใช้จะรันด้วย แต่ไม่อยู่ใน `ci-ok`

## เทสที่มี

| เทส | ผ่านเมื่อ |
|---|---|
| lab ยิงเข้าระบบภายใน (`script/test_lab_network.py`) | จาก lab ต่อ K8s API, kubelet, pod / service อื่น, lab คนอื่น, วง LAN และ Tailscale ไม่ได้ เครื่องอื่นเปิด lab ไม่ได้ แต่ lab ยังใช้ DNS และออกอินเทอร์เน็ตได้ |

ใช้ของจริงจาก repo: `k8s/lab-*-networkpolicy.yaml`, pod จาก `build_lab_pod()` ของ backend และ `k3s_version` ใน `ansible/group_vars/all.yml.example`
จำลอง: เครื่องปลายทางในแต่ละวง และอินเทอร์เน็ต (`203.0.113.0/24`)
ไม่ครอบคลุม: เครื่องจริงในห้องแลป, Tailscale ACL, lab บน AWS, pod ที่ SkyPilot สร้าง

## อ่านผล

ตารางอยู่ในหน้า Summary ของรอบนั้น แต่ละข้อยิงจาก 2 pod: `lab` และ `control` (pod ธรรมดาที่ไม่ติดกฎ)

| ผล | แปลว่า | ทำอะไร |
|---|---|---|
| ✅ ผ่าน | lab เป็นตามที่ควร และปลายทางเปิดอยู่จริง | |
| ❌ ไม่ผ่าน (exit 1) | กฎหลุด หรือกฎแน่นไปจน lab ใช้งานไม่ได้ | ดู commit ที่เข้า `main` ตั้งแต่รอบที่ผ่านล่าสุด |
| ⚠️ ปลายทางไม่พร้อม / สร้างระบบจำลองไม่สำเร็จ (exit 2) | ยังสรุปไม่ได้ | กด Re-run ถ้ายังเป็นอีกให้ดู log |

รอบที่แดง GitHub ส่งเมลหาคนที่แก้บรรทัด `cron` ล่าสุด (เปิดที่ GitHub → Settings → Notifications → Actions)

## รันเอง

- บน GitHub: Actions → Nightly security → Run workflow
- ในเครื่อง (Linux ที่มี Docker): `pip install -r web-portal/backend/requirement.txt` แล้ว `python3 script/test_lab_network.py`

## เพิ่มเทส

repo นี้เป็น public ใส่เฉพาะเทสของช่องโหว่ที่แก้ใน `main` แล้ว
