from vlab import identity, setup, ui
from vlab.archive import Archive


def register(commands) -> None:
    parser = commands.add_parser("join", help="Ask to join the team's vlab-keys repo")
    parser.add_argument("url", metavar="<git-url>")
    parser.add_argument("--name", help="Your name in the team")
    parser.set_defaults(func=run)


def run(args) -> int:
    name = ui.ask_name(args.name)
    archive = Archive()
    created = identity.create(archive.key_file)
    ui.done("Created your key pair" if created else "Using your existing key pair")
    joined = setup.join(archive, args.url, name)

    if joined.status == "ready":
        ui.done("You can already open dev.env")
        print("  Next: vlab run dev -- <command>")
        return 0

    merge = "merge the pull request and "
    if joined.status == "pull-request":
        ui.done("Opened a pull request to add you")
        print(f"  {joined.link}")
    elif joined.status == "branch":
        ui.done(f"Pushed branch {joined.branch}")
        print(f"  Open a pull request from {joined.branch} into main{':' if joined.link else '.'}")
        if joined.link:
            print(f"  {joined.link}")
    else:
        ui.done("Your pull request is already merged")
        name, merge = joined.branch, ""
    print("  Your public key:")
    print(f"  {joined.public_key}")
    print("  Next: send this key to a teammate on Discord or in person,")
    print(f"        and ask them to {merge}run: vlab approve {name}")
    return 0
