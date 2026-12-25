#!/usr/bin/env python3
"""เทียบ runtime ของ lab pod: runc / runc-hard / runc-userns / runsc

    REGISTRY=<ip>:5001 NODE=<worker> NODE_SSH="ssh user@<worker>" ./bench.py start|work|probe [image ...]

ต้องมี kubectl ที่ชี้ไป cluster ทดลอง (ห้ามใช้ cluster ที่มีคนเรียนอยู่) ผลเป็น JSON บรรทัดละค่าออกทาง stdout
"""
import json, os, statistics, subprocess, sys, time

REG, NODE = os.environ["REGISTRY"], os.environ["NODE"]
NODE_SSH = os.environ["NODE_SSH"].split()
ROUNDS = int(os.environ.get("ROUNDS", "3"))

HARD = {"seccompProfile": {"type": "RuntimeDefault"}}
STRICT = {**HARD, "allowPrivilegeEscalation": False, "capabilities": {"drop": ["ALL"]}}
NO_TOKEN = {"automountServiceAccountToken": False, "enableServiceLinks": False}
VARIANTS = {  # ชื่อ: (pod spec เพิ่ม, securityContext ของ container)
    "runc": ({}, None),
    "runc-hard": (NO_TOKEN, HARD),
    "runc-userns": ({**NO_TOKEN, "hostUsers": False}, HARD),
    "runsc": ({**NO_TOKEN, "runtimeClassName": "gvisor"}, HARD),
}
PROBE_ONLY = {"runc-strict": (NO_TOKEN, STRICT)}

JAVA = r'''mkdir -p /tmp/j && cd /tmp/j && for i in $(seq 200); do echo "public class C$i { int f(int x){ return x*$i; } }" > C$i.java; done
cat > Main.java <<X
import java.util.*; public class Main { public static void main(String[] a){ var m=new HashMap<Integer,Integer>(); long s=0;
for(int i=0;i<8000000;i++){ m.merge(i%50000,i,Integer::sum); s+=m.get(i%50000);} System.out.println(s);} }
X
'''
NODE_JS = r'''mkdir -p /tmp/n && cd /tmp/n && echo '{"name":"t","version":"1.0.0","dependencies":{"express":"4.21.2","vite":"5.4.11","typescript":"5.7.2"}}' > package.json && npm install --silent --no-audit --no-fund'''
MYSQL = r'''for i in $(seq 90); do mysql -h127.0.0.1 -uroot -px -e "select 1" >/dev/null 2>&1 && break; sleep 1; done
mysql -h127.0.0.1 -uroot -px -e "create database if not exists t; create table if not exists t.a(id int primary key auto_increment, k int, v varchar(64))" 2>/dev/null'''
RSRC = r'''mkdir -p /tmp/r && cd /tmp/r && Rscript -e 'options(repos="https://cloud.r-project.org"); download.packages("jsonlite","/tmp/r",type="source")' >/dev/null 2>&1; ls /tmp/r/jsonlite*.tar.gz >/dev/null'''

IMAGES = {  # port, command, env, เตรียม (ไม่จับเวลา), งานที่จับเวลา
    "java": dict(image="eclipse-temurin:21-jdk", port=8080, cmd="mkdir -p /srv/w && exec jwebserver -b 0.0.0.0 -p 8080 -d /srv/w",
                 prep=JAVA, work={"compile": "cd /tmp/j && rm -f *.class && javac *.java", "run": "cd /tmp/j && java Main"}),
    "node": dict(image="node:22-slim", port=3000, cmd="exec node -e \"require('http').createServer((q,r)=>r.end('ok')).listen(3000,'0.0.0.0')\"",
                 prep=NODE_JS, work={"exec-only": "true", "npm-ci": "cd /tmp/n && rm -rf node_modules && npm ci --offline --silent --no-audit --no-fund",
                                     "tsc": "cd /tmp/n && echo 'export const a:number=1' > a.ts && npx tsc --noEmit a.ts"}),
    "mysql": dict(image="mysql:8.0-debian", port=3306, env={"MYSQL_ROOT_PASSWORD": "x"}, prep=MYSQL, work={
        "insert-1x500": "(echo 'use t;'; for i in $(seq 500); do echo \"insert into a(k,v) values($i,md5($i));\"; done) | mysql -h127.0.0.1 -uroot -px 2>/dev/null",
        "query": "mysql -h127.0.0.1 -uroot -px t -e \"set session cte_max_recursion_depth=2000000; with recursive s(n) as (select 1 union all select n+1 from s where n<800000) select count(*),sum(crc32(md5(n))) from s\" 2>/dev/null"}),
    "r": dict(image="rocker/r-ver:4.4.2", port=8787, cmd="exec Rscript -e 's<-serverSocket(8787); repeat{c<-socketAccept(s,open=\"r+\"); close(c)}'",
              prep=RSRC, work={"install-pkg": "cd /tmp/r && mkdir -p lib && R CMD INSTALL -l lib jsonlite*.tar.gz >/dev/null 2>&1",
                               "model": "Rscript -e 'set.seed(1); d<-data.frame(matrix(rnorm(2e6),ncol=20)); for(i in 1:5) lm(X1~.,d); x<-matrix(rnorm(1e6),1000); invisible(solve(x))'"}),
    "code-server": dict(image="codercom/code-server:4.96.4", port=8080, prep="sudo -n true && sudo mkdir -p /root/x",
                        work={"git": "rm -rf /tmp/g && mkdir /tmp/g && cd /tmp/g && git init -q && for i in $(seq 300); do echo $i > f$i; done && git add . && git -c user.name=a -c user.email=a@a commit -qm x && git status --short",
                              "terminal": "for i in $(seq 100); do bash -lc true; done"}),
    "music-lab": dict(image="skypilot/music-lab:lab-01", port=8080, cmd="/bin/bash /run.sh", ports=[8080, 5173, 8443], prep="true",
                      work={"files": "rm -rf /tmp/f && mkdir /tmp/f && cd /tmp/f && for i in $(seq 1500); do echo $i > $i; done && cat * | wc -l && rm -rf /tmp/f"}),
}


def sh(*a, stdin=None, check=True, timeout=400):
    r = subprocess.run(a, input=stdin, capture_output=True, text=True, timeout=timeout)
    if check and r.returncode:
        raise RuntimeError(f"rc={r.returncode} {(r.stderr or r.stdout)[-300:]}")
    return r


def node_sh(cmd):
    return sh(*NODE_SSH, cmd).stdout


def emit(**kw):
    print(json.dumps(kw), flush=True)


def pod(name, img, variant):
    spec, sc = {**VARIANTS, **PROBE_ONLY}[variant]
    c = {"name": "lab", "image": f"{REG}/{img['image']}", "imagePullPolicy": "IfNotPresent",
         "env": [{"name": k, "value": v} for k, v in {"IDE_PASSWORD": "x", **img.get("env", {})}.items()],
         # hostPort บน 127.0.0.1 เหมือน lab จริง
         "ports": [{"containerPort": p, "hostPort": p, "hostIP": "127.0.0.1"} for p in img.get("ports", [img["port"]])],
         "readinessProbe": {"tcpSocket": {"port": img["port"]}, "periodSeconds": 1, "failureThreshold": 300},
         "resources": {"requests": {"cpu": "1", "memory": "1Gi"}, "limits": {"memory": "2Gi"}}}
    if img.get("cmd"):
        c["command"] = ["/bin/sh", "-c", img["cmd"]]
    if sc:
        c["securityContext"] = sc
    return {"apiVersion": "v1", "kind": "Pod", "metadata": {"name": name, "labels": {"vlab/lab": "true", "vlab/bench": "true"}},
            "spec": {**spec, "nodeSelector": {"kubernetes.io/hostname": NODE}, "restartPolicy": "Never",
                     "terminationGracePeriodSeconds": 1, "containers": [c]}}


def start(name, img, variant):
    t = time.monotonic()
    sh("kubectl", "apply", "-f", "-", stdin=json.dumps(pod(name, img, variant)))
    sh("kubectl", "wait", "--for=condition=Ready", f"pod/{name}", "--timeout=150s")
    return time.monotonic() - t


def stop(name):
    sh("kubectl", "delete", "pod", name, "--ignore-not-found", "--wait=true", check=False)


def why(name):
    """เหตุที่ pod ไม่ขึ้น: event ล่าสุด + log ท้าย"""
    ev = sh("kubectl", "get", "events", "--field-selector", f"involvedObject.name={name},type=Warning",
            "-o", "jsonpath={.items[-1:].message}", check=False).stdout
    return f"{ev} | {sh('kubectl', 'logs', name, '--tail=3', check=False).stdout}"


def ex(name, cmd, **kw):
    return sh("kubectl", "exec", "-i", name, "--", "sh", "-c", cmd, **kw)


def pod_mb(name):
    """RAM ที่เครื่องเสียจริงทั้ง pod (รวมตัว sandbox) = memory.current - inactive_file ของ cgroup"""
    uid = sh("kubectl", "get", "pod", name, "-o", "jsonpath={.metadata.uid}").stdout.replace("-", "_")
    out = node_sh(f"d=$(sudo find /sys/fs/cgroup/kubepods.slice -type d -name '*pod{uid}.slice' | head -1); "
                  "sudo cat $d/memory.current; sudo grep '^inactive_file' $d/memory.stat")
    cur, inact = out.split("\n")[:2]
    return round((int(cur) - int(inact.split()[1])) / 2**20)


def each(names, variants):
    for n in names:
        for v in variants:
            yield n, v, f"rt-{n}-{v}"


def cmd_start(names):
    broken = set()
    for r in range(ROUNDS + 1):  # รอบ 0 = อุ่นเครื่อง ไม่นับ สลับ variant ทุกรอบกันเครื่องร้อน/เย็นเอนเอียง
        for n, v, name in each(names, VARIANTS):
            if (n, v) in broken:
                continue
            try:
                s = start(name, IMAGES[n], v)
                if r:
                    emit(kind="start", image=n, variant=v, round=r, sec=round(s, 2))
                if r == 1:
                    time.sleep(8)
                    emit(kind="ram", image=n, variant=v, mb=pod_mb(name))
                    ok = [node_sh(f"timeout 5 bash -c 'echo > /dev/tcp/127.0.0.1/{p}' && echo ok || true").strip() == "ok"
                          for p in IMAGES[n].get("ports", [IMAGES[n]["port"]])]
                    emit(kind="hostport", image=n, variant=v, ok=all(ok))
            except Exception as e:
                broken.add((n, v))
                emit(kind="start", image=n, variant=v, round=r, error=f"{e} {why(name)}"[-500:])
            finally:
                stop(name)


def cmd_work(names):
    for n in names:
        img = IMAGES[n]
        for v in VARIANTS:
            name = f"rt-{n}-{v}"
            try:
                start(name, img, v)
                ex(name, img["prep"])
                for w, c in img["work"].items():
                    ex(name, c)  # รอบอุ่นเครื่อง
                    ts = []
                    for _ in range(ROUNDS):
                        t = time.monotonic(); ex(name, c); ts.append(time.monotonic() - t)
                    emit(kind="work", image=n, variant=v, work=w, median=round(statistics.median(ts), 2), all=[round(x, 2) for x in ts])
                emit(kind="ram-after-work", image=n, variant=v, mb=pod_mb(name))
            except Exception as e:
                emit(kind="work", image=n, variant=v, error=str(e)[-250:])
            finally:
                stop(name)


def cmd_probe(names):
    """ต้องมี ./probe (gcc -static -O1 -o probe probe.c) อยู่ข้างไฟล์นี้ และ bpftrace บน NODE"""
    binary = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "probe"), "rb").read()
    for v in [*VARIANTS, *PROBE_ONLY]:
        name = f"rt-probe-{v}"
        try:
            start(name, IMAGES["java"], v)
            subprocess.run(["kubectl", "exec", "-i", name, "--", "sh", "-c", "cat > /tmp/probe && chmod +x /tmp/probe"],
                           input=binary, check=True, timeout=60)
            res = dict(line.split(" ", 1) for line in ex(name, "/tmp/probe").stdout.splitlines())
            uid = sh("kubectl", "get", "pod", name, "-o", "jsonpath={.metadata.uid}").stdout.replace("-", "_")
            # มองจากเครื่องจริง: process ของ pod เป็น uid อะไร และเรียก syscall ของ kernel จริงกี่ชนิดระหว่างที่ probe รัน
            pids = f"$(sudo find /sys/fs/cgroup/kubepods.slice -path '*pod{uid}*' -name cgroup.procs -exec cat {{}} + | sort -un)"
            res["host_uids"] = node_sh(f"ps -o uid= -p $(echo {pids} | tr ' ' ,) | sort -un | tr '\n' ' '").strip()
            tr = subprocess.Popen([*NODE_SSH, f"d=$(sudo find /sys/fs/cgroup/kubepods.slice -type d -name '*pod{uid}.slice' | head -1); "
                                   "f=$(for c in $d/*/; do echo -n \"cgroup == cgroupid(\\\"$c\\\") || \"; done); "
                                   "sudo timeout -s INT 25 bpftrace -e \"tracepoint:raw_syscalls:sys_enter /${f% || }/ { @[args->id] = count(); }\""],
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            time.sleep(12)
            ex(name, "/tmp/probe")
            out, err = tr.communicate(timeout=60)
            res["host_syscalls_used"] = sum(line.startswith("@[") for line in out.splitlines()) or f"error: {err[-200:]}"
            emit(kind="probe", variant=v, **res)
        except Exception as e:
            emit(kind="probe", variant=v, error=str(e)[-250:])
        finally:
            stop(name)


if __name__ == "__main__":
    names = sys.argv[2:] or list(IMAGES)
    # รอบก่อนที่ถูกหยุดกลางคันทิ้ง pod ค้างไว้จับ hostPort
    sh("kubectl", "delete", "pod", "-l", "vlab/bench=true", "--ignore-not-found", "--wait=true")
    {"start": cmd_start, "work": cmd_work, "probe": cmd_probe}[sys.argv[1]](names)
