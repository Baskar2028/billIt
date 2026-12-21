"""Explicit, verified initial copy. Never executed by the web application."""

import argparse
from datetime import datetime
from pathlib import Path
import sqlite3
import sys
from storage import DEFAULT_DB, DEPLOYED
from snapshot import (
    CATALOG,
    TABLES,
    NAMES,
    local_snapshot,
    read_batch,
    scan,
    statements,
    summary,
)
from turso import Pipeline, Conflict, Unavailable


def copy_source(path):
    folder = path.parent / "backups"
    folder.mkdir(mode=0o700, exist_ok=True)
    out = folder / datetime.now().strftime("billing-%Y%m%d-%H%M%S-%f.db")
    out.touch(mode=0o600, exist_ok=False)
    src = sqlite3.connect(path.resolve(strict=True).as_uri() + "?mode=ro", uri=True)
    dest = sqlite3.connect(out)
    try:
        src.backup(dest)
        if {
            n
            for n, in dest.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            )
        } != set(NAMES):
            raise ValueError("Unexpected tables in source")
        for t in TABLES:
            if set(t.c.keys()) != {
                r[1] for r in dest.execute(f'PRAGMA table_info("{t.name}")')
            }:
                raise ValueError("Column mismatch")
        if dest.execute(
            "SELECT 1 FROM sqlite_master WHERE type IN ('trigger','view','index') AND sql IS NOT NULL"
        ).fetchone():
            raise ValueError("Custom schema objects need manual review")
        data = local_snapshot(dest)
        print("Verified backup", out.name, flush=True)
        return data
    finally:
        src.close()
        dest.close()


def verify(source, target):
    if target != source or summary(source) != summary(target):
        raise ValueError("Record or schema mismatch")


def migrate(path, apply):
    source = copy_source(path)
    print("Source counts and totals (paise)", summary(source), flush=True)
    present = read_batch([CATALOG])[0]
    print("Existing destination billing tables:", len(present), flush=True)
    if present:
        if len(present) != len(TABLES):
            raise ValueError("Partial destination schema")
        verify(source, read_batch(scan()))
        print("Identical destination. No changes.")
        return
    if not apply:
        print("Dry run. No changes.")
        return
    with Pipeline() as pipe:
        # DDL has no IF NOT EXISTS. Any conflict aborts all following steps.
        commands = [
            "PRAGMA foreign_keys=ON",
            "BEGIN IMMEDIATE",
            *statements(source),
            *scan(),
            "PRAGMA foreign_key_check",
        ]
        results = pipe.run(commands, finish=False)
        if results[-1]:
            raise ValueError("Foreign key violation")
        verify(source, results[-len(scan()) - 1 : -1])
        pipe.run(["COMMIT"])
    target = read_batch(scan())
    verify(source, target)
    print("Verified committed destination counts and totals (paise)", summary(target))


if __name__ == "__main__":
    if DEPLOYED:
        sys.exit("Run migration locally.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_DB)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        migrate(args.source, args.apply)
    except (Conflict, Unavailable):
        sys.exit(
            "Turso transaction or connection failed. Run the read-only comparison before retrying."
        )
    except (ValueError, sqlite3.Error) as e:
        sys.exit("Import stopped: " + str(e))
