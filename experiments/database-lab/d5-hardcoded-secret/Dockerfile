# D5 เผลอ hardcode รหัสผ่านตายตัวไว้ใน Dockerfile และ index.php
ARG BASE=vlab-test/db-d0-ok:1
FROM ${BASE}
ENV MYSQL_ROOT_PASSWORD=labpass \
    MYSQL_STUDENT_PASSWORD=labpass
RUN sed -i "s/getenv('MYSQL_PASSWORD') ?: ''/'labpass'/" /var/www/html/index.php \
    && grep -q "'labpass'" /var/www/html/index.php
