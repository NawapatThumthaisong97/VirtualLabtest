# web-prototype — หน้าเว็บจำลองของดีไซน์ใหม่

หน้าเว็บที่คลิกได้จริงของดีไซน์ใหม่ทั้งฝั่งอาจารย์และนักศึกษา ใช้ดูหน้าตาและ flow ก่อนตัดสินใจว่าจะย้ายอะไรเข้าเว็บจริง
ข้อมูลทุกตัวเป็นตัวอย่าง ไม่เรียก backend ไม่มี login และแยกจาก `web-portal/` ทั้งหมด

| หน้า | URL |
|---|---|
| อาจารย์ | `/#/` |
| นักศึกษา | `/#/student` |

## รัน

```bash
# แก้หน้าแล้วเห็นผลทันที
npm ci && npm run dev            # http://localhost:5173

# แบบเดียวกับที่รันบน webservice
docker compose up -d --build     # http://localhost:8091
docker compose down              # เอาออก
```

บน webservice ตั้ง `BIND_IP` เป็น Tailscale IP ของเครื่อง เปลี่ยนพอร์ตด้วย `PROTOTYPE_PORT`
(ค่าเริ่มต้น 8091 เพราะ 8090 บน VM มี `admin_monitor_preview` ใช้อยู่)

## ควรรู้

- โค้ดใน `src/pages` แปลงอัตโนมัติจากไฟล์ดีไซน์ (class component + inline style) ใช้เป็นแบบอ้างอิง ไม่ใช่โค้ดที่จะยกเข้าเว็บจริงตรง ๆ
- "วันนี้" ถูกตั้งตายตัวเป็น 17 ธ.ค. 2026 13:05 เพื่อให้ lab ตัวอย่างเปิดอยู่
- เมนู Courses management, Market place และช่องค้นหายังกดแล้วไม่มีอะไรเกิดขึ้น
- ตารางเทียบกับเว็บเดิม: [docs/UI_REDESIGN.md](../docs/UI_REDESIGN.md)
