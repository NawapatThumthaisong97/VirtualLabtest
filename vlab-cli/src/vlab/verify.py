"""ถามเจ้าของ key ว่า key ชุดนี้ใช้ได้จริงไหม ก่อนเอาไปใส่เครื่อง ใช้แค่คำขอแบบอ่าน"""

import datetime
import hashlib
import hmac
import re
import urllib.error
import urllib.request
from dataclasses import dataclass
from urllib.parse import urlsplit

from vlab.errors import VlabError

TIMEOUT = 15
STS = "https://sts.ap-southeast-1.amazonaws.com/?Action=GetCallerIdentity&Version=2011-06-15"


@dataclass(frozen=True)
class Provider:
    name: str
    id_name: str
    secret_name: str


AWS = Provider("AWS", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY")
R2 = Provider("Cloudflare R2", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY")
PROVIDERS = (AWS, R2)


def sign(url: str, region: str, service: str, key_id: str, secret: str, now: datetime.datetime) -> dict[str, str]:
    """AWS Signature v4 สำหรับ GET ที่ไม่มี body (R2 ใช้แบบเดียวกัน) query ใน url ต้องเรียงชื่อมาแล้ว"""
    parts = urlsplit(url)
    stamp, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    empty = hashlib.sha256(b"").hexdigest()
    headers = {"host": parts.netloc, "x-amz-content-sha256": empty, "x-amz-date": stamp}
    signed = ";".join(headers)
    request = "\n".join(["GET", parts.path, parts.query, *(f"{k}:{v}" for k, v in headers.items()), "", signed, empty])
    scope = f"{day}/{region}/{service}/aws4_request"
    text = f"AWS4-HMAC-SHA256\n{stamp}\n{scope}\n{hashlib.sha256(request.encode()).hexdigest()}"
    key = f"AWS4{secret}".encode()
    for part in (day, region, service, "aws4_request"):
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, text.encode(), hashlib.sha256).hexdigest()
    headers["Authorization"] = f"AWS4-HMAC-SHA256 Credential={key_id}/{scope}, SignedHeaders={signed}, Signature={signature}"
    return headers


def send(url: str, headers: dict[str, str]) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=TIMEOUT) as answer:
            return answer.status, ""
    except urllib.error.HTTPError as error:
        return error.code, error.read(4000).decode(errors="replace")


def check(provider: Provider, keys: dict[str, str], r2_bucket: str | None) -> bool:
    """True = ใช้ได้, False = ไม่มีวิธีตรวจ, ใช้ไม่ได้หรือถามไม่สำเร็จ = หยุด"""
    if provider is AWS:
        url, region, service = STS, "ap-southeast-1", "sts"
    elif r2_bucket:
        url, region, service = f"{r2_bucket}?list-type=2&max-keys=1", "auto", "s3"
    else:
        return False
    now = datetime.datetime.now(datetime.timezone.utc)
    try:
        status, body = send(url, sign(url, region, service, keys[provider.id_name], keys[provider.secret_name], now))
    except (OSError, ValueError):  # ValueError: key มีอักขระที่ใส่ใน header ไม่ได้ ข้อความเดิมมีค่า key ติดมา
        raise VlabError(f"Could not ask {provider.name} about the new key. Nothing was sent.", "Check your internet connection, then try again.") from None
    if status == 200:
        return True
    found = re.search(r"<Code>(\w{1,60})</Code>", body)
    raise VlabError(
        f"{provider.name} refused the new key (...{keys[provider.id_name][-4:]}): {found[1] if found else status}. Nothing was sent.",
        "Check that both halves in vlab are from the same key, that it is active, and that this computer's clock is right.",
    )
