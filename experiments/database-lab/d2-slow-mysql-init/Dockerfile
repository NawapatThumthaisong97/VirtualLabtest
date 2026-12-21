# D2 MySQL init ช้า (~110 วิ) แต่ Adminer พอร์ต 8080 เปิดขึ้นก่อนทันที
ARG BASE=vlab-test/db-d0-ok:1
FROM ${BASE}
COPY 02-slow.sql /docker-entrypoint-initdb.d/02-slow.sql
