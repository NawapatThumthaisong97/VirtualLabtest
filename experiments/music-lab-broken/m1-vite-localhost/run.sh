#!/bin/bash
# เหมือน music-lab/skypilot/run.sh ทุกบรรทัด ยกเว้น Vite ไม่มี --host 0.0.0.0
set -e

cd /app/server
DATA_DIR=/data MUSIC_DIR=/data/music flask --app server run --host=0.0.0.0 --port=8080 --debug &

cd /app/client
VITE_PROXY_TARGET=http://localhost:8080 npm run dev -- --port 5173 &

PASSWORD="${IDE_PASSWORD:-musiclab}" code-server --bind-addr 0.0.0.0:8443 --auth password /app &

wait -n
exit $?
