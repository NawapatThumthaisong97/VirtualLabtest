#!/usr/bin/env bash
# ตรวจ Ansible หรือ Terraform โดยไม่แตะเครื่องจริง ทำงานในสำเนาชั่วคราวนอก repo
# เพื่อไม่ทับ inventory จริงของผู้ใช้ และไม่ทิ้งไฟล์ไว้ใน repo
# ใช้: bash .claude/skills/run-checks/check-infra.sh ansible|terraform
set -uo pipefail

cd "$(git rev-parse --show-toplevel)" || exit 1
work=$(mktemp -d) || exit 1
trap 'cd /; rm -rf "$work"' EXIT

# เฉพาะไฟล์ที่ git เห็น (รวมที่ยังไม่ commit) ไฟล์ที่ถูก ignore เช่น inventory จริงจึงไม่ถูกคัดลอก
git ls-files -co --exclude-standard -z -- ansible terraform sensorstream/terraform cloudflare-worker |
  while IFS= read -r -d '' f; do if [ -e "$f" ]; then printf '%s\0' "$f"; fi; done |
  tar --null -T - -cf - | tar -xf - -C "$work" || exit 1

status=0
run() {
  "$@"
  local rc=$?
  echo "exit=$rc : $*"
  [ $rc -eq 0 ] || status=1
}

case "${1:-}" in
  ansible)
    command -v ansible-playbook >/dev/null || { echo "รันไม่ได้: ไม่มี ansible-playbook (Windows ให้รันผ่าน WSL)"; exit 127; }
    cd "$work/ansible" || exit 1
    cp inventory.yml.example inventory.yml && cp group_vars/all.yml.example group_vars/all.yml || exit 1
    # syntax-check ไม่อ่าน templates/ และ files/ จึงตรวจ script ใน files/ แยก ส่วน template ยังไม่มีอะไรตรวจ
    playbooks=$(grep -lE '^- (name|hosts|import_playbook):' ./*.yml | grep -v inventory)
    [ -n "$playbooks" ] || { echo "ไม่พบ playbook ให้ตรวจ"; exit 1; }
    for playbook in $playbooks; do
      run ansible-playbook -i inventory.yml "$playbook" --syntax-check
    done
    while IFS= read -r f; do run bash -n "$f"; done < <(find roles -path '*/files/*' -name '*.sh')
    while IFS= read -r f; do run python3 -m py_compile "$f"; done < <(find roles -path '*/files/*' -name '*.py')
    ;;
  terraform)
    command -v terraform >/dev/null || { echo "รันไม่ได้: ไม่มี terraform"; exit 127; }
    # provider ของ AWS ใหญ่หลายร้อย MB เก็บ cache ไว้นอก repo รอบถัดไปจะเร็ว
    # init ต้องทำทีละ root เพราะ cache นี้ใช้พร้อมกันหลาย process ไม่ได้
    export TF_PLUGIN_CACHE_DIR="${TF_PLUGIN_CACHE_DIR:-$HOME/.cache/vlab-terraform}"
    export TF_PLUGIN_CACHE_MAY_BREAK_DEPENDENCY_LOCK_FILE=true # มีผลแค่กับสำเนาชั่วคราว
    mkdir -p "$TF_PLUGIN_CACHE_DIR"
    roots=$(cd "$work" && find . -name '*.tf' -exec dirname {} \; | sort -u)
    [ -n "$roots" ] || { echo "ไม่พบ root ของ Terraform ให้ตรวจ"; exit 1; }
    for root in $roots; do
      echo "== $root"
      cd "$work/$root" || exit 1
      run terraform fmt -check -diff
      run terraform init -backend=false -input=false -no-color >init.log 2>&1
      if grep -q '^exit=0 ' init.log; then tail -n 1 init.log; else cat init.log; fi
      run terraform validate -no-color
    done
    # validate อ่าน Worker เป็นแค่ข้อความ จึงต้องตรวจ syntax ของ JavaScript เอง
    if command -v node >/dev/null; then
      cp "$work/cloudflare-worker/index.js" "$work/worker.mjs" && run node --check "$work/worker.mjs" || status=1
    else
      echo "รันไม่ได้: ไม่มี node จึงไม่ได้ตรวจ cloudflare-worker/index.js"; status=1
    fi
    ;;
  *) echo "ใช้: check-infra.sh ansible|terraform"; exit 2 ;;
esac
exit $status
