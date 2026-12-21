"""Create seeded databases only for isolated tests."""

import sys
from pathlib import Path
from flask import Flask
from sqlalchemy import URL
from werkzeug.security import generate_password_hash as hashpw
from models import db, User, Company, Tier, Product, Price, Customer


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


def create(path):
    path = Path(path).resolve()
    path.touch(mode=0o600, exist_ok=False)
    app = Flask(__name__)
    app.config["SQLALCHEMY_DATABASE_URI"] = URL.create("sqlite", database=str(path))
    db.init_app(app)
    with app.app_context():
        db.create_all()
        seed()
        db.session.commit()
        db.engine.dispose()


if __name__ == "__main__":
    create(sys.argv[1])
