import csv
import json
import tempfile
import threading
import time
import unittest
from pathlib import Path

from bridge import append, parse, trigger_loop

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


if __name__ == "__main__":
    unittest.main()
