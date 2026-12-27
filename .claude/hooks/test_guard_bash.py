"""ทดสอบด้วยข้อความคำสั่งเท่านั้น ไม่มีการรันคำสั่งในรายการนี้จริง

รัน: python -m unittest discover -s .claude/hooks
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import guard_bash

HOOK = Path(__file__).with_name("guard_bash.py")
CTX = "--context k3d-vlab-staging"

BLOCKED = [
    # push เข้า main
    "git push origin main",
    "git push origin HEAD:main",
    "git push origin feat/x:refs/heads/main",
    "git push origin --delete main",
    "git push origin :main",
    "git push origin heads/main",
    "git checkout - && git push",
    "git switch - && git push",
    "git push --all origin",
    "git -C some/dir push origin main",
    "git -c user.name=x push origin main 2>&1 | tail -3",
    "git add . && git commit -m 'x' && git push origin main",
    "git switch main && git push",
    # force push
    "git push --force origin feat/x",
    "git push -f",
    "git push -uf origin feat/x",
    "git push --force-with-lease origin feat/x",
    "git push origin +feat/x",
    "git push --mirror",
    # terraform
    "terraform apply",
    "terraform -chdir=terraform apply -auto-approve",
    "cd terraform && terraform destroy",
    "TF_LOG=debug terraform apply",
    "docker run --rm hashicorp/terraform:1.9 apply",
    "/usr/local/bin/terraform apply",
    '"C:\\tools\\terraform.exe" apply',
    # ansible
    "ansible-playbook site.yml",
    "ansible-playbook -i inventory.yml site.yml --check",
    "wsl -d Ubuntu -- ansible-playbook site.yml",
    "uv run ansible-playbook site.yml",
    # kubectl
    "kubectl get pods",
    "kubectl --context prod get pods",
    "kubectl --context=prod delete ns x",
    f"kubectl {CTX} --context prod get pods",
    f"kubectl {CTX} --server=https://example.com get pods",
    "kubectl exec pod -- sh --context k3d-vlab-staging",
    f"kubectl {CTX} get pods; kubectl delete pod x",
    "sudo k3s kubectl get pods",
    "ssh host 'kubectl get pods'",
    "ssh host kubectl get pods",
    "echo a | xargs -n1 kubectl delete pod",
    "find . -name '*.yaml' -exec kubectl apply -f {} ;",
    # ซ่อนในโครงสร้างอื่น
    'bash -c "terraform apply"',
    "bash -lc 'cd x && kubectl get pods'",
    'echo "$(kubectl get pods)"',
    "x=`terraform apply`",
    "if true; then terraform apply; fi",
    "for i in 1 2; do kubectl get pods; done",
    "(cd terraform; terraform apply)",
    "terraform \\\n  apply",
    "bash <<'EOF'\nterraform apply\nEOF",
    "cat <<'EOF' > note.md\nhello\nEOF\nterraform apply",
    "cat <<'EOF' | ssh host bash\nterraform apply\nEOF",
    'bash <<< "terraform apply"',
    'echo "terraform apply" | bash',
    'echo -e "terraform apply" | bash',
    "printf 'terraform apply\\n' | bash",
    "sudo k3s kubectl exec pod -- ls /",
    "sudo kubectl exec pod -- rm -rf /data",
    "ssh host kubectl exec pod -- cp a b",
    "wsl -- kubectl exec pod -- ls /",
    "wsl kubectl exec pod -- ls /",
    "wsl -d Ubuntu kubectl exec pod -- rm -rf /data",
    "wsl sudo k3s kubectl exec pod -- ls /",
    "docker run --rm -w /install hashicorp/terraform:1.9 apply",
    "echo kubectl get pods | ssh host bash",
    'docker run --rm -v "$PWD:/terraform" -w /terraform hashicorp/terraform:1.9 apply',
    "git switch --track origin/main && git push",
    "echo 'unclosed ; terraform apply",
]

ALLOWED = [
    "git push -u origin feat/x",
    "git push origin feat/main-page",
    "git push origin main:feat/x",
    "git push --tags",
    "git switch -c feat/x origin/main && git push -u origin HEAD",
    "git status",
    "git log origin/main..HEAD",
    "git commit -m 'terraform apply และ kubectl get pods'",
    'git commit -m "ห้าม git push origin main"',
    "terraform fmt -check -recursive",
    "terraform -chdir=terraform validate",
    "terraform plan -destroy",
    "ansible-playbook --syntax-check -i inventory.yml.example site.yml",
    f"kubectl {CTX} get pods",
    f"kubectl {CTX} get pods --selector=app=x --sort-by=.metadata.name",
    f"kubectl get pods {CTX.replace(' ', '=')} -n x 2>&1 | head",
    f"kubectl {CTX} exec pod -- sh -c 'ls'",
    "grep -rn 'kubectl' k8s",
    "grep -rn kubectl k8s > out.txt",
    "echo terraform apply",
    "command -v kubectl",
    "docker pull bitnami/kubectl",
    "docker compose up -d",
    'docker run --rm -v "$PWD:/terraform" -w /terraform hashicorp/terraform:1.9 validate',
    "sudo apt-get install -y kubectl",
    "wsl -d Ubuntu -- which ansible-playbook",
    "ansible-playbook --version",
    "echo 'terraform apply' | grep apply",
    "grep apply <<< 'terraform apply'",
    "git switch --track origin/feat/x && git push",
    "cat <<'EOF' > note.md\nit's kubectl get pods\nterraform apply\nEOF",
    "pytest -k 'push and main' # terraform apply",
    "echo 'unclosed",
    "",
]


class GuardTest(unittest.TestCase):
    def check(self, command, branches=("feat/x",), powershell=False):
        with mock.patch.object(guard_bash, "git_branches", return_value=list(branches)):
            return guard_bash.Guard(".").check(command, powershell)

    def test_blocked(self):
        for command in BLOCKED:
            with self.subTest(command=command):
                self.assertIsNotNone(self.check(command))

    def test_allowed(self):
        for command in ALLOWED:
            with self.subTest(command=command):
                self.assertIsNone(self.check(command))

    def test_implicit_push_depends_on_current_branch(self):
        for command in ("git push", "git push origin", "git push origin HEAD", 'git push origin "$BRANCH"'):
            with self.subTest(command=command):
                self.assertIsNone(self.check(command))
                self.assertIsNotNone(self.check(command, branches=("main",)))
                self.assertIsNotNone(self.check(command, branches=("feat/x", "main")))
                self.assertIsNotNone(self.check(command, branches=()))

    def test_checkout_of_a_file_does_not_hide_main(self):
        self.assertIsNotNone(self.check("git checkout README.md && git push", branches=("main",)))

    def test_powershell(self):
        blocked = [
            "& 'C:\\tools\\terraform.exe' apply",
            "C:\\tools\\kubectl.exe get pods",
            "terraform `\n  apply",
            "1..3 | ForEach-Object { kubectl delete pod $_ }",
            "Set-Location C:\\repo; git push origin main",
            'powershell -Command "terraform destroy"',
            "$out = terraform apply -auto-approve",
            "$out=terraform apply",
            "$h.out = terraform apply",
            "$pods = kubectl get pods -o json",
            "$r = git push origin main 2>&1",
            "[string]$log += kubectl get pods",
            "$env:OUT = kubectl get pods",
            "Start-Process terraform -ArgumentList 'apply','-auto-approve'",
            "Start-Process git -ArgumentList 'push origin main' -Wait",
        ]
        allowed = [
            "Get-ChildItem C:\\repo\\terraform\\",
            "$name = 'terraform apply'",
            "Start-Process terraform -ArgumentList 'validate'",
            f"kubectl {CTX} get pods",
            "git commit -m @'\nit's terraform apply\n'@",
        ]
        for command in blocked:
            with self.subTest(command=command):
                self.assertIsNotNone(self.check(command, powershell=True))
        for command in allowed:
            with self.subTest(command=command):
                self.assertIsNone(self.check(command, powershell=True))


class GitBranchesTest(unittest.TestCase):
    def test_reads_current_branch_and_push_target(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            def git(*args, cwd=f"{tmp}/work"):
                subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)

            git("init", "-q", "--bare", "remote", cwd=tmp)
            git("init", "-q", "-b", "main", "work", cwd=tmp)
            git("-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false",
                "commit", "-q", "--allow-empty", "-m", "x")
            git("remote", "add", "origin", f"{tmp}/remote")
            git("push", "-q", "origin", "main")
            self.assertEqual(guard_bash.git_branches(f"{tmp}/work"), ["main"])
            # branch ชื่ออื่นที่ตั้งให้ push เข้า main
            git("switch", "-q", "-c", "feat/x", "--track", "origin/main")
            git("config", "push.default", "upstream")
            self.assertEqual(guard_bash.git_branches(f"{tmp}/work"), ["feat/x", "main"])
            self.assertEqual(guard_bash.git_branches(f"{tmp}/missing"), [])


class HookProcessTest(unittest.TestCase):
    """ส่ง JSON แบบเดียวกับที่ Claude Code ส่งให้ hook"""

    def run_hook(self, stdin):
        return subprocess.run([sys.executable, str(HOOK)], input=stdin, capture_output=True, timeout=30)

    def payload(self, command):
        return json.dumps({"tool_name": "Bash", "cwd": ".", "tool_input": {"command": command}}).encode()

    def test_block_is_exit_2_with_reason(self):
        result = self.run_hook(self.payload("terraform apply"))
        self.assertEqual(result.returncode, 2)
        self.assertIn("terraform", result.stderr.decode("utf-8"))

    def test_allow_is_silent_exit_0(self):
        result = self.run_hook(self.payload("git status"))
        self.assertEqual((result.returncode, result.stdout, result.stderr), (0, b"", b""))

    def test_bad_input_blocks(self):
        for stdin in (b"", b"not json", b"{}"):
            with self.subTest(stdin=stdin):
                self.assertEqual(self.run_hook(stdin).returncode, 2)


if __name__ == "__main__":
    unittest.main()
