# F ต้องใช้ root — เครื่องอาจารย์รันเป็น root เขียน /etc ได้ แต่ image ตั้ง USER 1000 (จุดพังเดียว)
FROM python:3.12-alpine
WORKDIR /srv
EXPOSE 3001
USER 1000
CMD ["sh", "-c", "echo port=3001 > /etc/app.conf && exec python -u -m http.server 3001 --bind 0.0.0.0"]
