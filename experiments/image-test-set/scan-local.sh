#!/bin/bash
# scan-local.sh — รัน scanner ของระบบกับไฟล์ .tar ในเครื่องตัวเอง โดยไม่ใช้ R2 / backend / registry
#
#   ./scan-local.sh image.tar [พอร์ตที่อาจารย์กรอก เช่น 5000,8888] [entrypoint ที่อาจารย์กรอก]
#
# ครั้งแรกจะ build scanner จาก scan-runner/ ใน repo และโหลดฐานข้อมูลช่องโหว่ให้เอง (ต้องใช้เน็ต รอหลายนาที)
# ใช้ scanner รุ่นอื่น: SCANNER=<image> ./scan-local.sh ...
#
# ขั้นที่รันจริง: validate (skopeo) → scan (Trivy) ด้วยค่าเดียวกับที่ backend ส่ง
#   (ALLOWED_ARCH=amd64, POLICY_FAIL_SEVERITY=CRITICAL, POLICY_IGNORE_UNFIXED=true — scan_job_service.py / settings.py)
# ขั้นที่ข้าม: fetch (วาง tar ไว้ให้เลย) และ push (ไม่มี registry) — ถ้าผ่านถือว่า push สำเร็จ
# แล้วเรียก build_result / encode_result ของ runner จริง = ผลที่ backend จะได้จาก termination message
# ส่วน "backend เติมพอร์ต / เตือน No command" เป็นการจำลองตาม scan_reconciler.py (ไม่ได้รันโค้ด backend)
set -euo pipefail

TAR="${1:?ใช้: $0 image.tar [declared_ports] [entrypoint]}"
DECLARED="${2:-}"
ENTRY="${3:-}"
SCANNER="${SCANNER:-vlab-test/scan-runner:local}"
CACHE="${TRIVY_CACHE:-$HOME/.cache/vlab-trivy}"   # DB ของ Trivy ใช้ซ้ำข้ามรอบ

[ -f "$TAR" ] || { echo "!! ไม่มีไฟล์ $TAR" >&2; exit 1; }
if ! docker image inspect "$SCANNER" >/dev/null 2>&1; then
  echo "== build scanner: $SCANNER" >&2
  docker build -t "$SCANNER" "$(cd "$(dirname "$0")/../.." && pwd)/scan-runner" >&2
fi
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$CACHE"
cp "$TAR" "$WORK/image.tar"

run() {
  docker run --rm --user "$(id -u):$(id -g)" --network bridge \
    -v "$WORK:/work" -v "$CACHE:/cache" \
    -e TRIVY_CACHE_DIR=/cache -e ALLOWED_ARCH=amd64 -e DECLARED_PORTS="$DECLARED" \
    -e POLICY_FAIL_SEVERITY=CRITICAL -e POLICY_IGNORE_UNFIXED=true \
    "$@"
}

run "$SCANNER" validate 2>&1 | sed 's/^/   /' >&2
run "$SCANNER" scan 2>&1 | sed 's/^/   /' >&2

# ผลสุดท้ายแบบที่ backend ได้ + จำลองขั้นของ backend (scan_reconciler._fill_ports_from_image / _warn_if_no_command)
run -e ENTRY="$ENTRY" --entrypoint python3 "$SCANNER" -I -c '
import json, os, sys
sys.path.insert(0, "/opt/vlab-scan")
import runner
state = runner.load_state()
if state.get("verdict") is None:
    state["verdict"] = "PASS"                     # สมมติว่า push สำเร็จ
    state["digest"] = "sha256:" + "0" * 64
result = json.loads(runner.encode_result(runner.build_result(state)))

declared = [p for p in os.environ.get("DECLARED_PORTS", "").split(",") if p.strip()]
entry = os.environ.get("ENTRY", "").strip()
backend = []
image = result.get("summary", {}).get("image") or {}
if result["verdict"] == "PASS":
    if not declared:
        ports = [p.split("/")[0] for p in image.get("exposedPorts", []) if p.endswith("/tcp")]
        backend.append(("ports", ",".join(ports) + " (from image)") if ports else ("warning", "No ports"))
    else:
        backend.append(("ports", ",".join(declared) + " (อาจารย์กรอก)"))
    if not entry and "entrypoint" in image and "cmd" in image and not image["entrypoint"] and not image["cmd"]:
        backend.append(("warning", "No command"))

print(json.dumps({
    "verdict": result["verdict"],
    "reasons": result.get("reasons", []),
    "warnings": result.get("warnings", []),
    "image": {k: image.get(k) for k in ("architecture", "user", "exposedPorts", "entrypoint", "cmd", "workingDir") if k in image},
    "counts": result.get("summary", {}).get("counts"),
    "top": result.get("summary", {}).get("top"),
    "secretTop": result.get("summary", {}).get("secretTop"),
    "backend": backend,
}, ensure_ascii=False, indent=1))
'
