"""ตัดสินว่า CI ต้องรันหมวดไหน ไฟล์ไหนต้อง lint และผลรวมผ่านไหม (ใช้โดย ci.yml / lint.yml)

    ci.py changes        เขียน <หมวด>=true|false ลง $GITHUB_OUTPUT
    ci.py files py|js    ไฟล์ที่ PR แก้และยังมีอยู่ คั่นด้วย NUL (js = path จาก web-portal/frontend)
    ci.py ci-ok          อ่าน $NEEDS (toJSON(needs)) exit 1 ถ้าไม่ผ่าน
"""
import json
import os
import re
import subprocess
import sys

LINT = {"py": r".*\.py$", "js": r"web-portal/frontend/.*\.(ts|tsx|js|jsx)$"}

# regex เทียบจากต้น path (re.match) path จาก root ของ repo
CATEGORIES = {
    # รวมทุกไฟล์นอก web-portal/backend ที่เทสของ backend อ่าน
    "backend": r"web-portal/(backend|siem)/"
               r"|web-portal/frontend/src/(pages/AdminMonitor\.tsx|__tests__/AdminMonitor\.test\.tsx)$"
               r"|web-portal/docker-compose[^/]*\.yml$"
               r"|k8s/(siem|auth)/"
               r"|ansible/roles/(web-service|siem-layer1-collector)/"
               r"|script/test_siem_[^/]*\.py$"
               r"|sensorstream/",
    "frontend": r"web-portal/frontend/",
    "scan_runner": r"scan-runner/",
    "vlab_cli": r"vlab-cli/",
    "infra": r"(terraform|sensorstream/terraform|cloudflare-worker|ansible|k8s)/",
    "ansible": r"(ansible|k8s/siem)/",
    "lint": "|".join(LINT.values()),
}

# job ใน ci.yml ที่ต้องสำเร็จทุกครั้ง / ที่รันเฉพาะเมื่อหมวดเป็น true
ALWAYS = ("changes", "secret-scan")
GATED = {"backend": "backend", "frontend": "frontend", "scan-runner": "scan_runner",
         "vlab-cli": "vlab_cli",
         "infra": "infra", "ansible": "ansible", "lint": "lint"}


def changed(*diff_args):
    """ไฟล์ที่ต่างจาก merge-base ของ BASE_SHA กับ HEAD_SHA หาไม่ได้ = exit ไม่ใช่ list ว่าง"""
    base, head = os.environ.get("BASE_SHA", ""), os.environ.get("HEAD_SHA", "")
    # ค่าว่างทำให้ git เทียบกับ HEAD แล้วได้ diff ว่าง
    if not (re.fullmatch(r"[0-9a-f]{40}", base) and re.fullmatch(r"[0-9a-f]{40}", head)):
        sys.exit(f"BASE_SHA / HEAD_SHA must be full commit SHAs, got {base!r} {head!r}")
    out = subprocess.run(
        ["git", "diff", "--name-only", "--no-renames", "-z", *diff_args, f"{base}...{head}", "--"],
        check=True, stdout=subprocess.PIPE,
    ).stdout
    return [os.fsdecode(p) for p in out.split(b"\0") if p]


def categories(event):
    if event == "push":
        # lint ตรวจเฉพาะไฟล์ที่ PR แก้ ที่นี่ไม่มีรายการไฟล์จึงข้าม
        return {name: name != "lint" for name in CATEGORIES}
    if event != "pull_request":
        sys.exit(f"unsupported event: {event!r}")
    paths = changed()
    ci_changed = any(p.startswith(".github/") for p in paths)
    return {name: ci_changed or any(re.match(rx, p, re.S) for p in paths)
            for name, rx in CATEGORIES.items()}


def lint_files(kind):
    # git ให้ path จาก root ของ repo แต่ผู้เรียกอาจอยู่ในโฟลเดอร์ย่อย
    root = subprocess.run(["git", "rev-parse", "--show-toplevel"], check=True, capture_output=True,
                          text=True, encoding="utf-8").stdout.rstrip("\n")
    paths = [p for p in changed("--diff-filter=d")
             if re.match(LINT[kind], p, re.S) and os.path.isfile(os.path.join(root, p))]
    # ขึ้นต้นด้วย ./ กันชื่อไฟล์ถูกอ่านเป็น option
    return ["./" + (p.removeprefix("web-portal/frontend/") if kind == "js" else p) for p in paths]


def gate(needs):
    """คืน (ผ่านไหม, แถวของตาราง (job, หมวด, result, คำตัดสิน))"""
    outputs = (needs.get("changes") or {}).get("outputs") or {}
    rows = []
    for job in sorted(set(needs) | set(ALWAYS) | set(GATED)):
        result = (needs.get(job) or {}).get("result", "missing")
        if job in ALWAYS:
            wanted, good = "always", result == "success"
        elif job in GATED:
            wanted = outputs.get(GATED[job], "missing")
            good = ((wanted == "true" and result == "success")
                    or (wanted == "false" and result in ("success", "skipped")))
        else:
            wanted, good = "unknown job", False
        rows.append((job, wanted, result, "ok" if good else "FAIL"))
    return all(row[3] == "ok" for row in rows), rows


def main(argv):
    if argv == ["changes"]:
        event = os.environ["GITHUB_EVENT_NAME"]
        lines = [f"{name}={str(value).lower()}" for name, value in categories(event).items()]
        print("\n".join(lines))
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
    elif len(argv) == 2 and argv[0] == "files" and argv[1] in LINT:
        sys.stdout.buffer.write(b"".join(os.fsencode(p) + b"\0" for p in lint_files(argv[1])))
    elif argv == ["ci-ok"]:
        ok, rows = gate(json.loads(os.environ["NEEDS"]))
        for row in [("job", "wanted", "result", "verdict"), *rows]:
            print("{:<14}{:<13}{:<11}{}".format(*row))
        sys.exit(0 if ok else 1)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
