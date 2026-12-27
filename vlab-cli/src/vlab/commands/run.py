import sys

from vlab import runner, ui
from vlab.archive import Archive
from vlab.errors import VlabError


def register(commands) -> None:
    parser = commands.add_parser("run", help="Start an app with the latest keys", usage="vlab run <env> -- <command>")
    parser.add_argument("env", metavar="<env>")
    parser.set_defaults(func=run)


def run(args) -> int:
    if not args.command:
        raise VlabError("There is no command to run.", f"Put it after --, like: vlab run {args.env} -- python app.py", 2)
    path = runner.find(args.command)
    # ข้อความของ vlab ออก stderr ทั้งหมด stdout เป็นของแอปคนเดียว
    print("VIRTUAL LAB  Key Archive", file=sys.stderr)
    keys, latest = Archive().load(args.env)
    if latest:
        ui.done("Pulled the latest keys", sys.stderr)
    else:
        print("! OFFLINE: using the last copy on this computer. Keys may be out of date.", file=sys.stderr)
    ui.done(f"Loaded {ui.count(len(keys), 'key', 'keys')} from {args.env}", sys.stderr)
    runner.launch(path, args.command, keys)
