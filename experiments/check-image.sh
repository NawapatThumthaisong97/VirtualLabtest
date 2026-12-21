#!/bin/bash
# check-image.sh — ลองเปิด lab image ในเครื่องตัวเอง แล้วดูว่านักศึกษาจะใช้ได้จริงไหม (ใช้แค่ Docker)
#
#   ./check-image.sh <image> <พอร์ต,พอร์ต>
#   ./check-image.sh my-db-lab:1 8443,5432
#
# ตัวเลือก (ใส่ไว้หน้าคำสั่ง)
#   ENTRY="/bin/bash /run.sh"   คำสั่งเปิดที่จะกรอกในหน้าเว็บ (ไม่ใส่ = ใช้ CMD ของ image)
#   GRADER="python3 /grader/grade.py"   คำสั่งตรวจ รันใน container หลังพอร์ตขึ้นครบ
#   WAIT=120   รอให้พอร์ตขึ้นครบไม่เกินกี่วินาที
#   HOLD=70    พอร์ตครบแล้วเฝ้าต่ออีกกี่วินาที (จับตัวที่ดับทีหลัง)
#   DOCKER_ARGS="-e KEY=value"   ส่งให้ docker run เพิ่ม
#
# เปิดแบบเดียวกับ lab จริง: command = /bin/sh -c "<ENTRY>" และเคาะพอร์ตจากนอก container (container อีกตัวใน network เดียวกัน)
# ไม่เคาะผ่าน localhost ของเครื่องเรา เพราะ Docker รับสายแทนแอปได้ ทำให้ตัวที่พังดูเหมือนผ่าน
# จบด้วย exit 0 = ผ่าน / 1 = ไม่ผ่าน
set -uo pipefail

[ $# -eq 2 ] || { sed -n '2,14p' "$0"; exit 2; }
IMAGE="$1"; PORTS="${2//,/ }"
ENTRY="${ENTRY:-}"; GRADER="${GRADER:-}"; WAIT="${WAIT:-120}"; HOLD="${HOLD:-70}"
ID="vlab-check-$$"; LAB="$ID-lab"; PROBE="$ID-probe"
FAIL=0
ok()   { echo "✅ $*"; }
bad()  { echo "❌ $*"; FAIL=1; }
warn() { echo "⚠️  $*"; }
cleanup() { docker rm -f "$LAB" "$PROBE" >/dev/null 2>&1; docker network rm "$ID" >/dev/null 2>&1; }
trap cleanup EXIT

docker image inspect "$IMAGE" >/dev/null 2>&1 || { echo "ไม่มี image $IMAGE ในเครื่อง (docker build ก่อน)"; exit 2; }

echo "== 1. ดูตัว image"
arch=$(docker image inspect -f '{{.Os}}/{{.Architecture}}' "$IMAGE")
[ "$arch" = linux/amd64 ] && ok "เป็น linux/amd64" || bad "เป็น $arch ต้อง build ด้วย --platform linux/amd64"
exposed=" $(docker image inspect -f '{{range $p, $_ := .Config.ExposedPorts}}{{$p}} {{end}}' "$IMAGE")"
for p in $PORTS; do
  case "$exposed" in *" $p/tcp "*) ;; *) warn "พอร์ต $p ไม่มีใน EXPOSE ของ Dockerfile" ;; esac
done

echo "== 2. เปิด lab แล้วรอพอร์ต $PORTS (ไม่เกิน ${WAIT} วิ)"
docker network create "$ID" >/dev/null || exit 2
docker run -d --name "$PROBE" --network "$ID" alpine:3.20 sleep 3600 >/dev/null || exit 2
if [ -n "$ENTRY" ]; then
  # shellcheck disable=SC2086
  docker run -d --name "$LAB" --network "$ID" ${DOCKER_ARGS:-} --entrypoint /bin/sh "$IMAGE" -c "$ENTRY" >/dev/null
else
  # shellcheck disable=SC2086
  docker run -d --name "$LAB" --network "$ID" ${DOCKER_ARGS:-} "$IMAGE" >/dev/null
fi

alive()  { [ "$(docker inspect -f '{{.State.Running}}' "$LAB" 2>/dev/null)" = true ]; }
closed() { local p out=""; for p in $PORTS; do docker exec "$PROBE" nc -z -w 2 "$LAB" "$p" >/dev/null 2>&1 || out="$out $p"; done; echo "$out"; }
# พอร์ตที่มีคนฟังจริงใน container อ่านจาก /proc (image เล็กอาจไม่มี ss) → "L 3001" = ฟังแค่ localhost, "A 3000" = ฟังทุกทาง
listening() {
  docker exec "$LAB" cat /proc/net/tcp /proc/net/tcp6 2>/dev/null | awk '$4=="0A"{print $2}' | sort -u | while IFS=: read -r ip port; do
    case "$ip" in 0100007F|00000000000000000000000001000000) echo "L $((16#$port))" ;; 0B00007F) ;; *) echo "A $((16#$port))" ;; esac
  done
}
# หลาย process เขียน log ปนกัน ต้นเหตุมักไม่อยู่บรรทัดท้าย จึงดึงบรรทัดที่มีคำว่า error ออกมาก่อน
show_log() {
  echo "--- บรรทัดที่น่าสงสัย"
  docker logs "$LAB" 2>&1 | tr -d '\r' | grep -iE 'error|fatal|traceback|not set|no such file|denied|exception' | head -8 | cut -c1-200
  echo "--- log ท้าย"; docker logs --tail 10 "$LAB" 2>&1 | tr -d '\r' | cut -c1-200; echo "---"
}
died() {
  local code; code=$(docker inspect -f '{{.State.ExitCode}}' "$LAB")
  bad "lab ดับ$1 (exit $code)"
  show_log
  case "$code" in 0) echo "   มักเกิดจาก: ไม่มีคำสั่งที่รันค้างไว้ script จบแล้ว container ก็ดับ" ;;
    2|126|127|255) echo "   มักเกิดจาก: คำสั่งเปิดผิดชื่อไฟล์ หรือ script เซฟแบบ Windows (CRLF)" ;; esac
}

start=$(date +%s); left="$PORTS"
while alive; do
  left=$(closed); [ -z "$left" ] && break
  [ $(( $(date +%s) - start )) -ge "$WAIT" ] && break
  sleep 2
done
took=$(( $(date +%s) - start ))

if ! alive; then
  died "ตอนเปิด"
elif [ -n "$left" ]; then
  seen=$(listening)
  for p in $left; do
    if echo "$seen" | grep -qx "L $p"; then bad "พอร์ต $p ฟังแค่ localhost ให้เปลี่ยนเป็น 0.0.0.0"
    else bad "พอร์ต $p ไม่มีใครฟัง (ที่เปิดอยู่จริง: $(echo "$seen" | awk '{print $2}' | sort -nu | paste -sd' ' -))"; fi
  done
  show_log
else
  ok "พอร์ตขึ้นครบใน ${took} วิ"
  [ "$took" -gt 60 ] && warn "เปิดช้ากว่า 1 นาที นักศึกษาอาจนึกว่าพัง"

  if [ -n "$GRADER" ]; then
    echo "== 3. รัน grader: $GRADER"
    docker exec "$LAB" /bin/sh -c "$GRADER"; code=$?
    echo "   grader จบด้วย exit $code (ดูเองว่าคะแนนตรงที่ควรได้ไหม)"
    case "$code" in 126|127) bad "รัน grader ไม่ได้ เช็ก path" ;; esac
  fi

  echo "== 4. เฝ้าต่ออีก ${HOLD} วิ"
  end=$(( $(date +%s) + HOLD ))
  while alive && [ "$(date +%s)" -lt "$end" ]; do sleep 2; done
  if ! alive; then died "ทีหลัง"
  else left=$(closed); [ -z "$left" ] && ok "ยังอยู่ครบทุกพอร์ต" || { bad "พอร์ตหลุดไป:$left"; show_log; }; fi
fi

echo
[ "$FAIL" = 0 ] && echo "ผล: ✅ ผ่าน" || echo "ผล: ❌ ไม่ผ่าน"
exit "$FAIL"
