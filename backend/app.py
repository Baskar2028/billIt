from pathlib import Path
import sqlite3, tempfile
from collections import defaultdict
from storage import configure
from turso import Unavailable, Conflict
from records import find, add, transaction, MODELS
from snapshot import remote_backup
from datetime import datetime
from flask import Flask, request, session, send_file
from werkzeug.security import generate_password_hash as hashpw, check_password_hash
from sqlalchemy import event, text, inspect
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from billing import *

app = Flask(__name__)
remote = configure(app)
db.init_app(app)


if not remote:
    with app.app_context():

        @event.listens_for(db.engine, "connect")
        def connect(conn, _):
            conn.execute("PRAGMA foreign_keys=ON")

        missing = set(db.metadata.tables) - set(inspect(db.engine).get_table_names())
        if missing:
            raise RuntimeError(
                "Incomplete billing database. Missing tables: "
                + ", ".join(sorted(missing))
            )


def grouped(model, key):
    rows = defaultdict(list)
    for row in sorted(find(model), key=lambda r: r.tier if model is Price else r.id):
        rows[getattr(row, key)].append(row)
    return rows


def state():
    payments_by_sale = grouped(Payment, "sale")
    sold = grouped(SaleItem, "sale")
    bought = grouped(BuyItem, "purchase")
    prices = grouped(Price, "product")
    products = {p.id: p for p in find(Product) if not p.data.get("deletedAt")}
    sales = []
    for s in reversed(find(Sale)):
        if s.data.get("deletedAt"):
            continue
        payments = [
            dict(id=a.id, date=str(a.created), mode=a.mode, amount=a.amount)
            for a in payments_by_sale[s.id]
            if a.id not in s.data.get("removedPayments", [])
        ]
        paid = sum(a["amount"] for a in payments)
        sales.append(
            dict(
                s.data,
                id=s.id,
                cancelled=s.cancelled,
                items=[i.data for i in sold[s.id]],
                payments=payments,
                paid=paid,
                balance=s.data["total"] - paid,
            )
        )
    return dict(
        user=session["user"],
        nextSaleId=last_sale() + 1,
        company=get(Company, 1).data,
        tiers=[t.name for t in find(Tier)],
        products=[
            dict(
                master(p),
                code=p.code,
                stock=p.stock,
                rates=[r.rate for r in prices[p.id]],
            )
            for p in products.values()
        ],
        customers=[
            dict(master(c), tier=c.tier)
            for c in find(Customer)
            if not c.data.get("deletedAt")
        ],
        sales=sales,
        purchases=[
            dict(
                master(p),
                items=[i.data for i in bought[p.id]],
            )
            for p in reversed(find(Purchase))
            if not p.data.get("deletedAt")
        ],
        moves=[
            dict(
                id=m.id,
                date=str(m.created),
                product=m.product,
                quantity=m.quantity,
                kind=m.kind,
                reason=m.reason,
            )
            for m in reversed(find(Movement))
            if m.product in products
            and m.id not in products[m.product].data.get("removedMoves", [])
        ],
    )


def save(route, x):
    if route == "logout":
        session.clear()
    elif route == "password":
        u = find(User, name=session["user"])[0]
        check(
            check_password_hash(u.password, x["old"]) and len(x["password"]) >= 8,
            "Check current password and use 8+ characters",
        )
        u.password = hashpw(x["password"])
    elif route in ["company", "customers", "products"]:
        model = {"company": Company, "customers": Customer, "products": Product}[route]
        obj = (
            get(Company, 1)
            if model == Company
            else get(model, x["id"]) if x.get("id") else model()
        )
        data = dict(name=string(x, "name"))
        if model != Product:
            code = string(x, "stateCode")
            check(len(code) == 2 and code.isdigit(), "Enter two-digit state code")
            data.update(
                stateCode=code,
                state=string(x, "state"),
                **{k: x.get(k, "") for k in ["phone", "gstin", "email"]},
            )
        if model != Customer:
            data.update(tax=value(x["tax"]), minimum=qty(x["minimum"]))
            check(data["tax"] <= 10000)
        if model == Company:
            data.update(
                prefix=string(x, "prefix"),
                address=string(x, "address"),
                logo=x.get("logo", ""),
            )
            for i in range(3):
                get(Tier, i + 1).name = string(x, "tier" + str(i))
        elif model == Customer:
            obj.tier = get(Tier, x["tier"]).id
            data.update(
                outstanding=value(x["outstanding"]),
                **{k: x.get(k, "") for k in ["person", "billing", "shipping", "pin"]},
            )
        else:
            if obj.id and "removedMoves" in obj.data:
                data["removedMoves"] = obj.data["removedMoves"]
            obj.code = string(x, "code")
            opening = qty(x["opening"])
            if obj.id:
                check(opening == obj.data["opening"], "Use stock adjustments")
            else:
                obj.stock = opening
            data.update(
                hsn=string(x, "hsn"),
                opening=opening,
                mrp=value(x["mrp"]),
                cost=value(x["cost"]),
                unit=string(x, "unit"),
                unitConfirmed=True,
                status=string(x, "status"),
            )
        obj.data = data
        add(obj, flush=True)
        if model == Product and not find(Price, product=obj.id):
            for j in range(1, 4):
                add(Price(product=obj.id, tier=j, rate=data["cost"]))
    elif route == "delete":
        remove_records(x["kind"], x["ids"])
    elif route == "pricing":
        get(Product, x["id"])
        for i in range(3):
            find(Price, product=int(x["id"]), tier=i + 1)[0].rate = value(x["rates"][i])
    elif route == "adjust":
        q = D(str(x["quantity"]))
        check(q != 0)
        move(
            get(Product, x["id"]),
            qty(abs(q)) * (1 if q > 0 else -1),
            "Adjustment",
            string(x, "reason"),
            string(x, "token"),
        )
    elif route in ["quote", "estimate"]:
        return quote(x, route == "estimate")
    elif route in ["sales", "purchases"]:
        return finalize(x, route == "purchases")
    elif route == "pay":
        payment(get(Sale, x["id"]), value(x["amount"]), x["mode"], string(x, "token"))
    elif route == "cancel":
        s = get(Sale, x["id"])
        check(not s.cancelled, "Already cancelled")
        s.cancelled = datetime.now().isoformat()
        for i in find(SaleItem, sale=s.id):
            move(
                get(Product, i.product),
                i.data["quantity"],
                "Cancellation",
                s.number,
                "cancel/" + str(i.id),
            )
    else:
        raise ValueError("Unknown operation")
    return {}


@app.after_request
def private(response):
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/api/session")
def session_status():
    # Safe for signed-out browsers and startup probes. Never include billing data.
    return (
        {"authenticated": bool(session.get("user"))},
        200,
        {"X-ATEXRA-Service": "billing-turso" if remote else "billing-sqlite"},
    )


@app.get("/api/health")
def health():
    try:
        required = {m.__tablename__ for m in MODELS}
        names = set(
            db.session.execute(
                text("SELECT name FROM sqlite_master WHERE type='table'")
            ).scalars()
        )
        ok = required <= names
    except Exception:
        ok = False
    return {
        "status": "ok" if ok else "unavailable",
        "database": "turso" if remote else "sqlite",
    }, (200 if ok else 503)


@app.get("/api")
@app.get("/api/")
def index():
    return (
        ({"error": "Sign in required"}, 401)
        if not session.get("user")
        else {"ok": True}
    )


@app.route("/api/<route>", methods=["GET", "POST"])
def api(route):
    try:
        if request.method == "POST":
            if not request.is_json:
                return {}, 415
            x = request.json
            if route == "login":
                try:
                    u = User.query.filter_by(name=x["name"]).first()
                except Exception:
                    raise Unavailable() from None
                check(
                    u and check_password_hash(u.password, x["password"]),
                    "Invalid username or password",
                )
                session.clear()
                session["user"] = u.name
                return {}
        if not session.get("user"):
            return {"error": "Sign in required"}, 401
        if route == "delete" and session["user"] != "admin":
            return {"error": "Admin access required"}, 403
        if request.method == "GET":
            if route not in ("state", "backup"):
                return {"error": "Unknown operation"}, 404
            if route == "backup":
                f = tempfile.TemporaryFile()
                with tempfile.TemporaryDirectory() as d:
                    path = d + "/copy.db"
                    if remote:
                        remote_backup(path)
                    else:
                        dest = sqlite3.connect(path)
                        try:
                            db.session.connection().connection.driver_connection.backup(
                                dest
                            )
                        finally:
                            dest.close()
                    f.write(Path(path).read_bytes())
                f.seek(0)
                return send_file(f, as_attachment=True, download_name="billing.db")
            with transaction("state", remote):
                return state()
        with transaction(route, remote):
            result = save(route, x)
        return result
    except (IntegrityError, Conflict):
        return {"error": "Duplicate number, code or submission"}, 409
    except (SQLAlchemyError, Unavailable):
        db.session.rollback()
        return {
            "error": "Database unavailable. Check saved records before retrying."
        }, 503
    except (
        ValueError,
        ArithmeticError,
        KeyError,
        IndexError,
        TypeError,
        AttributeError,
    ) as e:
        return {
            "error": str(e) if isinstance(e, ValueError) else "Check all fields"
        }, 400


def already_running():
    from http.client import HTTPConnection, HTTPException

    connection = HTTPConnection("127.0.0.1", 5000, timeout=2)
    try:
        connection.request("GET", "/api/session")
        response = connection.getresponse()
        expected = "billing-turso" if remote else "billing-sqlite"
        return (
            response.status == 200
            and response.getheader("X-ATEXRA-Service") == expected
        )
    except (OSError, HTTPException):
        return False
    finally:
        connection.close()


if __name__ == "__main__":
    if already_running():
        print("Billing backend is already running at http://127.0.0.1:5000/api/health")
    else:
        app.run(host="127.0.0.1", port=5000)
