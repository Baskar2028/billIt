import gzip, io, json, sqlite3, tempfile
from collections import defaultdict
from storage import configure, WRITE_LOCK
from datetime import datetime
from pathlib import Path
from flask import Flask, request, session, send_file
from werkzeug.security import generate_password_hash as hashpw, check_password_hash
from sqlalchemy import event, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from billing import *

app = Flask(__name__)
postgres = configure(app)
db.init_app(app)


def seed():
    for name in ["admin", "operator"]:
        db.session.add(User(name=name, password=hashpw(name.capitalize() + "@123")))
    db.session.add(
        Company(
            data=dict(
                name="Northstar Sweets",
                address="18 Market Road, Mumbai",
                state="Maharashtra",
                stateCode="27",
                gstin="27DEMOA0000A1Z0",
                phone="0000000000",
                email="office@example.test",
                prefix="NS-",
                tax=500,
                minimum=20000,
            )
        )
    )
    for t in ["SS", "Dealer", "Wholesale"]:
        db.session.add(Tier(name=t))
    db.session.flush()
    for i, (name, rate) in enumerate(
        zip(
            [
                "JELLY 05 MRP 30 PCS JAAR",
                "JELLY 10 MRP 30 PCS JAAR",
                "JELLY 99 MRP 150 GM",
                "JELLY 20 MRP 30 PCS JAAR",
                "HAND MADE LOLIPOP 10 MRP 50 PCS JAAR",
                "HAND MADE 20 MRP 30 PCS JAAR",
            ],
            [10252, 20265, 6231, 38150, 33775, 38150],
        ),
        1,
    ):
        p = Product(
            code=f"VN-{i:03}",
            stock=1200000,
            data=dict(
                name="VANU " + name,
                hsn="1704",
                tax=500,
                unit="Pieces",
                cost=rate * 8 // 10,
                mrp=[150, 300, 99, 600, 500, 600][i - 1] * 100,
                opening=1200000,
                minimum=20000,
                status="Active",
            ),
        )
        db.session.add(p)
        db.session.flush()
        for j in range(1, 4):
            db.session.add(Price(product=p.id, tier=j, rate=rate + (j - 2) * 500))
        state, code, city = [("Maharashtra", "27", "Pune"), ("Gujarat", "24", "Surat")][
            (i - 1) % 2
        ]
        db.session.add(
            Customer(
                tier=i % 3 + 1,
                data=dict(
                    name=[
                        "Maple Traders",
                        "Sunny Stores",
                        "Lotus Mart",
                        "Star Foods",
                        "Orbit Traders",
                        "Pine Foods",
                    ][i - 1],
                    person="Contact " + str(i),
                    phone="000000000" + str(i),
                    email=f"shop{i}@example.test",
                    billing=f"{i} Park Road, " + city,
                    shipping=city,
                    state=state,
                    stateCode=code,
                    pin="40000" + str(i),
                    gstin="",
                    outstanding=0,
                ),
            )
        )


if not postgres:
    with app.app_context():

        @event.listens_for(db.engine, "connect")
        def connect(conn, _):
            conn.execute("PRAGMA foreign_keys=ON")

        db.create_all()
        db.session.execute(text("BEGIN IMMEDIATE"))
        if not User.query.first():
            seed()
        db.session.commit()


def grouped(model, key):
    rows = defaultdict(list)
    for row in model.query.order_by(model.tier if model is Price else model.id):
        rows[getattr(row, key)].append(row)
    return rows


def state():
    payments_by_sale = grouped(Payment, "sale")
    sold = grouped(SaleItem, "sale")
    bought = grouped(BuyItem, "purchase")
    prices = grouped(Price, "product")
    sales = []
    for s in Sale.query.order_by(Sale.id.desc()):
        payments = [
            dict(date=str(a.created), mode=a.mode, amount=a.amount)
            for a in payments_by_sale[s.id]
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
        company=get(Company, 1).data,
        tiers=[t.name for t in Tier.query.order_by(Tier.id)],
        products=[
            dict(
                master(p),
                code=p.code,
                stock=p.stock,
                rates=[r.rate for r in prices[p.id]],
            )
            for p in Product.query.order_by(Product.id)
        ],
        customers=[
            dict(master(c), tier=c.tier) for c in Customer.query.order_by(Customer.id)
        ],
        sales=sales,
        purchases=[
            dict(
                master(p),
                items=[i.data for i in bought[p.id]],
            )
            for p in Purchase.query.order_by(Purchase.id.desc())
        ],
        moves=[
            dict(
                date=str(m.created),
                product=m.product,
                quantity=m.quantity,
                kind=m.kind,
                reason=m.reason,
            )
            for m in Movement.query.order_by(Movement.id.desc())
        ],
    )


def save(route, x):
    if route == "logout":
        session.clear()
    elif route == "password":
        u = User.query.filter_by(name=session["user"]).one()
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
                status=string(x, "status"),
            )
        obj.data = data
        db.session.add(obj)
        db.session.flush()
        if model == Product and not Price.query.filter_by(product=obj.id).first():
            for j in range(1, 4):
                db.session.add(Price(product=obj.id, tier=j, rate=data["cost"]))
    elif route == "pricing":
        for i in range(3):
            Price.query.filter_by(product=x["id"], tier=i + 1).one().rate = value(
                x["rates"][i]
            )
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
        for i in SaleItem.query.filter_by(sale=s.id):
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


def begin(write):
    if postgres:
        if write:
            # Serialize writes across instances before reading stock or invoice IDs.
            db.session.execute(
                text("SELECT pg_advisory_xact_lock(:key)"), {"key": WRITE_LOCK}
            )
        else:
            db.session.execute(
                text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            )
    else:
        db.session.execute(text("BEGIN IMMEDIATE" if write else "BEGIN"))


def postgres_backup():
    rows = {
        table.name: [
            dict(row)
            for row in db.session.execute(
                table.select().order_by(table.c.id)
            ).mappings()
        ]
        for table in db.metadata.sorted_tables
    }
    payload = json.dumps(rows, default=str, ensure_ascii=False).encode()
    return send_file(
        io.BytesIO(gzip.compress(payload)),
        mimetype="application/gzip",
        as_attachment=True,
        download_name="billing.json.gz",
    )


@app.after_request
def private(response):
    response.headers["Cache-Control"] = "private, no-store"
    return response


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
                u = User.query.filter_by(name=x["name"]).first()
                check(
                    u and check_password_hash(u.password, x["password"]),
                    "Invalid username or password",
                )
                session.clear()
                session["user"] = u.name
                return {}
        if not session.get("user"):
            return {"error": "Sign in required"}, 401
        if request.method == "GET":
            if route not in ("state", "backup"):
                return {"error": "Unknown operation"}, 404
            if postgres:
                begin(False)
            if route == "backup":
                if postgres:
                    return postgres_backup()
                f = tempfile.TemporaryFile()
                with tempfile.TemporaryDirectory() as d:
                    path = d + "/copy.db"
                    dest = sqlite3.connect(path)
                    db.session.connection().connection.driver_connection.backup(dest)
                    dest.close()
                    f.write(Path(path).read_bytes())
                f.seek(0)
                return send_file(f, as_attachment=True, download_name="billing.db")
            if not postgres:
                begin(False)
            return state()
        begin(route not in ("quote", "estimate"))
        result = save(route, x)
        db.session.commit()
        return result
    except IntegrityError:
        return {"error": "Duplicate number, code or submission"}, 409
    except SQLAlchemyError:
        db.session.rollback()
        return {"error": "Database unavailable. Check connection and migration."}, 503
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


if __name__ == "__main__":
    app.run(port=5000)
