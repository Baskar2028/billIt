from decimal import Decimal as D, ROUND_HALF_UP
from datetime import date
from models import *


def check(ok, message="Invalid input"):
    if not ok:
        raise ValueError(message)


def string(x, k):
    s = str(x.get(k, "")).strip()
    check(0 < len(s) <= 160, "Check " + k)
    return s


def rounded(n):
    return int(n.quantize(D("1"), rounding=ROUND_HALF_UP))


def value(n, scale=100):
    d = D(str(n)) * scale
    check(0 <= d <= 10**11 and d == int(d), "Check amount or precision")
    return int(d)


def qty(n):
    return value(n, 1000)


def get(m, i):
    obj = db.session.get(m, int(i))
    check(obj, "Record missing")
    return obj


def master(o):
    return dict(o.data, id=o.id)


def quote(x, buy=False):
    company = get(Company, 1).data
    day = date.fromisoformat(x["date"]).isoformat()
    number = (
        string(x, "number")
        if buy
        else company["prefix"]
        + str((db.session.query(func.max(Sale.id)).scalar() or 0) + 1).zfill(5)
    )
    out = dict(
        date=day, number=number, company=company, items=[], quantity=0, taxable=0, gst=0
    )
    local = False
    if buy:
        out.update(
            name=string(x, "name"),
            reference=string(x, "reference"),
            contact=x.get("contact", ""),
        )
    else:
        c = get(Customer, x["customer"])
        place = string(x, "place")
        check(place.isdigit() and len(place) == 2, "Use two-digit place of supply code")
        local = place == company["stateCode"]
        out.update(
            customer=master(c),
            name=c.data["name"],
            tier=get(Tier, c.tier).name,
            place=place,
            local=local,
        )
    seen = set()
    check(x["items"], "Add products")
    for line in x["items"]:
        p = get(Product, line["product"])
        check(
            p.id not in seen and p.data["status"] == "Active",
            "Duplicate or inactive product",
        )
        seen.add(p.id)
        q = qty(line["quantity"])
        check(q and (p.data["unit"] == "Kilogram" or q % 1000 == 0), "Check quantity")
        check(buy or p.stock >= q, "Insufficient stock for " + p.code)
        default = (
            p.data["cost"]
            if buy
            else Price.query.filter_by(product=p.id, tier=c.tier).one().rate
        )
        rate = value(line["rate"]) if "rate" in line else default
        tax = value(line["tax"]) if buy and "tax" in line else p.data["tax"]
        check(tax <= 10000)
        base = rounded(D(q) * rate / 1000)
        gst = rounded(D(base) * tax / 10000)
        check(base < 10**13)
        out["items"].append(
            dict(
                product=p.id,
                name=p.data["name"],
                hsn=p.data["hsn"],
                unit=p.data["unit"],
                quantity=q,
                rate=rate,
                tax=tax,
                taxable=base,
                gst=gst,
                total=base + gst,
            )
        )
        for k, v in [("quantity", q), ("taxable", base), ("gst", gst)]:
            out[k] += v
    sub = out["taxable"] + out["gst"]
    check(sub < 10**14)
    total = sub if buy else rounded(D(sub) / 100) * 100
    g = out["gst"]
    out.update(subtotal=sub, total=total, adjustment=total - sub)
    if not buy:
        paid = value(x.get("received", 0))
        check(paid <= total, "Payment exceeds total")
        out.update(
            cgst=(g + 1) // 2 if local else 0,
            sgst=g // 2 if local else 0,
            igst=0 if local else g,
            paid=paid,
            balance=total - paid,
        )
    return out


def move(p, q, kind, reason, token):
    check(p.stock + q >= 0, "Insufficient stock")
    p.stock += q
    db.session.add(
        Movement(product=p.id, quantity=q, reason=reason, kind=kind, token=token)
    )


def payment(s, amount, mode, token):
    check(
        not s.cancelled and mode in ["Cash", "UPI", "Bank Transfer"] and amount > 0,
        "Invalid payment",
    )
    check(
        amount + sum(a.amount for a in Payment.query.filter_by(sale=s.id))
        <= s.data["total"],
        "Payment exceeds balance",
    )
    db.session.add(Payment(sale=s.id, amount=amount, mode=mode, token=token))


def finalize(x, buy):
    data = quote(x, buy)
    token = string(x, "token")
    items = data.pop("items")
    fields = dict(number=data["number"], data=data, token=token)
    if buy:
        supplier = Supplier.query.filter_by(name=data["name"]).first() or Supplier(
            name=data["name"]
        )
        supplier.contact = data["contact"]
        db.session.add(supplier)
        db.session.flush()
        doc = Purchase(**fields, supplier=supplier.id, reference=data["reference"])
    else:
        check(
            data["number"] == x["number"], "Invoice sequence changed. Refresh and retry"
        )
        doc = Sale(**fields, customer=data["customer"]["id"])
    db.session.add(doc)
    db.session.flush()
    for i in items:
        p = get(Product, i["product"])
        item = BuyItem(purchase=doc.id) if buy else SaleItem(sale=doc.id)
        item.product = p.id
        item.data = i
        db.session.add(item)
        move(
            p,
            i["quantity"] * (1 if buy else -1),
            "Purchase" if buy else "Sale",
            doc.number,
            token + "/" + str(p.id),
        )
    if not buy and data["paid"]:
        payment(doc, data["paid"], x["mode"], token)
    return dict(id=doc.id)
