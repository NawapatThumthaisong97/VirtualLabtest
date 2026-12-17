# M5 พังทีหลัง — ทุกพอร์ตใช้ได้ตอนเปิด แต่ process เบื้องหลังล้มที่ ~60 วิ แล้ว wait -n ดับทั้ง container
# k8s restart → ใช้ได้อีก 60 วิ → ดับ → CrashLoopBackOff (นักศึกษาเห็น "ใช้ได้แป๊บเดียวแล้วหลุด")
# smoke test ที่ดูแค่ 30 วิ จะให้ผ่าน
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
COPY run.sh /run.sh
RUN chmod +x /run.sh
