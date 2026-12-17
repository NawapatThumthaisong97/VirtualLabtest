# M7 image ใช้ /start.sh แต่ฟอร์ม Create lab ใส่ entrypoint "/bin/bash /run.sh" ให้เป็นค่าเริ่มต้น
# entrypoint ว่าง (ใช้ CMD ของ image) = ใช้ได้ปกติ / ค่าเริ่มต้นในฟอร์ม = /run.sh: No such file → exit 127
# พังเพราะ "ค่าที่กรอก" ไม่ใช่เพราะ image
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
RUN mv /run.sh /start.sh
CMD ["/start.sh"]
