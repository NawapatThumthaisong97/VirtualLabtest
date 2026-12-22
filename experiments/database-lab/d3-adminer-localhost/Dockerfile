# D3 Adminer ฟังแค่ 127.0.0.1:8080 แทน 0.0.0.0:8080 (คล้าย M1)
ARG BASE=vlab-test/db-d0-ok:1
FROM ${BASE}
RUN sed -i 's/0\.0\.0\.0:8080/127.0.0.1:8080/' /etc/supervisor/conf.d/supervisord.conf \
    && grep -q '127.0.0.1:8080' /etc/supervisor/conf.d/supervisord.conf
