// Measures the /checkout handoff and reads shipping/payment prices from the Shoptet checkout (no order is sent).
// Usage (server with E2E=1): node scripts/probe-checkout.mjs <baseUrl> [variantId]; STATE=file saves/reuses the cart cookie (SKIP_ADD=1 reuses).
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3332";
const variant = process.argv[3] ?? "7482";
const browser = await chromium.launch();
const state = process.env.STATE;
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...(state && process.env.SKIP_ADD ? { storageState: state } : {}) });
const page = await ctx.newPage();

if (!process.env.SKIP_ADD) {
  const add = await page.request.get(`${base}/e2e-add?variantId=${variant}`);
  console.log("add", add.status(), await add.text());
  if (state) { await ctx.storageState({ path: state }); console.log("saved state"); await browser.close(); process.exit(0); }
}

for (let i = 0; i < 3; i++) {
  const t0 = Date.now();
  const r = await page.request.get(`${base}/checkout/`, { maxRedirects: 0 });
  const tRedirect = Date.now() - t0;
  console.log(`checkout#${i} redirect ${r.status()} in ${tRedirect} ms`);
}

const t1 = Date.now();
await page.goto(`${base}/checkout/`, { waitUntil: "commit" });
const tCommit = Date.now() - t1;
await page.waitForLoadState("domcontentloaded");
const tDcl = Date.now() - t1;
await page.waitForLoadState("load");
const tLoad = Date.now() - t1;
console.log(`browser nav: commit ${tCommit} ms, DCL ${tDcl} ms, load ${tLoad} ms -> ${page.url().replace(/\?.*/, "")}`);

const rows = await page.evaluate(() => {
  const pick = (sel) =>
    [...document.querySelectorAll(sel)].map((el) => el.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
  return {
    shipping: pick("#order-shipping-methods .radio-wrapper, [data-testid='shippingMethod'], .shipping-billing-table tr"),
    payment: pick("#order-billing-methods .radio-wrapper, [data-testid='paymentMethod']"),
  };
});
console.log(JSON.stringify(rows, null, 1));
await page.screenshot({ path: "tmp/probe-checkout.png", fullPage: true });
await browser.close();
