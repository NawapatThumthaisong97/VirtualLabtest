# M2 Flask ฟังพอร์ต default (5000) แต่ EXPOSE / ฟอร์มยังเป็น 8080
# EXPOSE ตรงกับฟอร์ม → scan ไม่ได้แม้แต่ warning / หน้าเว็บ (5173) เปิดได้ แต่เรียก API ไม่ได้
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
COPY run.sh /run.sh
RUN chmod +x /run.sh
