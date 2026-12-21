FROM mysql:8.0-debian

# Pin เวอร์ชัน Adminer (MySQL-only)
ARG ADMINER_VERSION=6.3.2

# ติดตั้ง PHP (CLI + mysqli) และ supervisord สำหรับรัน MySQL + Adminer ใน Container เดียว
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    php-cli \
    php-mysqli \
    supervisor \
    && rm -rf /var/lib/apt/lists/*

# ดาวน์โหลด Adminer เวอร์ชันที่ระบุ (MySQL-only) ไว้ใน Image เพื่อรันแบบ Offline ได้
RUN mkdir -p /var/www/html \
    && curl -fsSL "https://github.com/vrana/adminer/releases/download/v${ADMINER_VERSION}/adminer-${ADMINER_VERSION}-mysql.php" \
       -o /var/www/html/adminer.php

# คอนฟิก MySQL ให้ฟังเฉพาะ 127.0.0.1 และปิดฟีเจอร์อ่าน/เขียนไฟล์
COPY my-local.cnf /etc/mysql/conf.d/z-lab-local.cnf
RUN chmod 644 /etc/mysql/conf.d/z-lab-local.cnf

# คอนฟิก Adminer Wrapper + Router
COPY www/index.php www/router.php /var/www/html/
RUN chown -R root:www-data /var/www/html \
    && chmod 644 /var/www/html/*.php

# ข้อมูลตัวอย่างเริ่มต้น (ครูสามารถ override โดย mount ที่ /docker-entrypoint-initdb.d:ro)
COPY init/ /docker-entrypoint-initdb.d/

# คอนฟิก supervisord และ entrypoint
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY entrypoint.sh /usr/local/bin/lab-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/lab-entrypoint.sh \
    && chmod +x /usr/local/bin/lab-entrypoint.sh

# เปิดเฉพาะพอร์ตเว็บ Adminer (ไม่เปิด 3306)
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=45s --retries=6 \
  CMD curl -fsS http://127.0.0.1:8080/health || exit 1

ENTRYPOINT ["/usr/local/bin/lab-entrypoint.sh"]
