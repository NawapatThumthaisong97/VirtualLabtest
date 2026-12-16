#!/bin/bash
# flask ต้องมี MUSIC_API_KEY (ไม่มี → ล้ม) และ script ไม่ดับตามเมื่อ process ลูกตาย
cd /app/server
( : "${MUSIC_API_KEY:?MUSIC_API_KEY is not set (add it in the lab image env vars)}"
  DATA_DIR=/data MUSIC_DIR=/data/music exec flask --app server run --host=0.0.0.0 --port=8080 --debug ) &

cd /app/client
VITE_PROXY_TARGET=http://localhost:8080 npm run dev -- --host 0.0.0.0 --port 5173 &

PASSWORD="${IDE_PASSWORD:-musiclab}" code-server --bind-addr 0.0.0.0:8443 --auth password /app &

sleep infinity
