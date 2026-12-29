#!/usr/bin/env python3
"""ตัวปลอมของ ssh, docker, kubectl และ systemctl (ชื่อไฟล์บอกว่าเป็นตัวไหน) สถานะอยู่ใน $FAKE/state.json

จดทุก argument ลง $FAKE/argv.log เพื่อให้เทสต์ค้นได้ว่าไม่มีค่า key
"""

import base64
import json
import os
import subprocess
import sys
from pathlib import Path

root = Path(os.environ["FAKE"])
me, args = Path(sys.argv[0]).name, sys.argv[1:]
state = json.loads((root / "state.json").read_text())
with open(root / "argv.log", "a") as log:
    log.write(json.dumps([me, *args]) + "\n")


def save():
    (root / "state.json").write_text(json.dumps(state))


def fail(text, code=1):
    print(text, file=sys.stderr)
    sys.exit(code)


if me == "ssh":
    host = args[args.index("--") + 1].split("@")[1]
    if host in state["off"]:
        fail(f"ssh: connect to host {host} port 22: Connection timed out", 255)
    if host in state["unknown"]:
        fail("Host key verification failed.", 255)
    print("Welcome to the machine")  # motd ต้องไม่ทำให้อ่านคำตอบพลาด
    sys.stdout.flush()
    sys.exit(subprocess.run(["sh", "-c", args[-1]]).returncode)

if me == "docker":
    web = state["web"]
    if args[0] == "ps":
        print("abc123")
    elif args[0] == "inspect":
        health = "unhealthy" if web["env"].get("R2_SECRET_ACCESS_KEY") in state["breaks_app"] else "healthy"
        env = [f"{k}={v}" for k, v in web["env"].items()]
        print(json.dumps([{"Config": {"Env": env, "Labels": web.get("labels")}, "State": {"Status": "running", "Health": {"Status": health}}}]))
    elif args[0] == "compose" and "config" in args:
        # ค่าที่เขียนตรงๆ ในไฟล์ compose ก็ออกมาทางนี้ด้วย จึงใส่ key ปลอมไว้ให้เทสต์จับ
        print(json.dumps({"services": {"backend": {"environment": [f"{n}=${{{n}:?missing}}" for n in web["passes"]] + ["PLAIN=" + web["env"]["R2_SECRET_ACCESS_KEY"]]}}}))
    elif args[0] == "compose":
        if state["compose_error"]:
            fail("bad value " + os.environ["R2_SECRET_ACCESS_KEY"])
        web["env"].update({name: os.environ[name] for name in web["passes"]})
        web["restarts"] += 1
        save()

if me == "kubectl":
    secret = state["secret"]
    if "-A" in args:
        print(json.dumps({"items": state.get("deploys", [])}))
    elif "--ignore-not-found" in args:
        print("found" if args[-4] in state.get("watch", []) else "")
    elif "get" in args:
        print(json.dumps({"data": {k: base64.b64encode(v.encode()).decode() for k, v in secret["data"].items()}}))
    elif "patch" in args:
        patch = json.loads(Path(args[args.index("--patch-file") + 1]).read_text())
        secret["data"].update({k: base64.b64decode(v).decode() for k, v in patch["data"].items()})
        save()
    elif "restart" in args:
        secret["restarts"] += 1
        save()

if me == "systemctl":
    print("LoadState=" + ("loaded" if "ecr-sync" in state.get("watch", []) else "not-found"))
