#!/bin/bash
# เหมือน music-lab/skypilot/run.sh ยกเว้น client ต้องเตรียมข้อมูล (จำลอง 90 วิ) + npm install ก่อน dev
set -e

cd /app/server
DATA_DIR=/data MUSIC_DIR=/data/music flask --app server run --host=0.0.0.0 --port=8080 --debug &

cd /app/client
( echo "client: preparing sample library (simulated slow init, ~${SLOW_INIT_SECONDS:-90}s) ..." \
  && sleep "${SLOW_INIT_SECONDS:-90}" \
  && npm install --no-audit --no-fund \
  && VITE_PROXY_TARGET=http://localhost:8080 npm run dev -- --host 0.0.0.0 --port 5173 ) &

PASSWORD="${IDE_PASSWORD:-musiclab}" code-server --bind-addr 0.0.0.0:8443 --auth password /app &

wait -n
exit $?
