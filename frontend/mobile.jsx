import { Manage, AppInfo } from "./manage";
import { Device } from "./device";
import React, { useState as state, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  ReceiptText,
  Menu,
  ChevronRight,
  ArrowLeft,
  Plus,
  Minus,
  Trash2,
  Search,
  SlidersHorizontal,
  LogOut,
  UserRound,
  Download,
  Share2,
  Printer,
  CheckCircle2,
  X,
  ChartColumn,
  ShoppingCart,
  Users,
  Wallet,
  Warehouse,
  UserPlus,
  PackagePlus,
  Truck,
  FileText,
  KeyRound,
  Building2,
  Database,
  ChevronDown,
  Pencil,
} from "lucide-react";
import { List, Facts } from "./responsive";
import {
  menus,
  paths,
  icons,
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
  Detail,
  TableWithActions,
  Chart,
} from "./shared";
import { money as M, invoice, openPDF } from "./pdf";

function MobileHeader({ title, back, action, sub }) {
  let go = useNavigate();
  return (
    <header className="top">
      {back && (
        <button
          aria-label="Back"
          onClick={() =>
            typeof back === "function" ? back() : go(back, { replace: true })
          }
        >
          <ArrowLeft />
        </button>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <small>{sub}</small>}
      </div>
      {action}
    </header>
  );
}
function Navigation({ page }) {
  return (
    <nav>
      {[
        ["", "Home", LayoutDashboard],
        ["products", "Products", Package],
        ["sales", "Billing", ReceiptText],
        ["more", "More", Menu],
      ].map(([path, title, Icon]) => (
        <Link
          key={title}
          to={"/" + path}
          aria-current={
            (
              path === "more"
                ? !["", "products", "sales"].includes(page)
                : page === path
            )
              ? "page"
              : undefined
          }
        >
          <Icon />
          {title}
        </Link>
      ))}
    </nav>
  );
}
function Row({ icon: Icon = FileText, children, to, onClick }) {
  const body = (
    <>
      <Icon />
      <span>{children}</span>
      <ChevronRight />
    </>
  );
  return to ? (
    <Link className="menuitem" to={to}>
      {body}
    </Link>
  ) : (
    <button className="menuitem" onClick={onClick}>
      {body}
    </button>
  );
}
function Sheet({ title, close, children }) {
  let ref = useRef();
  useEffect(() => {
    let el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="sheet"
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (
          e.target === ref.current &&
          e.clientY < ref.current.getBoundingClientRect().top
        )
          close();
      }}
    >
      <div className="between">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function SearchBox({ placeholder = "Search", search, value }) {
  const [text, set] = state(value);
  useEffect(() => {
    let t = setTimeout(() => search(text), 160);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div className="find">
      <Search />
      <input
        aria-label={placeholder}
        type="search"
        placeholder={placeholder}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
function Badge({ text }) {
  return (
    <span
      className={
        "badge " +
        (["In Stock", "Paid", "Active"].includes(text)
          ? "good"
          : ["Low Stock", "Partially Paid"].includes(text)
            ? "warn"
            : "bad")
      }
    >
      {text}
    </span>
  );
}
function DocumentCard({ r }) {
  return (
    <Link
      className="record"
      to={"/" + (r.customer ? "sales" : "purchases") + "/" + r.id}
    >
      <div className="between">
        <b>{r.number}</b>
        <strong>{M(r.total)}</strong>
      </div>
      <div className="between">
        <span>{r.name}</span>
        <ChevronRight />
      </div>
      <div className="between">
        <small>
          {r.date} · {r.items.length} items
        </small>
        {r.customer && <Badge text={status(r)} />}
      </div>
      {r.customer && !r.cancelled && (
        <Facts data={{ Received: M(r.paid), Pending: M(r.balance) }} />
      )}
    </Link>
  );
}
function Home({ d, metrics, chart, low }) {
  return (
    <>
      <div className="greet">
        <small>
          {new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "short",
          })}
        </small>
        <h1>
          Welcome, <span className="capitalize">{d.user}</span>
        </h1>
      </div>
      <div className="metrics">
        {[
          "Today's sales",
          "Monthly sales",
          "Total purchases",
          "Products",
          "Customers",
          "Pending payments",
        ].map((t, i) => {
          let Icon = [
            ReceiptText,
            ChartColumn,
            ShoppingCart,
            Package,
            Users,
            Wallet,
          ][i];
          return (
            <Link
              key={t}
              to={"/" + paths[[5, 5, 4, 1, 2, 7][i]] + (i === 5 ? "/8" : "")}
            >
              <div>
                <Icon />
                {t}
              </div>
              <strong>{metrics[i]}</strong>
            </Link>
          );
        })}
      </div>
      <Link className="btn primary" to="/sales/new">
        <Plus />
        Create invoice
      </Link>
      <div className="quick">
        {[
          [PackagePlus, "Add product", "products/new"],
          [UserPlus, "Add customer", "customers/new"],
          [Truck, "Record purchase", "purchases/new"],
          [Warehouse, "View stock", "stock"],
        ].map(([Icon, t, p]) => (
          <Link key={t} to={"/" + p}>
            <Icon />
            {t}
          </Link>
        ))}
      </div>
      <article>
        <h2>Sales · Last seven days</h2>
        <Chart compact chart={chart} />
      </article>
      {["Recent invoices", "Low stock", "Recent purchases"].map((t, i) => (
        <div key={t}>
          <div className="between">
            <h2>{t}</h2>
            <Link className="all" to={["/sales", "/stock", "/purchases"][i]}>
              View all <ChevronRight />
            </Link>
          </div>
          <List
            rows={[d.sales, low, d.purchases][i].slice(0, 4)}
            empty={
              [
                "No invoices yet",
                "All products above minimum stock",
                "No purchases yet",
              ][i]
            }
            render={(r) =>
              i === 1 ? (
                <Link
                  key={r.id}
                  className="record between"
                  to={"/stock/" + r.id}
                >
                  {r.name}
                  <Badge text={stock(r)} />
                </Link>
              ) : (
                <DocumentCard key={r.id} r={r} />
              )
            }
          />
        </div>
      ))}
    </>
  );
}
function PriceFields({ p, d, save }) {
  return (
    <form
      className="editform"
      onSubmit={(e) => {
        e.preventDefault();
        save("pricing", {
          id: p.id,
          rates: new FormData(e.target).getAll("rates"),
        });
      }}
    >
      <h2>{p.name}</h2>
      {d.tiers.map((t, i) => (
        <label key={t}>
          {t} rate (₹)
          <input
            required
            type="number"
            inputMode="decimal"
            min="0"
            step=".01"
            name="rates"
            defaultValue={p.rates[i] == null ? "" : p.rates[i] / 100}
          />
        </label>
      ))}
      <div className="dock">
        <B>Save pricing</B>
      </div>
    </form>
  );
}
function rates(p, d) {
  return Object.fromEntries(
    d.tiers.map((t, i) => [
      t + " rate",
      p.rates[i] == null ? "Unset" : M(p.rates[i]),
    ]),
  );
}
function ProductCard({ p, page, d }) {
  let inventory = page === "stock",
    pricing = page === "pricing";
  return (
    <Link className="record" to={"/" + page + "/" + p.id}>
      <div className="between">
        <b>{p.name}</b>
        {pricing ? <Pencil /> : <ChevronRight />}
      </div>
      <small>
        {p.code} · HSN {p.hsn} · GST {p.tax / 100}% · {p.unit}
      </small>
      {pricing ? (
        <Facts data={{ Cost: M(p.cost), MRP: M(p.mrp), ...rates(p, d) }} />
      ) : (
        <>
          <div className="between">
            <strong>
              {inventory ? "Closing" : "Available"} · {Q(p.stock)} {p.unit}
            </strong>
            <Badge text={stock(p)} />
          </div>
          {inventory ? (
            <Facts
              data={{
                Opening: Q(p.opening),
                Purchased: Q(p.bought),
                Sold: Q(p.sold),
                Adjusted: Q(p.adjust),
              }}
            />
          ) : (
            <div className="between">
              <span>
                {d.tiers[1]} · {p.rates[1] == null ? "Unset" : M(p.rates[1])}
              </span>
              <small>{p.status}</small>
            </div>
          )}
        </>
      )}
    </Link>
  );
}
function InvoiceActions({ r, notify }) {
  async function share() {
    let pdf = invoice(r);
    try {
      let file = new File([pdf.output("blob")], r.number + ".pdf", {
        type: "application/pdf",
      });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: r.number, files: [file] });
        return;
      }
    } catch (e) {
      if (e.name === "AbortError") return;
    }
    pdf.save(r.number + ".pdf");
    notify("File sharing unavailable. PDF download started.");
  }
  return (
    <div className="actions">
      <B onClick={() => openPDF(invoice(r))}>
        <FileText />
        View invoice
      </B>
      <B alt onClick={() => invoice(r).save(r.number + ".pdf")}>
        <Download />
        Download PDF
      </B>
      <B alt onClick={share}>
        <Share2 />
        Share invoice
      </B>
      <B alt onClick={() => openPDF(invoice(r), true)}>
        <Printer />
        Print
      </B>
    </div>
  );
}
function RecordPage({ page, d, r, id, op, save, go, due, notify }) {
  const base = "/" + page + "/" + id;
  if (!r) return <article>Record unavailable</article>;
  if (op === "edit")
    return <Editor phone d={d} save={save} r={r} route={page} />;
  if (op === "pay" || op === "adjust")
    return (
      <>
        <article>
          {r.name}
          <br />
          {op === "pay"
            ? "Pending " + M(r.balance)
            : "Available " + Q(r.stock) + " " + r.unit}
        </article>
        <Editor phone d={d} save={save} r={r} route={op} />
      </>
    );
  if (page === "pricing") return <PriceFields p={r} d={d} save={save} />;
  if (page === "products")
    return (
      <>
        <ProductCard p={r} page={page} d={d} />
        <article>
          <Facts
            data={{
              ID: r.id,
              Cost: M(r.cost),
              MRP: M(r.mrp),
              ...rates(r, d),
              Opening: Q(r.opening),
              Minimum: Q(r.minimum),
            }}
          />
        </article>
        <Link className="btn primary" to={base + "/edit"}>
          Edit product
        </Link>
        <Link className="btn alt" to={"/pricing/" + id}>
          Edit pricing
        </Link>
      </>
    );
  const movements = d.moves.filter((m) => m.product === r.id);
  if (page === "stock")
    return (
      <>
        <ProductCard p={r} page={page} d={d} />
        <Link className="btn primary" to={base + "/adjust"}>
          Adjust stock
        </Link>
        <h2>Stock movements</h2>
        <Manage
          kind="adjustments"
          records={movements.filter((m) => m.kind === "Adjustment")}
        >
          {(actions) => (
            <List
              rows={movements}
              render={(m, i) => (
                <article key={i}>
                  <div className="between">
                    <b>{m.kind}</b>
                    {Q(m.quantity)} {r.unit}
                  </div>
                  {m.reason}
                  <br />
                  <small>{m.date} UTC</small>
                  {m.kind === "Adjustment" && actions?.(m)}
                </article>
              )}
            />
          )}
        </Manage>
      </>
    );
  if (page === "customers") {
    let sales = d.sales.filter((s) => s.customer.id === r.id),
      pending = sales.filter((s) => !s.cancelled && s.balance);
    return (
      <>
        <article>
          <h2>{r.name}</h2>
          <p>
            {r.person} · {d.tiers[r.tier - 1]}
          </p>
          <p>
            {r.phone} {r.email}
          </p>
          <Facts
            data={{
              GSTIN: r.gstin || "Unregistered",
              State: r.state + " " + r.stateCode,
              PIN: r.pin,
              Opening: M(r.outstanding),
              Outstanding: M(due(r)),
            }}
          />
          <p>Bill to {r.billing}</p>
          <p>Ship to {r.shipping || r.billing}</p>
        </article>
        <Link className="btn primary" to={"/sales/new?customer=" + r.id}>
          Create invoice
        </Link>
        <Link className="btn alt" to={base + "/edit"}>
          Edit customer
        </Link>
        {pending.length > 0 && (
          <details>
            <summary>Record payment</summary>
            {pending.map((s) => (
              <Row key={s.id} to={"/sales/" + s.id + "/pay"}>
                {s.number} · {M(s.balance)}
              </Row>
            ))}
          </details>
        )}
        <h2>Purchase history</h2>
        <Manage kind="sales" records={sales}>
          {(actions) => (
            <List
              rows={sales}
              render={(s) => (
                <React.Fragment key={s.id}>
                  <DocumentCard r={s} />
                  {actions?.(s)}
                </React.Fragment>
              )}
            />
          )}
        </Manage>
        <h2>Payment history</h2>
        <TableWithActions
          cards
          kind="payments"
          records={sales.flatMap((s) => s.payments)}
          head="Invoice|Date (UTC)|Mode|Amount"
          rows={sales.flatMap((s) =>
            s.payments.map((p) => [
              s.number + (s.cancelled ? " · Cancelled" : ""),
              p.date,
              p.mode,
              M(p.amount),
            ]),
          )}
        />
      </>
    );
  }
  if (op === "success")
    return (
      <>
        <article className="success">
          <CheckCircle2 />
          <h2>Invoice saved</h2>
          <p>
            {r.number} · {r.name}
          </p>
          <strong>{M(r.total)}</strong>
          <div>
            <Badge text={status(r)} />
          </div>
          Pending {M(r.balance)}
        </article>
        <InvoiceActions {...{ r, notify }} />
        <Link className="btn primary" to="/sales/new" replace>
          Create another invoice
        </Link>
        <Link className="btn alt" to="/" replace>
          Return to dashboard
        </Link>
      </>
    );
  return (
    <>
      <Detail
        d={d}
        r={r}
        save={save}
        open={() => go(base + "/pay")}
        phoneActions={<InvoiceActions {...{ r, notify }} />}
      />
    </>
  );
}
export function Phone(props) {
  const {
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
    options,
    filtered,
    dated,
    q,
    search,
    f,
    filter,
    start,
    from,
    end,
    to,
  } = props;
  const [, , id, op] = useLocation().pathname.split("/");
  const [filters, toggle] = state(false);
  const record = {
    products: stocks,
    pricing: stocks,
    stock: stocks,
    customers: d.customers,
    purchases: d.purchases,
    sales: d.sales,
  }[page]?.find((r) => r.id == id);
  const isNew = id === "new",
    editing =
      isNew ||
      ["edit", "pay", "adjust"].includes(op) ||
      (id && [3, 8].includes(idx));
  const title =
    {
      edit: "Edit " + (idx === 1 ? "product" : "customer"),
      pay: "Record payment",
      adjust: "Adjust stock",
      success: "Invoice saved",
    }[op] ||
    (isNew
      ? "Add " + (idx === 1 ? "product" : "customer")
      : idx === 7 && id
        ? reports[id]
        : idx === 8 && id
          ? id === "company"
            ? "Company settings"
            : "Change password"
          : id
            ? [
                "",
                "Product details",
                "Customer details",
                "Edit pricing",
                "Purchase details",
                "Invoice details",
                "Stock history",
              ][idx]
            : idx === 0
              ? d.company.name
              : idx === 5
                ? "Billing"
                : menus[idx] || "More");
  const back =
    op && op !== "success"
      ? "/" + page + "/" + id
      : id
        ? "/" + page
        : [2, 3, 4, 6, 7, 8].includes(idx)
          ? "/more"
          : null;
  const dates = [4, 5, 7].includes(idx),
    create = [1, 2, 4, 5].includes(idx);
  const action =
    idx === 0 ? (
      <Link aria-label="Profile" to="/more">
        <UserRound />
      </Link>
    ) : !id && create ? (
      <Link
        className="add"
        aria-label={"Add " + menus[idx]}
        to={"/" + page + "/new"}
      >
        <Plus />
      </Link>
    ) : idx === 7 && id ? (
      <button aria-label="Filters" onClick={() => toggle(true)}>
        <SlidersHorizontal />
      </button>
    ) : null;
  const list =
    idx === 2
      ? filtered(d.customers, (c) => d.tiers[c.tier - 1])
      : [4, 5].includes(idx)
        ? filtered(d[page].filter(dated), status)
        : filtered(stocks, (p) => (idx === 6 ? stock(p) : p.status));
  const tools = (
    <>
      <div className="tools">
        <SearchBox
          placeholder={
            idx === 5
              ? "Customer or invoice number"
              : "Search " + menus[idx]?.toLowerCase()
          }
          search={search}
          value={q}
        />
        {(dates || options.length > 0) && (
          <button
            className={f !== "All" || start || end ? "selected" : ""}
            aria-label="Filter records"
            onClick={() => toggle(true)}
          >
            <SlidersHorizontal />
          </button>
        )}
      </div>
      {filters && (
        <Sheet title="Filters" close={() => toggle(false)}>
          {options.length > 0 && (
            <label>
              {idx === 2 ? "Customer type" : "Status"}
              <select value={f} onChange={(e) => filter(e.target.value)}>
                {["All", ...options].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          )}
          {dates && (
            <>
              <label>
                From
                <input
                  type="date"
                  value={start}
                  onChange={(e) => from(e.target.value)}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  value={end}
                  onChange={(e) => to(e.target.value)}
                />
              </label>
            </>
          )}
          <div className="actions">
            <B
              alt
              onClick={() => {
                filter("All");
                from("");
                to("");
              }}
            >
              Clear
            </B>
            <B onClick={() => toggle(false)}>Done</B>
          </div>
        </Sheet>
      )}
    </>
  );
  const exit = (
    <Row icon={LogOut} onClick={() => confirm("Log out?") && logout()}>
      Logout
    </Row>
  );
  let body;
  if (page === "more")
    body = (
      <>
        <article className="profile">
          <UserRound />
          <div>
            <b className="capitalize">{d.user}</b>
            <br />
            {d.company.name}
          </div>
        </article>
        <Device />
        <div className="menu">
          {[2, 3, 4, 6, 7, 8].map((i) => (
            <Row key={i} icon={icons[i]} to={"/" + paths[i]}>
              {menus[i]}
            </Row>
          ))}
          {exit}
        </div>
      </>
    );
  else if (idx === 0) body = <Home {...props} />;
  else if (idx === 8)
    body = id ? (
      <Editor phone route={id} d={d} save={save} />
    ) : (
      <>
        <article>
          <h2>{d.company.name}</h2>
          <Device />
          {d.company.address}
          <br />
          {d.company.gstin}
        </article>
        <div className="menu">
          <Row icon={Building2} to="/settings/company">
            Company & billing preferences
          </Row>
          <Row icon={KeyRound} to="/settings/password">
            Change password
          </Row>
          <a className="menuitem" href="/api/backup">
            <Database />
            <span>Download database backup</span>
            <Download />
          </a>
          {exit}
        </div>
        <AppInfo />
      </>
    );
  else if (idx === 7)
    body = id ? (
      <>
        {tools}
        <Reports
          d={d}
          stocks={stocks}
          sales={active.filter(dated)}
          buys={d.purchases.filter(dated)}
          query={q}
          category={reports[id]}
        />
      </>
    ) : (
      <div className="menu">
        {reports.map((t, i) => (
          <Row key={t} icon={ChartColumn} to={"/reports/" + i}>
            {t}
          </Row>
        ))}
      </div>
    );
  else if (isNew) body = <Editor phone route={page} d={d} save={save} />;
  else if (id)
    body = (
      <RecordPage {...{ page, d, id, op, save, go, due, notify }} r={record} />
    );
  else
    body = (
      <>
        {idx === 6 && (
          <article>
            <Facts
              data={{
                Products: stocks.length,
                Low: stocks.filter((p) => stock(p) === "Low Stock").length,
                Out: stocks.filter((p) => !p.stock).length,
              }}
            />
          </article>
        )}
        {tools}
        {create && (
          <Link className="btn primary" to={"/" + page + "/new"}>
            <Plus />
            {
              [
                "",
                "Add product",
                "Add customer",
                "",
                "New purchase",
                "Create invoice",
              ][idx]
            }
          </Link>
        )}
        <div className="between">
          <h2>
            {idx === 5
              ? "Invoice history"
              : idx === 4
                ? "Purchase history"
                : menus[idx]}
          </h2>
          <small>{list.length} records</small>
        </div>
        <Manage kind={page} records={list}>
          {(actions) => (
            <List
              rows={list}
              render={(r) => (
                <React.Fragment key={r.id}>
                  {idx === 2 ? (
                    <Link
                      className="record"
                      key={r.id}
                      to={"/customers/" + r.id}
                    >
                      <div className="between">
                        <b>{r.name}</b>
                        <ChevronRight />
                      </div>
                      {r.person} · {r.phone}
                      <div className="between">
                        <small>{d.tiers[r.tier - 1]}</small>
                        <strong className={due(r) ? "red" : ""}>
                          Due {M(due(r))}
                        </strong>
                      </div>
                    </Link>
                  ) : [4, 5].includes(idx) ? (
                    <DocumentCard key={r.id} r={r} />
                  ) : (
                    <ProductCard page={page} key={r.id} p={r} d={d} />
                  )}
                  {actions?.(r)}
                </React.Fragment>
              )}
            />
          )}
        </Manage>
      </>
    );
  return (
    <>
      <MobileHeader {...{ title, back, action }} />
      <div
        className="stack"
        onChangeCapture={() => {
          if (editing) dirty.current = true;
        }}
      >
        <fieldset disabled={pending}>{body}</fieldset>
      </div>
      {!editing && <Navigation page={page} />}
    </>
  );
}

function Numeric({ label, value, change, integer = false }) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode={integer ? "numeric" : "decimal"}
        step={integer ? 1 : "any"}
        min="0"
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function MobileBilling({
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
  error,
}) {
  const [picker, pick] = state(""),
    [term, find] = state(""),
    [expanded, expand] = state(false);
  const close = () => {
    pick("");
    search("");
    find("");
  };
  const field = (k, label, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        value={x[k] || ""}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </label>
  );
  const suppliers = [...new Map(d.purchases.map((p) => [p.name, p])).values()];
  const count = x.items.length;
  const total = s ? M(s.total) : count ? "—" : M(0);
  return (
    <>
      <MobileHeader
        title={buy ? "New purchase" : "New invoice"}
        back={back}
        action={<small>{s?.number}</small>}
      />
      <div className="stack transaction">
        <article>
          {buy ? (
            <>
              <h2>Supplier details</h2>
              {suppliers.length > 0 && (
                <button className="btn alt" onClick={() => pick("Supplier")}>
                  Choose existing supplier
                </button>
              )}
              {field("name", "Supplier name")}
              {field("contact", "Contact")}
              {field("number", "Purchase number")}
              {field("reference", "Supplier invoice number")}
            </>
          ) : (
            <>
              <button className="between pick" onClick={() => pick("Customer")}>
                <Users />
                {c ? c.name : "Select customer"}
                <ChevronRight />
              </button>
              {c && (
                <>
                  <p>
                    {d.tiers[c.tier - 1]} · {c.gstin || "Unregistered"}
                  </p>
                  <small>
                    Bill to {c.billing}
                    <br />
                    Ship to {c.shipping || c.billing}
                  </small>
                </>
              )}
            </>
          )}
          <div className="pair">
            {field("date", buy ? "Purchase date" : "Invoice date", "date")}
            {!buy && field("place", "Place of supply code")}
          </div>
          {c && (
            <b className="tax">
              {x.place === d.company.stateCode ? "CGST + SGST" : "IGST"} · GST
              exclusive
            </b>
          )}
        </article>
        <div className="between">
          <h2>Items ({count})</h2>
          <B alt disabled={!buy && !c} onClick={() => pick("Products")}>
            <Plus />
            Add product
          </B>
        </div>
        {x.items.map((line, j) => {
          const p = d.products.find((a) => a.id === line.product),
            a = s?.items[j],
            update = (change) =>
              patch({
                items: x.items.map((l) =>
                  l === line ? { ...l, ...change } : l,
                ),
              }),
            step = (n) =>
              update({
                quantity: Math.round((Number(line.quantity) + n) * 1000) / 1000,
              });
          return (
            <article key={p.id}>
              <div className="between">
                <b>{p.name}</b>
                <button
                  className="red"
                  aria-label="Remove product"
                  onClick={() =>
                    patch({ items: x.items.filter((l) => l !== line) })
                  }
                >
                  <Trash2 />
                </button>
              </div>
              <small>
                HSN {p.hsn} · {Q(p.stock)} {p.unit} available · GST {line.tax}%
              </small>
              <div className="stepper">
                <button
                  aria-label="Decrease"
                  disabled={line.quantity <= 1}
                  onClick={() => step(-1)}
                >
                  <Minus />
                </button>
                <Numeric
                  label={"Quantity · " + p.unit}
                  value={line.quantity}
                  integer={p.unit !== "Kilogram"}
                  change={(quantity) => update({ quantity })}
                />
                <button aria-label="Increase" onClick={() => step(1)}>
                  <Plus />
                </button>
              </div>
              <div className="pair">
                <Numeric
                  label={buy ? "Purchase rate" : "Selling rate"}
                  value={line.rate}
                  change={(rate) => update({ rate })}
                />
                {buy ? (
                  <Numeric
                    label="GST %"
                    value={line.tax}
                    change={(tax) => update({ tax })}
                  />
                ) : (
                  <div>
                    <small>GST amount</small>
                    <br />
                    {a ? M(a.gst) : "—"}
                  </div>
                )}
              </div>
              <div className="between">
                <small>Taxable {a ? M(a.taxable) : "—"}</small>
                <strong>{a ? M(a.total) : "—"}</strong>
              </div>
            </article>
          );
        })}
        {count > 0 && (
          <>
            <details
              open={expanded}
              onToggle={(e) => expand(e.currentTarget.open)}
            >
              <summary>Review GST and total</summary>
              {s && <Summary s={s} />}
            </details>
            {!buy && (
              <article>
                <h2>Payment</h2>
                <Numeric
                  label="Received amount"
                  value={x.received}
                  change={(received) =>
                    patch({
                      received,
                      mode:
                        Number(received) > 0 && x.mode === "Credit"
                          ? "Cash"
                          : x.mode,
                    })
                  }
                />
                <label>
                  Payment mode
                  <select
                    value={x.mode}
                    onChange={(e) => patch({ mode: e.target.value })}
                  >
                    {["Credit", ...modes].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                {s && (
                  <>
                    <Facts
                      data={{ Total: M(s.total), Pending: M(s.balance) }}
                    />
                    <Badge text={status(s)} />
                    <B alt onClick={() => openPDF(invoice(s))}>
                      Preview invoice
                    </B>
                  </>
                )}
              </article>
            )}
          </>
        )}
        <div className="dock">
          {error && (
            <p className="red" role="alert">
              {error}
            </p>
          )}
          <div className="between">
            <button
              className="total"
              disabled={!s}
              onClick={() => {
                expand(true);
                document
                  .querySelector(".transaction details")
                  ?.scrollIntoView({ block: "center" });
              }}
            >
              <span>
                <small>
                  {count} {count === 1 ? "item" : "items"} · Total
                </small>
                <br />
                {total}
              </span>
              <ChevronDown />
            </button>
            <B
              disabled={!s}
              onClick={() =>
                confirm("Finalize and update stock?") &&
                save(buy ? "purchases" : "sales", { ...x, number: s.number })
              }
            >
              {buy ? "Save purchase" : "Generate invoice"}
            </B>
          </div>
        </div>
      </div>
      {picker && (
        <Sheet title={picker} close={close}>
          <SearchBox
            placeholder={"Search " + picker.toLowerCase()}
            value={picker === "Products" ? query : term}
            search={picker === "Products" ? search : find}
          />
          <div className="choices">
            {picker === "Products" ? (
              <List
                rows={list}
                empty="No more matching products"
                render={(p) => (
                  <button
                    key={p.id}
                    disabled={!buy && !p.stock}
                    onClick={() => add(p)}
                  >
                    <b>{p.name}</b>
                    <small>
                      {p.code} · {Q(p.stock)} {p.unit} available
                    </small>
                    <span>
                      {M(buy ? p.cost : p.rates[c.tier - 1])} · GST{" "}
                      {p.tax / 100}%
                    </span>
                  </button>
                )}
              />
            ) : (
              <List
                rows={(buy ? suppliers : d.customers).filter((a) =>
                  match(a, term),
                )}
                render={(a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      if (buy) patch({ name: a.name, contact: a.contact });
                      else choose(a);
                      close();
                    }}
                  >
                    <b>{a.name}</b>
                    <small>
                      {buy
                        ? a.contact
                        : d.tiers[a.tier - 1] +
                          " · " +
                          (a.gstin || "Unregistered") +
                          " · Due " +
                          M(due(a))}
                    </small>
                  </button>
                )}
              />
            )}
          </div>
          <B onClick={close}>
            Done {picker === "Products" ? "(" + count + ")" : ""}
          </B>
        </Sheet>
      )}
    </>
  );
}
