"""vlab console: หน้าเว็บในเครื่องตัวเอง ดูว่าเครื่องไหนถือ key อะไร ดูอย่างเดียว ไม่มีค่า key ในหน้า"""

import datetime
import json
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from vlab import health, machines
from vlab.archive import Archive
from vlab.commands.push import trusted, trusted_copy
from vlab.errors import VlabError

WEB = Path(__file__).parent.parent / "web"
FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    **{f"/{name}": (name, "image/png") for name in ("devconsole-logo.png", "node-server.png", "node-workstation.png")},
}


def register(commands) -> None:
    parser = commands.add_parser("console", help="Open a page that shows the keys on your machines")
    parser.add_argument("--port", type=int, default=5190)
    parser.add_argument("--no-open", action="store_true", help="Do not open the browser")
    parser.set_defaults(func=run)


def run(args) -> int:
    print("VIRTUAL LAB  Developer Console")
    archive = Archive()
    me, _ = archive.load_mine()
    if not trusted(archive, me, machines.load(archive.repo.path, me)):
        print("Nothing was opened.")
        return 1
    try:
        server = make_server(Checker(archive), args.port)
    except (OSError, OverflowError):
        raise VlabError(f"Port {args.port} is in use.", f"Try another one: vlab console --port {args.port + 1}") from None
    url = f"http://localhost:{args.port}"
    print(f"✓ Open {url}   (Ctrl+C to stop)", flush=True)
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    return 0


class Checker:
    """ตรวจทีละรอบ หน้าเว็บมาถามผลล่าสุดได้ตลอด"""

    def __init__(self, archive: Archive):
        self.archive = archive
        self.nodes: dict[str, list] = {}
        self.checked_at = ""
        self.waiting: set[str] = set()
        self.error = ""
        self.running = threading.Lock()

    def start(self) -> None:
        if self.running.acquire(blocking=False):
            threading.Thread(target=self._check, daemon=True).start()

    def _check(self) -> None:
        try:
            me, keys = self.archive.load_mine()
            listed = machines.load(self.archive.repo.path, me)
            # ไฟล์เปลี่ยนหลังเปิดหน้านี้: ห้าม ssh ไปที่ใหม่จนกว่าเจ้าของจะยืนยันในเทอร์มินัล
            if machines.changes_since_trusted(trusted_copy(self.archive), listed):
                raise VlabError("Your machines file changed.", "Stop vlab console and start it again to review the change.")
            names = [*listed.machines, health.HERE]
            self.waiting = set(names)
            self.nodes = {name: self.nodes.get(name, []) for name in names}  # โชว์ผลรอบก่อนไปพลาง
            for name, found in health.collect(listed, keys):
                self.nodes[name] = found
                self.waiting.discard(name)
            self.checked_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
            self.error = ""
        except VlabError as error:
            self.error = f"{error.message} {error.hint}".strip()
        except Exception as error:  # ข้อความเดิมอาจมีค่า key ติดมา
            self.error = f"The check failed ({type(error).__name__})."
        finally:
            self.waiting = set()
            self.running.release()

    def state(self) -> dict:
        waiting = self.waiting
        nodes = [{"id": name, "keys": found, "waiting": name in waiting} for name, found in dict(self.nodes).items()]
        return {"nodes": nodes, "checkedAt": self.checked_at, "error": self.error, "checking": self.running.locked()}


def make_server(checker: Checker, port: int) -> ThreadingHTTPServer:
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if not self._from_this_computer():
                return
            if self.path == "/api/state":
                self._answer(200, "application/json", json.dumps(checker.state()).encode())
            elif self.path in FILES:
                name, kind = FILES[self.path]
                self._answer(200, kind, (WEB / name).read_bytes())
            else:
                self._answer(404, "text/plain", b"Not found")

        def do_POST(self) -> None:
            if not self._from_this_computer():
                return
            # เว็บอื่นในเบราว์เซอร์เดียวกันส่ง header นี้ข้ามมาไม่ได้ จึงสั่งตรวจแทนเราไม่ได้
            if self.path != "/api/check" or self.headers.get("X-Vlab") != "1":
                self._answer(403, "text/plain", b"Forbidden")
                return
            checker.start()
            self._answer(202, "application/json", b"{}")

        def _from_this_computer(self) -> bool:
            """กันเว็บอื่นชี้โดเมนตัวเองมาที่ 127.0.0.1 แล้วอ่านหน้านี้"""
            port_now = self.server.server_address[1]
            if self.headers.get("Host") in (f"localhost:{port_now}", f"127.0.0.1:{port_now}"):
                return True
            self._answer(403, "text/plain", b"Forbidden")
            return False

        def _answer(self, status: int, kind: str, body: bytes) -> None:
            self.send_response(status)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args) -> None:
            pass

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)
