# M4 เปิดช้า — ไม่ได้ bake node_modules ไว้ ไป npm install ตอน container เริ่ม + ขั้นเตรียมข้อมูลที่ช้า
# ใช้ได้จริงแต่ 5173 ต้องรอ ~90 วิ (และต้องมีเน็ตออกไป npm registry)
# ทดสอบว่า "รอกี่วินาทีถึงจะตัดสิน" ของ smoke test สั้นไปไหม / ถ้าปิดเน็ตขาออก จะพังแทนช้า
#
# ลบ /root/.npm ด้วย: base มี npm cache ค้างจากตอน build ทำให้ install เสร็จใน 0.7 วิแบบไม่ใช้เน็ต (เจอรอบแรก)
# client ของ music-lab มีแค่ 63 package ติดตั้งจากเน็ตก็ไม่กี่วิ → run.sh จำลองขั้นเตรียมข้อมูล 90 วิเพิ่ม
# (แทนงานจริงอย่างโหลด dataset / สร้าง cache ตอนเปิด)
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
RUN rm -rf /app/client/node_modules /root/.npm
COPY run.sh /run.sh
RUN chmod +x /run.sh
