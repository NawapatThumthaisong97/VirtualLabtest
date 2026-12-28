"""
Security log ของเว็บ: เขียน event JSON 1 บรรทัดต่อ 1 request ที่ SIEM ต้องใช้ (docs/SIEM.md)

- ไม่เก็บค่าใน query, body, token หรืออีเมล เก็บแค่ชื่อ parameter กับชนิดของการโจมตีที่เจอ
- GET ที่สำเร็จและไม่มีอะไรผิดปกติไม่ถูกเขียน (หน้าเว็บ poll ทุกไม่กี่วินาที)
- เขียน log ไม่ได้ request ต้องทำงานต่อได้
"""
import base64
import json
import logging
import re
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from urllib.parse import parse_qsl, unquote

from starlette.requests import Request

from app.configs.settings import settings
from app.services.log_masker_service import LogMaskerService
from app.utils.logger import logger

security_logger = logging.getLogger("security")
security_logger.setLevel(logging.INFO)
security_logger.propagate = False

# shortcut: ตรวจ body แค่ 64 KB แรก ถ้าเจอการโจมตีที่ซ่อนหลังข้อมูลยาว ๆ ค่อยเพิ่ม
MAX_BODY = 64 * 1024
# เนื้อหาแลป / คำสั่งใน image / log ที่ collector ส่งมา มี SQL กับ shell อยู่แล้วเป็นปกติ
CONTENT_PATHS = tuple(
    settings.API_PREFIX + p
    for p in ("/labs", "/courses", "/lab-image", "/v1/sensorstream", "/v1/logs", "/logs")
)
PARAM_NAME = re.compile(r"[A-Za-z_][\w.\[\]-]{0,39}")
SECRET_PARAMS = {"access_token", "id_token", "refresh_token", "token", "password", "secret", "api_key"}

# จำกัดความยาวทุกช่วงและไม่ให้คร่อมตัวเปิดซ้ำ ไม่งั้นข้อความยาว ๆ ทำให้ event loop ค้างได้ (มีเทสจับเวลา)
ATTACKS = {
    kind: re.compile(pattern, re.IGNORECASE)
    for kind, pattern in {
        "sqli": r"""['"]\s{0,10}(?:or|and)\s{1,10}(?:['"\w]{1,30}\s{0,10}(?:=|like\b)|(?:true|false|not)\b)"""
                r"""|\b(?:or|and)\s{1,10}(\d{1,10})\s{0,10}=\s{0,10}\1\b"""
                r"""|\bunion[\s/*]{1,20}(?:all[\s/*]{1,20})?select\b|;\s{0,10}(?:drop|alter|truncate)\s{1,10}table\b"""
                r"""|\b(?:pg_sleep|benchmark)\s{0,10}\(|\bwaitfor\s{1,10}delay\b|\binformation_schema\b""",
        "xss": r"<script\b|<iframe\b|\bjavascript:|<[^<>]{0,200}\bon[a-z]{3,20}\s{0,10}=",
        "cmdi": r"(?:[;|&`]|\$\()\s{0,10}(?:/[\w./-]{0,30}/)?"
                r"(?:(?:cat|curl|wget|bash|sh|nc|whoami|powershell|python3?)\b|(?:id|ls)(?=[ \t]{0,10}(?:$|[\n;|&)`-])))",
        "traversal": r"\.\.[/\\]|/etc/(?:passwd|shadow)\b",
        # ไม่รวม localhost เพราะ redirectUri ตอน dev ใช้
        "ssrf": r"\b169\.254\.169\.254\b|\bmetadata\.google\.internal\b|\b(?:file|gopher|dict)://"
                r"|\bhttps?://(?:127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)",
        "template": r"\$\{jndi:|\{\{[^{}]{1,100}\}\}|\$\{[^{}*+]{1,50}[*+][^{}]{0,50}\}|<%=|\{%\s{0,10}(?:import|include|for|if|set)\b",
        "deserialization": r"\brO0AB|__reduce__|!!python/|\bO:\d{1,5}:\"",
    }.items()
}


def find_attacks(text: str) -> list[str]:
    return [kind for kind, pattern in ATTACKS.items() if pattern.search(text)]


def open_log(path: str) -> None:
    handler = RotatingFileHandler(path, maxBytes=10_000_000, backupCount=3, encoding="utf-8", delay=True)
    handler.setFormatter(logging.Formatter("%(message)s"))
    security_logger.addHandler(handler)


def write_event(event: dict) -> None:
    security_logger.info(json.dumps(event))


def _strings(value) -> list[str]:
    """ข้อความทุกตัวใน JSON (รวมชื่อ key) ไม่ใช้ recursion กัน body ที่ซ้อนลึก"""
    found, todo = [], [value]
    while todo:
        item = todo.pop()
        if isinstance(item, dict):
            todo.extend(item.keys())
            todo.extend(item.values())
        elif isinstance(item, list):
            todo.extend(item)
        elif isinstance(item, str):
            found.append(item)
    return found


def _body_text(content_type: str, body: bytes) -> str:
    text = body.decode("utf-8", "replace")
    if "json" not in content_type:
        return "\n".join(value for _, value in parse_qsl(text))
    try:
        return "\n".join(_strings(json.loads(body)))
    except (ValueError, RecursionError):
        return text  # JSON เสียหรือถูกตัด ตรวจข้อความดิบแทน


def _jwt_tampered(request: Request) -> bool:
    token = request.headers.get("authorization", "").partition(" ")[2].strip()
    token = token or request.cookies.get(settings.ACCESS_TOKEN_COOKIE_NAME, "")
    header = token.split(".")[0]
    try:
        alg = json.loads(base64.urlsafe_b64decode(header + "=" * (-len(header) % 4)))["alg"]
    except (ValueError, KeyError, TypeError, RecursionError):
        return False  # ไม่ใช่ JWT เช่น token ของ collector
    return alg != settings.ALGORITHM


def build_event(request: Request, status: int, body: bytes) -> dict | None:
    path = unquote(request.url.path)
    query = parse_qsl(request.url.query, keep_blank_values=True)
    url_text = "\n".join([path, *(unquote(part) for pair in query for part in pair)])
    content_type = request.headers.get("content-type", "").lower()
    user_agent = request.headers.get("user-agent", "")
    headers = f'{user_agent[:2000]}\n{request.headers.get("referer", "")[:2000]}'

    attacks = find_attacks(url_text)
    if any("\r" in part or "\n" in part for part in [path, *(unquote(v) for _, v in query)]):
        attacks.append("crlf")
    if _jwt_tampered(request):
        attacks.append("jwt_tampering")
    # Referer ของหน้าเว็บเองอาจเป็น IP ภายใน จึงไม่นับ ssrf จาก header
    found = [a for a in find_attacks(headers) if a != "ssrf"]
    inspected = "json" in content_type or "x-www-form-urlencoded" in content_type
    if body and inspected and not path.startswith(CONTENT_PATHS):
        found += find_attacks(_body_text(content_type, body))
    attacks += [a for a in dict.fromkeys(found) if a not in attacks]

    # ชื่อที่ไม่เหมือนชื่อ parameter (เช่น ?อีเมล หรือ ?token) อาจเป็นข้อมูลส่วนตัว เก็บเป็น "?"
    pairs = [part.partition("=") for part in request.url.query.split("&") if part]
    params = sorted({name if sep and PARAM_NAME.fullmatch(name) else "?" for name, sep, _ in pairs})[:20]
    secret_in_url = any(name.lower() in SECRET_PARAMS for name in params)
    if status < 400 and not attacks and not secret_in_url:
        # log ที่ collector ส่งเข้ามาสำเร็จก็ไม่เขียน ไม่งั้น log ทุกบรรทัดของ cluster จะซ้ำที่นี่
        if request.method in ("GET", "HEAD", "OPTIONS") or path == settings.API_PREFIX + "/v1/logs":
            return None

    masker = LogMaskerService()
    path = masker.mask_text(path[:300])
    error = getattr(request.state, "error_code", None)
    return {
        "_time": datetime.now(timezone.utc).isoformat(),
        "source": "web-portal-backend",
        "category": "INFRASTRUCTURE",
        "eventType": "WEB_REQUEST",
        "severity": "INFO",
        "message": f"{request.method} {path} {status} {error or ''}".strip(),
        "metadata": {
            "http": {
                "client_ip": request.client.host if request.client else "",
                "user": masker.pseudonymize_user_id(getattr(request.state, "user_id", None)) or "",
                "method": request.method,
                "path": path,
                "params": params,
                "status": status,
                "error": error or "",
                "user_agent": masker.mask_text(user_agent[:200]),
                "attack": attacks,
                "secret_in_url": secret_in_url,
            }
        },
    }


class SecurityLogMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        scope.setdefault("state", {})  # ให้ route / exception handler ส่ง user_id กับ error_code กลับมาได้
        body = bytearray()
        status = 500  # app โยน exception ออกมาก่อนตอบ = 500

        async def tee_receive():
            message = await receive()
            if message["type"] == "http.request" and len(body) < MAX_BODY:
                body.extend(message.get("body", b"")[: MAX_BODY - len(body)])
            return message

        async def watch_send(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, tee_receive, watch_send)
        finally:
            try:
                event = build_event(Request(scope), status, bytes(body))
                if event:
                    write_event(event)
            except Exception as exc:
                logger.error(f"Security log failed: {type(exc).__name__}")
