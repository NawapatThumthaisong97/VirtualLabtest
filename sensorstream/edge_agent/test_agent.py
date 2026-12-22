import base64
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from agent import Agent, ControlError, FileSource, mosquitto_hash, parse_control, render

# บรรทัดจาก mosquitto_passwd 2.1.4 จริง (รหัส secret123)
REAL = ("$7$20000$T2mAmNvyxhfwUEd7ZxZVxCknNCaYPgbh/8Zz7XQMruJ1dxeALRRGxZA/H5+r/wik880PjSdkwlEwT28ECDYdAQ==$"
        "x8NssfrkVGvMNz8tTc8w28L3xuH87CgGRtu+RdpRrEupJ1HaD6j8W0jMpX3JueC8YL9Zd1SgDMILmM6nXQazSA==")
ENV = {"BRIDGE_PASSWORD": "bp", "MQTT_USER": "home-cam", "MQTT_PASSWORD": "mp"}


def stack(slug="capy", status="running", devices=None, **extra):
    return {"slug": slug, "status": status, "interval_seconds": 300,
            "payload_url": f"o/r/sha/stacks/{slug}.json", "workflow": {"WorkflowName": f"sensorstream-{slug}"},
            "devices": devices if devices is not None else [{"name": "home-cam", "mqtt_user": f"{slug}-home-cam", "password_hash": REAL}],
            **extra}


def control(*stacks, generation=1):
    return {"version": 1, "generation": generation, "stacks": list(stacks)}


def verify(line, password):
    _, _, it, salt, digest = line.split("$")
    return base64.b64encode(hashlib.pbkdf2_hmac("sha512", password.encode(), base64.b64decode(salt), int(it), 64)).decode() == digest


class Hash(unittest.TestCase):
    def test_same_as_mosquitto_passwd(self):
        salt = base64.b64decode(REAL.split("$")[3])
        self.assertEqual(mosquitto_hash("secret123", salt=salt), REAL)

    def test_new_salt_each_time(self):
        a, b = mosquitto_hash("x"), mosquitto_hash("x")
        self.assertNotEqual(a, b)
        self.assertTrue(verify(a, "x") and verify(b, "x"))


class Parse(unittest.TestCase):
    def test_valid(self):
        c = parse_control(control(stack(), stack("other", "paused")))
        self.assertEqual([s["slug"] for s in c["stacks"]], ["capy", "other"])

    def bad(self, data):
        with self.assertRaises(ControlError):
            parse_control(data)

    def test_rejects(self):
        self.bad({"version": 2, "generation": 1, "stacks": []})
        self.bad(control(stack(), stack()))  # slug ซ้ำ
        self.bad(control(stack("Bad_Slug")))
        self.bad(control(stack(status="deleted")))
        self.bad(control(stack(interval_seconds=60)))
        self.bad(control(stack(workflow="x")))
        for user in ["capy-#", "capy-a/b", "capy-a+b", "bridge", "other-home-cam", "capy home"]:
            self.bad(control(stack(devices=[{"name": "home-cam", "mqtt_user": user, "password_hash": REAL}])))
        self.bad(control(stack(devices=[{"name": "home-cam", "mqtt_user": "capy-home-cam", "password_hash": "plaintext"}])))
        dup = {"name": "a", "mqtt_user": "capy-a", "password_hash": REAL}
        self.bad(control(stack(devices=[dup, dict(dup, name="b")])))


class Render(unittest.TestCase):
    def test_legacy_uses_env(self):
        passwd, view = render(None, "bp", "home-cam", "mp")
        users = dict(line.split(":", 1) for line in passwd.splitlines())
        self.assertEqual(set(users), {"bridge", "home-cam"})
        self.assertTrue(verify(users["home-cam"], "mp") and verify(users["bridge"], "bp"))
        self.assertEqual(view, [])

    def test_control_skips_stopped_and_hides_hashes(self):
        c = parse_control(control(stack(), stack("paused1", "paused"), stack("gone", "stopped")))
        passwd, view = render(c, "bp")
        users = [line.split(":")[0] for line in passwd.splitlines()]
        self.assertEqual(users, ["bridge", "capy-home-cam", "paused1-home-cam"])
        self.assertNotIn("password_hash", json.dumps(view))
        self.assertEqual([s["slug"] for s in view], ["capy", "paused1", "gone"])


class Loop(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.file = self.dir / "control.json"
        self.out = self.dir / "out"
        self.out.mkdir()
        self.agent = Agent(FileSource(self.file), self.out, ENV)

    def users(self):
        return [line.split(":")[0] for line in (self.out / "passwd").read_text().splitlines()]

    def put(self, data):
        self.file.write_text(json.dumps(data))
        # FileSource ดู mtime ให้เปลี่ยนแน่ๆ แม้เขียนเร็ว
        self.agent.source.mtime = None

    def test_missing_then_control_then_removed(self):
        self.assertTrue(self.agent.step())
        self.assertEqual(self.users(), ["bridge", "home-cam"])
        self.assertFalse(self.agent.step())  # ไม่เปลี่ยน ไม่เขียนซ้ำ

        self.put(control(stack()))
        gen = (self.out / "generation").read_text()
        self.assertTrue(self.agent.step())
        self.assertEqual(self.users(), ["bridge", "capy-home-cam"])
        self.assertNotEqual((self.out / "generation").read_text(), gen)
        self.assertEqual(oct((self.out / "passwd").stat().st_mode & 0o777), "0o600")

        self.file.unlink()  # ถอยกลับ: ลบไฟล์ control = กลับไปใช้ .env
        self.assertTrue(self.agent.step())
        self.assertEqual(self.users(), ["bridge", "home-cam"])

    def test_bad_file_keeps_last_good(self):
        self.put(control(stack()))
        self.agent.step()
        before = (self.out / "passwd").read_text()
        self.put(control(stack(status="nope"), generation=2))
        self.assertFalse(self.agent.step())
        self.assertEqual((self.out / "passwd").read_text(), before)

    def test_same_generation_not_rewritten(self):
        self.put(control(stack()))
        self.agent.step()
        self.put(control(stack()))
        self.assertFalse(self.agent.step())

    def test_source_error_keeps_files(self):
        self.agent.step()
        before = (self.out / "passwd").read_text()

        class Down:
            def fetch(self):
                raise ConnectionError("S3 down")

        self.agent.source = Down()
        self.assertFalse(self.agent.step())
        self.assertEqual((self.out / "passwd").read_text(), before)


if __name__ == "__main__":
    unittest.main()
