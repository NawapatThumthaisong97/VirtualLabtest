FROM python:3.12.16-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r /app/requirements.txt \
 && groupadd -g 1883 mosquitto && useradd -u 1883 -g 1883 -M -s /usr/sbin/nologin mosquitto \
 && mkdir /control && chown 1883:1883 /control && chmod 755 /control
COPY agent.py /app/
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
# uid เดียวกับ mosquitto ในอีก container จะได้อ่าน passwd (0600) ได้
USER 1883:1883
CMD ["python", "/app/agent.py"]
