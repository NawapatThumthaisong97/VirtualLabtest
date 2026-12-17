# B พอร์ตไม่ตรง — ประกาศ 3001 แต่แอปฟัง 3000 (จุดพังเดียว)
FROM python:3.12-alpine
WORKDIR /srv
EXPOSE 3001
USER 1000
CMD ["python", "-u", "-m", "http.server", "3000", "--bind", "0.0.0.0"]
