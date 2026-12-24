# G5 รันโค้ดนักศึกษาด้วย user เดียวกับเว็บแอป และไม่ล็อกสิทธิ์ /problems /data
ARG BASE=vlab-test/grader-g0-ok:1
FROM ${BASE}
RUN sed -i 's/user=RUNNER_UID, group=RUNNER_GID, extra_groups=\[\],/# sandbox disabled for G5 test/' /app/app.py \
    && chmod -R a+rX /problems /data \
    && grep -q 'sandbox disabled for G5 test' /app/app.py
