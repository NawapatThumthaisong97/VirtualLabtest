#!/bin/bash
set -euo pipefail

# ตรวจสอบรหัสผ่านของนักเรียน (ไม่ฝังรหัสตายตัวใน Image)
if [ -z "${MYSQL_STUDENT_PASSWORD:-}" ]; then
  echo "ERROR: กรุณากำหนดตัวแปร MYSQL_STUDENT_PASSWORD ก่อนรัน Container" >&2
  exit 1
fi

export MYSQL_DATABASE="${MYSQL_DATABASE:-lab_db}"
export MYSQL_USER="${MYSQL_STUDENT_USER:-student}"
export MYSQL_PASSWORD="${MYSQL_STUDENT_PASSWORD}"
export ADMINER_AUTO_LOGIN="${ADMINER_AUTO_LOGIN:-false}"

# ถ้าไม่ได้กำหนดรหัส root ให้สุ่มอัตโนมัติ (ไม่เปิดเผยให้นักเรียน)
if [ -z "${MYSQL_ROOT_PASSWORD:-}" ]; then
  export MYSQL_RANDOM_ROOT_PASSWORD="1"
fi

exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
