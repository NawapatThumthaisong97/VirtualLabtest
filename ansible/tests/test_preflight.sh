#!/usr/bin/env bash
# ทดสอบ preflight.yml กับเครื่องนี้เอง (อ่านอย่างเดียว) ต้องมี interface tailscale0 ที่มี IPv4
set -uo pipefail
cd "$(dirname "$0")/.."

ip=$(ip -4 -o addr show tailscale0 | awk '{sub("/.*", "", $4); print $4; exit}')
[ -n "$ip" ] || { echo "tailscale0 has no IPv4 address"; exit 1; }
work=$(mktemp -d)
listener=""
trap '[ -n "$listener" ] && kill "$listener"; rm -rf "$work"' EXIT

host="ansible_connection=local ansible_python_interpreter=$(command -v python3)"
printf '[master]\nm ansible_host=%s %s\n' "$ip" "$host" > "$work/one.ini"
printf '[master]\nm ansible_host=100.0.0.9 %s\n' "$host" > "$work/wrong-ip.ini"
printf '[master]\nm ansible_host=%s %s\n[workers]\nw ansible_host=%s %s\n' "$ip" "$host" "$ip" "$host" > "$work/same.ini"
printf '[master]\nm ansible_host=%s %s\n[registry]\nm\n' "$ip" "$host" > "$work/registry.ini"
printf '[master]\nm ansible_host=%s %s\n[workers]\nw ansible_host=192.0.2.1 ansible_ssh_common_args="-o ConnectTimeout=3"\n' "$ip" "$host" > "$work/down.ini"

# ค่าต่ำสุดที่เครื่องไหนก็ผ่าน เพื่อให้แต่ละเคสล้มเพราะเรื่องที่ตั้งใจเท่านั้น
base='"preflight_min_master_ram_mb":1,"preflight_min_worker_ram_mb":1,"preflight_min_disk_gb":0,"preflight_min_windows_disk_gb":0,"preflight_registry_ports":[]'

# ใช้: check <ชื่อเคส> <inventory> <pass|ข้อความที่ต้องเห็น> [ตัวแปรเพิ่มเป็น JSON]
check() {
  local out rc
  out=$(ANSIBLE_NOCOLOR=1 ansible-playbook -i "$work/$2" preflight.yml -e "{$base${4:+,$4}}" 2>&1); rc=$?
  if { [ "$3" = pass ] && [ $rc -eq 0 ] && grep -q 'changed=0' <<< "$out"; } ||
     { [ "$3" != pass ] && [ $rc -ne 0 ] && grep -qF -- "$3" <<< "$out"; }; then
    echo "ok   $1"
  else
    echo "FAIL $1 (rc=$rc)"; tail -40 <<< "$out"; return 1
  fi
}

python3 -m http.server 45871 --bind 127.0.0.1 >/dev/null 2>&1 & listener=$!
for _ in $(seq 50); do ss -ltnH | grep -q ':45871 ' && break; sleep 0.1; done

mkdir "$work/bin"; printf '#!/bin/sh\nexit 1\n' > "$work/bin/docker"; chmod +x "$work/bin/docker"

# อ่านอย่างเดียวและไม่ใช้ไฟล์ร่วมกัน จึงรันพร้อมกันได้
pids=()
check "ready host passes"             one.ini      pass & pids+=($!)
check "wrong tailscale IP"            wrong-ip.ini "100.0.0.9" & pids+=($!)
check "worker is the master"          same.ini     "worker เป็นเครื่องเดียวกับ master" & pids+=($!)
check "disk too small"                one.ini      "ต้องมี 999999 GB" '"preflight_min_disk_gb":999999' & pids+=($!)
check "not enough RAM"                one.ini      "ต้องมี 99999999 MB" '"preflight_min_master_ram_mb":99999999' & pids+=($!)
check "port already used"             registry.ini "port 45871" '"preflight_registry_ports":[45871]' & pids+=($!)
PATH="$work/bin:$PATH" check "docker not readable" registry.ini "อ่าน docker ไม่ได้" '"preflight_registry_ports":[45871]' & pids+=($!)
check "unused port is fine"           registry.ini pass '"preflight_registry_ports":[45872]' & pids+=($!)
check "unreachable worker stops all"  down.ini     "UNREACHABLE" & pids+=($!)
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
exit $failed
