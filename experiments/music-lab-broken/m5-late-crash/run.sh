#!/bin/bash
# เหมือน music-lab/skypilot/run.sh + process ที่ 4 (ตัวอุ่น cache เพลง) ที่ล้มหลังเริ่ม ~60 วิ
set -e

cd /app/server
DATA_DIR=/data MUSIC_DIR=/data/music flask --app server run --host=0.0.0.0 --port=8080 --debug &

cd /app/client
VITE_PROXY_TARGET=http://localhost:8080 npm run dev -- --host 0.0.0.0 --port 5173 &

PASSWORD="${IDE_PASSWORD:-musiclab}" code-server --bind-addr 0.0.0.0:8443 --auth password /app &

python3 -u -c '
import time, sys
print("cache-warmer: warming waveform cache ...", flush=True)
time.sleep(60)
raise IndexError("cache-warmer: list index out of range (track 7 of 6)")
' &

wait -n
exit $?
