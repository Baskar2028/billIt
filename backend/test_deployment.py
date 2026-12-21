import os
from pathlib import Path
import subprocess
import sys
import pytest


@pytest.mark.parametrize("mode", ["sqlite", "turso"])
def test_production_config_fails_closed(tmp_path, mode):
    # Never read Marketplace credentials or touch a real database during this check.
    env = dict(
        os.environ,
        VERCEL="1",
        BILLING_DATABASE=mode,
        SECRET_KEY="x" * 48,
        TURSO_DATABASE_URL="",
        TURSO_AUTH_TOKEN="",
        BILLING_DB=str(tmp_path / "missing.db"),
    )
    result = subprocess.run(
        [sys.executable, "-c", "import app"],
        cwd=Path(__file__).parent,
        env=env,
        capture_output=True,
    )
    assert result.returncode
    assert b"RuntimeError" in result.stderr
    assert not (tmp_path / "missing.db").exists()
