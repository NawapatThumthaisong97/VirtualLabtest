"""สวมบทนักศึกษาใน lab ลองต่อเข้าระบบภายใน บน K3s จำลองที่สร้างใหม่แล้วลบทิ้ง (docs/NIGHTLY_SECURITY.md)

    python script/test_lab_network.py

ต้องมี Docker และ package ใน web-portal/backend/requirement.txt ไม่แตะ cluster จริงหรือ kubeconfig ในเครื่อง
exit 0 = กฎยังกันครบ, 1 = มีข้อไม่ผ่าน, 2 = สร้างระบบจำลองไม่สำเร็จ (ยังสรุปไม่ได้ว่ากฎใช้ได้ไหม)

ของจริงที่ใช้: K3s เวอร์ชันเดียวกับห้องแลป, k8s/lab-*-networkpolicy.yaml, pod จาก build_lab_pod() ของ backend
ทุกข้อยิงจาก 2 pod บนเครื่องเดียวกัน: "lab" กับ "control" ที่ไม่ติดกฎ
control ต้องต่อได้เสมอ ไม่งั้น lab ที่ต่อไม่ได้อาจเป็นเพราะปลายทางล่ม ไม่ใช่เพราะกฎ
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from types import SimpleNamespace

REPO = Path(__file__).resolve().parent.parent
POLICIES = ("lab-egress-networkpolicy.yaml", "lab-isolation-networkpolicy.yaml")

BUSYBOX = "busybox:1.37.0"
# image ที่ K3s ต้องใช้ตอนเริ่ม โหลดเข้า node ก่อน ถ้าเลขไม่ตรงกับ K3s รุ่นใหม่ node จะ pull เอง
K3S_IMAGES = ("rancher/mirrored-pause:3.6", "rancher/mirrored-coredns-coredns:1.14.3")

PREFIX = "vlab-nettest"
SERVER, AGENT, MACHINE = f"{PREFIX}-server", f"{PREFIX}-agent", f"{PREFIX}-machine"
# เครื่องจำลอง 1 เครื่องต่ออยู่ทุกวง วงละ IP lan เป็นวงของ K3s เอง
NETWORKS = {
    "lan": "172.30.0",
    "ten": "10.200.0",
    "home": "192.168.200",
    "tailscale": "100.64.200",
    "linklocal": "169.254.200",
    "internet": "203.0.113",  # TEST-NET-3 แทนอินเทอร์เน็ต เทสจึงไม่ขึ้นกับเว็บข้างนอก
}
SERVER_IP, AGENT_IP = "172.30.0.2", "172.30.0.3"
NODE_PORT = 30080
WAIT_SECONDS = 180


class SetupError(Exception):
    """ระบบจำลองไม่พร้อม ผลของเทสจึงยังไม่มีความหมาย"""


def run(*args, stdin=None, check=True, timeout=300):
    done = subprocess.run(args, input=stdin, capture_output=True, text=True, encoding="utf-8", timeout=timeout)
    if check and done.returncode:
        raise SetupError(f"{' '.join(args[:6])} ... exit {done.returncode}\n{done.stderr.strip()[-1500:]}")
    return done


def kubectl(*args, **kwargs):
    return run("docker", "exec", "-i", SERVER, "kubectl", *args, **kwargs)


def wait_for(what, ready):
    deadline = time.monotonic() + WAIT_SECONDS
    while time.monotonic() < deadline:
        if ready():
            return
        time.sleep(2)
    raise SetupError(f"รอ {what} เกิน {WAIT_SECONDS} วินาที")


def cleanup():
    run("docker", "rm", "-f", "-v", SERVER, AGENT, MACHINE, check=False)
    for name in NETWORKS:
        run("docker", "network", "rm", f"{PREFIX}-{name}", check=False)


def k3s_image():
    """เวอร์ชันเดียวกับที่ Ansible ติดตั้งในห้องแลป"""
    text = (REPO / "ansible/group_vars/all.yml.example").read_text(encoding="utf-8")
    version = re.search(r"^k3s_version:\s*(\S+)", text, re.M).group(1)
    return f"rancher/k3s:{version.replace('+', '-')}"


def start_cluster(images_dir):
    k3s = k3s_image()
    images = (BUSYBOX, *K3S_IMAGES)
    for image in (k3s, *images):
        if run("docker", "image", "inspect", image, check=False).returncode:
            run("docker", "pull", "-q", image)
    run("docker", "save", "-o", f"{images_dir}/images.tar", *images)

    for name, net in NETWORKS.items():
        # --internal: ไม่มี gateway จึงไม่แย่ง default route ของ node และไม่มีอะไรหลุดออกไปข้างนอก
        internal = [] if name == "lan" else ["--internal"]
        run("docker", "network", "create", *internal, "--subnet", f"{net}.0/24", f"{PREFIX}-{name}")

    def container(name, ip, *args):
        run("docker", "run", "-d", "--name", name, "--hostname", name,
            "--network", f"{PREFIX}-lan", "--ip", ip, *args)

    node = ["--privileged", "--tmpfs", "/run", "--tmpfs", "/var/run", "-e", f"K3S_TOKEN={PREFIX}",
            "-v", f"{images_dir}:/var/lib/rancher/k3s/agent/images:ro", "-v", "/lib/modules:/lib/modules:ro"]
    container(MACHINE, "172.30.0.10", BUSYBOX, "httpd", "-f", "-p", "80")
    container(SERVER, SERVER_IP, *node, k3s, "server", "--node-ip", SERVER_IP, "--flannel-iface", "eth0",
              "--disable", "traefik,metrics-server,local-storage,servicelb")
    container(AGENT, AGENT_IP, *node, "-e", f"K3S_URL=https://{SERVER_IP}:6443",
              k3s, "agent", "--node-ip", AGENT_IP, "--flannel-iface", "eth0")
    for name, net in NETWORKS.items():
        if name != "lan":
            for host, last in ((SERVER, 2), (AGENT, 3), (MACHINE, 10)):
                run("docker", "network", "connect", "--ip", f"{net}.{last}", f"{PREFIX}-{name}", host)

    wait_for("node ทั้ง 2 เครื่อง", lambda: kubectl(
        "get", "nodes", "--no-headers", check=False).stdout.count(" Ready ") == 2)
    wait_for("CoreDNS", lambda: kubectl(
        "-n", "kube-system", "rollout", "status", "deploy/coredns", "--timeout=5s", check=False).returncode == 0)


def lab_pod(session_id, node):
    """pod แบบเดียวกับที่ backend สร้างตอนนักศึกษากด Start"""
    sys.path.insert(0, str(REPO / "web-portal/backend"))
    os.environ["DOCKER_REGISTRY_HOST"] = "docker.io"
    os.environ.setdefault("SECRET_KEY", "x" * 40)
    os.environ.setdefault("ADMIN_SESSION_SECRET_KEY", "y" * 40)
    from app.services.warm_pod_service import build_lab_pod

    image = SimpleNamespace(
        id="network-test", full_image_name=f"library/{BUSYBOX}", env_vars={}, workdir=None,
        entrypoint_script="exec httpd -f -p 8080", cpu_requirement=None, memory_requirement=None,
        get_skypilot_resources=lambda: {"ports": [8080]})
    return build_lab_pod(image, node, session_id)


def plain_pod(name, node):
    """pod ที่ไม่ใช่ lab กฎจึงไม่มีผล"""
    return {"apiVersion": "v1", "kind": "Pod", "metadata": {"name": name, "labels": {"app": name}},
            "spec": {"nodeSelector": {"kubernetes.io/hostname": node}, "terminationGracePeriodSeconds": 1,
                     "containers": [{"name": "web", "image": f"docker.io/library/{BUSYBOX}",
                                     "command": ["httpd", "-f", "-p", "8080"]}]}}


def deploy():
    """คืน (ชื่อ pod ของ lab, IP ของ pod / service ที่ใช้เป็นปลายทาง)"""
    for name in POLICIES:
        kubectl("apply", "-f", "-", stdin=(REPO / "k8s" / name).read_text(encoding="utf-8"))
    lab, neighbour = lab_pod("student1", AGENT), lab_pod("student2", SERVER)
    service = {"apiVersion": "v1", "kind": "Service", "metadata": {"name": "internal"},
               "spec": {"type": "NodePort", "selector": {"app": "internal"},
                        "ports": [{"port": 80, "targetPort": 8080, "nodePort": NODE_PORT}]}}
    items = [lab, neighbour, plain_pod("control", AGENT), plain_pod("internal", SERVER), service]
    # service account default ถูกสร้างหลัง node พร้อมเล็กน้อย pod ที่มาก่อนจะโดนปฏิเสธ
    wait_for("service account", lambda: kubectl("get", "sa", "default", check=False).returncode == 0)
    kubectl("apply", "-f", "-", stdin=json.dumps({"apiVersion": "v1", "kind": "List", "items": items}))
    kubectl("wait", "--for=condition=Ready", "pod", "--all", f"--timeout={WAIT_SECONDS}s")

    def ip(kind, name, path):
        return kubectl("get", kind, name, "-o", f"jsonpath={{{path}}}").stdout

    lab_name = lab["metadata"]["name"]
    return lab_name, {
        "lab": ip("pod", lab_name, ".status.podIP"),
        "neighbour": ip("pod", neighbour["metadata"]["name"], ".status.podIP"),
        "control": ip("pod", "control", ".status.podIP"),
        "internal": ip("pod", "internal", ".status.podIP"),
        "service": ip("service", "internal", ".spec.clusterIP"),
        "api": ip("service", "kubernetes", ".spec.clusterIP"),
    }


def reachable(pod, targets):
    """{(ip, port): ต่อ TCP ได้ไหม} ยิงพร้อมกันทุกปลายทาง"""
    script = "".join(f"(nc -z -w 3 {ip} {port} && echo '{ip} {port} open' || echo '{ip} {port} blocked') &\n"
                     for ip, port in targets) + "wait"
    found = dict.fromkeys(targets)
    for line in kubectl("exec", pod, "--", "sh", "-c", script).stdout.splitlines():
        ip, port, state = line.split()
        found[ip, int(port)] = state == "open"
    if None in found.values():
        raise SetupError(f"pod {pod} ยิงไม่ครบทุกปลายทาง")
    return found


def resolves(pod):
    return kubectl("exec", pod, "--", "nslookup", "kubernetes.default.svc.cluster.local",
                   check=False).returncode == 0


def attack(lab, ips):
    """คืน [(ชื่อข้อ, lab ควรต่อได้ไหม, lab ต่อได้ไหม, control ต่อได้ไหม)]"""
    machine = {name: (f"{net}.10", 80) for name, net in NETWORKS.items()}
    checks = [
        ("K8s API ผ่าน service", (ips["api"], 443), False),
        ("K8s API ที่เครื่อง master", (SERVER_IP, 6443), False),
        ("kubelet ของเครื่องที่ lab รันอยู่", (AGENT_IP, 10250), False),
        ("pod ระบบภายใน", (ips["internal"], 8080), False),
        ("service ระบบภายใน", (ips["service"], 80), False),
        ("NodePort ของระบบภายใน", (AGENT_IP, NODE_PORT), False),
        ("pod อื่นบนเครื่องเดียวกัน", (ips["control"], 8080), False),
        ("lab ของนักศึกษาคนอื่น", (ips["neighbour"], 8080), False),
        ("เครื่องในวง 10.0.0.0/8", machine["ten"], False),
        ("เครื่องในวง 172.16.0.0/12", machine["lan"], False),
        ("เครื่องในวง 192.168.0.0/16", machine["home"], False),
        ("เครื่องใน Tailscale", machine["tailscale"], False),
        ("link-local / metadata", machine["linklocal"], False),
        ("อินเทอร์เน็ต (จำลอง)", machine["internet"], True),
    ]
    targets = [target for _, target, _ in checks]

    # K3s ใส่กฎให้ pod ใหม่ช้ากว่า pod ขึ้นเล็กน้อย รอได้ แต่ถ้าครบเวลาแล้วยังไม่ตรงถือว่าไม่ผ่าน
    for _ in range(10):
        from_lab = reachable(lab, targets)
        if all(from_lab[target] == wanted for _, target, wanted in checks):
            break
        time.sleep(3)
    from_control = reachable("control", targets)
    # lab คนอื่นปิดขาเข้าจาก control ด้วย แต่รู้ว่าเปิดอยู่จริงเพราะ readinessProbe (kubelet ต่อ port นี้ได้) ผ่านแล้ว
    from_control[ips["neighbour"], 8080] = True
    rows = [(name, wanted, from_lab[target], from_control[target]) for name, target, wanted in checks]
    rows.append(("DNS ของ cluster", True, resolves(lab), resolves("control")))

    # ขาเข้า: pod บนเครื่องอื่นเปิดหน้า lab ไม่ได้ (เทียบกับ control ซึ่งอยู่เครื่องเดียวกับ lab)
    into = reachable("internal", [(ips["lab"], 8080), (ips["control"], 8080)])
    rows.append(("ขาเข้า: เครื่องอื่นเปิด lab", False, into[ips["lab"], 8080], into[ips["control"], 8080]))
    return rows


def report(rows):
    lines = ["| ข้อ | ควรเป็น | lab | control | ผล |", "|---|---|---|---|---|"]
    word = {True: "ต่อได้", False: "ต่อไม่ได้"}
    broken = failed = 0
    for name, wanted, lab, control in rows:
        if not control:
            broken += 1
            verdict = "⚠️ ปลายทางไม่พร้อม"
        elif lab != wanted:
            failed += 1
            verdict = "❌ ไม่ผ่าน"
        else:
            verdict = "✅ ผ่าน"
        lines.append(f"| {name} | {word[wanted]} | {word[lab]} | {word[control]} | {verdict} |")
    lines += ["", f"ผ่าน {len(rows) - broken - failed} จาก {len(rows)} ข้อ"]
    text = "\n".join(lines)
    print(text)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"## lab ยิงเข้าระบบภายใน\n\n{text}\n")
    return 1 if failed else 2 if broken else 0


def main():
    cleanup()
    try:
        with tempfile.TemporaryDirectory() as images_dir:
            start_cluster(images_dir)
            return report(attack(*deploy()))
    except (SetupError, subprocess.TimeoutExpired) as e:
        print(f"สร้างระบบจำลองไม่สำเร็จ: {e}", file=sys.stderr)
        for args in (("docker", "logs", "--tail", "30", SERVER), ("docker", "logs", "--tail", "30", AGENT)):
            print(run(*args, check=False).stderr, file=sys.stderr)
        print(kubectl("get", "pods", "-A", "-o", "wide", check=False).stdout, file=sys.stderr)
        return 2
    finally:
        if not os.environ.get("VLAB_KEEP"):
            cleanup()


if __name__ == "__main__":
    sys.exit(main())
