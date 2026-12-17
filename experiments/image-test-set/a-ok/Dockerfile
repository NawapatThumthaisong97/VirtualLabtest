# A ปกติ — ตัวเทียบ: ฟังทุก interface ที่พอร์ตที่ประกาศ ไม่ใช้ root
FROM python:3.12-alpine
WORKDIR /srv
EXPOSE 3001
USER 1000
CMD ["python", "-u", "-m", "http.server", "3001", "--bind", "0.0.0.0"]
