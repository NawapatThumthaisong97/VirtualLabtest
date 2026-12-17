#!/bin/bash
# run-on-worker.sh — เปิด / ปิด container ทดสอบบน worker ด้วย ctr (ไม่ผ่าน k8s)
#
#   ./run-on-worker.sh start [ชื่อ...]   # ไม่ใส่ชื่อ = ทั้งชุด
#   ./run-on-worker.sh stop  [ชื่อ...]   # kill + ลบ container + ลบ log
#
# ใช้ ctr run -d (ไม่ต่อ stdin เหมือน pod ของ k8s) — ห้ามรัน foreground: ctr จะต่อ stdin ค้างไว้
# แล้ว image ที่ CMD เป็น /bin/sh (E) จะนั่งรอ input แทนที่จะจบ (เจอจริง 2026-12-08)
# exit code อ่านตอน tasks delete ใน test-on-worker.sh (ctr บอกเฉพาะตอนไม่ใช่ 0)
# --net-host: แอปเปิดพอร์ตบน IP ของ worker ตรง ๆ (ยังไม่ใช่ network ของ pod)
# ไม่มี restart อัตโนมัติ — ตัวที่ดับจะดับครั้งเดียว (อาการรีสตาร์ตวนต้องดูตอนรันเป็น pod)
set -euo pipefail
source "$(dirname "$0")/common.sh"

action="${1:-}"; shift || true
names=$(pick_images "$@")

case "$action" in
  start)
    script="mkdir -p \$LOG_DIR"
    for n in $names; do
      script+="
if \$C tasks ls -q | grep -qx vt-$n; then
  echo 'vt-$n รันอยู่แล้ว (stop ก่อน)'
else
  \$C containers rm vt-$n >/dev/null 2>&1 || true
  rm -f \$LOG_DIR/$n.log
  \$C run -d --net-host --log-uri file://\$LOG_DIR/$n.log $(ctr_ref "$n") vt-$n >/dev/null
  echo 'start vt-$n'
fi"
    done
    on_worker "$script"
    ;;
  stop)
    script=""
    for n in $names; do
      script+="
\$C tasks kill -s KILL vt-$n >/dev/null 2>&1 || true"
    done
    script+="
sleep 2"
    for n in $names; do
      script+="
\$C tasks delete vt-$n >/dev/null 2>&1 || true
\$C containers rm vt-$n >/dev/null 2>&1 || true
rm -f \$LOG_DIR/$n.log
echo 'stop vt-$n'"
    done
    on_worker "$script"
    ;;
  *) die "ใช้: $0 start|stop [ชื่อ...]" ;;
esac
