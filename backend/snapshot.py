"""Preserve exact SQLite values, DDL and IDs across backups and one-time imports."""

import json
import sqlite3
from models import db
from turso import read_batch

TABLES = db.metadata.sorted_tables
NAMES = [t.name for t in TABLES]
CATALOG = (
    "SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN ("
    + ",".join("'" + name + "'" for name in NAMES)
    + ") ORDER BY name"
)


def columns(table):
    return ",".join('"' + c.name + '"' for c in table.columns)


def scan():
    return [CATALOG] + [
        f'SELECT {columns(t)} FROM "{t.name}" ORDER BY id' for t in TABLES
    ]


def inserts(table, rows):
    width = len(table.columns)
    chunk = max(1, 900 // width)
    for i in range(0, len(rows), chunk):
        group = rows[i : i + chunk]
        params = ",".join(["(" + ",".join(["?"] * width) + ")"] * len(group))
        yield f'INSERT INTO "{table.name}" ({columns(table)}) VALUES {params}', [
            v for row in group for v in row
        ]


def statements(snapshot):
    ddl = dict(snapshot[0])
    if set(ddl) != set(NAMES):
        raise ValueError("Incomplete billing schema")
    for name in NAMES:
        yield ddl[name]
    for t, rows in zip(TABLES, snapshot[1:]):
        yield from inserts(t, rows)


def local_snapshot(conn):
    if (
        conn.execute("pragma integrity_check").fetchall() != [("ok",)]
        or conn.execute("pragma foreign_key_check").fetchone()
    ):
        raise ValueError("SQLite integrity check failed")
    return [conn.execute(q).fetchall() for q in scan()]


def remote_backup(path):
    data = read_batch(scan())
    dest = sqlite3.connect(path)
    try:
        dest.execute("PRAGMA foreign_keys=ON")
        dest.execute("BEGIN")
        for statement in statements(data):
            if isinstance(statement, tuple):
                dest.execute(*statement)
            else:
                dest.execute(statement)
        if local_snapshot(dest) != data:
            raise ValueError("Backup verification failed")
        dest.commit()
    finally:
        dest.close()


def summary(data):
    counts = dict(zip(NAMES, map(len, data[1:])))
    totals = {}
    for t, rows in zip(TABLES, data[1:]):
        records = [dict(zip(t.c.keys(), row)) for row in rows]
        if t.name.endswith("sales_invoices"):
            active = [r for r in records if not r["cancelled"]]
            for field in ("taxable", "gst", "total"):
                totals[field] = sum(json.loads(r["data"])[field] for r in active)
        elif t.name.endswith("payments"):
            totals["payments"] = sum(r["amount"] for r in records)
        elif t.name.endswith("purchases"):
            totals["purchases"] = sum(json.loads(r["data"])["total"] for r in records)
    return counts, totals
