# G2 ลืมจำกัด Fork bomb (--nproc=64 และไม่ใช้ tini เป็น PID 1)
ARG BASE=vlab-test/grader-g0-ok:1
FROM ${BASE}
RUN sed -i 's/nproc=1)/nproc=64)/' /app/app.py \
    && grep -q 'nproc=64)' /app/app.py
ENTRYPOINT []
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080"]
