# M3 run.sh มีปลายบรรทัดแบบ Windows (CRLF) — อาจารย์แก้ไฟล์บน Windows แล้ว build โดยไม่มี sed แปลง
# CRLF ใส่ตอน build (ไม่เก็บไฟล์ CRLF ใน git เพราะ git / editor อาจแปลงกลับเอง)
#   entrypoint "/bin/bash /run.sh" (ค่าในฟอร์ม) → bash: $'\r': command not found / cd: $'/app/server\r': No such file
#   entrypoint ว่าง (ใช้ CMD) → shebang "#!/bin/bash\r" หา interpreter ไม่เจอ
ARG BASE=vlab-test/music-lab:base
FROM ${BASE}
RUN sed -i 's/\r$//; s/$/\r/' /run.sh && chmod +x /run.sh
