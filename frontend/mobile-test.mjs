import { chromium } from "playwright";
import assert from "node:assert/strict";
assert.equal(process.env.TEST_DB_ONLY, "yes");
const root = process.env.TEST_URL || "http://127.0.0.1:5174";
const browser = await chromium.launchPersistentContext("", {
  executablePath: process.env.CHROME,
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});
const p = await browser.newPage();
p.setDefaultTimeout(6000);
const errors = [];
p.on("pageerror", (e) => {
  console.error(e.message);
  errors.push(e.message);
});
p.on("dialog", (d) => d.accept());
const at = (s) => p.locator(s).first(),
  click = (t) => p.getByText(t, { exact: true }).first().click(),
  field = (s, v) => at("[name=" + s + "]").fill(v),
  url = async (s) => {
    await p.goto(root + s);
    await at("main").waitFor();
  },
  width = async (w) => p.setViewportSize({ width: w, height: 844 });
const download = async (t) => {
  let [file] = await Promise.all([p.waitForEvent("download"), click(t)]);
  assert.ok(await file.path());
};
try {
  await p.goto(root);
  await p.getByText("Install app").waitFor();
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const session = await p.context().newCDPSession(p);
  assert.deepEqual((await session.send("Page.getAppManifest")).errors, []);
  await field("name", "admin");
  await field("password", "Admin@123");
  await click("Sign in");
  await at("nav").waitFor();
  assert.equal(await p.locator('link[rel="manifest"]').count(), 1);
  await p.screenshot({ path: "/tmp/mobile-home.png" });
  for (let w of [320, 360, 375, 390, 412, 430, 768, 1024, 1440]) {
    await width(w);
    for (let route of [
      "/",
      "/products",
      "/pricing",
      "/sales",
      "/sales/new",
      "/customers",
      "/purchases",
      "/purchases/new",
      "/stock",
      "/reports",
      "/settings",
    ]) {
      await url(route);
      assert.equal(
        await at(w < 768 ? ".phone" : "aside").count(),
        1,
        route + w,
      );
      let overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.ok(
        overflow <= 1,
        route + " at " + w + " overflows by " + overflow,
      );
    }
    console.log("passed", w);
  }
  await width(360);
  await url("/");
  await click("More");
  await p.context().grantPermissions(["notifications"], { origin: root });
  await click("Notifications · Off");
  await p.getByText("Notifications · On").waitFor();
  await click("Customers");
  await click("Add customer");
  let suffix = Date.now().toString();
  await field("name", "Test " + suffix);
  await field("state", "Gujarat");
  await field("stateCode", "24");
  await click("Save customer");
  await click("Test " + suffix);
  await click("Edit customer");
  await field("person", "Buyer");
  await click("Save customer");
  await click("Products");
  await click("Add product");
  await field("name", "Chocolate " + suffix);
  await field("code", suffix);
  await field("hsn", "1704");
  await field("cost", "100");
  await field("mrp", "180");
  await click("Save product");
  await click("Chocolate " + suffix);
  await click("Edit product");
  await field("minimum", "5");
  await click("Save product");
  await click("Chocolate " + suffix);
  await click("Edit pricing");
  await at("[name=rates]").fill("125");
  await click("Save pricing");
  await url("/purchases/new");
  for (let [k, v] of [
    ["Supplier name", "Vendor"],
    ["Purchase number", suffix],
    ["Supplier invoice number", suffix],
  ])
    await p.getByLabel(k, { exact: true }).fill(v);
  await click("Add product");
  await click("Chocolate " + suffix);
  await at("dialog .btn").click();
  await click("Save purchase");
  await at(".transaction").waitFor({ state: "detached" });
  await p.waitForFunction(async () =>
    (await (await navigator.serviceWorker.ready).getNotifications()).some(
      (n) => n.body === "Purchase saved",
    ),
  );
  await url("/more");
  await click("Notifications · On");
  await p.getByText("Notifications · Off").waitFor();
  await url("/stock");
  await click("Chocolate " + suffix);
  await click("Adjust stock");
  await field("quantity", "2");
  await field("reason", "Count");
  await click("Save adjustment");
  await p.getByText("Closing · 3 Jars", { exact: true }).first().waitFor();
  await url("/sales");
  await at(".primary").click();
  await click("Select customer");
  await click("Maple Traders");
  await p.goBack();
  await at("nav").waitFor();
  await url("/sales/new");
  await click("Select customer");
  await click("Maple Traders");
  await click("Add product");
  await at(".choices button").click();
  await at("dialog .btn").click();
  const qty = at(".stepper input");
  await qty.fill("90000");
  await at("[role=alert]").waitFor();
  await qty.fill("360");
  await width(850);
  await at("aside").waitFor();
  await width(360);
  await at(".transaction").waitFor();
  assert.equal(await qty.inputValue(), "360");
  await click("Review GST and total");
  await p.getByText("₹36,907.20", { exact: true }).first().waitFor();
  await p.getByText("₹38,752.56", { exact: true }).first().waitFor();
  await p.getByText("₹1,845.36", { exact: true }).first().waitFor();
  await p.screenshot({ path: "/tmp/mobile-bill.png", fullPage: true });
  await click("Add product");
  await at(".choices button").click();
  await at("dialog .btn").click();
  await p.getByLabel("Received amount").fill("500");
  await click("Generate invoice");
  await at(".success").waitFor();
  await download("Download PDF");
  await download("Share invoice");
  let pop = p.waitForEvent("popup");
  await click("View invoice");
  await (await pop).close();
  let sale = p.url().split("/")[4];
  await url("/sales/" + sale);
  await click("Add payment");
  await field("amount", "100");
  await p.getByRole("button", { name: "Record payment" }).click();
  await click("Cancel invoice");
  await p.getByText("Cancelled", { exact: true }).first().waitFor();
  for (let i = 0; i < 9; i++) {
    await url("/reports/" + i);
    assert.ok(await at("h1").textContent());
  }
  await url("/reports/6");
  await download("Excel");
  await download("PDF");
  await url("/settings");
  await p.getByText("Build by ATEXRA").waitFor();
  await p.getByLabel("Larger text on this device").check();
  await p.reload();
  await p.getByLabel("Larger text on this device").uncheck();
  await click("Company & billing preferences");
  await field("name", "Fixture");
  await click("Save changes");
  await download("Download database backup");
  await url("/sales/new");
  await click("Select customer");
  await click("Test " + suffix);
  await click("Add product");
  await click("Chocolate " + suffix);
  await at("dialog .btn").click();
  assert.equal(await p.getByLabel("Selling rate").inputValue(), "125");
  await at(".dock .btn:enabled").waitFor();
  await p.context().setOffline(true);
  await click("Generate invoice");
  await p.getByText(/Save unconfirmed/).waitFor();
  assert.ok(p.url().endsWith("/sales/new"));
  await p.context().setOffline(false);
  await at(".top button").click();
  await click("More");
  await url("/customers");
  await p.getByRole("button", { name: "Delete customers Lotus Mart" }).click();
  await p
    .getByText("Lotus Mart", { exact: true })
    .waitFor({ state: "detached" });
  await url("/more");
  await click("Logout");
  await at("[name=password]").waitFor();
  await field("name", "operator");
  await field("password", "Operator@123");
  await click("Sign in");
  await at("nav").waitFor();
  await url("/products");
  assert.equal(await p.locator(".manage-row").count(), 0);
  assert.deepEqual(errors, []);
  console.log("mobile workflow passed");
} catch (e) {
  console.log(p.url(), (await p.locator("body").innerText()).slice(-550));
  throw e;
} finally {
  await browser.close();
}
