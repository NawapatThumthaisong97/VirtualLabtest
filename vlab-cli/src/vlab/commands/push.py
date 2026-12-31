import hashlib
from concurrent.futures import ThreadPoolExecutor

from vlab import machines, remote, ui, verify
from vlab.archive import SHARED, Archive
from vlab.errors import VlabError
from vlab.machines import Machine, Target


def register(commands) -> None:
    parser = commands.add_parser("push", help="Send the latest keys to your machines")
    parser.add_argument("machine", metavar="<machine>", nargs="?", help="Only this machine (default: all of yours)")
    parser.add_argument("--dry-run", action="store_true", help="Show what would change, then stop")
    parser.set_defaults(func=run)


def run(args) -> int:
    print("VIRTUAL LAB  Key Archive")
    archive = Archive()
    me, keys = archive.load_mine()
    listed = machines.load(archive.repo.path, me)
    ui.done(f"Pulled the latest keys ({', '.join(dict.fromkeys((SHARED, me)))})")
    chosen = _choose(listed, args.machine)
    if not trusted(archive, me, listed):
        print("Nothing was sent.")
        return 1
    _check_keys(chosen, keys, me, listed.r2_bucket)

    skipped, plan = _plan(chosen, keys)
    for problem in skipped:
        print(f"! {problem} It keeps the keys it has now.")
    if not plan:
        if not skipped:
            ui.done("Every machine already has the latest keys")
        return 1 if skipped else 0

    print("\nWill change:")
    for machine, target, what in plan:
        print(f"  {machine.name:<12}{', '.join(what)}    restart {target.app}")
    if args.dry_run:
        print("\nDry run: nothing was sent.")
        return 0
    if not ui.confirm("Continue?"):
        print("Nothing was sent.")
        return 1
    print()
    for machine, target, _ in plan:
        _send(machine, target, keys)
    return 1 if skipped else 0


def _choose(listed: machines.Machines, only: str | None) -> list[Machine]:
    if only is None:
        return [machine for machine in listed.machines.values() if machine.targets]
    if only not in listed.machines:
        raise VlabError(f"You have no machine named '{only}'.", f"Yours: {', '.join(listed.machines)}")
    if not listed.machines[only].targets:
        raise VlabError(f"{only} is only watched, so there are no keys to send.", f"To send keys, add them to {only} in your machines file.")
    return [listed.machines[only]]


def trusted_copy(archive: Archive):
    return archive.home / "machines.yaml"


def trusted(archive: Archive, me: str, listed: machines.Machines) -> bool:
    copy = trusted_copy(archive)
    changes = machines.changes_since_trusted(copy, listed)
    if not changes:
        return True
    print(f"\n{machines.file_of(me)} {'changed' if copy.exists() else 'is new to this computer'}:")
    for line in changes:
        print(f"  {line}")
    if not ui.confirm("Are these your machines?"):
        return False
    machines.trust(copy, listed)
    return True


def _check_keys(chosen: list[Machine], keys: dict[str, str], me: str, r2_bucket: str | None) -> None:
    needed = set().union(*(machine.key_names for machine in chosen))
    if missing := sorted(needed - keys.keys()):
        example = missing[0].lower().replace("_", "-")
        raise VlabError(f"Not in vlab yet: {', '.join(missing)}. Nothing was sent.", f"Add it: vlab keys set {SHARED}/{example} (or {me}/{example} if only you use it)")
    works = []
    for provider in verify.PROVIDERS:
        pair = {provider.id_name, provider.secret_name}
        if pair & needed and pair <= keys.keys() and verify.check(provider, keys, r2_bucket):
            works.append(provider.name)
            needed -= pair
    if works:
        ui.done(f"New keys work: {', '.join(works)}")
    if needed:
        print(f"! Can't test before sending: {', '.join(sorted(needed))}")


def _plan(chosen: list[Machine], keys: dict[str, str]) -> tuple[list[str], list[tuple[Machine, Target, list[str]]]]:
    """อ่านทุกเครื่องพร้อมกัน เครื่องที่ปิดอยู่ให้ข้าม ปัญหาอื่นให้หยุดก่อนเริ่มเขียน"""

    def look(machine: Machine) -> list | str:
        try:
            return [(machine, target, _changes(remote.read(machine, target), target, keys)) for target in machine.targets]
        except remote.MachineOff as error:
            return error.message

    with ThreadPoolExecutor() as pool:
        found = list(pool.map(look, chosen))
    skipped = [answer for answer in found if isinstance(answer, str)]
    return skipped, [step for answer in found if not isinstance(answer, str) for step in answer if step[2]]


def _changes(has: dict[str, dict], target: Target, keys: dict[str, str]) -> list[str]:
    """ข้อความสั้นๆ ว่าอะไรจะเปลี่ยน โชว์ได้แค่ 4 ตัวท้ายของ key ID"""
    different = [n for n in target.keys if has.get(n, {}).get("sha256") != hashlib.sha256(keys[n].encode()).hexdigest()]
    lines = []
    for provider in verify.PROVIDERS:
        pair = [n for n in different if n in (provider.id_name, provider.secret_name)]
        if not pair:
            continue
        different = [n for n in different if n not in pair]
        new = f"...{keys[provider.id_name][-4:]}" if provider.id_name in keys else "new"
        if provider.id_name in pair:
            old = has.get(provider.id_name, {}).get("tail")
            lines.append(f"{provider.name} {f'...{old}' if old else 'none'} -> {new}")
        else:
            lines.append(f"{provider.name} {new} (secret only)")
    return lines + [f"{name} {'changed' if name in has else 'added'}" for name in different]


def _send(machine: Machine, target: Target, keys: dict[str, str]) -> None:
    print(f"  Updating {machine.name}, waiting for {target.app}...", flush=True)
    check = f"Check it, then run again: vlab push {machine.name}"
    try:
        answer = remote.push(machine, target, keys)
    except remote.MachineOff as error:
        raise VlabError(f"{error.message} It was not updated. Machines after it were not touched.", check) from None
    except VlabError as error:
        raise VlabError(f"{error.message} It may be half updated. Machines after it were not touched.", check) from None
    result, why = answer.get("result"), answer.get("why") or answer.get("error", "")
    if result in ("updated", "same"):
        ui.done(f"{machine.name:<12}updated, {target.app} is ready")
    elif result == "restored":
        raise VlabError(f"{machine.name}: {why}. The old keys are back and {target.app} is ready. Machines after it were not touched.", check)
    elif result == "broken":
        raise VlabError(f"{machine.name}: {why}. {target.app} may be down. Machines after it were not touched.", check)
    else:
        raise VlabError(f"{machine.name}: {why}. It was not updated. Machines after it were not touched.", check)
