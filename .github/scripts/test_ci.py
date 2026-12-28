"""รัน: python3 -m unittest discover -s .github/scripts"""
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(__file__))
import ci  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
NONE = dict.fromkeys(ci.CATEGORIES, False)


def git(*args):
    return subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
         "-c", "core.autocrlf=false", "-c", "core.hooksPath=/dev/null", *args],
        check=True, capture_output=True, text=True, encoding="utf-8",
    ).stdout.strip()


def write(path, text="x\n"):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(text, encoding="utf-8")


class Changes(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(tmp.name)
        git("init", "-q")
        for path in ("README.md", "scan-runner/old.py", "k8s/auth/a.yaml"):
            write(path, f"{path}\n")
        self.base = self.commit()

    def commit(self):
        git("add", "-A")
        git("commit", "-q", "--allow-empty", "-m", "c")
        return git("rev-parse", "HEAD")

    def pr(self, base=None):
        env = {"BASE_SHA": base or self.base, "HEAD_SHA": self.commit()}
        patch = mock.patch.dict(os.environ, env)
        patch.start()
        self.addCleanup(patch.stop)
        return ci.categories("pull_request")

    def true(self, result):
        return {name for name, value in result.items() if value}

    def test_docs_only(self):
        write("docs/คู่มือ ใหม่.md")
        self.assertEqual(self.pr(), NONE)

    def test_backend(self):
        write("web-portal/backend/app/main.py")
        self.assertEqual(self.true(self.pr()), {"backend", "lint"})

    def test_files_outside_backend_that_its_tests_read(self):
        write("sensorstream/camera/camera.txt")
        write("k8s/auth/b.yaml")
        self.assertEqual(self.true(self.pr()), {"backend", "infra"})

    def test_deleted_file(self):
        os.remove("scan-runner/old.py")
        self.assertEqual(self.true(self.pr()), {"scan_runner", "lint"})
        self.assertEqual(ci.lint_files("py"), [])

    def test_rename_counts_both_sides(self):
        os.makedirs("docs")
        os.rename("k8s/auth/a.yaml", "docs/a.yaml")
        self.assertEqual(self.true(self.pr()), {"backend", "infra"})

    def test_names_with_spaces_and_thai(self):
        write("web-portal/frontend/src/ปุ่ม ใหม่.tsx")
        write("script/เครื่องมือ ใหม่.py")
        self.assertEqual(self.true(self.pr()), {"frontend", "lint"})
        self.assertEqual(ci.lint_files("js"), ["./src/ปุ่ม ใหม่.tsx"])
        self.assertEqual(ci.lint_files("py"), ["./script/เครื่องมือ ใหม่.py"])
        # lint.yml เรียกจาก web-portal/frontend
        os.chdir("web-portal/frontend")
        self.assertEqual(ci.lint_files("js"), ["./src/ปุ่ม ใหม่.tsx"])

    def test_github_folder_runs_everything(self):
        write(".github/workflows/x.yml")
        self.assertEqual(self.true(self.pr()), set(ci.CATEGORIES))

    def test_uses_merge_base_not_base_tip(self):
        fork = self.base
        write("terraform/main.tf")
        base_tip = self.commit()
        git("checkout", "-q", fork)
        write("docs/b.md")
        self.assertEqual(self.pr(base_tip), NONE)

    def test_base_not_found_fails(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.pr("0" * 40)

    def test_base_empty_fails(self):
        with mock.patch.dict(os.environ, {"BASE_SHA": "", "HEAD_SHA": ""}), self.assertRaises(SystemExit):
            ci.categories("pull_request")

    def test_push_runs_everything_but_lint(self):
        self.assertEqual(ci.categories("push"), {**dict.fromkeys(ci.CATEGORIES, True), "lint": False})

    def test_unknown_event_fails(self):
        # workflow_dispatch: ข้าม lint และสแกน commit แต่จะได้ ci-ok เขียวบน SHA เดียวกับ PR จึงไม่รับ
        for event in ("schedule", "workflow_dispatch"):
            with self.assertRaises(SystemExit, msg=event):
                ci.categories(event)


def needs(wanted=(), **results):
    outputs = {name: str(name in wanted).lower() for name in ci.CATEGORIES}
    jobs = {job: {"result": "success" if output in wanted else "skipped"} for job, output in ci.GATED.items()}
    jobs.update({job: {"result": "success"} for job in ci.ALWAYS})
    jobs["changes"]["outputs"] = outputs
    for job, result in results.items():
        jobs[job.replace("_", "-")]["result"] = result
    return jobs


class Gate(unittest.TestCase):
    def ok(self, value):
        return ci.gate(value)[0]

    def test_pass(self):
        self.assertTrue(self.ok(needs({"backend", "lint"})))
        self.assertTrue(self.ok(needs()))

    def test_failed_or_cancelled_or_unknown_result(self):
        for result in ("failure", "cancelled", "neutral", ""):
            self.assertFalse(self.ok(needs({"backend"}, backend=result)), result)
            self.assertFalse(self.ok(needs(frontend=result)), result)

    def test_skipped_although_wanted(self):
        self.assertFalse(self.ok(needs({"infra"}, infra="skipped")))

    def test_always_jobs_must_succeed(self):
        for job in ci.ALWAYS:
            for result in ("skipped", "failure", "cancelled"):
                self.assertFalse(self.ok(needs(**{job.replace("-", "_"): result})), (job, result))

    def test_missing_output_or_job_or_extra_job(self):
        no_output = needs()
        del no_output["changes"]["outputs"]["backend"]
        no_job = needs()
        del no_job["lint"]
        extra = {**needs(), "new-job": {"result": "success"}}
        for value in (no_output, no_job, extra, {}):
            self.assertFalse(self.ok(value))


class RepoWiring(unittest.TestCase):
    """กันลืมต่อของใหม่เข้ากับ CI"""

    def test_every_job_is_in_ci_ok_needs(self):
        text = (REPO / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        jobs = set(re.findall(r"^  ([\w-]+):\n", text.split("\njobs:\n")[1], re.M)) - {"ci-ok"}
        listed = set(re.search(r"^    needs: \[(.+)\]$", text, re.M)[1].split(", "))
        self.assertEqual(listed, jobs)
        self.assertEqual(jobs, set(ci.ALWAYS) | set(ci.GATED))

    def test_every_backend_test_folder_has_a_job(self):
        text = (REPO / ".github/workflows/backend-tests.yml").read_text(encoding="utf-8")
        runs = " ".join(re.findall(r"^ +run: pytest (.+)$", text, re.M)).split()
        folders = {p.relative_to(REPO / "web-portal/backend").parts[1]
                   for p in (REPO / "web-portal/backend/tests").glob("*/**/test_*.py")}
        self.assertEqual({f"tests/{name}" for name in folders} - set(runs), set())

    def test_every_terraform_root_is_in_matrix(self):
        # ทุกโฟลเดอร์ที่มี .tf ถือเป็น root (repo นี้ไม่มี module ร่วม)
        text = (REPO / ".github/workflows/infra-checks.yml").read_text(encoding="utf-8")
        matrix = set(re.findall(r"^          - (.+)$", text.split("        root:\n")[1].split("    steps:")[0], re.M))
        files = subprocess.run(["git", "ls-files", "-z", "*.tf"], cwd=REPO, check=True,
                               capture_output=True).stdout.decode().split("\0")
        self.assertEqual(matrix, {os.path.dirname(f) for f in files if f})


if __name__ == "__main__":
    unittest.main()
