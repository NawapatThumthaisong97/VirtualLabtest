#!/bin/bash
# push-to-worker.sh — build image บน ThinkPad แล้วส่งตรงเข้า containerd ของ worker (ไม่ผ่าน registry)
#
#   ./push-to-worker.sh                 # ทั้งชุด A–F
#   ./push-to-worker.sh a-ok d-crash    # เฉพาะบางตัว
#
# ขั้น: docker build → docker save เป็น .tar → scp ไป /tmp ของ worker → k3s ctr images import → ลบ .tar
# พิมพ์ขนาด image และเวลาที่ใช้ส่ง (ตัวแปรตามข้อ "ขนาด image / เวลา pull" ใน doc)
set -euo pipefail
source "$(dirname "$0")/common.sh"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

printf '%-18s %8s %8s %8s\n' IMAGE SIZE SEND IMPORT
for n in $(pick_images "$@"); do
  docker build -q -t "$(image_ref "$n")" "$HERE/$n" >/dev/null || die "build $n ไม่ผ่าน"
  docker save "$(image_ref "$n")" -o "$TMP/$n.tar"
  size=$(du -h "$TMP/$n.tar" | cut -f1)

  t0=$(date +%s.%N)
  scp -q -o BatchMode=yes "$TMP/$n.tar" "$WORKER:/tmp/vlab-test-$n.tar"
  t1=$(date +%s.%N)
  on_worker "\$C images import /tmp/vlab-test-$n.tar >/dev/null; rm -f /tmp/vlab-test-$n.tar"
  t2=$(date +%s.%N)

  printf '%-18s %8s %7.1fs %7.1fs\n' "$n" "$size" "$(echo "$t1 - $t0" | bc)" "$(echo "$t2 - $t1" | bc)"
done
