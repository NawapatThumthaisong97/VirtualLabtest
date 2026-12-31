"""สรุปว่าแต่ละเครื่องของเราถือ key อะไร ยังใช้ได้ไหม ผลมีแค่ชื่อ สถานะ และ 4 ตัวท้ายของ key ID"""

import hashlib
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor, as_completed

from vlab import remote, remote_agent, verify
from vlab.errors import VlabError
from vlab.machines import Machine, Machines, Target

ACTIVE, OLD, DEAD, UNKNOWN = "Active", "Deprecated", "Dead", "Can't check"
HERE = ""  # เครื่องที่รัน vlab อยู่
WATCHED = {"tunnel": ("Cloudflare tunnel", "Upload webhook"), "registry-push": ("Registry push", "Image scan"), "ecr-sync": ("AWS Key", "ECR sync")}
LABEL = {verify.AWS: "AWS Key", verify.R2: "Cloudflare R2"}


def row(name: str, use: str, status: str, tail: str = "", note: str = "") -> dict[str, str]:
    return {"name": name, "use": use, "status": status, "tail": tail, "note": note}


def collect(listed: Machines, keys: dict[str, str]) -> Iterator[tuple[str, list[dict]]]:
    """ส่ง (ชื่อเครื่อง, key ของเครื่อง) ออกมาทีละเครื่องตามที่ตรวจเสร็จ เครื่องที่ค้างจึงไม่ทำให้เครื่องอื่นรอ"""

    def look(machine: Machine) -> list[dict]:
        with ThreadPoolExecutor() as pool:
            jobs = [pool.submit(_target, machine, target, keys, listed.r2_bucket) for target in machine.targets]
            jobs += [pool.submit(_watch, machine, what, address) for what, address in machine.watch.items()]
            return [key for job in jobs for key in job.result()]

    with ThreadPoolExecutor(max_workers=16) as pool:
        jobs = {pool.submit(look, machine): machine.name for machine in listed.machines.values()}
        jobs[pool.submit(_this_computer, keys, listed.r2_bucket)] = HERE
        for job in as_completed(jobs):
            yield jobs[job], job.result()


def _pairs(names, keys: dict[str, str]) -> list[verify.Provider]:
    return [p for p in verify.PROVIDERS if p.id_name in names and p.secret_name in names and p.id_name in keys and p.secret_name in keys]


def _target(machine: Machine, target: Target, keys: dict[str, str], bucket: str | None) -> list[dict]:
    providers = _pairs(target.keys, keys)
    paired = {name for p in providers for name in (p.id_name, p.secret_name)}
    others = [name for name in target.keys if name not in paired]
    ask = {
        p.name: {"id": target.keys[p.id_name], "secret": target.keys[p.secret_name], "ask": verify.question(p, bucket)}
        for p in providers
        if verify.question(p, bucket)
    }
    try:
        has, works = remote.check(machine, target, ask)
    except VlabError as error:
        return [row(name, target.app, UNKNOWN, note=error.message) for name in (*(LABEL[p] for p in providers), *others)]

    def latest(name: str) -> bool:
        return name in keys and has.get(name, {}).get("sha256") == hashlib.sha256(keys[name].encode()).hexdigest()

    rows = []
    for p in providers:
        same = latest(p.id_name) and latest(p.secret_name)
        tail = has.get(p.id_name, {}).get("tail", "")
        answer = works.get(p.name, "ok" if same else "not tested")
        if answer == "refused":
            rows.append(row(LABEL[p], target.app, DEAD, tail, "" if same else "run vlab push"))
        elif answer != "ok":
            rows.append(row(LABEL[p], target.app, UNKNOWN, tail, answer))
        else:
            tested = "" if p.name in works else "not tested"
            rows.append(row(LABEL[p], target.app, ACTIVE if same else OLD, tail, tested if same else "run vlab push"))
    for name in others:
        if name not in keys:
            rows.append(row(name, target.app, UNKNOWN, note="not in vlab yet"))
        else:
            rows.append(row(name, target.app, ACTIVE if latest(name) else OLD, note="not tested" if latest(name) else "run vlab push"))
    return rows


def _watch(machine: Machine, what: str, address: str) -> list[dict]:
    name, use = WATCHED[what]
    try:
        answer = remote.watch(machine, what, address)
    except VlabError as error:
        return [row(name, use, UNKNOWN, note=error.message)]
    status = {"ok": ACTIVE, "refused": DEAD}.get(answer, UNKNOWN)
    return [row(name, use, status, note=answer if status == UNKNOWN else "")]


def _this_computer(keys: dict[str, str], bucket: str | None) -> list[dict]:
    """key ที่ vlab run จะส่งให้แอปในเครื่องนี้"""
    rows = []
    for p in _pairs(keys, keys):
        asked = verify.question(p, bucket)
        answer = remote_agent.ask_owner(*asked, keys[p.id_name], keys[p.secret_name]) if asked else "not tested"
        status = {"ok": ACTIVE, "refused": DEAD}.get(answer, UNKNOWN)
        rows.append(row(LABEL[p], "vlab run", status, keys[p.id_name][-4:], answer if status == UNKNOWN else ""))
    return rows
