import { Manage } from "./manage";
import { Install } from "./device";
import React, { useState as use, useEffect } from "react";
import {
  LayoutDashboard,
  Package,
  Users,
  Tags,
  ShoppingCart,
  Receipt,
  Warehouse,
  ChartColumn,
  Settings,
  Layers,
  Eye,
  EyeOff,
} from "lucide-react";
import { CardRows, usePhone, fieldHeading } from "./responsive";
import { money as M, invoice, report, openPDF } from "./pdf";
const SalesChart = React.lazy(() => import("./SalesChart"));
export function Chart(props) {
  return (
    <React.Suspense
      fallback={<div style={{ height: props.compact ? 152 : 220 }} />}
    >
      <SalesChart {...props} />
    </React.Suspense>
  );
}
const Saving = React.createContext(false);
export {
  menus,
  paths,
  icons,
  today,
  Q,
  status,
  stock,
  match,
  modes,
  Editor,
  Summary,
  Reports,
  reports,
  B,
  Table,
  Detail,
};

const menus = [
  "Dashboard",
  "Products",
  "Customers",
  "Pricing",
  "Purchases",
  "Sales & Billing",
  "Stock Management",
  "Reports",
  "Settings",
];
const paths = [
  "",
  "products",
  "customers",
  "pricing",
  "purchases",
  "sales",
  "stock",
  "reports",
  "settings",
];
const icons = [
  LayoutDashboard,
  Package,
  Users,
  Tags,
  ShoppingCart,
  Receipt,
  Warehouse,
  ChartColumn,
  Settings,
];
const today = (offset = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("sv-SE");
};
const sum = (a, k) => a.reduce((n, r) => n + r[k], 0),
  Q = (n) => n / 1000,
  token = () =>
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
const modes = ["Cash", "UPI", "Bank Transfer"],
  units = ["Jars", "Pieces", "Box", "Carton", "Packet", "Kilogram"];
const status = (s) =>
  s.cancelled
    ? "Cancelled"
    : !s.balance
      ? "Paid"
      : s.paid
        ? "Partially Paid"
        : "Unpaid";
const stock = (p) =>
  !p.stock ? "Out of Stock" : p.stock <= p.minimum ? "Low Stock" : "In Stock";
const match = (r, q) =>
  Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase());
async function api(path, x) {
  let r, a;
  try {
    r = await fetch(
      "/api/" + path,
      x
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(x),
            signal: AbortSignal.timeout?.(30000),
          }
        : { cache: "no-store", signal: AbortSignal.timeout?.(15000) },
    );
    if (!r.headers.get("content-type")?.includes("application/json")) {
      a = {
        error: x
          ? "Request unconfirmed. Check saved records before retrying."
          : "The billing API returned an unexpected response. Check /api/health.",
      };
    } else {
      a = await r.json();
    }
  } catch {
    throw Error(
      x && !["quote", "estimate", "login"].includes(path)
        ? "Connection lost. Save unconfirmed. Check records before retrying."
        : "Cannot reach billing server. Check your connection and retry.",
    );
  }
  if (!r.ok || a.error) {
    if (r.status === 401 && path !== "state") location.reload();
    throw Object.assign(Error(a.error), { status: r.status });
  }
  return a;
}
function B({ children, onClick, alt, disabled }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      className={"btn " + (alt ? "alt" : "")}
      disabled={React.useContext(Saving) || disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function Select({ list, value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
export function TableWithActions({ head, rows, kind, records, cards = false }) {
  return (
    <Manage kind={kind} records={records}>
      {(actions) => {
        const View = cards ? CardRows : PlainTable;
        return (
          <View
            head={actions ? head + "|Delete" : head}
            rows={
              actions
                ? rows.map((row, i) => [...row, actions(records[i])])
                : rows
            }
          />
        );
      }}
    </Manage>
  );
}
const Table = TableWithActions;
function PlainTable({ head, rows }) {
  if (usePhone()) return <CardRows head={head} rows={rows} />;
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {head.split("|").map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <div className="text-center muted py-10">No records to display</div>
      )}
    </div>
  );
}
function Login({ reload }) {
  const [waiting, wait] = use(false);
  let [show, toggle] = use(false),
    [error, set] = use("");
  return (
    <div className="login">
      <article>
        <div className="brand !p-0">
          <Layers />
          ATEXRA
        </div>
        <h1>Welcome back</h1>
        <p className="muted mb-6">Sign in to Billing & Inventory</p>
        <form
          className="grid gap-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (waiting) return;
            wait(true);
            try {
              await api("login", Object.fromEntries(new FormData(e.target)));
              await reload();
            } catch (e) {
              set(e.message);
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Username
            <input
              autoFocus={innerWidth >= 768}
              required
              autoComplete="username"
              name="name"
            />
          </label>
          <label>
            Password
            <div className="relative">
              <input
                className="w-full"
                type={show ? "text" : "password"}
                required
                name="password"
                autoComplete="current-password"
              />
              <button
                aria-label="Toggle password"
                type="button"
                className="absolute right-3 top-3"
                onClick={() => toggle(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {error && <p className="red">{error}</p>}
          <B disabled={waiting}>{waiting ? "Signing in…" : "Sign in"}</B>
        </form>
        <Install />
        <p className="mt-7 muted text-xs">ATEXRA — Beyond the Obvious.</p>
      </article>
    </div>
  );
}
const labels = {
  name: "Name",
  code: "Product code",
  hsn: "HSN code",
  tax: "GST %",
  mrp: "MRP",
  unit: "UOM",
  cost: "Purchase rate",
  opening: "Opening stock",
  minimum: "Low-stock threshold",
  status: "Status",
  person: "Contact person",
  tier: "Customer type",
  phone: "Phone",
  email: "Email",
  gstin: "GSTIN",
  billing: "Billing address",
  shipping: "Shipping address",
  state: "State",
  stateCode: "State code",
  pin: "PIN code",
  outstanding: "Opening outstanding",
  address: "Address",
  prefix: "Invoice prefix",
  old: "Current password",
  password: "New password",
  quantity: "Signed quantity (+ / −)",
  reason: "Reason",
  amount: "Amount",
  mode: "Payment mode",
};
const fields = {
  products: "name code hsn tax mrp unit cost opening minimum status",
  customers:
    "name person tier phone email gstin billing shipping state stateCode pin outstanding",
  company:
    "name address gstin state stateCode phone email prefix tax minimum tier0 tier1 tier2",
  password: "old password",
  adjust: "quantity reason",
  pay: "amount mode",
};
function Editor({
  route,
  d,
  r = route === "company" ? d.company : {},
  save,
  phone = false,
}) {
  const [submission] = use(token),
    saving = React.useContext(Saving);
  let [logo, set] = use(r.logo),
    [busy, wait] = use(false);
  let defaults = {
    tax: d.company.tax,
    minimum: d.company.minimum,
    opening: 0,
    outstanding: 0,
    tier0: d.tiers[0],
    tier1: d.tiers[1],
    tier2: d.tiers[2],
    ...r,
  };
  return (
    <form
      className={phone ? "editform" : "grid gap-4 sm:grid-cols-2"}
      onSubmit={(e) => {
        e.preventDefault();
        save(route, {
          id: r.id,
          token: submission,
          nextPricing: e.nativeEvent.submitter?.name === "nextPricing",
          logo,
          ...Object.fromEntries(new FormData(e.target)),
        });
      }}
    >
      {(phone && route === "products"
        ? "name code status hsn tax unit cost mrp opening minimum"
        : fields[route]
      )
        .split(" ")
        .map((k) => {
          let options = {
            status: ["Active", "Inactive"],
            mode: modes,
            unit: units,
            tier: d.tiers,
          }[k];
          let scale = ["tax", "mrp", "cost", "outstanding"].includes(k)
            ? 100
            : ["opening", "minimum"].includes(k)
              ? 1000
              : 1;
          return (
            <React.Fragment key={k}>
              {phone && route === "products" && k === "opening" && (
                <article>
                  <h2>Selling prices</h2>
                  {r.rates ? (
                    d.tiers.map((name, i) => (
                      <p key={name}>
                        {name} · {r.rates[i] == null ? "Unset" : M(r.rates[i])}
                      </p>
                    ))
                  ) : (
                    <p>New selling prices start at the purchase rate.</p>
                  )}
                  <button
                    type="submit"
                    className="btn alt"
                    name="nextPricing"
                    disabled={busy || saving}
                  >
                    Save and edit pricing
                  </button>
                </article>
              )}
              {phone && fieldHeading(route, k)}
              <label>
                {labels[k] || "Customer type " + (+k.at(-1) + 1)}
                {options ? (
                  <select name={k} defaultValue={r[k]}>
                    {options.map((o, i) => (
                      <option key={o} value={k === "tier" ? i + 1 : o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    name={k}
                    inputMode={
                      k === "quantity"
                        ? undefined
                        : scale > 1 || k === "amount"
                          ? "decimal"
                          : ["pin", "stateCode", "phone"].includes(k)
                            ? "numeric"
                            : undefined
                    }
                    type={
                      route === "password"
                        ? "password"
                        : scale > 1 || ["quantity", "amount"].includes(k)
                          ? "number"
                          : "text"
                    }
                    step="any"
                    required={
                      ![
                        "person",
                        "phone",
                        "email",
                        "gstin",
                        "pin",
                        "shipping",
                        "billing",
                      ].includes(k)
                    }
                    readOnly={!!r.id && k === "opening"}
                    defaultValue={
                      scale > 1 && defaults[k] != null
                        ? defaults[k] / scale
                        : defaults[k]
                    }
                  />
                )}
              </label>
            </React.Fragment>
          );
        })}
      {route === "company" && (
        <label>
          Logo (PNG or JPEG, up to 500 KB)
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              let f = e.target.files[0];
              if (!f) return;
              if (f.size > 500000) return alert("Choose a smaller logo");
              wait(true);
              let reader = new FileReader();
              reader.onload = () => {
                set(reader.result);
                wait(false);
              };
              reader.readAsDataURL(f);
            }}
          />
          {logo && <img className="w-12" src={logo} />}
        </label>
      )}
      <div className={phone ? "dock" : "col-span-full"}>
        <B disabled={busy}>
          {phone
            ? {
                products: "Save product",
                customers: "Save customer",
                pay: "Record payment",
                adjust: "Save adjustment",
              }[route] || "Save changes"
            : "Save changes"}
        </B>
      </div>
    </form>
  );
}
function Pricing({ p, save }) {
  let [rates, set] = use(p.rates.map((v) => (v == null ? "" : v / 100)));
  return [
    p.name,
    M(p.cost),
    M(p.mrp),
    ...rates.map((v, i) => (
      <input
        type="number"
        step=".01"
        value={v}
        onChange={(e) =>
          set(rates.map((a, j) => (i === j ? e.target.value : a)))
        }
      />
    )),
    p.tax / 100 + "%",
    <B
      disabled={rates.some((v) => v === "")}
      onClick={() => save("pricing", { id: p.id, rates })}
    >
      Save
    </B>,
  ].map((v, i) => <td key={i}>{v}</td>);
}
function Summary({ s }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-5">
      {Object.entries({
        Quantity: Q(s.quantity),
        Taxable: M(s.taxable),
        ...(s.customer
          ? { CGST: M(s.cgst), SGST: M(s.sgst), IGST: M(s.igst) }
          : {}),
        "Total GST": M(s.gst),
        Subtotal: M(s.subtotal),
        "Rounded off": M(s.adjustment),
        "Grand total": M(s.total),
        ...(s.customer
          ? { Received: M(s.paid), Balance: M(s.balance), Status: status(s) }
          : {}),
      }).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <div className={"font-semibold " + (k === "Balance" ? "red" : "")}>
            {v}
          </div>
        </div>
      ))}
    </div>
  );
}

const reports = [
  "Daily sales",
  "Monthly sales",
  "Purchases",
  "Product-wise sales",
  "Customer-wise sales",
  "Customer type",
  "Closing stock",
  "GST summary",
  "Outstanding payments",
];
function Reports({ d, sales, buys, stocks, query, category }) {
  let [title, set] = use(category || reports[0]),
    i = reports.indexOf(title),
    groups = new Map();
  function group(name, values) {
    let row = groups.get(name) || { Group: name };
    for (let k in values) row[k] = (row[k] || 0) + values[k];
    groups.set(name, row);
  }
  if (i === 6)
    stocks.forEach((p) =>
      group(p.code + " " + p.name, {
        Opening: p.opening,
        Purchased: p.bought,
        Sold: p.sold,
        Adjustments: p.adjust,
        Closing: p.stock,
      }),
    );
  else if (i === 8)
    d.customers.forEach((c) => {
      let a = sales.filter((s) => s.customer.id === c.id);
      if (c.outstanding + sum(a, "balance"))
        group(c.id + " " + c.name, {
          OpeningDue: c.outstanding,
          Invoices: sum(a, "total"),
          Received: sum(a, "paid"),
          Pending: c.outstanding + sum(a, "balance"),
        });
    });
  else
    for (let s of i === 2 ? buys : sales) {
      if (i === 3)
        for (let l of s.items)
          group(l.product + " " + l.name, {
            Qty: l.quantity,
            Taxable: l.taxable,
            GST: l.gst,
            Subtotal: l.total,
          });
      else
        group(
          [
            s.date,
            s.date.slice(0, 7),
            s.name,
            null,
            s.customer?.id + " " + s.name,
            s.tier,
            null,
            s.date,
          ][i],
          {
            Count: 1,
            Taxable: s.taxable,
            ...(i === 2 ? {} : { CGST: s.cgst, SGST: s.sgst, IGST: s.igst }),
            GST: s.gst,
            Round: s.adjustment,
            Total: s.total,
          },
        );
    }
  let rows = [...groups.values()].filter((r) => match(r, query)),
    keys = Object.keys(rows[0] || {});
  if (rows.length)
    rows.push(
      Object.fromEntries(
        keys.map((k) => [k, k === "Group" ? "Total" : sum(rows, k)]),
      ),
    );
  let output = rows.map((r) =>
    Object.fromEntries(
      keys.map((k) => [
        k,
        ["Group", "Count"].includes(k)
          ? r[k]
          : i === 6 || k === "Qty"
            ? Q(r[k])
            : M(r[k]),
      ]),
    ),
  );
  async function excel() {
    const XLSX = await import("xlsx");
    let w = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(w, XLSX.utils.json_to_sheet(output), "Report");
    XLSX.writeFile(w, title + ".xlsx");
  }
  return (
    <>
      <div className="row my-4">
        {!category && <Select list={reports} value={title} onChange={set} />}
        {rows.length > 0 && (
          <>
            <B onClick={excel}>Excel</B>
            <B alt onClick={() => report(title, output).save(title + ".pdf")}>
              PDF
            </B>
            <B alt onClick={() => openPDF(report(title, output), true)}>
              Print
            </B>
          </>
        )}
      </div>
      {i === 6 && <p>Current stock across all dates</p>}
      <Table
        head={keys.join("|")}
        rows={(category ? output.slice().reverse() : output).map(Object.values)}
      />
    </>
  );
}

function Detail({ d, r, open, save, phoneActions }) {
  if (!r.items) {
    let sales = d.sales.filter((s) => s.customer.id === r.id);
    return (
      <>
        <p>
          {r.person} · {r.phone} · {r.email} · {r.gstin}
        </p>
        <p>
          {r.billing} · {r.shipping} · {r.state} {r.pin}
        </p>
        <h2>
          Outstanding{" "}
          {M(
            r.outstanding +
              sum(
                sales.filter((s) => !s.cancelled),
                "balance",
              ),
          )}
        </h2>
        <Table
          kind="sales"
          records={sales}
          head="Invoice|Date|Status|Total|Received"
          rows={sales.map((s) => [
            s.number,
            s.date,
            status(s),
            M(s.total),
            M(s.paid),
          ])}
        />
        <Table
          kind="payments"
          records={sales.flatMap((s) => s.payments)}
          head="Payment date (UTC)|Invoice|Mode|Amount"
          rows={sales.flatMap((s) =>
            s.payments.map((a) => [a.date, s.number, a.mode, M(a.amount)]),
          )}
        />
      </>
    );
  }
  return (
    <>
      <p>
        {r.name} · {r.date} · {r.reference} {r.contact}
      </p>
      <Table
        head="Item|Qty|Rate|Taxable|GST|Amount"
        rows={r.items.map((l) => [
          l.name,
          Q(l.quantity) + " " + l.unit,
          M(l.rate),
          M(l.taxable),
          M(l.gst),
          M(l.total),
        ])}
      />
      <Summary s={r} />
      {r.customer && (
        <>
          <Table
            kind="payments"
            records={r.payments}
            head="Payment date (UTC)|Mode|Amount"
            rows={r.payments.map((a) => [a.date, a.mode, M(a.amount)])}
          />
          <div className="row mt-5">
            {phoneActions || (
              <>
                <B onClick={() => openPDF(invoice(r))}>Preview</B>
                <B alt onClick={() => invoice(r).save(r.number + ".pdf")}>
                  Download PDF
                </B>
                <B alt onClick={() => openPDF(invoice(r), true)}>
                  Print
                </B>
              </>
            )}
            {!r.cancelled && (
              <>
                {r.balance > 0 && (
                  <B
                    onClick={() =>
                      open({ route: "pay", title: "Receive payment", r })
                    }
                  >
                    Add payment
                  </B>
                )}
                <button
                  className="red"
                  onClick={() =>
                    confirm(
                      "Cancel invoice and return stock? Payments stay on record. Handle refunds separately.",
                    ) && save("cancel", { id: r.id })
                  }
                >
                  Cancel invoice
                </button>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

export { Saving, api, Login, token, sum, Pricing, Select };
