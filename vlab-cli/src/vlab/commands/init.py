from vlab import identity, setup, ui
from vlab.archive import Archive, repo_name


def register(commands) -> None:
    parser = commands.add_parser("init", help="Set up an empty vlab-keys repo (first person only)")
    parser.add_argument("url", metavar="<git-url>")
    parser.add_argument("--name", help="Your name in the team")
    parser.set_defaults(func=run)


def run(args) -> int:
    name = ui.ask_name(args.name)
    archive = Archive()
    created = identity.create(archive.key_file)
    ui.done("Created your key pair" if created else "Using your existing key pair")
    setup.init(archive, args.url, name)
    ui.done(f"Set up {repo_name(args.url)} with an empty dev.env")
    print("  Next: vlab keys set dev/<name>")
    return 0
