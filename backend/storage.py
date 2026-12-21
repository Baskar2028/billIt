import os
import secrets
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy.engine import URL

BACKEND = Path(__file__).resolve().parent
ROOT = BACKEND.parent
DEFAULT_DB = ROOT / "instance" / "billing.db"
DEPLOYED = bool(
    os.getenv("VERCEL") or os.getenv("VERCEL_ENV") or os.getenv("VERCEL_URL")
)
if not DEPLOYED:
    load_dotenv(ROOT / ".env", override=False, interpolate=False)


def configure(app):
    mode = os.getenv("BILLING_DATABASE", "turso").lower()
    if mode not in ("sqlite", "turso") or (DEPLOYED and mode != "turso"):
        raise RuntimeError(
            "Select turso for deployment or sqlite for local development only"
        )
    secret = os.environ.get("SECRET_KEY")
    if DEPLOYED and (not secret or len(secret) < 32):
        raise RuntimeError("Set a private random SECRET_KEY of at least 32 characters")
    if not secret:
        key = BACKEND / "instance" / "secret"
        key.parent.mkdir(mode=0o700, exist_ok=True)
        if not key.exists():
            with key.open("xb") as out:
                key.chmod(0o600)
                out.write(secrets.token_bytes(32))
        secret = key.read_bytes()
    if mode == "sqlite":
        path = Path(os.getenv("BILLING_DB") or DEFAULT_DB).expanduser().resolve()
        if not path.is_file() or not path.stat().st_size:
            raise FileNotFoundError(
                f"Missing or empty billing database: {path}. No database created."
            )
        uri = URL.create(
            "sqlite", database=path.as_uri(), query={"mode": "rw", "uri": "true"}
        )
        options = {}
    else:
        from turso import engine_options

        uri = "sqlite+turso://"
        options = engine_options()
    app.config.update(
        SECRET_KEY=secret,
        SQLALCHEMY_DATABASE_URI=uri,
        SQLALCHEMY_ENGINE_OPTIONS=options,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SECURE=DEPLOYED,
        SESSION_COOKIE_SAMESITE="Strict",
        MAX_CONTENT_LENGTH=3000000,
    )
    return mode == "turso"
