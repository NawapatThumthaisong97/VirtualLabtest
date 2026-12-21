# D1 .sql ของครูพิมพ์ผิดท้ายไฟล์ (ตารางแรก ๆ สร้างได้ แต่ตารางหลัง ๆ พัง)
ARG BASE=vlab-test/db-d0-ok:1
FROM ${BASE}
COPY 01-sample.sql /docker-entrypoint-initdb.d/01-sample.sql
