from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import (
    Column as C,
    Integer as I,
    BigInteger,
    String as S,
    ForeignKey,
    JSON,
    UniqueConstraint,
    func,
)

db = SQLAlchemy()


def model(table, **fields):
    return type(
        table,
        (db.Model,),
        dict(
            __tablename__=table,
            id=C(I, primary_key=True),
            created=C(db.DateTime, default=func.now()),
            **fields
        ),
    )


def fk(table):
    return C(I, ForeignKey(table.__tablename__ + ".id"), nullable=False)


def unique():
    return C(S, unique=True, nullable=False)


User = model("users", name=unique(), password=C(S))
Company = model("company_settings", data=C(JSON))
Tier = model("customer_types", name=unique())
Product = model("products", code=unique(), data=C(JSON), stock=C(BigInteger))
Price = model(
    "product_prices",
    product=fk(Product),
    tier=fk(Tier),
    rate=C(BigInteger),
    __table_args__=(UniqueConstraint("product", "tier"),),
)
Customer = model("customers", tier=fk(Tier), data=C(JSON))
Supplier = model("suppliers", name=unique(), contact=C(S))
Sale = model(
    "sales_invoices",
    number=unique(),
    token=unique(),
    customer=fk(Customer),
    data=C(JSON),
    cancelled=C(S),
)
Purchase = model(
    "purchases",
    number=unique(),
    token=unique(),
    supplier=fk(Supplier),
    reference=C(S),
    data=C(JSON),
    __table_args__=(UniqueConstraint("supplier", "reference"),),
)
SaleItem = model(
    "sales_invoice_items", sale=fk(Sale), product=fk(Product), data=C(JSON)
)
BuyItem = model(
    "purchase_items", purchase=fk(Purchase), product=fk(Product), data=C(JSON)
)
Payment = model(
    "payments", sale=fk(Sale), amount=C(BigInteger), mode=C(S), token=unique()
)
Movement = model(
    "stock_movements",
    product=fk(Product),
    quantity=C(BigInteger),
    reason=C(S),
    kind=C(S),
    token=unique(),
)
