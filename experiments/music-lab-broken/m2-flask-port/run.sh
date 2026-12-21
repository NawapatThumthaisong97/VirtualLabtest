#!/bin/bash
# เหมือน music-lab/skypilot/run.sh ยกเว้น flask ไม่ได้ใส่ --port (ฟัง 5000)
set -e

cd /app/server
DATA_DIR=/data MUSIC_DIR=/data/music flask --app server run --host=0.0.0.0 --debug &

cd /app/client
VITE_PROXY_TARGET=http://localhost:8080 npm run dev -- --host 0.0.0.0 --port 5173 &

PASSWORD="${IDE_PASSWORD:-musiclab}" code-server --bind-addr 0.0.0.0:8443 --auth password /app &

wait -n
exit $?
