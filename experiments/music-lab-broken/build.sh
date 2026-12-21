#!/bin/bash
# build.sh — build music-lab ตัวจริงเป็น base แล้ว build variant M0–M7 ทับ
#
#   ./build.sh                # build ทั้งชุด
#   ./build.sh m1-vite-localhost m3-crlf   # build เฉพาะตัวที่ระบุ (base build ให้ถ้ายังไม่มี)
#   SAVE=1 ./build.sh         # build แล้ว docker save เป็น out/<name>.tar (ไฟล์ที่อัปผ่านหน้าเว็บ)
#
# base = music-lab/skypilot/Dockerfile เดิมไม่แก้ / ทุก image เป็น linux/amd64 (ให้ผ่านขั้น validate ของ scanner)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
BASE="vlab-test/music-lab:base"
TAG="${TAG:-1}"
ALL=(m0-ok m1-vite-localhost m2-flask-port m3-crlf m4-slow-start m5-late-crash m6-zombie m7-entrypoint-mismatch)

names=("$@")
[ ${#names[@]} -eq 0 ] && names=("${ALL[@]}")

if [ "${REBUILD_BASE:-0}" = 1 ] || ! docker image inspect "$BASE" >/dev/null 2>&1; then
  echo "== base: $BASE (จาก music-lab/skypilot/Dockerfile)"
  docker build --platform linux/amd64 -t "$BASE" -f "$REPO/music-lab/skypilot/Dockerfile" "$REPO/music-lab"
fi

mkdir -p "$HERE/out"
for n in "${names[@]}"; do
  n="${n%/}"
  [ -f "$HERE/$n/Dockerfile" ] || { echo "!! ไม่มี variant $n" >&2; exit 1; }
  echo "== $n"
  docker build --platform linux/amd64 --build-arg BASE="$BASE" -t "vlab-test/music-lab-$n:$TAG" "$HERE/$n"
  if [ "${SAVE:-0}" = 1 ]; then
    docker save -o "$HERE/out/$n.tar" "vlab-test/music-lab-$n:$TAG"
    echo "   → out/$n.tar ($(du -h "$HERE/out/$n.tar" | cut -f1))"
  fi
done
