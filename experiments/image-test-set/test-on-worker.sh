#!/bin/bash
# test-on-worker.sh — "Running test" ด้วยมือ: รันทีละ image บน worker แล้วเก็บสัญญาณที่ระบบตรวจจะใช้ได้
#
#   ./test-on-worker.sh                 # ทั้งชุด A–F (ต้อง ./push-to-worker.sh ก่อน)
#   ./test-on-worker.sh c-localhost     # เฉพาะบางตัว
#   WAIT=10 ./test-on-worker.sh         # รอนานขึ้นก่อนสังเกต (ค่าเริ่ม 5 วินาที)
#
# รันทีละตัว (start → รอ → สังเกต → stop) เพราะใช้ host network ถ้ารันพร้อมกัน A กับ C จะแย่งพอร์ต 3001
#
# สัญญาณที่เก็บ (ยังไม่แปลผล — การแปลผลคือขั้นถัดไป):
#   สถานะ       RUNNING / EXITED
#   exit        exit code ถ้าดับ
#   ฟังอยู่ที่    address:port ที่ process ของ container ฟังจริง (ss บน worker)
#   ข้างใน       curl http://127.0.0.1:<พอร์ตที่ประกาศ> จากบน worker
#   ข้างนอก      curl http://<IP worker>:<พอร์ตที่ประกาศ> จาก ThinkPad (แบบที่นักศึกษาเปิด)
#   log         บรรทัดท้ายของ stdout/stderr
# ผลเก็บไว้ที่ results/<เวลา>.md ด้วย
set -euo pipefail
source "$(dirname "$0")/common.sh"

WAIT="${WAIT:-5}"
mkdir -p "$HERE/results"
OUT="$HERE/results/$(date +%Y%m%d-%H%M%S).md"

code() { [ "$1" = 000 ] && echo "✗" || echo "$1"; }

rows=()
for n in $(pick_images "$@"); do
  port=$(docker inspect --format '{{range $p, $_ := .Config.ExposedPorts}}{{$p}} {{end}}' "$(image_ref "$n")" \
         | awk '{print $1}' | cut -d/ -f1)
  port="${port:-3001}"
  echo "==> $n (พอร์ตที่ประกาศ $port) รอ ${WAIT} วินาที" >&2

  "$HERE/run-on-worker.sh" start "$n" >/dev/null
  sleep "$WAIT"

  inside=$(on_worker "
line=\$(\$C tasks ls | awk '\$1 == \"vt-$n\"')
pid=\$(echo \"\$line\" | awk '{print \$2}')
st=\$(echo \"\$line\" | awk '{print \$3}')
ex=-
if [ \"\$st\" != RUNNING ]; then
  st=EXITED
  # ctr บอก exit code ตอนลบ task เฉพาะตอนไม่ใช่ 0 (\"exit with non-zero exit code N\") ไม่บอก = 0
  ex=\$(\$C tasks delete vt-$n 2>&1 | grep -o 'exit code [0-9]*' | awk '{print \$3}')
  ex=\${ex:-0}
fi
listen=-
[ -n \"\$pid\" ] && [ \"\$st\" = RUNNING ] && listen=\$(ss -ltnpH | grep \"pid=\$pid,\" | awk '{print \$4}' | sort -u | paste -sd, -)
local=\$(curl -s -m2 -o /dev/null -w '%{http_code}' http://127.0.0.1:$port/ || true)
log=\$(tail -n1 \$LOG_DIR/$n.log 2>/dev/null | cut -c1-80 | tr '|' '/')
echo \"\$st|\$ex|\${listen:--}|\$local|\${log:-(ว่าง)}\"
")
  outside=$(curl -s -m2 -o /dev/null -w '%{http_code}' "http://$WORKER_IP:$port/" || true)

  "$HERE/run-on-worker.sh" stop "$n" >/dev/null

  IFS='|' read -r st ex listen local log <<<"$inside"
  rows+=("| $n | $port | $st | $ex | $listen | $(code "$local") | $(code "$outside") | \`$log\` |")
done

{
  echo "# ผลทดสอบบน worker $WORKER_IP — $(date '+%Y-%m-%d %H:%M') (รอ ${WAIT} วิ)"
  echo
  echo "| image | พอร์ตที่ประกาศ | สถานะ | exit | ฟังอยู่ที่ | ข้างใน | ข้างนอก | log ท้าย |"
  echo "|---|---|---|---|---|---|---|---|"
  printf '%s\n' "${rows[@]}"
} | tee "$OUT"
echo >&2; echo "บันทึกที่ ${OUT#$HERE/}" >&2
