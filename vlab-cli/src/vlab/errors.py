"""ข้อผิดพลาดที่ผู้ใช้แก้เองได้ ข้อความในนี้ถูกพิมพ์ออกจอ ห้ามใส่ค่า key"""


class VlabError(Exception):
    def __init__(self, message: str, hint: str = "", exit_code: int = 1):
        super().__init__(message)
        self.message = message
        self.hint = hint
        self.exit_code = exit_code


class NoAccessError(VlabError):
    """private key ของเราไขไฟล์นี้ไม่ออก"""
