#!/bin/bash
# build.sh — build g0-ok เป็น base แล้ว build variant G1–G5 ทับ
#
#   ./build.sh                              # build ทั้งชุด G0–G5
#   ./build.sh g1-bad-harness g3-no-gcc     # build เฉพาะตัวที่ระบุ
#   SAVE=1 ./build.sh                       # build แล้ว docker save เป็น out/<name>.tar
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TAG="${TAG:-1}"
BASE="vlab-test/grader-g0-ok:$TAG"
VARIANTS=(
  g1-bad-harness
  g2-no-fork-limit
  g3-no-gcc
  g4-sample-only-test
  g5-no-sandbox
)

names=("$@")
[ ${#names[@]} -eq 0 ] && names=(g0-ok "${VARIANTS[@]}")

mkdir -p "$HERE/out"

build_base() {
  echo "== g0-ok ($BASE)"
  docker build --platform linux/amd64 -t "$BASE" "$HERE/g0-ok"
}

if [ "${REBUILD_BASE:-0}" = 1 ] || ! docker image inspect "$BASE" >/dev/null 2>&1; then
  build_base
fi

for n in "${names[@]}"; do
  n="${n%/}"
  if [ "$n" = "g0-ok" ]; then
    [ "${REBUILD_BASE:-0}" = 1 ] || build_base
    img="$BASE"
  else
    [ -f "$HERE/$n/Dockerfile" ] || { echo "!! ไม่มี variant $n" >&2; exit 1; }
    img="vlab-test/grader-$n:$TAG"
    echo "== $n ($img)"
    docker build --platform linux/amd64 --build-arg BASE="$BASE" -t "$img" "$HERE/$n"
  fi
  if [ "${SAVE:-0}" = 1 ]; then
    docker save -o "$HERE/out/$n.tar" "$img"
    echo "   -> out/$n.tar ($(du -h "$HERE/out/$n.tar" | cut -f1))"
  fi
done
