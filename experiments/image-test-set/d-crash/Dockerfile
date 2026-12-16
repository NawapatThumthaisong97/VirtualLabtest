# D ดับทันที — ขาดไลบรารี (ไม่ได้ pip install flask) จุดพังเดียว
FROM python:3.12-alpine
WORKDIR /srv
COPY app.py .
EXPOSE 3001
USER 1000
CMD ["python", "-u", "app.py"]
