from vlab import sops, ui
from vlab.archive import Archive
from vlab.errors import VlabError


def register(commands) -> None:
    parser = commands.add_parser("approve", help="Let a teammate open the keys")
    parser.add_argument("name", metavar="<name>")
    parser.set_defaults(func=run)


def _print_waiting(archive: Archive, envs) -> None:
    names = dict.fromkeys(m.name for env in envs for m in archive.waiting(env))
    if names:
        print(f"  Still waiting: {', '.join(names)}")


def run(args) -> int:
    archive = Archive()
    archive.sync()
    member = archive.members().get(args.name)
    if member is None:
        raise VlabError(
            f"{args.name} is not in members.yaml yet.",
            f"Merge {args.name}'s pull request first. If it has conflicts, ask {args.name} to run vlab join again.",
        )
    files = ", ".join(f"{env}.env" for env in member.envs)
    if all(member.public_key in sops.recipients(archive.file(env)) for env in member.envs):
        ui.done(f"{member.name} can already open {files}")
        _print_waiting(archive, member.envs)
        return 0

    print(f"  {member.name}  {member.public_key}")
    if member.envs != ("dev",):
        print(f"  Asks to open: {files}")
    if not ui.confirm(f"Is this the key {member.name} sent you?"):
        print("Nobody was approved.")
        return 1
    archive.approve(member)
    ui.done(f"{member.name} can now open {files}")
    _print_waiting(archive, member.envs)
    return 0
