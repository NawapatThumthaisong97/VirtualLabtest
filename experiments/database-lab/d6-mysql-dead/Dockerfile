# D6 MySQL ตายตั้งแต่ตอนเปิด (config ผิด) แต่ Adminer พอร์ต 8080 ยังเปิดอยู่ (คล้าย M6)
ARG BASE=vlab-test/db-d0-ok:1
FROM ${BASE}
RUN echo "invalid-option-for-test = 1" >> /etc/mysql/conf.d/z-lab-local.cnf
