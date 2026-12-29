"""ส่วนรับคำสั่ง: แปลงสิ่งที่พิมพ์เป็นการเรียกฟังก์ชัน ไม่มี logic ของ key อยู่ในไฟล์นี้"""

import argparse
import sys
from collections.abc import Sequence

from vlab import __version__
from vlab.commands import approve, console, init, join, keys, machines, push, run
from vlab.errors import VlabError


def cmd_version(args: argparse.Namespace) -> int:
    print(f"VIRTUAL LAB CLI version {__version__}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="vlab", description="VIRTUAL LAB CLI")
    commands = parser.add_subparsers(title="commands", metavar="<command>")

    # คำสั่งใหม่: add_parser แล้วผูกฟังก์ชันด้วย set_defaults(func=...)
    version = commands.add_parser("version", help="Show the CLI version")
    version.set_defaults(func=cmd_version)
    for command in (init, join, approve, keys, run, machines, push, console):
        command.register(commands)

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """คืน exit code: 0 = สำเร็จ, 1 = พลาด, 2 = พิมพ์คำสั่งผิด"""
    argv = list(sys.argv[1:] if argv is None else argv)
    # ทุกอย่างหลัง -- ตัวแรกเป็นของแอป แยกออกก่อนเพื่อไม่ให้ argparse แตะ
    command: list[str] = []
    if argv[:1] == ["run"] and "--" in argv:
        split = argv.index("--")
        argv, command = argv[:split], argv[split + 1 :]

    parser = build_parser()
    args = parser.parse_args(argv)
    if not hasattr(args, "func"):
        parser.print_help()
        return 0
    args.command = command
    try:
        return args.func(args)
    except VlabError as error:
        print(f"✗ {error.message}", file=sys.stderr)
        if error.hint:
            print(f"  {error.hint}", file=sys.stderr)
        return error.exit_code
    except (KeyboardInterrupt, EOFError):
        print("\nStopped.", file=sys.stderr)
        return 130
