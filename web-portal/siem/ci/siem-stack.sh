#!/usr/bin/env bash
# SIEM test stack: ใช้ได้เฉพาะ Linux ดูขอบเขตและวิธีรันใน README.md
# usage: siem-stack.sh up | health | down
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../.."

WORK=/tmp/siem-ci
LABEL=vlab.siem.ci
SERVICES="nats victorialogs s3-gateway grafana"
CONFIGS=(
  k8s/siem/layer1-collector/03-vector-agent-configmap.yaml
  k8s/siem/layer1-collector/04-vector-agent-daemonset.yaml
  k8s/siem/layer2-buffer/00-nats-configmap.yaml
  k8s/siem/layer2-buffer/02-nats-statefulset.yaml
  k8s/siem/layer2-buffer/03-nats-streams-kv-bootstrap.yaml
  k8s/siem/layer3-processing/01-vector-aggregator-configmap.yaml
  k8s/siem/layer3-processing/02-vector-aggregator-deployment.yaml
  k8s/siem/layer4-storage/00-victorialogs-hot-storage.yaml
  k8s/siem/layer4-storage/01-aws-s3-cold-storage.yaml
  k8s/siem/layer5-detection/00-grafana-deployment.yaml
  k8s/siem/layer5-detection/01-grafana-dashboards-configmap.yaml
  k8s/siem/layer5-detection/02-sigma-rules-cronjob.yaml
)

die() { echo "FAIL: $*" >&2; exit 1; }

# image ตาม manifest ต้องมีค่าเดียวทั้ง k8s/siem
image_of() { # repository
  local found
  found=$(find k8s/siem -name '*.yaml' -exec sed -nE "s|^[[:space:]]*(- )?image:[[:space:]]*[\"']?($1:[^\"'[:space:]]+).*|\2|p" {} + | sort -u)
  [ "$(grep -c . <<<"$found")" = 1 ] || die "expected one $1 image in k8s/siem, found: ${found:-none}"
  echo "$found"
}

container_of() {
  case $1 in
    nats) echo siem-nats-jetstream ;;
    victorialogs) echo siem-victorialogs ;;
    grafana) echo siem-grafana ;;
  esac
}

url_of() {
  case $1 in
    nats) echo http://127.0.0.1:8222/healthz ;;
    victorialogs) echo http://127.0.0.1:9428/health ;;
    s3-gateway) echo http://127.0.0.1:9000/health ;;
    grafana) echo http://127.0.0.1:3000/api/health ;;
  esac
}

ports_of() {
  case $1 in
    nats) echo 4222 8222 ;;
    victorialogs) echo 9428 ;;
    s3-gateway) echo 9000 ;;
    grafana) echo 3000 ;;
  esac
}

# พิมพ์ PID เฉพาะเมื่อยังเป็น gateway ของเราที่รันอยู่ (กัน PID ถูกใช้ซ้ำ และ zombie)
gateway_pid() {
  local pid
  pid=$(cat "$WORK/s3-gateway.pid" 2>/dev/null) || return 0
  if grep -qa s3_parquet_gateway.py "/proc/$pid/cmdline" 2>/dev/null; then echo "$pid"; fi
}

alive() {
  if [ "$1" = s3-gateway ]; then
    [ -n "$(gateway_pid)" ]
  else
    [ "$(docker inspect -f '{{.State.Running}}' "$(container_of "$1")" 2>/dev/null)" = true ]
  fi
}

fail_service() { # service, reason
  echo "FAIL: $1 $2" >&2
  echo "--- log: $1 ---" >&2
  if [ "$1" = s3-gateway ]; then
    tail -n 100 "$WORK/s3-gateway.log" >&2 || true
  else
    docker logs --tail 100 "$(container_of "$1")" >&2 || true
  fi
  exit 1
}

wait_for() { # service, timeout วินาที, url
  local end=$((SECONDS + $2))
  while :; do
    alive "$1" || fail_service "$1" "is not running"
    curl -fsS --max-time 2 "$3" >/dev/null 2>&1 && break
    [ "$SECONDS" -lt "$end" ] || fail_service "$1" "not ready after ${2}s: $3"
    sleep 1
  done
  alive "$1" || fail_service "$1" "is not running"
}

health() {
  local s rc=0
  for s in $SERVICES; do
    # subshell: ตรวจครบทุกตัว จะได้ log ของทุก service ที่ตาย
    (wait_for "$s" 10 "$(url_of "$s")" && echo "ok: $s is running and healthy") || rc=1
  done
  return "$rc"
}

start_container() { # service, docker create args...
  local name
  name=$(container_of "$1")
  shift
  docker create --name "$name" --label "$LABEL" --network host "$@" >/dev/null
  docker start "$name" >/dev/null
}

# vector vrl คืน exit 0 แม้ error ตอนรัน จึงต้องตรวจผลลัพธ์กับ $name.expect.json
run_vrl() { # name, docker run args...
  local name=$1
  shift
  docker run --rm "$@" -v "$WORK/$name.vrl:/prog.vrl:ro" -v "$WORK/$name.json:/in.json:ro" \
    "$VECTOR_IMAGE" vrl --program /prog.vrl --input /in.json --print-object >"$WORK/$name.out" 2>"$WORK/$name.err" \
    && python3 - "$WORK/$name.out" "$WORK/$name.expect.json" <<'PY' || { cat "$WORK/$name.out" "$WORK/$name.err" >&2; die "VRL transform $name failed"; }
import json, sys

try:
    out = json.load(open(sys.argv[1], encoding="utf-8"))
except ValueError:
    sys.exit("vector printed no JSON object")
for path, want in json.load(open(sys.argv[2], encoding="utf-8")).items():
    got = out
    for key in path.split("."):
        got = got.get(key) if isinstance(got, dict) else None
    if got != want:
        sys.exit(f"{path}: expected {want!r}, got {got!r}")
PY
  echo "ok: VRL transform $name output as expected"
}

extract_configs() {
  WORK="$WORK" python3 - <<'PY'
import json, os, pathlib, sys
import yaml

work = pathlib.Path(os.environ["WORK"])
siem = pathlib.Path("k8s/siem")


def docs(path):
    return [d for d in yaml.safe_load_all((siem / path).read_text(encoding="utf-8")) if d]


def configmap(path):
    return next(d for d in docs(path) if d["kind"] == "ConfigMap")["data"]


def write(name, text):
    path = work / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


# expect ต้องเป็นค่าที่ transform เติมหรือเปลี่ยนเอง ไม่ใช่ค่าที่อยู่ใน sample
def vrl_case(config, name, sample, expect):
    write(f"{name}.vrl", config["transforms"][name]["source"])
    write(f"{name}.json", json.dumps(sample))
    write(f"{name}.expect.json", json.dumps(expect))


agent = configmap("layer1-collector/03-vector-agent-configmap.yaml")["vector.yaml"]
write("vector-agent.yaml", agent)
agent = yaml.safe_load(agent)
vrl_case(agent, "enrich_system_and_app_logs", {"message": "kernel: Out of memory: Killed process 1234"},
         {"eventType": "OOM_KILLED", "category": "CONTAINER", "severity": "CRITICAL"})
vrl_case(agent, "enrich_boundary_logs", {"file": "/var/log/squid/access.log", "message": "TCP_DENIED 198.51.100.24"},
         {"eventType": "SQUID_EGRESS_DROP", "category": "SECURITY_VIOLATION", "severity": "WARNING"})
vrl_case(agent, "enrich_falco_ebpf_alerts", {"message": json.dumps({"rule": "shell in container", "priority": "CRITICAL", "output": "root shell spawned"})},
         {"eventType": "FALCO_CONTAINER_SHELL_SPAWN", "severity": "CRITICAL", "metadata.fast_track": True})

write("nats-server.conf", configmap("layer2-buffer/00-nats-configmap.yaml")["nats-server.conf"])
write("bootstrap.sh", configmap("layer2-buffer/03-nats-streams-kv-bootstrap.yaml")["bootstrap.sh"])

aggregator = configmap("layer3-processing/01-vector-aggregator-configmap.yaml")["vector-aggregator.yaml"]
write("vector-aggregator.yaml", aggregator)
vrl_case(yaml.safe_load(aggregator), "ecs_normalize_and_enrich", {
    "source": "worker-ci",
    "category": "SECURITY_VIOLATION",
    "eventType": "FALCO_CONTAINER_ESCAPE_ATTEMPT",
    "severity": "CRITICAL",
    "message": "Out of memory or syscall setns from 198.51.100.24",
    "clusterOrSubnet": "192.0.2.0/24",
    "metadata": {"siem_layer": "layer1-collector", "tailscale_ip": "192.0.2.10", "provider": "local_k3s", "fast_track": False},
}, {
    "metadata.siem_layer": "layer3-processing",
    "metadata.ecs.ecs.version": "8.11.0",
    "metadata.threat_intel.ioc_value": "198.51.100.24",
    "metadata.threat_intel.mitre_technique": "T1071",
})

write("s3_parquet_gateway.py", configmap("layer4-storage/01-aws-s3-cold-storage.yaml")["s3_parquet_gateway.py"])

for name, text in configmap("layer5-detection/02-sigma-rules-cronjob.yaml").items():
    pathlib.Path("/etc/sigma-rules", name).write_text(text, encoding="utf-8")

grafana = configmap("layer5-detection/00-grafana-deployment.yaml")
datasources = yaml.safe_load(grafana["datasources.yaml"])
# ชี้ datasource มาที่ service บนเครื่องนี้ โดยจับตาม uid
local = {
    "siem-postgres-ds": {"url": "127.0.0.1:5432", "database": "virtual_lab_test"},
    "victorialogs-hot-ds": {"url": "http://127.0.0.1:9428"},
}
for source in datasources["datasources"]:
    source.update(local.pop(source.get("uid"), {}))
if local:
    sys.exit(f"FAIL: datasource uid not found in 00-grafana-deployment.yaml: {', '.join(local)}")
write("grafana/provisioning/datasources/datasources.yaml", yaml.safe_dump(datasources, sort_keys=False))
write("grafana/provisioning/dashboards/dashboards.yaml", grafana["dashboards.yaml"])
write("grafana/provisioning/alerting/alerting.yaml", grafana["alerting.yaml"])
for name, text in configmap("layer5-detection/01-grafana-dashboards-configmap.yaml").items():
    write(f"grafana/dashboards/{name}", text)
PY
}

up() {
  local f s p uid nats_image nats_box_image vlogs_image grafana_image
  for f in "${CONFIGS[@]}"; do
    [ -f "$f" ] || die "missing config file: $f"
  done
  VECTOR_IMAGE=$(image_of timberio/vector)
  nats_image=$(image_of nats)
  nats_box_image=$(image_of natsio/nats-box)
  vlogs_image=$(image_of victoriametrics/victoria-logs)
  grafana_image=$(image_of grafana/grafana)
  # port ที่มีคนจองอยู่จะทำให้ health เขียวแทน service ของเรา
  for s in $SERVICES; do
    for p in $(ports_of "$s"); do
      if (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then die "$s: port $p is already in use"; fi
    done
  done

  # ไฟล์ค้างจากรอบก่อน (เป็นของ root บางส่วน) ต้องไม่ถูกใช้ต่อ
  sudo rm -rf "$WORK"
  mkdir -p "$WORK/jetstream" "$WORK/vlogs-data"
  sudo mkdir -p /s3-cold-archive /etc/sigma-rules
  sudo chmod -R 777 /s3-cold-archive /etc/sigma-rules "$WORK"
  extract_configs
  chmod -R 777 "$WORK/grafana"

  echo "=== Layer 1: Vector agent config + VRL"
  docker run --rm \
    -e SIEM_COLLECTOR_TOKEN=ci-test-collector-token \
    -e VECTOR_SELF_NODE_NAME=ci-test-node \
    -e NODE_TAILSCALE_IP=192.0.2.10 \
    -v "$WORK/vector-agent.yaml:/etc/vector/vector.yaml:ro" \
    "$VECTOR_IMAGE" validate --deny-warnings --no-environment
  for s in enrich_system_and_app_logs enrich_boundary_logs enrich_falco_ebpf_alerts; do
    run_vrl "$s" -e VECTOR_SELF_NODE_NAME=ci-node -e NODE_TAILSCALE_IP=192.0.2.10 \
      -e VLAB_PROVIDER=local_k3s -e VLAB_NAT_SUBNET=192.0.2.0/24
  done

  echo "=== Layer 2: NATS JetStream + streams / KV"
  start_container nats \
    -e POD_NAME=nats-jetstream-0 \
    -v "$WORK/nats-server.conf:/etc/nats-config/nats-server.conf:ro" \
    -v "$WORK/jetstream:/data/jetstream" \
    "$nats_image" -c /etc/nats-config/nats-server.conf
  wait_for nats 30 "$(url_of nats)"
  # bootstrap.sh วนรอ JetStream ไม่มีกำหนด ต้องมี timeout
  timeout -k 10 120 docker run --init --rm --label "$LABEL" --network host \
    -e NATS_URL=nats://127.0.0.1:4222 \
    -v "$WORK/bootstrap.sh:/scripts/bootstrap.sh:ro" \
    "$nats_box_image" /bin/sh /scripts/bootstrap.sh \
    || fail_service nats "stream / KV bootstrap failed"

  echo "=== Layer 3: Vector aggregator config + VRL"
  docker run --rm \
    -e SIEM_COLLECTOR_TOKEN=ci-test-collector-token \
    -v "$WORK/vector-aggregator.yaml:/etc/vector/vector.yaml:ro" \
    "$VECTOR_IMAGE" validate --deny-warnings --no-environment
  run_vrl ecs_normalize_and_enrich

  echo "=== Layer 4: VictoriaLogs + S3 gateway (local-only)"
  start_container victorialogs \
    -v "$WORK/vlogs-data:/vlogs-data" \
    "$vlogs_image" \
    -storageDataPath=/vlogs-data -retentionPeriod=14d -httpListenAddr=:9428 -logNewStreams=false
  wait_for victorialogs 30 "$(url_of victorialogs)"
  # ตัด AWS credential ออก กันการรันในเครื่องอัปโหลดขึ้น S3 จริง
  env -u AWS_ACCESS_KEY_ID -u AWS_SECRET_ACCESS_KEY \
    nohup python3 "$WORK/s3_parquet_gateway.py" >"$WORK/s3-gateway.log" 2>&1 &
  echo $! >"$WORK/s3-gateway.pid"
  sleep 1
  wait_for s3-gateway 30 "$(url_of s3-gateway)"

  echo "=== Layer 5: Grafana + Sigma rules"
  # สุ่มทุกรอบ ส่งผ่าน env ไม่ให้อยู่ใน command line
  GF_SECURITY_ADMIN_PASSWORD=$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')
  export GF_SECURITY_ADMIN_PASSWORD
  start_container grafana \
    -e GF_SECURITY_ADMIN_USER=admin \
    -e GF_SECURITY_ADMIN_PASSWORD \
    -e GF_SECURITY_ALLOW_EMBEDDING=true \
    -e GF_AUTH_ANONYMOUS_ENABLED=true \
    -e GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer \
    -e GF_USERS_DEFAULT_THEME=dark \
    -e GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH=/var/lib/grafana/dashboards/vlab-siem-visual-analytics.json \
    -v "$WORK/grafana/provisioning/datasources:/etc/grafana/provisioning/datasources:ro" \
    -v "$WORK/grafana/provisioning/dashboards:/etc/grafana/provisioning/dashboards:ro" \
    -v "$WORK/grafana/provisioning/alerting:/etc/grafana/provisioning/alerting:ro" \
    -v "$WORK/grafana/dashboards:/var/lib/grafana/dashboards:ro" \
    "$grafana_image"
  wait_for grafana 90 "$(url_of grafana)"
  # /api/health ตอบก่อน provision dashboard เสร็จได้
  for uid in vlab-siem-analytics vlab-siem-5layer; do
    wait_for grafana 60 "http://127.0.0.1:3000/api/dashboards/uid/$uid"
  done

  # ตัวที่ขึ้นก่อนอาจตายระหว่างรอตัวหลัง
  health
}

# ลบเฉพาะ container ที่ติด label ของสคริปต์นี้ และ gateway ที่สคริปต์นี้เปิด
down() {
  local ids pid
  ids=$(docker ps -aq --filter "label=$LABEL")
  # shellcheck disable=SC2086
  [ -z "$ids" ] || docker rm -fv $ids >/dev/null
  pid=$(gateway_pid)
  if [ -n "$pid" ]; then
    kill "$pid"
    while [ -n "$(gateway_pid)" ]; do sleep 0.2; done
  fi
  rm -f "$WORK/s3-gateway.pid"
}

case ${1:-} in
  up | health | down) "$1" ;;
  *) die "usage: $0 up|health|down" ;;
esac
