"""vlab machines add: เข้าไปดูเครื่องแล้วเขียน machines/<ชื่อคน>.yaml ให้ เจ้าของตอบแค่ชื่อเครื่องกับ ssh"""

from vlab import machines, remote, ui
from vlab.archive import Archive, repo_name
from vlab.commands.push import trusted, trusted_copy
from vlab.errors import VlabError
from vlab.machines import Machine
from vlab.names import check_name

SHOWN = {"tunnel": "Cloudflare tunnel", "registry-push": "registry login", "ecr-sync": "ECR sync"}


def register(commands) -> None:
    parser = commands.add_parser("machines", help="Manage the list of your machines")
    actions = parser.add_subparsers(title="commands", metavar="<command>", required=True)
    add = actions.add_parser("add", help="Look at a machine and add it to your list")
    add.add_argument("name", metavar="<name>", nargs="?", help="Any name you like, for example webserver")
    add.add_argument("ssh", metavar="<user@host>", nargs="?")
    add.set_defaults(func=run_add)


def run_add(args) -> int:
    archive = Archive()
    me, keys = archive.load_mine()
    file = machines.file_of(me)
    before = machines.load(archive.repo.path, me) if (archive.repo.path / file).exists() else None
    # ถ้ามีคนอื่นแก้ไฟล์ไว้ ต้องให้เจ้าของเห็นก่อน ไม่งั้นการยืนยันข้างล่างจะรับของนั้นไปด้วย
    if before and not trusted(archive, me, before):
        print("Nothing was saved.")
        return 1

    name = check_name(args.name or ui.ask("Machine name"), "machine name")
    if before and name in before.machines:
        raise VlabError(f"You already have a machine named '{name}'.", f"Choose another name, or change it in {file}.")
    ssh = args.ssh or ui.ask("SSH (user@host)")
    if not machines.SSH.fullmatch(ssh):
        raise VlabError(f"'{ssh}' is not a valid ssh address.", "Write it as user@host, like web@100.64.0.5.")

    print("\nLooking at the machine...", flush=True)
    found = remote.find(Machine(name, ssh, (), {}), sorted(keys))
    for problem in found["problems"]:
        print(f"! Could not look at everything: {_safe(problem)}")
    entry, bucket = _entry(ssh, _choose_app(found["apps"]))
    if watch := _watch(found["watch"]):
        entry["watch"] = watch
    if len(entry) == 1:
        raise VlabError(f"Found nothing on {name} that uses keys from vlab.", _why_nothing(found["apps"]))
    after = machines.add(before, name, entry, bucket, file)

    machine = after.machines[name]
    print(f"\n{name}  {ssh}")
    for target in machine.targets:
        print(f"  Send to {target.app}: {', '.join(target.keys)}")
    if machine.watch:
        print(f"  Only watch: {', '.join(SHOWN[what] for what in machine.watch)}")
    if after.r2_bucket and not (before and before.r2_bucket):
        print(f"  Test R2 keys with: {after.r2_bucket}")
    if not ui.confirm("Is this your machine, and add it?"):
        print("Nothing was saved.")
        return 1
    archive.save_machines(file, after.text, before.text if before else None, f"Add {name} to {file}")
    machines.trust(trusted_copy(archive), after)
    ui.done(f"Saved {name} to {repo_name(archive.repo.url())}")
    print("  See its keys: vlab console")
    return 0


def _choose_app(apps: list[dict]) -> dict | None:
    """หนึ่งเครื่องในรายการส่งได้หนึ่งแอป"""
    ready = [app for app in apps if app["kind"] == "k8s-secret" or app["keys"]]
    chosen = ready[0] if ready else None
    if len(ready) > 1:
        print("Found more than one app:")
        for number, app in enumerate(ready, 1):
            print(f"  {number}. {_title(app)}")
        answer = ui.ask(f"Which one? [1-{len(ready)}]")
        if answer not in map(str, range(1, len(ready) + 1)):
            raise VlabError(f"'{_safe(answer)}' is not on the list. Nothing was saved.")
        chosen = ready[int(answer) - 1]
        print("  For another app, run this again with a different machine name.")
    if chosen and chosen.get("misses"):
        print(f"! {_safe(chosen['service'])} also uses {_safe(', '.join(chosen['misses']))}, but its compose files don't take them from vlab. They are left out.")
    return chosen


def _title(app: dict) -> str:
    if app["kind"] == "compose":
        return _safe(f"{app['service']} in {app['folder']}")
    return _safe(f"{app['deploy']} (reads {', '.join(app['secrets'])})")


def _entry(ssh: str, app: dict | None) -> tuple[dict, str | None]:
    """(ส่วนของเครื่องนี้ในไฟล์, r2_bucket ถ้ารู้)"""
    if app is None:
        return {"ssh": ssh}, None
    if app["kind"] == "compose":
        entry = {"ssh": ssh, "type": "compose", **{part: app[part] for part in ("folder", "files", "service", "keys")}}
        bucket = app["r2_bucket"]
        return entry, bucket if machines.R2_BUCKET.fullmatch(bucket) and "R2_ACCESS_KEY_ID" in app["keys"] else None
    secrets = [{"name": name, "restart": f"deploy/{app['deploy']}", "keys": fields} for name, fields in app["secrets"].items()]
    return {"ssh": ssh, "type": "k8s-secret", "secrets": secrets}, None


def _watch(found: list[str]) -> list:
    watch = []
    for what in found:
        if not machines.WATCH.get(what):
            watch.append(what)
        elif address := ui.ask("Registry address, like 100.64.0.5:5002 (Enter to skip)"):
            watch.append({what: address})
    return watch


def _why_nothing(apps: list[dict]) -> str:
    if apps:
        return f"{_title(apps[0])} uses {_safe(', '.join(apps[0]['misses']))}, but its compose files don't take them from vlab. See step 6 in docs/VLAB_GUIDE.md."
    return "Start the app on it first, then run this again."


def _safe(text: str) -> str:
    """ข้อความจากเครื่องอื่น กันอักขระควบคุมมาซ่อนของบนจอ"""
    return text if text.isprintable() else repr(text)
