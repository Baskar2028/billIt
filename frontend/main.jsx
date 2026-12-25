import { Admin, Manage, AppInfo } from "./manage";
import { Device, notifyDevice } from "./device";
import React, { useState as use, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Layers,
  Package,
  Users,
  ShoppingCart,
  Receipt,
  ChartColumn,
  LogOut,
  PanelLeft,
  Plus,
  X,
  Trash2,
  Wallet,
  CalendarDays,
} from "lucide-react";
import {
  createBrowserRouter,
  RouterProvider,
  useBlocker,
  ScrollRestoration,
} from "react-router-dom";
import { Phone, MobileBilling } from "./mobile";
import { Loading, usePhone, useViewport } from "./responsive";
import "./mobile.css";
import {
  Saving,
  api,
  Login,
  token,
  sum,
  Pricing,
  Select,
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
  B,
  Table,
  Detail,
  Chart,
} from "./shared";
import { money as M, invoice, openPDF } from "./pdf";
import "./style.css";
function Billing({ d, buy, save, back, phone, dirty, due }) {
  const initial = d.customers.find(
    (c) => c.id == new URLSearchParams(location.search).get("customer"),
  );
  let [x, set] = use(() => ({
      token: token(),
      date: today(),
      customer: initial?.id || "",
      place: initial?.stateCode,
      items: [],
      received: 0,
      mode: "Credit",
      name: "",
      number: "",
      reference: "",
      contact: "",
    })),
    [query, search] = use(""),
    [result, show] = use({});
  let c = d.customers.find((a) => a.id == x.customer),
    patch = (o) => {
      dirty.current = true;
      set({ ...x, ...o });
    };
  function choose(a) {
    patch({
      customer: a.id,
      place: a.stateCode,
      items: x.items.map((i) => ({
        ...i,
        rate:
          d.products.find((p) => p.id === i.product).rates[a.tier - 1] / 100,
      })),
    });
  }
  let list = d.products.filter(
    (p) =>
      p.status === "Active" &&
      (buy || p.rates.every((v) => v != null)) &&
      match(p, query) &&
      !x.items.some((i) => i.product === p.id),
  );
  function add(p) {
    patch({
      items: [
        ...x.items,
        {
          product: p.id,
          quantity: 1,
          rate: (buy ? p.cost : p.rates[c.tier - 1]) / 100,
          tax: p.tax / 100,
        },
      ],
    });
    if (!phone) search("");
  }
  useEffect(() => {
    let live = true;
    let t = setTimeout(() => {
      if (x.items.length)
        api(buy ? "estimate" : "quote", x)
          .then((s) => live && show({ x, s }))
          .catch((e) => live && show({ x, error: e.message }));
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [x]);
  let s = result.x === x ? result.s : undefined;
  if (phone)
    return (
      <MobileBilling
        {...{
          d,
          buy,
          save,
          back,
          x,
          c,
          patch,
          choose,
          query,
          search,
          list,
          add,
          s,
          due,
        }}
        error={result.x === x && result.error}
      />
    );
  const input = (k, label, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        step="any"
        value={x[k] ?? ""}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </label>
  );
  return (
    <article>
      <div className="row mb-5">
        <h2 className="!mb-0">
          {buy
            ? "New purchase"
            : "New invoice " +
              (s?.number ||
                d.company.prefix +
                  String(d.nextSaleId).padStart(5, "0"))}
        </h2>
        <button className="ml-auto" onClick={back}>
          Close <X />
        </button>
      </div>
      <div className="row">
        {input("date", "Date", "date")}
        {buy ? (
          <>
            {input("number", "Purchase number")}
            {input("name", "Supplier")}
            {input("contact", "Contact")}
            {input("reference", "Supplier invoice")}
          </>
        ) : (
          <>
            <label>
              Customer
              <select
                value={x.customer}
                onChange={(e) => {
                  let a = d.customers.find((b) => b.id == e.target.value);
                  choose(a);
                }}
              >
                <option disabled value="">
                  Select customer
                </option>
                {d.customers.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            {input("place", "Place of supply code")}
          </>
        )}
      </div>
      {c && (
        <div className="bg-slate-50 p-4 mt-4">
          {d.tiers[c.tier - 1]} · GSTIN {c.gstin || "Unregistered"} · {c.state}{" "}
          · <b>{x.place === d.company.stateCode ? "CGST + SGST" : "IGST"}</b>
          <br />
          Bill to {c.billing} · Ship to {c.shipping || c.billing}
        </div>
      )}
      {(buy || c) && (
        <div className="my-5">
          <input
            placeholder="Find product by name or code"
            className="w-full"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && list.length) add(list[0]);
            }}
          />
          <div className="max-h-32 overflow-auto">
            {list.map((p) => (
              <button
                className="w-full py-2 text-xs border-b border-slate-100"
                key={p.id}
                onClick={() => add(p)}
              >
                <Plus />
                {p.name}
                <span className="ml-auto">
                  {Q(p.stock)} {p.unit} available
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <Table
        head="#|Product|HSN|Qty|UOM|Rate|GST %|Taxable|GST|Amount|Remove"
        rows={x.items.map((i, j) => {
          let p = d.products.find((a) => a.id === i.product),
            a = s?.items[j],
            edit = (k) => (
              <input
                type="number"
                step="any"
                value={i[k]}
                onChange={(e) =>
                  patch({
                    items: x.items.map((l) =>
                      l === i ? { ...l, [k]: e.target.value } : l,
                    ),
                  })
                }
              />
            );
          return [
            j + 1,
            p.name,
            p.hsn,
            edit("quantity"),
            p.unit,
            edit("rate"),
            buy ? edit("tax") : i.tax,
            ...["taxable", "gst", "total"].map((k) => (a ? M(a[k]) : "—")),
            <button
              onClick={() => patch({ items: x.items.filter((l) => l !== i) })}
            >
              <Trash2 />
            </button>,
          ];
        })}
      />
      {!buy && (
        <div className="row mt-5">
          {input("received", "Received amount", "number")}
          <label>
            Payment mode
            <Select
              list={["Credit", ...modes]}
              value={x.mode}
              onChange={(mode) => patch({ mode })}
            />
          </label>
        </div>
      )}
      {result.x === x && <p className="red my-3">{result.error}</p>}
      {s && <Summary s={s} />}
      <div className="row mt-5">
        {!buy && (
          <B alt disabled={!s} onClick={() => openPDF(invoice(s))}>
            Preview invoice
          </B>
        )}
        <B
          disabled={!s}
          onClick={() => {
            if (confirm("Finalize and update stock?"))
              save(buy ? "purchases" : "sales", { ...x, number: s.number });
          }}
        >
          Save {buy ? "purchase" : "invoice"}
        </B>
      </div>
    </article>
  );
}
function App() {
  const saving = React.useRef(false),
    dirty = React.useRef(false);
  const [pending, busy] = use(false),
    [offline, fail] = use(""),
    mobile = usePhone();
  useViewport();
  const blocker = useBlocker(() => dirty.current);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (!saving.current && confirm("Discard unsaved changes?")) {
        dirty.current = false;
        blocker.proceed();
      } else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const warn = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  let [d, data] = use(),
    [collapsed, collapse] = use(innerWidth < 1024),
    [modal, open] = use(null),
    [msg, notify] = use(""),
    [err, error] = use("");
  useEffect(() => {
    const compact = matchMedia("(max-width: 1023.98px)");
    const update = () => collapse(compact.matches);
    compact.addEventListener("change", update);
    return () => compact.removeEventListener("change", update);
  }, []);
  let location = useLocation(),
    go = useNavigate(),
    page = location.pathname.split("/")[1],
    idx = paths.indexOf(page);
  const phone =
    mobile ||
    page === "more" ||
    (location.pathname.split("/")[2] && !location.pathname.endsWith("/new")) ||
    (["products", "customers"].includes(page) &&
      location.pathname.endsWith("/new"));
  async function logout() {
    try {
      await api("logout", {});
      data(null);
      go("/", { replace: true });
    } catch (e) {
      notify(e.message);
    }
  }
  const reload = () => {
    fail("");
    return api("session")
      .then(({ authenticated }) => (authenticated ? api("state") : null))
      .then(data)
      .catch((e) => (e.status === 401 ? data(null) : fail(e.message)));
  };
  useEffect(() => {
    reload();
  }, []);
  useEffect(() => {
    if (modal) document.querySelector("dialog")?.showModal();
    error("");
  }, [modal]);
  useEffect(() => {
    let t = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  if (offline)
    return (
      <div className="login">
        <article>
          <h2>{offline}</h2>
          <B onClick={reload}>Retry</B>
        </article>
      </div>
    );
  if (d === undefined) return <Loading />;
  if (!d) return <Login reload={reload} />;
  async function save(route, x) {
    if (saving.current) return;
    saving.current = true;
    if (route === "sales" && Number(x.received) > 0 && x.mode === "Credit") {
      saving.current = false;
      notify("Select a payment mode for the received amount");
      return;
    }
    busy(true);
    let saved = false;
    try {
      let a = await api(route, { token: token(), ...x });
      saved = true;
      notifyDevice(route);
      dirty.current = false;
      let fresh = await api("state");
      data(fresh);
      open(null);
      if (route === "delete") {
        notify("Deleted successfully");
        return true;
      }
      notify("Saved successfully");
      if (phone) {
        const dest =
          route === "products" && x.nextPricing
            ? "/pricing/" +
              fresh.products.find((p) => p.code === x.code.trim()).id
            : route === "sales"
              ? "/sales/" + a.id + "/success"
              : route === "purchases"
                ? "/purchases/" + a.id
                : route === "pay" || route === "cancel"
                  ? "/sales/" + x.id
                  : route === "adjust"
                    ? "/stock/" + x.id
                    : ["company", "password"].includes(route)
                      ? "/settings"
                      : "/" + route;
        go(dest, { replace: true });
      } else if (["sales", "purchases"].includes(route)) {
        go("/" + route);
        open({ route: "detail", r: fresh[route].find((s) => s.id === a.id) });
      }
    } catch (e) {
      if (saved) fail("Saved. Reconnect to refresh your records.");
      else modal ? error(e.message) : notify(e.message);
    } finally {
      busy(false);
      saving.current = false;
    }
  }
  return (
    <Saving.Provider value={pending}>
      <Admin.Provider value={d.user === "admin" ? save : null}>
        <ScrollRestoration />
        <div className={mobile ? "phone" : collapsed ? "small" : ""}>
          {!mobile && (
            <aside>
              <div className="brand">
                <Layers />
                <span>ATEXRA</span>
              </div>
              {menus.map((m, i) => {
                let Icon = icons[i];
                return (
                  <NavLink title={m} key={m} to={"/" + paths[i]}>
                    <Icon />
                    <span>{m}</span>
                  </NavLink>
                );
              })}
              <button
                title="Logout"
                onClick={async () => {
                  await api("logout", {});
                  data(null);
                  go("/");
                }}
              >
                <LogOut />
                <span>Logout</span>
              </button>
            </aside>
          )}
          <main>
            {!mobile && (
              <header>
                <button
                  aria-label="Toggle sidebar"
                  onClick={() => collapse(!collapsed)}
                >
                  <PanelLeft />
                </button>
                <b>{d.company.name}</b>
                <div className="ml-auto row muted">
                  <CalendarDays />
                  {today()}
                </div>
                <b className="capitalize">{d.user}</b>
              </header>
            )}
            <section
              className={!mobile && phone ? "phone wide-detail" : undefined}
            >
              <Workspace
                key={location.pathname}
                {...{
                  page,
                  idx,
                  d,
                  go,
                  save,
                  open,
                  phone,
                  dirty,
                  logout,
                  notify,
                  pending,
                }}
                newDoc={location.pathname.endsWith("/new")}
              />
            </section>
          </main>
          {modal && (
            <dialog onCancel={() => open(null)}>
              <div className="row mb-5">
                <h1>
                  {modal.title ||
                    modal.r?.number ||
                    modal.r?.name ||
                    modal.route}
                </h1>
                <button className="ml-auto" onClick={() => open(null)}>
                  <X />
                </button>
              </div>
              {modal.route === "detail" ? (
                <Detail {...{ d, open, save }} r={modal.r} />
              ) : (
                <Editor {...modal} d={d} save={save} />
              )}
              <p className="red">{err}</p>
            </dialog>
          )}
          {msg && (
            <div role="status" className="toast">
              {msg}
            </div>
          )}
        </div>
      </Admin.Provider>
    </Saving.Provider>
  );
}
function Workspace({
  page,
  idx,
  d,
  go,
  save,
  open,
  newDoc,
  phone,
  dirty,
  logout,
  notify,
  pending,
}) {
  let [q, search] = use(""),
    [f, filter] = use("All"),
    [start, from] = use(""),
    [end, to] = use("");
  let active = d.sales.filter((s) => !s.cancelled),
    balances = React.useMemo(() => {
      const sums = new Map();
      for (const s of active)
        sums.set(s.customer.id, (sums.get(s.customer.id) || 0) + s.balance);
      return sums;
    }, [d.sales]),
    due = (c) => c.outstanding + (balances.get(c.id) || 0);
  let dated = (s) => (!start || s.date >= start) && (!end || s.date <= end);
  const byProduct = React.useMemo(() => {
    const map = new Map();
    for (const m of d.moves) {
      if (!map.has(m.product)) map.set(m.product, []);
      map.get(m.product).push(m);
    }
    return map;
  }, [d.moves]);
  let stocks = React.useMemo(
    () =>
      d.products.map((p) => {
        let moves = byProduct.get(p.id) || [],
          total = (k) =>
            sum(
              moves.filter((m) => m.kind === k),
              "quantity",
            );
        return {
          ...p,
          bought: total("Purchase"),
          sold: -total("Sale") - total("Cancellation"),
          adjust: total("Adjustment"),
          adjustmentIds: moves
            .filter((m) => m.kind === "Adjustment")
            .map((m) => m.id),
        };
      }),
    [byProduct, d.products],
  );
  const names = new Map(stocks.map((p) => [p.id, p.name]));
  const movementRows =
    idx === 6
      ? d.moves
          .map((m) => [
            m,
            [m.date, names.get(m.product), m.kind, Q(m.quantity), m.reason],
          ])
          .filter(([, row]) => match(row, q))
      : [];
  let low = stocks.filter((p) => p.stock <= p.minimum);
  let options =
    [
      [],
      ["Active", "Inactive"],
      d.tiers,
      [],
      [],
      ["Paid", "Partially Paid", "Unpaid", "Cancelled"],
      ["In Stock", "Low Stock", "Out of Stock"],
      [],
      [],
    ][idx] || [];
  let filtered = (rows, get) =>
    rows.filter((r) => match(r, q) && (f === "All" || get(r) === f));
  const metrics =
    idx === 0
      ? [
          M(
            sum(
              active.filter((s) => s.date === today()),
              "total",
            ),
          ),
          M(
            sum(
              active.filter((s) => s.date.startsWith(today().slice(0, 7))),
              "total",
            ),
          ),
          M(sum(d.purchases, "total")),
          stocks.length,
          d.customers.length,
          M(d.customers.reduce((a, c) => a + due(c), 0)),
        ]
      : [];
  let action = (i) =>
    [1, 2, 4, 5].includes(i) && (
      <B
        key={i}
        alt={i !== 5}
        onClick={() =>
          i < 3
            ? open({ route: paths[i], title: "Add " + menus[i].slice(0, -1) })
            : go("/" + paths[i] + "/new")
        }
      >
        <Plus />
        {
          [
            "",
            "Add product",
            "Add customer",
            "",
            "Record purchase",
            "Create invoice",
          ][i]
        }
      </B>
    );
  let view = (r, text) => (
    <button
      className="text-cyan-800"
      onClick={() => open({ route: "detail", r })}
    >
      {text}
    </button>
  );
  let docs = (rows, sale) => (
    <Table
      kind={sale ? "sales" : "purchases"}
      records={rows}
      head={
        "Number|Date|" +
        (sale ? "Customer|Status|Balance" : "Supplier|Reference") +
        "|Total"
      }
      rows={rows.map((s) => [
        view(s, s.number),
        s.date,
        s.name,
        ...(sale
          ? [
              <span className={s.balance ? "red" : "green"}>{status(s)}</span>,
              s.cancelled ? "—" : M(s.balance),
            ]
          : [s.reference]),
        M(s.total),
      ])}
    />
  );
  let chart = Array.from({ length: 7 }, (_, i) => ({
    day: today(i - 6).slice(5),
    Sales:
      sum(
        active.filter((s) => s.date === today(i - 6)),
        "total",
      ) / 100,
  }));
  if (newDoc && [4, 5].includes(idx))
    return (
      <Billing
        {...{ d, save, phone, dirty, due }}
        buy={idx === 4}
        back={() => go("/" + page, { replace: true })}
      />
    );
  if (phone)
    return (
      <Phone
        {...{
          page,
          idx,
          d,
          go,
          save,
          dirty,
          logout,
          notify,
          pending,
          active,
          due,
          stocks,
          low,
          options,
          filtered,
          chart,
          metrics,
          dated,
          q,
          search,
          f,
          filter,
          start,
          from,
          end,
          to,
        }}
      />
    );
  return (
    <>
      <div className="row mb-6">
        <h1 className="mr-auto">{menus[idx]}</h1>
        {!newDoc && (idx === 0 ? [5, 1, 2, 4].map(action) : action(idx))}
      </div>
      {idx === 0 ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {[
            "Today's sales",
            "Monthly sales",
            "Total purchases",
            "Total products",
            "Total customers",
            "Pending payments",
          ].map((title, i) => {
            let Icon = [
              Receipt,
              ChartColumn,
              ShoppingCart,
              Package,
              Users,
              Wallet,
            ][i];
            return (
              <article key={title}>
                <div className="row muted">
                  <Icon />
                  {title}
                </div>
                <div
                  className={
                    "mt-2 text-2xl font-bold " +
                    (i === 5 ? "red" : i < 2 ? "green" : "")
                  }
                >
                  {metrics[i]}
                </div>
              </article>
            );
          })}
          <article className="lg:col-span-2">
            <h2>Sales · Last seven days</h2>
            <Chart chart={chart} />
          </article>
          <article>
            <h2>Low stock</h2>
            <Table
              head="Product|Available"
              rows={low.map((p) => [p.name, Q(p.stock)])}
            />
          </article>
          <article className="lg:col-span-3">
            <h2>Recent invoices</h2>
            {docs(d.sales.slice(0, 5), true)}
          </article>
          <article className="lg:col-span-3">
            <h2>Recent purchases</h2>
            {docs(d.purchases.slice(0, 5))}
          </article>
        </div>
      ) : idx === 8 ? (
        <article>
          <Device />
          <h2>Company & billing preferences</h2>
          <Editor route="company" d={d} save={save} />
          <div className="row mt-6">
            <B
              alt
              onClick={() =>
                open({ route: "password", title: "Change password" })
              }
            >
              Change password
            </B>
            <a className="btn" href="/api/backup">
              Download database backup
            </a>
          </div>
          <AppInfo />
        </article>
      ) : (
        <article>
          <div className="row mb-4">
            <input
              placeholder="Search records"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {options.length > 0 && (
              <Select value={f} list={["All", ...options]} onChange={filter} />
            )}
            {[4, 5, 7].includes(idx) && (
              <>
                From
                <input type="date" onChange={(e) => from(e.target.value)} />
                To
                <input type="date" onChange={(e) => to(e.target.value)} />
              </>
            )}
          </div>
          {idx === 1 && (
            <Table
              kind="products"
              records={filtered(stocks, (p) => p.status)}
              head="ID|Product|Code|Status|Stock|Unit|HSN|GST|MRP|Cost|Edit"
              rows={filtered(stocks, (p) => p.status).map((p) => [
                p.id,
                p.name,
                p.code,
                p.status,
                Q(p.stock),
                p.unit,
                p.hsn,
                p.tax / 100 + "%",
                M(p.mrp),
                M(p.cost),
                <B alt onClick={() => open({ route: page, r: p })}>
                  Edit
                </B>,
              ])}
            />
          )}
          {idx === 2 && (
            <Table
              kind="customers"
              records={filtered(d.customers, (c) => d.tiers[c.tier - 1])}
              head="ID|Business|Type|Contact|Phone|State|Outstanding|Edit"
              rows={filtered(d.customers, (c) => d.tiers[c.tier - 1]).map(
                (c) => [
                  c.id,
                  view(c, c.name),
                  d.tiers[c.tier - 1],
                  c.person,
                  c.phone,
                  c.state,
                  M(due(c)),
                  <B alt onClick={() => open({ route: page, r: c })}>
                    Edit
                  </B>,
                ],
              )}
            />
          )}
          {idx === 3 && (
            <Manage kind="pricing" records={filtered(stocks)}>
              {(actions) => (
                <div className="overflow-auto">
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Product",
                          "Purchase",
                          "MRP",
                          ...d.tiers,
                          "GST",
                          "Update",
                          ...(actions ? ["Delete"] : []),
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered(stocks).map((p) => (
                        <tr key={p.id}>
                          <Pricing
                            key={JSON.stringify(p.rates)}
                            p={p}
                            save={save}
                          />
                          {actions && <td>{actions(p)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Manage>
          )}
          {[4, 5].includes(idx) &&
            docs(filtered(d[page].filter(dated), status), idx === 5)}
          {idx === 6 && (
            <>
              <Table
                kind="stock"
                records={filtered(stocks, stock)}
                head="Product|Code|Unit|Opening|Purchased|Sold|Adjusted|Closing|Status|Action"
                rows={filtered(stocks, stock).map((p) => [
                  p.name,
                  p.code,
                  p.unit,
                  ...[p.opening, p.bought, p.sold, p.adjust, p.stock].map(Q),
                  stock(p),
                  <B alt onClick={() => open({ route: "adjust", r: p })}>
                    Adjust
                  </B>,
                ])}
              />
              <h2 className="mt-6">Stock movements</h2>
              <Table
                kind="adjustments"
                records={movementRows.map(([m]) =>
                  m.kind === "Adjustment" ? m : null,
                )}
                head="Date (UTC)|Product|Type|Change|Reason"
                rows={movementRows.map(([, row]) => row)}
              />
            </>
          )}
          {idx === 7 && (
            <Reports
              d={d}
              stocks={stocks}
              sales={active.filter(dated)}
              buys={d.purchases.filter(dated)}
              query={q}
            />
          )}
        </article>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <RouterProvider
    router={createBrowserRouter([{ path: "*", element: <App /> }])}
  />,
);
