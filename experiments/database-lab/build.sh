#!/bin/bash
# build.sh — build d0-ok เป็น base แล้ว build variant D1–D6 ทับ
#
#   ./build.sh                                    # build ทั้งชุด D0–D6
#   ./build.sh d1-bad-init-sql d3-adminer-localhost   # build เฉพาะตัวที่ระบุ
#   SAVE=1 ./build.sh                             # build แล้ว docker save เป็น out/<name>.tar
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TAG="${TAG:-1}"
BASE="vlab-test/db-d0-ok:$TAG"
VARIANTS=(
  d1-bad-init-sql
  d2-slow-mysql-init
  d3-adminer-localhost
  d4-readonly-student
  d5-hardcoded-secret
  d6-mysql-dead
)

names=("$@")
[ ${#names[@]} -eq 0 ] && names=(d0-ok "${VARIANTS[@]}")

mkdir -p "$HERE/out"

build_base() {
  echo "== d0-ok ($BASE)"
  docker build --platform linux/amd64 -t "$BASE" "$HERE/d0-ok"
}

if [ "${REBUILD_BASE:-0}" = 1 ] || ! docker image inspect "$BASE" >/dev/null 2>&1; then
  build_base
fi

for n in "${names[@]}"; do
  n="${n%/}"
  if [ "$n" = "d0-ok" ]; then
    [ "${REBUILD_BASE:-0}" = 1 ] || build_base
    img="$BASE"
  else
    [ -f "$HERE/$n/Dockerfile" ] || { echo "!! ไม่มี variant $n" >&2; exit 1; }
    img="vlab-test/db-$n:$TAG"
    echo "== $n ($img)"
    docker build --platform linux/amd64 --build-arg BASE="$BASE" -t "$img" "$HERE/$n"
  fi
  if [ "${SAVE:-0}" = 1 ]; then
    docker save -o "$HERE/out/$n.tar" "$img"
    echo "   -> out/$n.tar ($(du -h "$HERE/out/$n.tar" | cut -f1))"
  fi
done
