# M6 container ยัง Running แต่ API ตายไปแล้ว
# server ต้องการ env MUSIC_API_KEY ที่อาจารย์ไม่ได้กรอกในฟอร์ม → flask ล้มทันที
# แต่ run.sh จบด้วย sleep infinity (แทน wait -n) → pod ขึ้น Running / 5173 กับ 8443 ใช้ได้ / 8080 ไม่มีใครฟัง
# สถานะ pod อย่างเดียวหลอกได้
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
COPY run.sh /run.sh
RUN chmod +x /run.sh
