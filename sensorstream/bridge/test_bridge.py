import csv
import json
import tempfile
import threading
import time
import unittest
from pathlib import Path

from bridge import Stacks, append, due_stacks, parse, stack_env, stack_loop, trigger_loop

TOPIC = "sensors/home-cam/bear"
GOOD = {"ts": "2026-12-18T06:00:05+07:00", "bear": True, "conf": 0.82, "x": 312, "y": 188, "moved": False}


def row(**changes):
    return parse(TOPIC, json.dumps({**GOOD, **changes}))


class Parse(unittest.TestCase):
    def test_good(self):
        self.assertEqual(row(), {"ts": "2026-12-18T06:00:05+07:00", "device": "home-cam", "bear": 1,
                                 "conf": 0.82, "x": 312, "y": 188, "moved": 0})

    def test_missing_bear_has_no_position(self):
        self.assertIsNone(row(bear=False, conf=0.0, x=None, y=None)["x"])

    def test_utc_becomes_thai_day(self):
        self.assertEqual(row(ts="2026-12-17T18:00:00+00:00")["ts"], "2026-12-18T01:00:00+07:00")

    def test_rejects_bad_messages(self):
        for changes in ({"ts": "2026-12-18T06:00:05"}, {"ts": None}, {"ts": "=cmd"}, {"bear": "yes"},
                        {"conf": 2}, {"conf": True}, {"x": None}, {"x": float("nan")}, {"y": "1,2"}, {"moved": 1}):
            with self.subTest(changes), self.assertRaises(ValueError):
                row(**changes)
        for topic, payload in ((TOPIC, b"not json"), (TOPIC, b"[]"), (TOPIC, b"\xff"),
                               ("sensors/../bear", json.dumps(GOOD)), ("sensors/a/temp", json.dumps(GOOD))):
            with self.subTest(topic=topic, payload=payload), self.assertRaises(ValueError):
                parse(topic, payload)


class Append(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name) / "raw"

    def test_one_file_per_day_one_header(self):
        a = append(self.dir, row())
        append(self.dir, row())
        b = append(self.dir, row(ts="2026-12-19T00:00:00+07:00"))
        self.assertEqual([a.name, b.name], ["2026-12-18.csv", "2026-12-19.csv"])
        self.assertEqual(len(a.read_text().splitlines()), 3)

    def test_recovers_from_half_written_line(self):
        path = append(self.dir, row())
        with path.open("a") as f:
            f.write("2026-12-18T06:0")
        append(self.dir, row(conf=0.5))
        self.assertEqual(list(csv.DictReader(path.read_text().splitlines()))[-1]["conf"], "0.5")


class Trigger(unittest.TestCase):
    def test_keeps_going_after_failure_and_never_overlaps(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "runs"
            stop = threading.Event()
            command = ["sh", "-c", f"echo start >> {out}; sleep 0.3; echo end >> {out}; exit 1"]
            thread = threading.Thread(target=trigger_loop, args=(command, 1, stop))
            with self.assertLogs("bridge", "ERROR"):
                thread.start()
                time.sleep(2.6)
                stop.set()
                thread.join()
            lines = out.read_text().split()
        self.assertGreaterEqual(len(lines), 4)
        self.assertEqual(lines, ["start", "end"] * (len(lines) // 2))


    def test_skips_while_stacks_active(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "runs"
            stop = threading.Event()
            thread = threading.Thread(target=trigger_loop, args=(["sh", "-c", f"echo x >> {out}"], 1, stop, lambda: True))
            thread.start()
            time.sleep(1.5)
            stop.set()
            thread.join()
            self.assertFalse(out.exists())


def stack(slug, status="running", interval=300, users=("cam",)):
    return {"slug": slug, "status": status, "interval_seconds": interval, "payload_url": f"o/r/s/{slug}.json",
            "workflow": {"WorkflowName": f"sensorstream-{slug}"},
            "devices": [{"name": u, "mqtt_user": f"{slug}-{u}"} for u in users]}


class Control:
    def __init__(self, tmp):
        self.dir = Path(tmp)
        self.gen = 0

    def write(self, *stacks):
        self.gen += 1
        (self.dir / "stacks.json").write_text(json.dumps({"stacks": list(stacks)}))
        (self.dir / "generation").write_text(f"{self.gen}\n")


class MultiStack(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.control = Control(self.tmp.name)
        self.stacks = Stacks(self.tmp.name)
        self.base = Path(self.tmp.name) / "raw"

    def tearDown(self):
        self.tmp.cleanup()

    def test_no_control_is_legacy(self):
        self.assertFalse(self.stacks.refresh())
        self.assertFalse(self.stacks.active)
        self.assertEqual(self.stacks.raw_dir_for(self.base, "home-cam"), self.base)
        self.assertEqual(Stacks(None).raw_dir_for(self.base, "x"), self.base)

    def test_routes_by_device_and_drops_unknown_or_stopped(self):
        self.control.write(stack("capy"), stack("dog", "paused"), stack("old", "stopped"))
        self.assertTrue(self.stacks.refresh())
        self.assertEqual(self.stacks.raw_dir_for(self.base, "capy-cam"), self.base / "capy")
        self.assertEqual(self.stacks.raw_dir_for(self.base, "dog-cam"), self.base / "dog")  # paused ยังเก็บ
        self.assertIsNone(self.stacks.raw_dir_for(self.base, "old-cam"))
        self.assertIsNone(self.stacks.raw_dir_for(self.base, "home-cam"))  # legacy user ไม่อยู่ใน stack

    def test_csv_per_stack_folder(self):
        self.control.write(stack("capy"), stack("dog"))
        self.stacks.refresh()
        for user in ("capy-cam", "dog-cam"):
            r = parse(f"sensors/{user}/bear", json.dumps(GOOD))
            append(self.stacks.raw_dir_for(self.base, user), r)
        self.assertTrue((self.base / "capy" / "2026-12-18.csv").exists())
        self.assertIn("dog-cam", (self.base / "dog" / "2026-12-18.csv").read_text())

    def test_refresh_only_on_new_generation_and_keeps_last_good(self):
        self.control.write(stack("capy"))
        self.assertTrue(self.stacks.refresh())
        self.assertFalse(self.stacks.refresh())
        (self.control.dir / "stacks.json").write_text("{broken")
        (self.control.dir / "generation").write_text("99\n")
        with self.assertLogs("bridge", "ERROR"):
            self.assertFalse(self.stacks.refresh())
        self.assertIn("capy", self.stacks.by_slug)

    def test_removed_control_goes_back_to_legacy(self):
        self.control.write(stack("capy"))
        self.stacks.refresh()
        (self.control.dir / "generation").unlink()
        self.assertTrue(self.stacks.refresh())
        self.assertFalse(self.stacks.active)

    def test_due_per_interval_skips_paused_and_first_slot(self):
        self.control.write(stack("fast", interval=300), stack("slow", interval=600), stack("nap", "paused"))
        self.stacks.refresh()
        last = {}
        self.assertEqual(due_stacks(self.stacks, last, 1200), [])          # รอบแรกที่เห็น = รอ
        self.assertEqual(due_stacks(self.stacks, last, 1300), [])
        self.assertEqual(due_stacks(self.stacks, last, 1500), ["fast"])
        self.assertEqual(due_stacks(self.stacks, last, 1600), [])           # รอบเดียวกันไม่สั่งซ้ำ
        self.assertEqual(sorted(due_stacks(self.stacks, last, 1800)), ["fast", "slow"])
        self.assertNotIn("nap", last)

    def test_stack_env(self):
        env = stack_env({"S3_BUCKET": "b", "WORKFLOW_FILE": "/app/workflow.json"}, stack("capy"), self.base)
        self.assertEqual(json.loads(env["WORKFLOW_JSON"])["WorkflowName"], "sensorstream-capy")
        self.assertEqual(env["RAW_DIR"], str(self.base / "capy"))
        self.assertEqual(env["S3_PREFIX"], "stacks/capy")
        self.assertEqual(env["PAYLOAD_URL"], "o/r/s/capy.json")
        self.assertEqual(env["S3_BUCKET"], "b")

    def test_loop_runs_each_running_stack(self):
        self.control.write(stack("capy", interval=1), stack("dog", interval=1), stack("nap", "paused", interval=1))
        out = Path(self.tmp.name) / "runs"
        command = ["sh", "-c", f'echo "$S3_PREFIX" >> {out}']
        stop = threading.Event()
        thread = threading.Thread(target=stack_loop, args=(self.stacks, command, {"PATH": "/usr/bin:/bin"},
                                                           self.base, stop, 0.2))
        thread.start()
        time.sleep(2.7)
        stop.set()
        thread.join()
        runs = out.read_text().split()
        self.assertIn("stacks/capy", runs)
        self.assertIn("stacks/dog", runs)
        self.assertNotIn("stacks/nap", runs)


if __name__ == "__main__":
    unittest.main()
