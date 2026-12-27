"""ส่วนรับคำสั่ง: แปลงสิ่งที่พิมพ์เป็นการเรียกฟังก์ชัน ไม่มี logic ของ key อยู่ในไฟล์นี้"""

import argparse
from collections.abc import Sequence

from vlab import __version__


def cmd_version(args: argparse.Namespace) -> int:
    print(f"VIRTUAL LAB CLI version {__version__}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="vlab", description="VIRTUAL LAB CLI")
    commands = parser.add_subparsers(title="commands", metavar="<command>")

    # คำสั่งใหม่: add_parser แล้วผูกฟังก์ชันด้วย set_defaults(func=...)
    version = commands.add_parser("version", help="Show the CLI version")
    version.set_defaults(func=cmd_version)

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """คืน exit code: 0 = สำเร็จ, argparse จะออกด้วย 2 เองถ้าพิมพ์คำสั่งผิด"""
    parser = build_parser()
    args = parser.parse_args(argv)
    if not hasattr(args, "func"):
        parser.print_help()
        return 0
    return args.func(args)
