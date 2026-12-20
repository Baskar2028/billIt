"""Database settings shared by Flask and the one-time import."""

import os
import secrets
from pathlib import Path

from sqlalchemy.engine import make_url, URL
from sqlalchemy.pool import NullPool

SCHEMA = "atexra_billing"
WRITE_LOCK = 174920031


def postgres_settings(raw):
    url = make_url(raw)
    if url.get_backend_name() not in ("postgres", "postgresql"):
        raise RuntimeError("DATABASE_URL must point to PostgreSQL")
    url = url.set(drivername="postgresql+psycopg")
    if url.host not in (None, "localhost", "127.0.0.1", "::1"):
        if url.query.get("sslmode") not in ("verify-ca", "verify-full"):
            url = url.update_query_dict({"sslmode": "require"})
    return url, dict(
        poolclass=NullPool,
        connect_args={"prepare_threshold": None, "connect_timeout": 10},
        execution_options={"schema_translate_map": {None: SCHEMA}},
        hide_parameters=True,
    )


def configure(app):
    deployed = bool(
        os.getenv("VERCEL") or os.getenv("VERCEL_ENV") or os.getenv("VERCEL_URL")
    )
    raw = os.getenv("DATABASE_URL")
    secret = os.getenv("SECRET_KEY")
    if deployed and not raw:
        raise RuntimeError("Set DATABASE_URL for this Vercel environment")
    if raw:
        if not secret or len(secret) < 32:
            raise RuntimeError("Set a random SECRET_KEY of at least 32 characters")
        uri, options = postgres_settings(raw)
    else:
        root = Path(app.instance_path)
        root.mkdir(exist_ok=True, mode=0o700)
        key = root / "secret"
        if not secret:
            if not key.exists():
                key.write_bytes(secrets.token_bytes(32))
            secret = key.read_bytes()
        uri = URL.create(
            "sqlite",
            database=str(Path(os.getenv("BILLING_DB", root / "billing.db")).resolve()),
        )
        options = {}
    app.config.update(
        SECRET_KEY=secret,
        SQLALCHEMY_DATABASE_URI=uri,
        SQLALCHEMY_ENGINE_OPTIONS=options,
        SESSION_COOKIE_SECURE=deployed,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Strict",
        MAX_CONTENT_LENGTH=3000000,
    )
    return bool(raw)
