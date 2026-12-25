from decimal import Decimal as D, ROUND_HALF_UP
from datetime import date
from models import *
from records import lookup, find, add, last_sale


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
    obj = lookup(m, i)
    check(
        obj and not getattr(obj, "data", {}).get("deletedAt"),
        "Record missing or removed",
    )
    return obj


def product_unit(p):
    unit = p.data["unit"]
    # Older catalogue entries use Pieces even on packs explicitly labelled JAAR.
    if (
        unit == "Pieces"
        and not p.data.get("unitConfirmed")
        and p.data["name"].upper().endswith((" JAAR", " JAR"))
    ):
        return "Jars"
    return "Jars" if unit == "Jar" else unit


def master(o):
    result = dict(o.data, id=o.id)
    if isinstance(o, Product):
        result["unit"] = product_unit(o)
    return result


def quote(x, buy=False):
    company = get(Company, 1).data
    day = date.fromisoformat(x["date"]).isoformat()
    number = (
        string(x, "number")
        if buy
        else company["prefix"] + str(last_sale() + 1).zfill(5)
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
    group_bases = {}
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
            p.data["cost"] if buy else find(Price, product=p.id, tier=c.tier)[0].rate
        )
        check(default is not None, "Set selling prices for " + p.code)
        rate = value(line["rate"]) if "rate" in line else default
        tax = value(line["tax"]) if buy and "tax" in line else p.data["tax"]
        check(tax <= 10000)
        base = rounded(D(q) * rate / 1000)
        if local:
            # Allocate the rounded half-tax per HSN/rate across its lines.
            key = (p.data["hsn"], tax)
            prior = group_bases.get(key, 0)
            group_bases[key] = prior + base
            half_rate = D(tax) / 20000
            gst = 2 * (rounded((prior + base) * half_rate) - rounded(prior * half_rate))
        else:
            gst = rounded(D(base) * tax / 10000)
        check(base < 10**13)
        out["items"].append(
            dict(
                product=p.id,
                name=p.data["name"],
                hsn=p.data["hsn"],
                unit=product_unit(p),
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
            cgst=g // 2 if local else 0,
            sgst=g // 2 if local else 0,
            igst=0 if local else g,
            paid=paid,
            balance=total - paid,
        )
    return out


def move(p, q, kind, reason, token):
    check(p.stock + q >= 0, "Insufficient stock")
    p.stock += q
    add(Movement(product=p.id, quantity=q, reason=reason, kind=kind, token=token))


def payment(s, amount, mode, token):
    check(
        not s.cancelled and mode in ["Cash", "UPI", "Bank Transfer"] and amount > 0,
        "Invalid payment",
    )
    check(
        amount
        + sum(
            a.amount
            for a in find(Payment, sale=s.id)
            if a.id not in s.data.get("removedPayments", [])
        )
        <= s.data["total"],
        "Payment exceeds balance",
    )
    add(Payment(sale=s.id, amount=amount, mode=mode, token=token))


def finalize(x, buy):
    data = quote(x, buy)
    token = string(x, "token")
    items = data.pop("items")
    fields = dict(number=data["number"], data=data, token=token)
    if buy:
        supplier = next(iter(find(Supplier, name=data["name"])), None) or Supplier(
            name=data["name"]
        )
        supplier.contact = data["contact"]
        add(supplier, flush=True)
        doc = Purchase(**fields, supplier=supplier.id, reference=data["reference"])
    else:
        check(
            data["number"] == x["number"], "Invoice sequence changed. Refresh and retry"
        )
        doc = Sale(**fields, customer=data["customer"]["id"])
    add(doc, flush=True)
    for i in items:
        p = get(Product, i["product"])
        item = BuyItem(purchase=doc.id) if buy else SaleItem(sale=doc.id)
        item.product = p.id
        item.data = i
        add(item)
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


def remove_records(kind, ids):
    """The caller holds the same write lock used by invoice creation."""
    models = dict(
        products=Product,
        customers=Customer,
        pricing=Product,
        purchases=Purchase,
        sales=Sale,
        payments=Payment,
        adjustments=Movement,
    )
    check(
        kind in models
        and isinstance(ids, list)
        and ids
        and all(type(i) is int and i > 0 for i in ids)
        and len(ids) == len(set(ids)),
        "Select valid records",
    )
    rows = [get(models[kind], key) for key in ids]
    stamp = date.today().isoformat()
    changes = {}
    if kind in ("sales", "purchases", "adjustments"):
        movements = {m.token: m for m in find(Movement)}

    def reverse(m):
        p = lookup(Product, m.product)
        removed = p.data.get("removedMoves", [])
        check(m.id not in removed, "Movement already removed")
        p.data = dict(p.data, removedMoves=removed + [m.id])
        changes[p.id] = changes.get(p.id, 0) - m.quantity

    for row in rows:
        if kind == "pricing":
            for rate in find(Price, product=row.id):
                rate.rate = None
            continue
        if kind == "payments":
            sale = get(Sale, row.sale)
            removed = sale.data.get("removedPayments", [])
            check(row.id not in removed, "Payment already removed")
            sale.data = dict(sale.data, removedPayments=removed + [row.id])
            continue
        if kind == "adjustments":
            check(row.kind == "Adjustment", "Delete the source document instead")
            reverse(row)
            continue
        if kind == "customers":
            check(
                not row.data["outstanding"]
                and all(
                    s.cancelled or s.data.get("deletedAt")
                    for s in find(Sale, customer=row.id)
                ),
                "Customer has an opening balance or active invoices",
            )
        elif kind == "products":
            for line in find(SaleItem, product=row.id):
                sale = lookup(Sale, line.sale)
                check(
                    sale.cancelled or sale.data.get("deletedAt"),
                    "Product has active invoices",
                )
            for line in find(BuyItem, product=row.id):
                check(
                    lookup(Purchase, line.purchase).data.get("deletedAt"),
                    "Product has active purchases",
                )
        else:
            sale = kind == "sales"
            lines = (
                find(SaleItem, sale=row.id) if sale else find(BuyItem, purchase=row.id)
            )
            for line in lines:
                reverse(movements[row.token + "/" + str(line.product)])
                if sale and row.cancelled:
                    reverse(movements["cancel/" + str(line.id)])
        row.data = dict(row.data, deletedAt=stamp)
    for key, delta in changes.items():
        p = lookup(Product, key)
        check(not p.data.get("deletedAt") or delta == 0, "Product is archived")
        check(p.stock + delta >= 0, "Deletion would make stock negative for " + p.code)
        p.stock += delta
