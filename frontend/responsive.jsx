import React, { useState as state, useEffect } from "react";
const media = matchMedia("(max-width:767.98px)");
export function usePhone() {
  const [small, set] = state(media.matches);
  useEffect(() => {
    let change = () => set(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return small;
}
export function useViewport() {
  useEffect(() => {
    const v = window.visualViewport;
    function resize() {
      const keyboard = v && v.scale === 1 && innerHeight - v.height > 130;
      document.body.classList.toggle("keyboard", !!keyboard);
      document.documentElement.style.setProperty(
        "--visible",
        (v?.height || innerHeight) + "px",
      );
      if (keyboard)
        document.activeElement?.scrollIntoView({ block: "nearest" });
    }
    resize();
    v?.addEventListener("resize", resize);
    return () => v?.removeEventListener("resize", resize);
  }, []);
}
export function Loading() {
  return (
    <div role="status" aria-label="Loading workspace" className="skeleton">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} />
      ))}
    </div>
  );
}
export function fieldHeading(route, k) {
  const text = {
    products: {
      name: "Basic information",
      hsn: "Tax and unit",
      cost: "Purchase and retail prices",
      opening: "Stock information",
    },
    customers: {
      name: "Business details",
      phone: "Contact",
      gstin: "Tax and addresses",
      outstanding: "Balance",
    },
    company: {
      name: "Company information",
      gstin: "GST details",
      phone: "Contact",
      prefix: "Invoice settings",
      tier0: "Customer categories",
    },
  }[route]?.[k];
  return text && <h2>{text}</h2>;
}
function List({ rows, render, empty = "No matching records" }) {
  let [count, more] = state(30);
  return rows.length ? (
    <>
      {rows.slice(0, count).map(render)}
      {rows.length > count && (
        <B alt onClick={() => more(count + 30)}>
          Show more
        </B>
      )}
    </>
  ) : (
    <div className="empty">{empty}</div>
  );
}
function Facts({ data }) {
  return (
    <dl>
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function CardRows({ head, rows }) {
  let keys = head.split("|");
  return (
    <List
      rows={rows}
      render={(row, i) => (
        <article key={i}>
          <b>{row[0]}</b>
          <Facts
            data={Object.fromEntries(
              keys.slice(1).map((k, j) => [k, row[j + 1]]),
            )}
          />
        </article>
      )}
    />
  );
}

export { List, Facts };
