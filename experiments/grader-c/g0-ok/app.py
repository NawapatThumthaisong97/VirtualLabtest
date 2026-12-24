import json
import math
import os
import re
import signal
import subprocess
import tempfile
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).parent
PROBLEMS_DIR = Path(os.getenv("PROBLEMS_DIR", "/problems"))
DATA_DIR = Path(os.getenv("DATA_DIR", "/data"))
STUDENT_ID = os.getenv("STUDENT_ID", "unknown")

RUNNER_UID = int(os.getenv("RUNNER_UID", "1001"))
RUNNER_GID = int(os.getenv("RUNNER_GID", "1001"))

SUBMIT_COOLDOWN = float(os.getenv("SUBMIT_COOLDOWN", "3"))   # วินาที ระหว่างการส่งแต่ละครั้ง

COMPILE_TIMEOUT = 10                 # วินาที
COMPILE_MEM = 512 * 1024 * 1024      # 512 MB ตอนคอมไพล์
RUN_MEM = 256 * 1024 * 1024          # 256 MB ต่อโปรแกรมนักเรียน
FILE_LIMIT = 1 * 1024 * 1024         # ไฟล์/Output ที่เขียนได้สูงสุด 1 MB
MAX_READ = 64 * 1024                 # อ่าน Output กลับมาไม่เกิน 64 KB
MAX_DETAIL = 200                     # ตัดข้อความรายละเอียดที่ส่งกลับหน้าเว็บ
SAFE_ENV = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/tmp", "LANG": "C.UTF-8"}

START_TIME = datetime.now(timezone.utc)

app = FastAPI()
state_lock = threading.Lock()
log_lock = threading.Lock()
grading = False
last_submit_at = -1e9
best_scores: dict = {}


# ---------------------------------------------------------------- เวลาปิดแลป
def compute_deadline():
    """LAB_DEADLINE (ISO 8601) มาก่อน; ไม่งั้นใช้ LAB_DURATION_MINUTES นับจากเวลาเริ่ม Container"""
    raw = os.getenv("LAB_DEADLINE", "").strip()
    if raw:
        try:
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt
        except ValueError:
            print(f"WARN: LAB_DEADLINE รูปแบบไม่ถูกต้อง: {raw}", flush=True)
    mins = os.getenv("LAB_DURATION_MINUTES", "").strip()
    if mins:
        try:
            return START_TIME + timedelta(minutes=float(mins))
        except ValueError:
            print(f"WARN: LAB_DURATION_MINUTES รูปแบบไม่ถูกต้อง: {mins}", flush=True)
    return None


DEADLINE = compute_deadline()


def lab_status() -> dict:
    if DEADLINE is None:
        return {"open": True, "deadline": None, "seconds_left": None}
    left = (DEADLINE - datetime.now(timezone.utc)).total_seconds()
    return {"open": left > 0, "deadline": DEADLINE.isoformat(),
            "seconds_left": max(0, int(left))}


# ---------------------------------------------------------------- โจทย์
def load_problems() -> dict:
    """อ่านโจทย์ใหม่ทุกครั้ง (ครูเพิ่ม/แก้ไฟล์ได้โดยไม่ต้อง restart) ข้ามไฟล์ที่ไม่ถูกต้อง"""
    problems = {}
    for f in sorted(PROBLEMS_DIR.glob("*.json")):
        try:
            p = json.loads(f.read_text(encoding="utf-8"))
            ptype = p.get("type", "program")
            assert isinstance(p["id"], str) and isinstance(p["title"], str)
            assert isinstance(p["testcases"], list) and p["testcases"]
            assert ptype in ("program", "function")
            if ptype == "function":
                assert isinstance(p["harness"], str) and isinstance(p["function_name"], str)
            p["type"] = ptype
            problems[p["id"]] = p
        except (OSError, ValueError, KeyError, AssertionError) as e:
            print(f"WARN: ข้ามไฟล์โจทย์ {f.name}: {e!r}", flush=True)
    return problems


def max_score_of(problem: dict) -> int:
    return int(problem.get("max_score", 100))


def assign_points(problem: dict) -> list:
    """คืนคะแนนต่อ Test Case (ถ้าไม่ระบุ points จะหารเท่ากัน เศษไปอยู่เคสสุดท้าย)"""
    tests = problem["testcases"]
    if all("points" in t for t in tests):
        return [int(t["points"]) for t in tests]
    total, n = max_score_of(problem), len(tests)
    pts = [total // n] * n
    pts[-1] += total - sum(pts)
    return pts


# ---------------------------------------------------------------- Sandbox
def reap_runner_processes():
    """ฆ่า process ทุกตัวของ user runner ที่ค้างอยู่ (เช่นที่หนีออกจาก process group)"""
    for _ in range(3):
        killed = False
        for p in Path("/proc").iterdir():
            if not p.name.isdigit():
                continue
            try:
                if p.stat().st_uid == RUNNER_UID:
                    os.kill(int(p.name), signal.SIGKILL)
                    killed = True
            except (FileNotFoundError, ProcessLookupError, PermissionError, OSError):
                pass
        if not killed:
            break
        time.sleep(0.05)


def run_limited(cmd, cwd, stdin_text, timeout, mem_bytes, nproc=1):
    """รันคำสั่งด้วย user runner + จำกัดทรัพยากร คืน dict ผลการรัน"""
    limits = [
        "prlimit",
        f"--cpu={int(timeout) + 1}",
        f"--fsize={FILE_LIMIT}",
        f"--nproc={nproc}",
        "--nofile=64",
        "--core=0",
        f"--as={mem_bytes}",
    ]

    # ไฟล์ชั่วคราวแบบไม่มีชื่อ (ไม่มี path ให้นักเรียนสลับเป็น symlink ได้)
    with tempfile.TemporaryFile("w+b") as fin, \
         tempfile.TemporaryFile("w+b") as fout, \
         tempfile.TemporaryFile("w+b") as ferr:
        fin.write(stdin_text.encode("utf-8"))
        fin.seek(0)

        start = time.monotonic()
        proc = subprocess.Popen(
            limits + ["--"] + cmd,
            stdin=fin, stdout=fout, stderr=ferr,
            cwd=cwd, env=SAFE_ENV,
            user=RUNNER_UID, group=RUNNER_GID, extra_groups=[],
            start_new_session=True,
        )
        timed_out = False
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
        finally:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass
            proc.wait()
            reap_runner_processes()
        elapsed = time.monotonic() - start

        fout.seek(0)
        out_raw = fout.read(MAX_READ + 1)
        ferr.seek(0)
        err_raw = ferr.read(MAX_READ + 1)

    return {
        "returncode": proc.returncode,
        "timed_out": timed_out,
        "stdout": out_raw[:MAX_READ].decode("utf-8", errors="replace"),
        "stderr": err_raw[:MAX_READ].decode("utf-8", errors="replace"),
        "truncated": len(out_raw) > MAX_READ,
        "elapsed": round(elapsed, 3),
    }


# ---------------------------------------------------------------- ตัวตรวจ
def normalize(text: str) -> str:
    return "\n".join(line.rstrip() for line in text.strip().splitlines())


def clip(text: str, limit: int = MAX_DETAIL) -> str:
    text = text.strip()
    return text if len(text) <= limit else text[:limit] + "…"


def friendly_compile_error(problem: dict, stderr: str) -> str:
    if problem["type"] == "function":
        if re.search(r"multiple definition of [`'‘]main['’]", stderr):
            return ("โจทย์ข้อนี้ให้ส่งเฉพาะ function ห้ามเขียน main() เอง "
                    "(ระบบมี main ของโจทย์อยู่แล้ว)\n\n" + stderr)
        fname = problem["function_name"]
        if re.search(rf"undefined reference to [`'‘]{re.escape(fname)}['’]", stderr):
            return (f"ไม่พบ function ชื่อ {fname} — ตรวจชื่อและรูปแบบ (ชนิดคืนค่า/พารามิเตอร์) "
                    "ให้ตรงกับโจทย์\n\n" + stderr)
    return stderr


def judge(problem: dict, code: str) -> dict:
    tests = problem["testcases"]
    points = assign_points(problem)
    max_score = max_score_of(problem)
    time_limit = problem.get("time_limit", 2)
    code_bytes = code.replace("\x00", "").encode("utf-8", "replace")

    with tempfile.TemporaryDirectory() as d:
        work = Path(d)
        os.chmod(work, 0o777)   # ให้ user runner เขียนไฟล์ในโฟลเดอร์ทำงานได้

        if problem["type"] == "function":
            (work / "student.c").write_bytes(code_bytes)
            (work / "harness.c").write_text(problem["harness"], encoding="utf-8")
            cc = ["gcc", "harness.c", "student.c", "-O2", "-o", "main", "-lm"]
        else:
            (work / "main.c").write_bytes(code_bytes)
            cc = ["gcc", "main.c", "-O2", "-o", "main", "-lm"]

        comp = run_limited(cc, work, "", COMPILE_TIMEOUT, COMPILE_MEM, nproc=16)
        if comp["timed_out"] or comp["returncode"] != 0:
            msg = "คอมไพล์นานเกินกำหนด" if comp["timed_out"] else comp["stderr"]
            msg = friendly_compile_error(problem, msg)
            return {"verdict": "CE", "compile_error": msg[:2000], "score": 0,
                    "max_score": max_score, "passed": 0, "total": len(tests), "results": []}

        # ลบไฟล์ harness ออกก่อนรัน เพื่อไม่ให้โปรแกรมนักเรียนอ่านได้
        (work / "harness.c").unlink(missing_ok=True)

        results, passed, score = [], 0, 0
        for tc, pts in zip(tests, points):
            r = run_limited(["./main"], work, tc["input"], time_limit, RUN_MEM, nproc=1)
            rc = r["returncode"]
            if r["timed_out"]:
                status, detail = "TLE", f"เกิน {time_limit} วินาที"
            elif rc == -signal.SIGXFSZ or r["truncated"]:
                status, detail = "OLE", "Output ยาวเกินกำหนด"
            elif rc != 0:
                if rc < 0:
                    try:
                        detail = f"โปรแกรมถูกหยุดด้วย signal {signal.Signals(-rc).name}"
                    except ValueError:
                        detail = f"โปรแกรมถูกหยุดด้วย signal {-rc}"
                else:
                    detail = f"จบด้วยรหัส {rc}"
                status = "RE"
            elif normalize(r["stdout"]) == normalize(tc["expected"]):
                status, detail = "PASS", ""
                passed += 1
                score += pts
            else:
                status, detail = "WA", "ผลลัพธ์ไม่ตรงกับที่โจทย์ต้องการ"

            item = {"name": tc["name"], "status": status, "detail": detail,
                    "time": r["elapsed"], "points": pts,
                    "earned": pts if status == "PASS" else 0}
            if tc.get("public"):   # เฉพาะเคสตัวอย่างที่ครูเปิดเผย
                item["input"] = clip(tc["input"], 300)
                item["expected"] = clip(tc["expected"], 300)
                item["actual"] = clip(r["stdout"], 300)
            results.append(item)

    verdict = "ACCEPTED" if passed == len(tests) else "PARTIAL" if passed else "FAILED"
    return {"verdict": verdict, "compile_error": None, "score": score,
            "max_score": max_score, "passed": passed, "total": len(tests),
            "results": results}


# ---------------------------------------------------------------- ประวัติการส่ง / คะแนนสูงสุด
def load_best():
    try:
        with open(DATA_DIR / "submissions.jsonl", encoding="utf-8") as f:
            for line in f:
                try:
                    rec = json.loads(line)
                except ValueError:
                    continue
                pid, sc = rec.get("problem_id"), rec.get("score", 0)
                if pid and sc > best_scores.get(pid, -1):
                    best_scores[pid] = sc
    except OSError:
        pass


def log_submission(problem_id: str, code: str, result: dict):
    record = {
        "id": str(uuid.uuid4()),
        "time": datetime.now(timezone.utc).isoformat(),
        "student_id": STUDENT_ID,
        "problem_id": problem_id,
        "verdict": result["verdict"],
        "score": result["score"],
        "max_score": result["max_score"],
        "passed": result["passed"],
        "total": result["total"],
        "code": code,
    }
    line = json.dumps(record, ensure_ascii=False)
    print(line, flush=True)                       # ให้ระบบหลักเก็บจาก stdout ได้
    try:
        with log_lock, open(DATA_DIR / "submissions.jsonl", "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError:
        pass                                      # ไม่ให้การตรวจล้มเพราะเขียน log ไม่ได้
    if result["score"] > best_scores.get(problem_id, -1):
        best_scores[problem_id] = result["score"]


load_best()


# ---------------------------------------------------------------- API
class Submission(BaseModel):
    problem_id: str
    code: str = Field(max_length=65536)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/")
def index():
    return FileResponse(BASE_DIR / "index.html")


@app.get("/api/status")
def status():
    return {"student_id": STUDENT_ID, "best": best_scores,
            "cooldown": SUBMIT_COOLDOWN, **lab_status()}


@app.get("/api/problems")
def list_problems():
    # ส่งเฉพาะข้อมูลสาธารณะ ไม่ส่ง testcases / harness
    out = []
    for p in load_problems().values():
        out.append({
            "id": p["id"], "type": p["type"], "title": p["title"],
            "description": p.get("description", ""),
            "sample_in": p.get("sample_in", ""), "sample_out": p.get("sample_out", ""),
            "starter_code": p.get("starter_code", ""),
            "function_name": p.get("function_name"),
            "max_score": max_score_of(p),
        })
    return out


@app.post("/api/submit")
def submit(sub: Submission):
    global grading, last_submit_at

    if not lab_status()["open"]:
        raise HTTPException(status_code=403, detail="หมดเวลาทำโจทย์แล้ว ไม่รับงานส่งเพิ่ม")
    problem = load_problems().get(sub.problem_id)
    if problem is None:
        raise HTTPException(status_code=404, detail="ไม่พบโจทย์")

    with state_lock:
        if grading:
            raise HTTPException(status_code=429, detail="กำลังตรวจงานก่อนหน้าอยู่ รอสักครู่")
        wait = SUBMIT_COOLDOWN - (time.monotonic() - last_submit_at)
        if wait > 0:
            raise HTTPException(status_code=429,
                                detail=f"ส่งถี่เกินไป รออีก {math.ceil(wait)} วินาที")
        grading = True
    try:
        result = judge(problem, sub.code)
        log_submission(sub.problem_id, sub.code, result)
    finally:
        with state_lock:
            grading = False
            last_submit_at = time.monotonic()

    result["best"] = best_scores.get(sub.problem_id, 0)
    return result
