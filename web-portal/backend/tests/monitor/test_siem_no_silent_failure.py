"""
SIEM ต้องไม่พังแบบเงียบ: ส่วนไหนหยุดทำงานต้องเห็นได้ และเวลาของเหตุต้องเป็นเวลาที่เกิดจริง
"""
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

from test_siem_web_shipping import load

REPO_ROOT = Path(__file__).resolve().parents[4]
LAYER1 = REPO_ROOT / "k8s/siem/layer1-collector"
ANSIBLE_RULES = REPO_ROOT / "ansible/roles/siem-layer1-collector/templates/vlab_custom_rules.yaml.j2"

needs_docker = pytest.mark.skipif(not shutil.which("docker"), reason="needs Docker")


def falco_pod() -> dict:
    return load(LAYER1 / "02-falco-daemonset.yaml")["spec"]["template"]["spec"]


def k8s_rules() -> str:
    return load(LAYER1 / "01-falco-rules-configmap.yaml")["data"]["vlab_custom_rules.yaml"]


class TestFalco:
    """Falco ล้มแล้วต้องเห็น และกฎ VLab ต้องยิงได้"""

    def test_falco_runs_directly(self):
        """pod รัน falco ตรงๆ ไม่มี shell ครอบแล้ว sleep ทับตอนล้ม"""
        (container,) = falco_pod()["containers"]
        assert container["command"] == ["/usr/bin/falco"]
        assert "sleep" not in " ".join(container["args"])

    def test_falco_version_loads_on_patched_ubuntu_kernels(self):
        """Falco ก่อน 0.45.2 โหลด eBPF ไม่ได้บน Ubuntu 6.8.0-151 ขึ้นไป"""
        image = falco_pod()["containers"][0]["image"]
        assert tuple(map(int, image.rsplit(":", 1)[1].split("."))) >= (0, 45, 2)

    def test_containerd_socket_is_under_host_root(self):
        """Falco หา socket ใต้ HOST_ROOT ถ้า mount ที่อื่นจะไม่รู้ชื่อ pod"""
        (container,) = falco_pod()["containers"]
        host_root = next(e["value"] for e in container["env"] if e["name"] == "HOST_ROOT")
        mounts = {m["mountPath"] for m in container["volumeMounts"]}
        assert f"{host_root}/run/k3s/containerd" in mounts

    def test_rules_do_not_need_container_name(self):
        """ชื่อ container หาไม่เจอ กฎต้องยังยิง"""
        for item in yaml.safe_load(k8s_rules()):
            assert "container.name" not in item.get("condition", ""), item

    def test_ansible_rules_match_k8s(self):
        """กฎฝั่ง EC2 (Ansible) ตรงกับฝั่ง k3s"""
        assert yaml.safe_load(ANSIBLE_RULES.read_text(encoding="utf-8")) == yaml.safe_load(k8s_rules())

    @needs_docker
    def test_rules_compile(self, tmp_path):
        """Falco รุ่นที่ใช้จริงอ่านกฎได้โดยไม่มี error"""
        (tmp_path / "vlab.yaml").write_text(k8s_rules(), encoding="utf-8")
        tmp_path.chmod(0o755)
        res = subprocess.run(
            ["docker", "run", "--rm", "-v", f"{tmp_path}:/t:ro", "--entrypoint", "/usr/bin/falco",
             falco_pod()["containers"][0]["image"], "-V", "/etc/falco/falco_rules.yaml", "-V", "/t/vlab.yaml"],
            capture_output=True, text=True, encoding="utf-8",
        )
        assert res.returncode == 0, res.stdout + res.stderr
