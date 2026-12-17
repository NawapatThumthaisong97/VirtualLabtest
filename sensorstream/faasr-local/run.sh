#!/bin/sh
# รัน workflow หนึ่งรอบด้วย FaaSr local อ่าน data/raw เขียน data/out (run.sh test = รันเทสของฟังก์ชัน R)
set -eu
cd "$(dirname "$0")/.."
raw=$(realpath -m "${RAW_DIR:-data/raw}")
out=$(realpath -m "${OUT_DIR:-data/out}")
mkdir -p "$raw" "$out"
exec docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$raw:/raw:ro" -v "$out:/out" -v "$PWD/functions:/functions:ro" \
  -v "$PWD/workflows/teddy-bear-watch.json:/workflow.json:ro" \
  sensorstream-faasr-local:2.0.0 "$@"
