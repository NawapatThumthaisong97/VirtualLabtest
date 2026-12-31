#!/usr/bin/env python3
"""พิมพ์ log จาก SIEM cold storage ออกมาเป็น NDJSON (1 event ต่อบรรทัด)

    python3 script/read_siem_archive.py <ไฟล์หรือโฟลเดอร์> ...

อ่านได้ทั้ง .ndjson.gz และ .parquet รุ่นเก่า ซึ่งไม่ใช่ Parquet จริง
แต่เป็น JSON แบบแยกคอลัมน์ที่บีบอัด gzip แล้วคั่นหัวท้ายด้วย PAR1
"""
import gzip
import json
import sys
from pathlib import Path


def read_archive(path: Path) -> list:
    raw = path.read_bytes()
    if path.name.endswith(".ndjson.gz"):
        return [json.loads(line) for line in gzip.decompress(raw).decode("utf-8").split("\n") if line]

    if raw[:4] != b"PAR1" or raw[-4:] != b"PAR1":
        raise ValueError("not a SIEM archive")
    columns = json.loads(gzip.decompress(raw[4:-4]))
    columns["metadata"] = [json.loads(m) for m in columns.pop("metadata_json")]
    columns.pop("ecs_version")  # สำเนาของ metadata.ecs_version
    return [dict(zip(columns, values)) for values in zip(*columns.values())]


def main(args: list) -> int:
    if not args:
        print(__doc__, file=sys.stderr)
        return 2
    files = []
    for arg in map(Path, args):
        if arg.is_dir():
            files += sorted(p for p in arg.rglob("*") if p.name.endswith((".ndjson.gz", ".parquet")))
        else:
            files.append(arg)

    failed = not files
    if failed:
        print("no archive files found", file=sys.stderr)
    for path in files:
        try:
            records = read_archive(path)
        except (OSError, EOFError, ValueError, KeyError) as exc:
            print(f"{path}: {exc}", file=sys.stderr)
            failed = True
            continue
        for record in records:
            print(json.dumps(record, ensure_ascii=False))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
