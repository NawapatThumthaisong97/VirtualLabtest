"""ถามเจ้าของ key ว่า key ชุดนี้ใช้ได้จริงไหม ก่อนเอาไปใส่เครื่อง ใช้แค่คำขอแบบอ่าน"""

import datetime
import re
from dataclasses import dataclass

from vlab.errors import VlabError
from vlab.remote_agent import ask_owner, send, sign  # noqa: F401  ask_owner ใช้จาก health

STS = "https://sts.ap-southeast-1.amazonaws.com/?Action=GetCallerIdentity&Version=2011-06-15"


@dataclass(frozen=True)
class Provider:
    name: str
    id_name: str
    secret_name: str


AWS = Provider("AWS", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY")
R2 = Provider("Cloudflare R2", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY")
PROVIDERS = (AWS, R2)


def question(provider: Provider, r2_bucket: str | None) -> tuple[str, str, str] | None:
    """(url, region, service) ที่ใช้ลอง key หรือ None ถ้าไม่มีวิธีตรวจ"""
    if provider is AWS:
        return STS, "ap-southeast-1", "sts"
    return (f"{r2_bucket}?list-type=2&max-keys=1", "auto", "s3") if r2_bucket else None


def check(provider: Provider, keys: dict[str, str], r2_bucket: str | None) -> bool:
    """True = ใช้ได้, False = ไม่มีวิธีตรวจ, ใช้ไม่ได้หรือถามไม่สำเร็จ = หยุด"""
    asked = question(provider, r2_bucket)
    if asked is None:
        return False
    url, region, service = asked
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
