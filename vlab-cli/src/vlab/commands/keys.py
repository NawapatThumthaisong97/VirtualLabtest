from vlab import ui
from vlab.archive import Archive, repo_name
from vlab.names import parse_ref


def register(commands) -> None:
    keys = commands.add_parser("keys", help="Manage keys")
    actions = keys.add_subparsers(title="commands", metavar="<command>", required=True)
    parser = actions.add_parser("set", help="Add a key or change its value")
    parser.add_argument("ref", metavar="<env>/<name>", help="For example dev/r2-secret")
    parser.set_defaults(func=run_set)


def run_set(args) -> int:
    env, env_name = parse_ref(args.ref)
    archive = Archive()
    archive.sync()
    current = archive.locked_value(env, env_name)
    if current is not None and not ui.confirm(f"{args.ref} already exists. Replace it?"):
        print("Nothing was changed.")
        return 1
    people = archive.set_key(args.ref, env, env_name, ui.ask_value(), replacing=current)
    ui.done(f"Locked for {ui.count(people, 'person', 'people')}")
    ui.done(f"Pushed to {repo_name(archive.repo.url())}")
    return 0
