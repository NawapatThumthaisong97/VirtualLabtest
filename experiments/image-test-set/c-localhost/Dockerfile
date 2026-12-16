# C ฟังแค่ localhost — รันได้ ไม่มี error แต่เข้าจากข้างนอกไม่ได้ (จุดพังเดียว)
FROM python:3.12-alpine
WORKDIR /srv
EXPOSE 3001
USER 1000
CMD ["python", "-u", "-m", "http.server", "3001", "--bind", "127.0.0.1"]
