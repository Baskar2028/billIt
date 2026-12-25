import React, { createContext, useContext, useState } from "react";
import { Trash2 } from "lucide-react";

export const Admin = createContext(null);
const effects = {
  products:
    "Removes products from the catalog and pricing. Their remaining stock will be archived too. Active invoices and purchases are protected.",
  customers:
    "Customers with active invoices or opening balances are protected.",
  pricing:
    "Clears all three selling prices. Set prices again before selling these products.",
  sales:
    "Removes invoices and their payments from reports. Returns stock for active invoices. No money is refunded.",
  purchases: "Reverses purchased stock. Negative stock is blocked.",
  stock:
    "Reverses all listed manual adjustments for these products. Opening stock and documents are unchanged.",
  adjustments: "Reverses manual stock adjustments. Negative stock is blocked.",
  payments:
    "Removes recorded payments and recalculates balances. No money is refunded.",
};
export function Manage({ kind, records = [], children }) {
  const save = useContext(Admin);
  const [picked, select] = useState([]);
  const eligible = records.filter(
    (r) =>
      r &&
      (kind !== "stock" || r.adjustmentIds.length) &&
      (kind !== "pricing" || r.rates.some((v) => v != null)),
  );
  const ids = eligible.map((r) => r.id);
  const selected = new Set(picked);
  const current = ids.filter((id) => selected.has(id));
  if (!save || !effects[kind] || !ids.length) return children(null);
  async function remove(keys, label) {
    if (
      !confirm(
        "Delete " +
          label +
          "?\n\n" +
          effects[kind] +
          "\n\nThis cannot be undone in the app.",
      )
    )
      return;
    const payload =
      kind === "stock"
        ? {
            kind: "adjustments",
            ids: eligible
              .filter((r) => keys.includes(r.id))
              .flatMap((r) => r.adjustmentIds),
          }
        : { kind, ids: keys };
    if (await save("delete", payload)) select([]);
  }
  function actions(r) {
    if (
      !r ||
      (kind === "stock" && !r.adjustmentIds.length) ||
      (kind === "pricing" && r.rates.every((v) => v == null))
    )
      return null;
    const title = r.number || r.code || r.name || r.reason || "#" + r.id;
    return (
      <div className="manage-row">
        <label>
          <input
            type="checkbox"
            aria-label={"Select " + title}
            checked={selected.has(r.id)}
            onChange={(e) =>
              select(
                e.target.checked
                  ? [...current, r.id]
                  : current.filter((id) => id !== r.id),
              )
            }
          />
          <span>Select</span>
        </label>
        <button
          type="button"
          aria-label={"Delete " + kind + " " + title}
          onClick={() => remove([r.id], kind + " · " + title)}
        >
          <Trash2 size={16} />
          {kind === "stock" ? "Delete adjustments" : "Delete"}
        </button>
      </div>
    );
  }
  return (
    <>
      <div className="manage-row bulk">
        <label>
          <input
            type="checkbox"
            checked={current.length === ids.length}
            onChange={(e) => select(e.target.checked ? ids : [])}
          />
          Select all ({ids.length})
        </label>
        <button
          type="button"
          disabled={!current.length}
          onClick={() =>
            remove(current, current.length + " selected · " + kind)
          }
        >
          Delete selected ({current.length})
        </button>
      </div>
      {children(actions)}
    </>
  );
}
export function AppInfo() {
  const [large, set] = useState(
    document.documentElement.classList.contains("large-text"),
  );
  return (
    <div className="app-info">
      <label>
        <input
          type="checkbox"
          checked={large}
          onChange={(e) => {
            const value = e.target.checked;
            set(value);
            document.documentElement.classList.toggle("large-text", value);
            try {
              localStorage.setItem("atexra.large", String(value));
            } catch {}
          }}
        />
        Larger text on this device
      </label>
      <h2>App info</h2>
      <p>Billing &amp; Inventory</p>
      <small>Build by ATEXRA</small>
    </div>
  );
}
try {
  document.documentElement.classList.toggle(
    "large-text",
    localStorage.getItem("atexra.large") === "true",
  );
} catch {}
