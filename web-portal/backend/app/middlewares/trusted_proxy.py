"""tailscale serve รับ HTTPS แล้วส่งต่อมาที่ backend เป็น HTTP

ไม่บอก scheme จริงให้แอป หน้า SQLAdmin จะสร้างลิงก์เป็น http:// (CSS โดนเบราว์เซอร์บล็อก, login แล้วเด้งไปผิดที่)
แก้แค่ scheme ไม่แตะ IP ของ client เพราะด่านของ SQLAdmin และกฎเครื่องแลปต้องเห็น IP ของ connection จริง
"""
import ipaddress

from app.configs.settings import settings


def is_trusted_proxy(host: str) -> bool:
    """host อยู่ใน TAILSCALE_TRUSTED_PROXY_CIDRS_STR ไหม ค่าผิดรูปแบบ = ไม่เชื่อ"""
    try:
        peer = ipaddress.ip_address(host)
        cidrs = [ipaddress.ip_network(c, strict=False) for c in settings.tailscale_trusted_proxy_cidrs]
    except ValueError:
        return False
    return any(peer in cidr for cidr in cidrs)


class TrustedProxySchemeMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        client = scope.get("client")
        if (
            scope["type"] == "http"
            and (b"x-forwarded-proto", b"https") in scope["headers"]
            and client
            and is_trusted_proxy(client[0])
        ):
            scope = {**scope, "scheme": "https"}
        await self.app(scope, receive, send)
