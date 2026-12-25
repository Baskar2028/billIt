"""Use one transaction snapshot per operation. Batch remote changes before COMMIT."""

import json
from contextlib import contextmanager
from datetime import datetime, timezone
from flask import g
from sqlalchemy import JSON, DateTime, text
from models import (
    db,
    Company,
    Tier,
    Product,
    Price,
    Customer,
    Supplier,
    Sale,
    Purchase,
    SaleItem,
    BuyItem,
    Payment,
    Movement,
    User,
)
from snapshot import columns, inserts
from turso import Pipeline, read_batch

MODELS = [
    User,
    Company,
    Tier,
    Product,
    Price,
    Customer,
    Supplier,
    Purchase,
    Sale,
    BuyItem,
    SaleItem,
    Payment,
    Movement,
]
BILLING = [Company, Tier, Product, Price, Customer]
OPERATIONS = {
    "state": MODELS[1:],
    "delete": MODELS[1:],
    "password": [User],
    "company": [Company, Tier],
    "customers": [Tier, Customer],
    "products": [Product, Price],
    "pricing": [Product, Price],
    "adjust": [Product],
    "pay": [Sale, Payment],
    "cancel": [Sale, SaleItem, Product],
    "quote": BILLING,
    "sales": BILLING,
    "estimate": [Product, Company],
    "purchases": [Product, Company, Supplier],
    "logout": [],
}


def find(model, **filters):
    if "records" in g:
        return [
            item
            for item in g.records[model].values()
            if all(getattr(item, k) == v for k, v in filters.items())
        ]
    return model.query.filter_by(**filters).order_by(model.id).all()


def lookup(model, key):
    if "records" in g:
        return g.records[model].get(int(key))
    return db.session.get(model, int(key))


def add(obj, flush=False):
    if "records" not in g:
        db.session.add(obj)
        if flush:
            db.session.flush()
        return
    model = type(obj)
    if obj.id is None:
        g.last[model] += 1
        obj.id = g.last[model]
        obj.created = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    g.records[model][obj.id] = obj


def last_sale():
    if "records" in g:
        return g.last[Sale]
    return db.session.query(db.func.max(Sale.id)).scalar() or 0


def unpack(model, values):
    attrs = {}
    for col, v in zip(model.__table__.columns, values):
        if v is not None:
            if isinstance(col.type, JSON):
                v = json.loads(v)
            if isinstance(col.type, DateTime):
                v = datetime.fromisoformat(v)
        attrs[col.name] = v
    return model(**attrs)


def pack(obj):
    return tuple(
        (
            json.dumps(v)
            if isinstance(c.type, JSON)
            else str(v) if isinstance(v, datetime) else v
        )
        for c in obj.__table__.columns
        for v in [getattr(obj, c.name)]
    )


def changes(before):
    for model in MODELS:
        table = model.__table__
        new = []
        for key, obj in g.records[model].items():
            row = pack(obj)
            old = before.get((model, key))
            if old is None:
                new.append(row)
            elif old != row:
                changed = [
                    (c.name, v)
                    for c, v, prior in zip(table.columns, row, old)
                    if v != prior
                ]
                assignments = ",".join(f'"{k}"=?' for k, _ in changed)
                yield f'UPDATE "{table.name}" SET {assignments} WHERE id=?', [
                    v for _, v in changed
                ] + [key]
        yield from inserts(table, new)


@contextmanager
def transaction(route, remote):
    write = route not in ("state", "quote", "estimate")
    if not remote:
        db.session.execute(text("BEGIN IMMEDIATE" if write else "BEGIN"))
        yield
        db.session.commit()
        return

    if route not in OPERATIONS:
        raise ValueError("Unknown operation")
    if route == "logout":
        yield
        return
    selected = OPERATIONS[route]
    reads = [
        f'SELECT {columns(m.__table__)} FROM "{m.__tablename__}" ORDER BY id'
        for m in selected
    ]
    # Header IDs and new line IDs are allocated under the same database write lock.
    extra = [
        m
        for m in MODELS
        if m not in selected and (write or (route == "quote" and m == Sale))
    ]
    reads.extend(f'SELECT coalesce(max(id),0) FROM "{m.__tablename__}"' for m in extra)
    with Pipeline() as pipe:
        if write:
            result = pipe.run(
                ["PRAGMA foreign_keys=ON", "BEGIN IMMEDIATE", *reads], finish=False
            )[2:]
        else:
            result = read_batch(reads)
        g.records = {m: {} for m in MODELS}
        g.last = {m: rows[0][0] for m, rows in zip(extra, result[len(selected) :])}
        before = {}
        for m, rows in zip(selected, result):
            for row in rows:
                obj = unpack(m, row)
                g.records[m][obj.id] = obj
                if write:
                    before[m, obj.id] = pack(obj)
            g.last[m] = max(g.records[m], default=0)
        yield
        if write:
            pipe.run([*changes(before), "COMMIT"])
