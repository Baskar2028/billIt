import os
import subprocess
import sys
from pathlib import Path

import pytest
from flask import Flask

from storage import configure


def test_vercel_cannot_fall_back_to_sqlite(monkeypatch):
    app = Flask(__name__)
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        configure(app)
    monkeypatch.setenv("DATABASE_URL", "sqlite:////tmp/wrong.db")
    monkeypatch.setenv("SECRET_KEY", "s" * 48)
    with pytest.raises(RuntimeError, match="PostgreSQL"):
        configure(app)
    monkeypatch.setenv(
        "DATABASE_URL", "postgres://test:password@pool.example.com:6543/postgres"
    )
    monkeypatch.delenv("SECRET_KEY")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        configure(app)
    monkeypatch.setenv("SECRET_KEY", "x" * 48)
    assert configure(app)
    assert app.config["SESSION_COOKIE_SECURE"]
    assert app.config["SQLALCHEMY_DATABASE_URI"].drivername == "postgresql+psycopg"
    assert app.config["SQLALCHEMY_DATABASE_URI"].query["sslmode"] == "require"
    assert (
        app.config["SQLALCHEMY_ENGINE_OPTIONS"]["connect_args"]["prepare_threshold"]
        is None
    )


def test_import_dry_run(tmp_path):
    env = {
        k: v
        for k, v in os.environ.items()
        if k not in ("DATABASE_URL", "VERCEL", "VERCEL_ENV", "VERCEL_URL")
    }
    env["BILLING_DB"] = str(tmp_path / "source.db")
    backend = Path(__file__).parent
    subprocess.run(
        [sys.executable, "-c", "import app"], env=env, cwd=backend, check=True
    )
    old = Path(env["BILLING_DB"]).read_bytes()
    subprocess.run(
        [sys.executable, "migrate.py", "--source", env["BILLING_DB"]],
        env=env,
        cwd=backend,
        check=True,
    )
    assert Path(env["BILLING_DB"]).read_bytes() == old
