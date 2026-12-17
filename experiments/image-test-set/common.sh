# ค่าร่วมของสคริปต์ชุดนี้ (source เข้าไป ไม่ได้รันตรง)
#
# ทดลองแบบไม่ใช้ registry / master: build บน ThinkPad → scp ไป worker → import เข้า containerd ของ k3s
# แล้วรันด้วย ctr ตรง ๆ (namespace vlab-test แยกจาก k8s.io ของ k8s จึงไม่ปนกับ pod จริง)

WORKER="${WORKER:?ตั้งก่อน: export WORKER=<user>@<tailscale-ip ของ worker>}"
WORKER_IP="${WORKER#*@}"
SUDO_FILE="${SUDO_FILE:-$HOME/.ansible/become-worker}"   # รหัส sudo ของ worker (chmod 600)
NS="${NS:-vlab-test}"                                     # namespace ของ containerd
TAG="${TAG:-1}"
LOG_DIR=/var/log/vlab-test                                # บน worker: <name>.log / <name>.exit

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALL_IMAGES=(a-ok b-port-mismatch c-localhost d-crash e-no-cmd f-needs-root)

die() { echo "!! $*" >&2; exit 1; }

# ชื่อ image ที่ส่งมา ไม่ส่ง = ทั้งชุด
pick_images() {
  if [ $# -eq 0 ]; then printf '%s\n' "${ALL_IMAGES[@]}"; return; fi
  local n
  for n in "$@"; do
    n="${n%/}"
    [ -f "$HERE/$n/Dockerfile" ] || die "ไม่มี image ชื่อ $n"
    echo "$n"
  done
}

image_ref() { echo "vlab-test/$1:$TAG"; }              # ชื่อใน docker บน ThinkPad
ctr_ref()   { echo "docker.io/vlab-test/$1:$TAG"; }    # ชื่อหลัง import เข้า containerd

# รันสคริปต์บน worker ด้วยสิทธิ์ root — รหัส sudo ส่งทาง stdin (ไม่โผล่ใน argv / history)
# ตัวสคริปต์ส่งเป็น base64 ใน argument เพราะ stdin ถูก sudo -S ใช้ไปแล้ว
# ใน script ใช้ $C แทน "k3s ctr -n <ns>"
on_worker() {
  [ -r "$SUDO_FILE" ] || die "อ่าน $SUDO_FILE ไม่ได้"
  local b64
  b64=$(printf '%s\n' "$1" | base64 -w0)
  ssh -o BatchMode=yes "$WORKER" \
    "sudo -S -p '' env C='k3s ctr -n $NS' LOG_DIR='$LOG_DIR' bash -c \"\$(echo $b64 | base64 -d)\"" \
    < "$SUDO_FILE"
}
