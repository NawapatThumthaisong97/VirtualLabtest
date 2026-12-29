"""ส่วนที่รันบนเครื่องปลายทาง vlab ส่งไฟล์นี้ไปทาง ssh ไม่ต้องติดตั้งอะไรนอกจาก python3

รับงานเป็น JSON ทาง stdin ตอบ JSON หนึ่งบรรทัดที่ขึ้นต้นด้วย VLAB
ไม่ส่งค่า key กลับ: ส่งแค่ sha256 ไว้เทียบ กับ 4 ตัวท้ายของช่องที่เป็น key ID
ห้าม import ของ vlab และห้ามใช้ฟีเจอร์ใหม่กว่า Python 3.8
"""

import base64
import hashlib
import json
import os
import subprocess
import sys
import time

APP_TIMEOUT = 240


class Failed(Exception):
    pass


def call(args, stdin="", env=None, cwd=None, hide=()):
    try:
        done = subprocess.run(args, input=stdin, stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding="utf-8",
                              env=env, cwd=cwd, timeout=APP_TIMEOUT + 30)
    except FileNotFoundError:
        raise Failed(args[0] + " is not installed")
    except OSError as error:
        raise Failed(args[0] + " could not start: " + str(error.strerror))
    except subprocess.TimeoutExpired:
        raise Failed(args[0] + " took too long")
    if done.returncode != 0:
        lines = done.stderr.strip().splitlines() or ["exit code %d" % done.returncode]
        text = " ".join(lines[-2:])
        for value in filter(None, hide):
            text = text.replace(value, "***")
        raise Failed(args[0] + ": " + text[:300])
    return done.stdout


class Compose:
    def __init__(self, place):
        self.place = place

    def container(self):
        labels = {"com.docker.compose.project.working_dir": self.place["folder"], "com.docker.compose.service": self.place["service"],
                  "com.docker.compose.oneoff": "False"}
        filters = [part for name, value in labels.items() for part in ("--filter", "label=%s=%s" % (name, value))]
        found = call(["docker", "ps", "-aq"] + filters).split()
        if len(found) != 1:
            raise Failed("found %d containers for %s, expected 1" % (len(found), self.place["service"]))
        return json.loads(call(["docker", "inspect", found[0]]))[0]

    def read(self):
        return dict(line.partition("=")[::2] for line in self.container()["Config"]["Env"])

    def write(self, values):
        files = [part for file in self.place["files"] for part in ("-f", file)]
        # ค่าไปทาง env ของ compose ไฟล์ compose อ้างถึงด้วย ${ชื่อ}
        call(["docker", "compose"] + files + ["up", "-d", "--no-deps", "--no-build", self.place["service"]],
             env=dict(os.environ, **values), cwd=self.place["folder"], hide=values.values())

    def wait(self):
        end = time.time() + APP_TIMEOUT
        steady = 0
        while time.time() < end:
            state = self.container()["State"]
            health = (state.get("Health") or {}).get("Status")
            if health == "healthy":
                return
            if health == "unhealthy":
                raise Failed(self.place["service"] + " is unhealthy")
            # ไม่มี healthcheck: ต้องรันนิ่งๆ ติดกันสักพักโดยไม่ restart
            steady = steady + 1 if health is None and state["Status"] == "running" else 0
            if steady >= 5:
                return
            time.sleep(2)
        raise Failed(self.place["service"] + " did not become ready")


class K8sSecret:
    def __init__(self, place):
        self.place = place
        self.kubectl = ["kubectl", "-n", place["namespace"]]

    def read(self):
        data = json.loads(call(self.kubectl + ["get", "secret", self.place["secret"], "-o", "json"])).get("data") or {}
        return {name: base64.b64decode(value).decode("utf-8", "replace") for name, value in data.items()}

    def write(self, values):
        data = {name: base64.b64encode(value.encode()).decode() for name, value in values.items()}
        call(self.kubectl + ["patch", "secret", self.place["secret"], "--type", "merge", "--patch-file", "/dev/stdin"],
             stdin=json.dumps({"data": data}), hide=list(values.values()) + list(data.values()))
        call(self.kubectl + ["rollout", "restart", self.place["deploy"]])

    def wait(self):
        call(self.kubectl + ["rollout", "status", self.place["deploy"], "--timeout=%ds" % APP_TIMEOUT])


def describe(current, names):
    shown = {}
    for name in names:
        value = current.get(name)
        if value is not None:
            is_id = name.upper().endswith("ACCESS_KEY_ID") and len(value) >= 16
            shown[name] = {"sha256": hashlib.sha256(value.encode()).hexdigest(), "tail": value[-4:] if is_id else ""}
    return shown


def differ(current, values):
    return sorted(name for name in values if current.get(name) != values[name])


def push(place, values):
    before = place.read()
    changed = differ(before, values)
    if not changed:
        return {"result": "same"}
    old = {name: before[name] for name in values if name in before}
    try:
        place.write(values)
        place.wait()
        if differ(place.read(), values):
            raise Failed("the app started without the new keys. Check that the compose files use them")
        return {"result": "updated"}
    except Failed as error:
        why = str(error)
    # แอปไม่ขึ้น: ใส่ตัวเดิมคืน ทำได้เฉพาะเมื่อเครื่องเคยมีครบทุกตัว
    if set(old) != set(values):
        return {"result": "broken", "why": why}
    try:
        place.write(old)
        place.wait()
    except Failed as error:
        return {"result": "broken", "why": why + "; putting the old keys back also failed: " + str(error)}
    return {"result": "restored", "why": why}


def main():
    job = json.load(sys.stdin)
    place = {"compose": Compose, "k8s-secret": K8sSecret}[job["kind"]](job["place"])
    try:
        answer = push(place, job["values"]) if job["do"] == "push" else {"has": describe(place.read(), job["names"])}
    except Failed as error:
        answer = {"error": str(error)}
    print("VLAB " + json.dumps(answer))


if __name__ == "__main__":
    main()
