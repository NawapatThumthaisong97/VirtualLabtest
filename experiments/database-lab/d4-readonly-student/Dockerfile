# D4 ให้ user student มีสิทธิ์แค่ SELECT (ทำ INSERT / CREATE TABLE ไม่ได้)
ARG BASE=vlab-test/db-d0-ok:1
FROM ${BASE}
COPY 02-readonly.sql /docker-entrypoint-initdb.d/02-readonly.sql
