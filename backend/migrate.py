"""One-time, insert-only import of a read-only SQLite snapshot into PostgreSQL."""

import argparse
import os
import secrets
from getpass import getpass
from pathlib import Path

from sqlalchemy import create_engine, inspect, text, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.schema import CreateSchema
from werkzeug.security import check_password_hash, generate_password_hash
from models import db
from storage import postgres_settings, SCHEMA, WRITE_LOCK

DEFAULT = Path(__file__).resolve().parent / "instance" / "billing.db"


def snapshot(path):
    source = create_engine(
        "sqlite:///" + path.resolve(strict=True).as_uri() + "?mode=ro&uri=true"
    )
    with source.connect() as conn:
        conn.exec_driver_sql("BEGIN")
        if (
            conn.exec_driver_sql("PRAGMA integrity_check").scalar() != "ok"
            or conn.exec_driver_sql("PRAGMA foreign_key_check").first()
        ):
            raise ValueError("Source database failed consistency checks")
        if set(inspect(conn).get_table_names()) != set(db.metadata.tables):
            raise ValueError(
                "Unexpected source tables. Check the billing database version."
            )
        data = {}
        for t in db.metadata.sorted_tables:
            if set(t.c.keys()) != {
                c["name"] for c in inspect(conn).get_columns(t.name)
            }:
                raise ValueError("Unexpected columns in " + t.name)
            data[t.name] = [
                dict(r) for r in conn.execute(select(t).order_by(t.c.id)).mappings()
            ]
    if not data["users"] or not data["company_settings"]:
        raise ValueError("Missing login or company data")
    return data


def secure_accounts(data):
    for u in data["users"]:
        if any(
            check_password_hash(u["password"], pw)
            for pw in ("Admin@123", "Operator@123")
        ):
            pw = getpass(f"New production password for {u['name']} (12+ characters): ")
            if len(pw) < 12 or getpass("Confirm password: ") != pw:
                raise ValueError("Password too short or did not match")
            u["password"] = generate_password_hash(pw)


def transfer(data, raw):
    url, opts = postgres_settings(raw)
    engine = create_engine(url, **opts)
    with engine.begin() as dest:
        dest.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": WRITE_LOCK})
        if inspect(dest).has_schema(SCHEMA):
            raise ValueError("Destination schema already exists. No records changed.")
        dest.execute(CreateSchema(SCHEMA))
        dest.execute(text(f"REVOKE ALL ON SCHEMA {SCHEMA} FROM PUBLIC"))
        db.metadata.create_all(dest, checkfirst=False)
        for t in db.metadata.sorted_tables:
            rows = data[t.name]
            # Avoid driver-level executemany pipelines with Supavisor.
            for i in range(0, len(rows), 100):
                dest.execute(t.insert().values(rows[i : i + 100]))
            saved = [
                dict(r) for r in dest.execute(select(t).order_by(t.c.id)).mappings()
            ]
            if saved != rows:
                raise ValueError("Verification failed for " + t.name)
            if rows:
                dest.execute(
                    text(
                        "SELECT setval(pg_get_serial_sequence(:name,'id'),:last,true)"
                    ),
                    {"name": SCHEMA + "." + t.name, "last": rows[-1]["id"]},
                )
    engine.dispose()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--source", type=Path, default=DEFAULT)
    cli.add_argument(
        "--apply",
        action="store_true",
        help="Create the private schema and copy records",
    )
    args = cli.parse_args()
    try:
        data = snapshot(args.source)
        print(
            "Verified SQLite snapshot:",
            sum(map(len, data.values())),
            "rows across",
            len(data),
            "tables.",
        )
        if args.apply:
            raw = (
                os.getenv("DATABASE_URL")
                or getpass("Supabase PostgreSQL connection URI: ").strip()
            )
            secure_accounts(data)
            transfer(data, raw)
            print(
                "Import verified and committed. Store this new SECRET_KEY privately in Vercel:"
            )
            print(secrets.token_urlsafe(48))
        else:
            print("Dry run only. Use --apply to import.")
    except (ValueError, OSError) as exc:
        cli.error(str(exc))
    except SQLAlchemyError as exc:
        cli.error(
            f"{type(exc).__name__}: import not confirmed. Check URI, credentials, permissions and schema before retrying."
        )
