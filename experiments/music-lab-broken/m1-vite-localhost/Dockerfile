# M1 Vite ฟังแค่ localhost — vite.config.js ใช้ host: "localhost" (แบบ config ตั้งต้นของ Vite)
# 8080 กับ 8443 ใช้ได้ แต่ 5173 (หน้าเว็บที่นักศึกษาเปิด) เข้าจากข้างนอกไม่ได้ = พังบางส่วน
# (รอบแรกแค่เอา --host ออกจาก run.sh ไม่พัง เพราะ music-lab ตั้ง host: true ไว้ใน vite.config.js แล้ว)
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
COPY run.sh /run.sh
RUN chmod +x /run.sh \
    && sed -i 's/host: true,/host: "localhost",/' /app/client/vite.config.js \
    && grep -q 'host: "localhost"' /app/client/vite.config.js
