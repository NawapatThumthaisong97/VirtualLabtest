FROM python:3.12-slim

# ติดตั้ง C compiler (gcc) + prlimit (util-linux) + tini (reap zombie) แล้วล้าง cache เพื่อลดขนาด Image
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libc6-dev util-linux tini \
    && rm -rf /var/lib/apt/lists/*

# user สำหรับคอมไพล์/รันโค้ดนักเรียนโดยเฉพาะ (ไม่มี shell, ไม่มี home)
RUN groupadd -g 1001 runner \
    && useradd -u 1001 -g 1001 -M -s /usr/sbin/nologin runner

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py index.html ./

# โจทย์ตัวอย่าง + โฟลเดอร์เก็บประวัติการส่ง: เป็นของ root สิทธิ์ 700 เพื่อให้ user runner อ่านไม่ได้
COPY problems/ /problems/
RUN mkdir -p /data \
    && chown -R root:root /problems /data \
    && chmod 700 /problems /data \
    && chmod 600 /problems/*

# เว็บแอปรันเป็น root เพื่อสลับ uid ไปรันโค้ดนักเรียน
# ให้ระบบหลักรันด้วย --cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add KILL
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health')" || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080"]
