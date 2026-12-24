import tempfile, os, uuid, subprocess, sys

from test_fixture import create

os.environ["BILLING_DATABASE"] = "sqlite"
tmp = tempfile.TemporaryDirectory()
os.environ["BILLING_DB"] = tmp.name + "/test.db"
create(os.environ["BILLING_DB"])
from app import app


def test_workflow():
    c = app.test_client()

    def post(path, ok=True, **x):
        r = c.post("/api/" + path, json=x)
        assert (r.status_code == 200) == ok, r.data
        return r.json

    def state():
        return c.get("/api/state").json

    status = c.get("/api/session")
    assert status.status_code == 200
    assert status.json == {"authenticated": False}
    assert "no-store" in status.headers["Cache-Control"]
    assert c.get("/api/state").status_code == 401
    post("login", False, name="admin", password="bad")
    post("login", name="admin", password="Admin@123")
    assert c.get("/api/session").json == {"authenticated": True}
    post(
        "products",
        name="Example",
        code="Z",
        opening=20,
        minimum=4,
        mrp=90,
        tax=5,
        unit="Box",
        cost=56,
        status="Active",
        hsn="1704",
    )
    p = state()["products"][-1]
    post(
        "products",
        **dict(p, name="Edited", opening=20, minimum=4, mrp=90, tax=5, cost=56)
    )
    assert state()["products"][-1]["name"] == "Edited"
    post("customers", name="Buyer", tier=1, state="Test", stateCode="24", outstanding=0)
    assert state()["customers"][-1]["name"] == "Buyer"
    x = dict(
        date="2026-01-01", customer=1, place="27", items=[dict(product=1, quantity=360)]
    )
    a = post("quote", **x)
    assert [a[k] for k in ["taxable", "gst", "cgst", "sgst", "subtotal"]] == [
        3690720,
        184536,
        92268,
        92268,
        3875256,
    ]
    assert post("quote", **dict(x, place="24"))["igst"] == 184536
    assert post("quote", **dict(x, customer=2))["items"][0]["rate"] == 10752
    post("purchases", **x, name="Vendor", number="P1", reference="A", token="buy")
    stock = lambda: state()["products"][0]["stock"]
    assert stock() == 1560000
    post(
        "sales",
        False,
        **dict(
            x, items=[dict(product=1, quantity=1561)], number=a["number"], token="bad"
        )
    )
    x.update(
        number=a["number"],
        items=[
            dict(product=j, quantity=q)
            for j, q in enumerate([360, 200, 500, 240, 555, 240], 1)
        ],
        received=502710,
        mode="Cash",
        token="invoice",
    )
    post("sales", **x)
    post("sales", False, **x)
    s = state()["sales"][0]
    assert [
        s[k]
        for k in [
            "taxable",
            "gst",
            "subtotal",
            "adjustment",
            "total",
            "paid",
            "balance",
        ]
    ] == [47916345, 2395818, 50312163, 37, 50312200, 50271000, 41200]
    assert s["cgst"] == s["sgst"] == 1197909
    assert sum(i["gst"] for i in s["items"]) == s["gst"]
    assert s["items"][0]["unit"] == "Jars"
    assert stock() == 1200000
    post("pay", id=1, amount=412, mode="UPI", token="paid")
    assert state()["sales"][0]["balance"] == 0
    assert c.get("/api/backup").data.startswith(b"SQLite")
    subprocess.run(
        [
            sys.executable,
            "-c",
            "from app import app,Sale;ctx=app.app_context();ctx.push();assert Sale.query.count()==1",
        ],
        cwd=os.path.dirname(__file__),
        check=True,
    )
    post("cancel", id=1)
    post("cancel", False, id=1)
    assert stock() == 1560000
    post("logout")
    assert c.get("/api/session").json == {"authenticated": False}
    assert c.get("/api/state").status_code == 401


def test_concurrent_sales():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    barrier = Barrier(2)

    def sell(user):
        c = app.test_client()
        assert (
            c.post(
                "/api/login", json=dict(name=user, password=user.capitalize() + "@123")
            ).status_code
            == 200
        )
        request = dict(
            date="2026-12-18",
            customer=1,
            place="27",
            items=[dict(product=6, quantity=1100)],
            token=user,
            received=0,
        )
        request["number"] = c.post("/api/quote", json=request).json["number"]
        barrier.wait(timeout=5)
        return c.post("/api/sales", json=request).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(sell, ["admin", "operator"])) == [200, 400]


def test_missing_database_stops_without_creation(tmp_path):
    missing = tmp_path / "missing.db"
    result = subprocess.run(
        [sys.executable, "-c", "import app"],
        cwd=os.path.dirname(__file__),
        env=dict(os.environ, BILLING_DB=str(missing)),
        capture_output=True,
        text=True,
    )
    assert result.returncode != 0
    assert "No database created" in result.stderr
    assert not missing.exists()
