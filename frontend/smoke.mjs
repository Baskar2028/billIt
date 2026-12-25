import { chromium } from "playwright";
import assert from "node:assert/strict";
assert.equal(
  process.env.TEST_DB_ONLY,
  "yes",
  "Start with a disposable database first",
);
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  let p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(8000);
  const initialRequests = [];
  p.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/")) initialRequests.push(path);
  });
  p.on("pageerror", console.error);
  p.on("dialog", (d) => d.accept());
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:5173");
  let click = (name) => p.getByText(name, { exact: true }).first().click();
  await p.locator("[name=name]").fill("admin");
  await p.locator("[name=password]").fill("Admin@123");
  assert.deepEqual(initialRequests, ["/api/session"]);
  await click("Sign in");
  await click("Create invoice");
  await p.locator("section select").first().selectOption("1");
  for (let [j, q] of [360, 200, 500, 240, 555, 240].entries()) {
    await p
      .locator("section button")
      .filter({ hasText: "available" })
      .first()
      .click();
    await p.locator("tbody tr").nth(j).locator("input").first().fill(String(q));
  }
  await p.getByLabel("Received amount").fill("502710");
  await p.locator("section select").last().selectOption("Cash");
  await p.getByText("₹412.00", { exact: true }).waitFor();
  await click("Save invoice");
  async function download(label, file) {
    let promise = p.waitForEvent("download");
    await click(label);
    await (await promise).saveAs("/tmp/" + file);
  }
  await download("Download PDF", "sample.pdf");
  await p.keyboard.press("Escape");
  await click("Reports");
  await download("Excel", "report.xlsx");
  await download("PDF", "report.pdf");
  for (let i = 0; i < 9; i++) {
    await p.locator("aside a").nth(i).click();
    await p.locator("section h1").first().waitFor();
  }
  await p.getByText("Build by ATEXRA").waitFor();
  await p.locator("aside a").nth(3).click();
  await p.getByPlaceholder("Search records").fill("VN-003");
  await p.getByLabel("Select all (1)").check();
  await click("Delete selected (1)");
  await p.locator("tbody input").first().waitFor();
  await p.waitForFunction(
    () => document.querySelector("tbody input")?.value === "",
  );
  console.log("Browser workflow passed");
} finally {
  await browser.close();
}
