from uuid import UUID

from app.models.user import UserRole
from app.schemas.base import CamelModel


class LoginRequest(CamelModel):
    username: str
    password: str


class SSOLoginRequest(CamelModel):
    """หลักฐานจาก Google OAuth2 ที่ backend ตรวจกับ Google ได้เอง

    ไม่รับอีเมล / ชื่อ / รหัสนักศึกษาจาก client และไม่รับ access_token (บอกไม่ได้ว่าออกให้แอปไหน)
    """

    code: str | None = None
    id_token: str | None = None
    redirect_uri: str | None = None


class SSOAuthorizeResponse(CamelModel):
    authorization_url: str


class TokenResponse(CamelModel):
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"


class AuthTokens(CamelModel):
    """Token bundle สำหรับส่งผ่าน Cookie และ JSON Response"""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshTokenRequest(CamelModel):
    """ส่ง refresh_token ผ่าน body (กรณีไม่ได้ส่งผ่าน HTTP-Only cookie)"""

    refresh_token: str | None = None


class LogoutResponse(CamelModel):
    logged_out: bool = True


class JWTPayload(CamelModel):
    """โครงสร้างข้อมูลใน JWT Payload (ไม่มีความลับเชิงลึก เช่น รหัสผ่าน หรือ API Key)"""

    sub: str
    email: str
    name: str
    student_id: str | None = None
    role: UserRole
    iat: int | None = None
    exp: int


class MeResponse(CamelModel):
    id: UUID
    email: str
    name: str
    student_id: str | None
    role: UserRole
