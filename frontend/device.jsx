import React, { useState, useEffect } from "react";

let prompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  prompt = event;
});
const worker = navigator.serviceWorker
  ?.register("/sw.js")
  .then(() => navigator.serviceWorker.ready)
  .catch(() => null);

export function Install() {
  const [hidden, hide] = useState(
    matchMedia("(display-mode: standalone)").matches || navigator.standalone,
  );
  const [guide, explain] = useState("");
  useEffect(() => {
    const installed = () => {
      prompt = null;
      hide(true);
    };
    window.addEventListener("appinstalled", installed);
    return () => window.removeEventListener("appinstalled", installed);
  }, []);
  async function install() {
    if (prompt) {
      const event = prompt;
      prompt = null;
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === "accepted") hide(true);
        return;
      } catch {
        /* Browser menu is still available. */
      }
    }
    explain(
      !isSecureContext
        ? "Open this site over HTTPS to install."
        : /iPhone|iPad/.test(navigator.userAgent)
          ? "In Safari, tap Share → Add to Home Screen."
          : "Open this site in Chrome. Choose ⋮ → Add to Home screen → Install. If already installed, open ATEXRA from your apps.",
    );
  }
  if (hidden) return null;
  return (
    <div className="my-3">
      <button className="btn alt" type="button" onClick={install}>
        Install app
      </button>
      {guide && (
        <p role="status" className="mt-2 text-sm">
          {guide}
        </p>
      )}
    </div>
  );
}
const key = "atexra.notifications";
function enabled() {
  try {
    return (
      window.Notification?.permission === "granted" &&
      localStorage.getItem(key) === "on"
    );
  } catch {
    return false;
  }
}
async function show(body) {
  const registration = await worker;
  if (!registration) throw new Error("No service worker");
  await registration.showNotification("ATEXRA Billing", {
    body,
    icon: "/icon-192.png",
    tag: "atexra-save",
  });
}
export function notifyDevice(route) {
  const message = {
    sales: "Invoice saved",
    purchases: "Purchase saved",
    pay: "Payment recorded",
  }[route];
  if (message && enabled())
    show(message).catch(() => {
      /* A notification cannot interrupt a save. */
    });
}
export function Device() {
  const [on, set] = useState(enabled);
  const [hint, info] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const refresh = () => set(enabled());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  async function toggle() {
    info("");
    wait(true);
    try {
      if (on) {
        localStorage.removeItem(key);
        set(false);
        return;
      }
      if (!worker || !window.Notification)
        return info("Open in a browser with notification support over HTTPS.");
      if (
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      )
        return info(
          "Allow notifications in your browser’s site settings to turn them on.",
        );
      await show("Notifications enabled");
      localStorage.setItem(key, "on");
      set(true);
    } catch {
      info(
        "Could not enable notifications. Check site and device permissions.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="my-4">
      <Install />
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="btn alt"
        disabled={busy}
        onClick={toggle}
      >
        Notifications · {on ? "On" : "Off"}
      </button>
      <p role="status" className="text-sm mt-2">
        {hint ||
          "Alerts for invoices, purchases and payments saved on this device."}
      </p>
    </div>
  );
}
