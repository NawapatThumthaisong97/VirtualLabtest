#!/bin/bash
# check-local.sh — smoke test แบบหยาบบน ThinkPad: รัน variant ด้วย docker แบบเดียวกับ lab pod แล้วดูอาการ
#
#   ./check-local.sh                       # ทุกตัว, entrypoint "/bin/bash /run.sh" (ค่าเริ่มต้นในฟอร์ม Create lab)
#   ENTRY= ./check-local.sh m7-entrypoint-mismatch   # entrypoint ว่าง = ใช้ CMD ของ image
#   WAIT=90 ./check-local.sh m5-late-crash           # รอนานขึ้น (default 30 วิ)
#
# เลียนแบบ _lab_container (warm_pod_service.py): command = ["/bin/sh","-c",<entrypoint>], env IDE_PASSWORD,
# ไม่มี securityContext / limit / probe, ไม่ต่อ stdin (-d) — ยิงพอร์ตผ่าน IP ของ container (ไม่ใช่ localhost)
# ต่างจากของจริง: docker bridge ไม่ใช่ k8s / ไม่มี restart อัตโนมัติ (M5 จะเห็นเป็น EXITED แทน CrashLoop)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TAG="${TAG:-1}"
WAIT="${WAIT:-30}"
ENTRY="${ENTRY-/bin/bash /run.sh}"
PORTS=(8080 5173 8443)
ALL=(m0-ok m1-vite-localhost m2-flask-port m3-crlf m4-slow-start m5-late-crash m6-zombie m7-entrypoint-mismatch)

names=("$@")
[ ${#names[@]} -eq 0 ] && names=("${ALL[@]}")

mkdir -p "$HERE/results"
OUT="$HERE/results/$(date +%Y%m%d-%H%M%S).md"
{
  echo "# check-local $(date '+%F %T') — entrypoint: \`${ENTRY:-<ว่าง = CMD ของ image>}\`, รอ ${WAIT} วิ"
  echo
  echo "| image | สถานะ | exit | $(printf '%s | ' "${PORTS[@]}")log ท้าย |"
  echo "|---|---|---|$(printf -- '---|%.0s' "${PORTS[@]}")---|"
} > "$OUT"

for n in "${names[@]}"; do
  n="${n%/}"
  img="vlab-test/music-lab-$n:$TAG"
  docker image inspect "$img" >/dev/null 2>&1 || { echo "!! ยังไม่ได้ build $img (./build.sh $n)" >&2; continue; }
  c="mlb-$n"
  docker rm -f "$c" >/dev/null 2>&1
  if [ -n "$ENTRY" ]; then
    docker run -d --name "$c" -e IDE_PASSWORD=musiclab --entrypoint /bin/sh "$img" -c "$ENTRY" >/dev/null
  else
    docker run -d --name "$c" -e IDE_PASSWORD=musiclab "$img" >/dev/null
  fi
  echo "== $n: รอ ${WAIT} วิ" >&2
  sleep "$WAIT"

  state=$(docker inspect -f '{{.State.Status}}' "$c")
  code=$(docker inspect -f '{{.State.ExitCode}}' "$c")
  [ "$state" = running ] && code="-"
  ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$c")
  cells=""
  for p in "${PORTS[@]}"; do
    if [ -n "$ip" ] && r=$(curl -s -o /dev/null -m 3 -w '%{http_code}' "http://$ip:$p/") && [ "$r" != 000 ]; then
      cells+="$r | "
    else
      cells+="✗ | "
    fi
  done
  last=$(docker logs --tail 3 "$c" 2>&1 | tr -d '\r' | grep -v '^\s*$' | tail -1 | cut -c1-110 | sed 's/|/\\|/g')
  echo "| $n | $state | $code | $cells\`${last:-(ว่าง)}\` |" >> "$OUT"
  docker rm -f "$c" >/dev/null
done

cat "$OUT"
echo "→ $OUT" >&2
