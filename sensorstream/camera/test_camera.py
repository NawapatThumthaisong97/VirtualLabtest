import unittest
from datetime import datetime, timedelta, timezone

from camera import build_message

NOW = datetime(2026, 12, 18, 6, 0, 5, tzinfo=timezone(timedelta(hours=7)))
LABELS = {"teddy bear"}


def run(detections, last=None):
    return build_message(detections, LABELS, 0.5, last, NOW)


class BuildMessage(unittest.TestCase):
    def test_found(self):
        msg, center = run([("teddy bear", 0.823, 312.4, 188.2)])
        self.assertEqual(msg, {"ts": "2026-12-18T06:00:05+07:00", "bear": True, "conf": 0.82,
                               "x": 312, "y": 188, "moved": False})
        self.assertEqual(center, (312.4, 188.2))

    def test_missing_keeps_last_center(self):
        msg, center = run([("person", 0.9, 1, 1), ("teddy bear", 0.4, 5, 5)], last=(10, 10))
        self.assertFalse(msg["bear"])
        self.assertIsNone(msg["x"])
        self.assertEqual(center, (10, 10))

    def test_moved_only_past_threshold(self):
        self.assertFalse(run([("teddy bear", 0.9, 130, 100)], last=(100, 100))[0]["moved"])
        self.assertTrue(run([("teddy bear", 0.9, 131, 100)], last=(100, 100))[0]["moved"])

    def test_picks_most_confident(self):
        msg, _ = run([("teddy bear", 0.6, 1, 1), ("teddy bear", 0.9, 200, 200)])
        self.assertEqual(msg["x"], 200)


if __name__ == "__main__":
    unittest.main()
