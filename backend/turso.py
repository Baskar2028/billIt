"""Direct libSQL driver for ORM queries and Hrana v3 batches for atomic writes."""

import json
import os
import urllib.request
from urllib.parse import urlsplit

import libsql
from sqlalchemy.dialects.sqlite.pysqlite import SQLiteDialect_pysqlite
from sqlalchemy.pool import NullPool
from sqlalchemy.dialects import registry


class Unavailable(Exception):
    pass


class Conflict(Exception):
    pass


def credentials():
    url = urlsplit(os.environ.get("TURSO_DATABASE_URL", ""))
    token = os.environ.get("TURSO_AUTH_TOKEN", "").strip()
    if (
        url.scheme not in ("libsql", "https")
        or not (url.hostname or "").endswith(".turso.io")
        or url.username
        or url.password
        or url.path not in ("", "/")
        or url.query
        or not token
    ):
        raise RuntimeError("Check TURSO_DATABASE_URL and TURSO_AUTH_TOKEN")
    return "https://" + url.hostname, token


class LibSQLDialect(SQLiteDialect_pysqlite):
    """libsql supports the SQLite DBAPI but not pysqlite's custom UDF hooks."""

    driver = "turso"
    supports_statement_cache = True

    @classmethod
    def import_dbapi(cls):
        return libsql

    def on_connect(self):
        return None

    def is_disconnect(self, e, connection, cursor):
        return True

    def create_connect_args(self, url):
        return [], {}


def engine_options():
    endpoint, token = credentials()
    registry.register("sqlite.turso", __name__, "LibSQLDialect")

    def connect():
        try:
            return libsql.connect(endpoint, auth_token=token, isolation_level=None)
        except Exception:
            raise Unavailable() from None

    return dict(creator=connect, poolclass=NullPool, hide_parameters=True)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def argument(v):
    if v is None:
        return {"type": "null"}
    if isinstance(v, int):
        return {"type": "integer", "value": str(v)}
    if isinstance(v, float):
        return {"type": "float", "value": v}
    if isinstance(v, str):
        return {"type": "text", "value": v}
    raise TypeError("Unexpected SQL parameter type")


def decode(v):
    return int(v["value"]) if v["type"] == "integer" else v.get("value")


class Pipeline:
    """Continue a short transaction using the server's opaque connection baton."""

    def __init__(self):
        self.endpoint, self.token = credentials()
        self.baton = None

    def run(self, statements, *, finish=True):
        steps = []
        for index, entry in enumerate(statements):
            sql, args = entry if isinstance(entry, tuple) else (entry, ())
            step = {"stmt": {"sql": sql, "args": [argument(v) for v in args]}}
            if index:
                step["condition"] = {"type": "ok", "step": index - 1}
            elif self.baton:
                step["condition"] = {"type": "not", "cond": {"type": "is_autocommit"}}
            steps.append(step)
        payload = {"requests": [{"type": "batch", "batch": {"steps": steps}}]}
        if self.baton:
            payload["baton"] = self.baton
        if finish:
            payload["requests"].append({"type": "close"})
        request = urllib.request.Request(
            self.endpoint + "/v3/pipeline",
            json.dumps(payload).encode(),
            {
                "Authorization": "Bearer " + self.token,
                "Content-Type": "application/json",
            },
        )
        try:
            with urllib.request.build_opener(NoRedirect).open(
                request, timeout=12
            ) as response:
                data = json.load(response)
            self.baton = data.get("baton")
            result = data["results"][0]["response"]["result"]
            for err in result["step_errors"]:
                if err:
                    if "CONSTRAINT" in err.get(
                        "code", ""
                    ) or "UNIQUE constraint" in err.get("message", ""):
                        raise Conflict()
                    raise Unavailable()
            rows = result["step_results"]
            if (
                len(rows) != len(steps)
                or any(row is None for row in rows)
                or (not finish and not self.baton)
            ):
                raise Unavailable()
            return [
                [tuple(decode(cell) for cell in row) for row in item["rows"]]
                for item in rows
            ]
        except Conflict:
            raise
        except Exception:
            raise Unavailable() from None

    def __enter__(self):
        return self

    def __exit__(self, *args):
        if self.baton:
            try:
                self.run(["ROLLBACK"])
            except Unavailable:
                pass


def read_batch(queries):
    with Pipeline() as pipe:
        return pipe.run(["BEGIN", *queries, "COMMIT"])[1:-1]
