import { expect, test } from "@playwright/test";

/** DEPLOY-1 access gate. Runs only with DEMO_ACCESS_CODE set: `DEMO_ACCESS_CODE=test123 DEMO_ACCESS_SECRET=s3cr3t pnpm e2e tests/e2e/access-gate.spec.ts`. */
const CODE = process.env.DEMO_ACCESS_CODE;
test.skip(!CODE, "DEMO_ACCESS_CODE not set");

// Wrong-code attempts are rate limited per IP (5 per 10 min); each test gets its own client IP so they stay independent.
const fakeIp = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
test.use({ extraHTTPHeaders: { "cf-connecting-ip": fakeIp() } });
test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
});

test("without cookie visitors land on the gate, noindex everywhere", async ({ page, request }) => {
  const res = await page.goto("/panske-obleceni/?page=2");
  expect(page.url()).toContain("/pristup/?next=");
  expect(res?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Přístup");
  await expect(page.getByLabel("Přístupový kód")).toBeFocused();
  await page.screenshot({ path: "tmp/shots/access-gate.png" });

  const robots = await request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /");
  expect(robots.headers()["x-robots-tag"]).toContain("noindex");
  expect((await request.get("/api/cart/", { maxRedirects: 0 })).status()).toBe(401);
});

test("CDN no-store on everything behind the gate, not on public static files", async ({ request }) => {
  const noStore = (res: { headers(): Record<string, string> }) => {
    expect(res.headers()["cloudflare-cdn-cache-control"]).toBe("no-store");
    expect(res.headers()["cdn-cache-control"]).toBe("no-store");
  };
  // Redirect of the gate, the gate page itself, 401 from the gate.
  noStore(await request.get("/panske-obleceni/", { maxRedirects: 0 }));
  noStore(await request.get("/cs/x.png", { maxRedirects: 0 }));
  noStore(await request.get("/pristup/"));
  noStore(await request.get("/api/cart/", { maxRedirects: 0 }));
  // With the cookie: an ISR page and a 404 with a file extension.
  const login = await request.get(`/?kod=${CODE}`, { maxRedirects: 0 });
  noStore(login);
  const cookie = (login.headers()["set-cookie"] ?? "").split(";")[0]!;
  noStore(await request.get("/", { headers: { cookie } }));
  const missing = await request.get("/cs/x.png", { headers: { cookie }, maxRedirects: 0 });
  noStore(missing);
  noStore(await request.get("/en/x.png", { headers: { cookie } }));
  // Public static files stay cacheable.
  for (const path of ["/favicon.ico", "/robots.txt"]) {
    const res = await request.get(path);
    expect(res.headers()["cloudflare-cdn-cache-control"], path).toBeUndefined();
    expect(res.headers()["cdn-cache-control"], path).toBeUndefined();
  }
});

test("English gate and wrong code", async ({ page }) => {
  await page.goto("/en/");
  expect(page.url()).toContain("/en/access/?next=");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Access");
  await page.screenshot({ path: "tmp/shots/access-gate-en.png" });
  await page.getByLabel("Access code").fill("wrong");
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.locator("#access-error")).toContainText("does not match");
});

test("right code via the form sets the cookie and returns to the page", async ({ page, context }) => {
  await page.goto("/");
  await page.getByLabel("Přístupový kód").fill("špatně");
  await page.getByRole("button", { name: "Vstoupit" }).click();
  await expect(page.locator("#access-error")).toBeVisible();
  await page.getByLabel("Přístupový kód").fill(CODE!);
  await page.getByRole("button", { name: "Vstoupit" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/pristup"));
  const cookie = (await context.cookies()).find((c) => c.name === "demo_access");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie?.value).not.toContain(CODE!);
});

test("?kod link logs in and strips the parameter; open redirect is blocked", async ({ page }) => {
  await page.goto(`/panske-obleceni/?kod=${CODE}`);
  expect(page.url()).not.toContain("kod=");
  expect(page.url()).not.toContain("/pristup");
  await page.context().clearCookies();
  await page.goto("/pristup/?next=//evil.example/");
  await expect(page.locator('input[name="next"]')).toHaveValue("/");
});

test("bypasses are closed: server actions and odd paths without the cookie", async ({ request }) => {
  const action = { "Next-Action": "0000000000000000000000000000000000000000", "Content-Type": "text/plain;charset=UTF-8" };
  for (const path of ["/cs/x.png", "/_nextx/a/", "/", "/pristup/", "/favicon.ico"]) {
    const res = await request.post(path, { headers: action, data: "[]", maxRedirects: 0 });
    expect(res.status(), path).toBe(401);
  }
  for (const path of ["/cs/x.png", "/en/x.png", "/_nextx/a/", "/api/revalidate/"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).not.toBe(200);
    if (!path.startsWith("/api/")) expect(res.headers()["location"], path).toMatch(/\/(pristup|en\/access)\/\?next=/);
  }
  expect((await request.get("/icon-512.png", { maxRedirects: 0 })).status()).toBe(200);
  expect((await request.get("/manifest.webmanifest", { maxRedirects: 0 })).status()).toBe(200);
});

test("five wrong codes lock the IP out with a 429 gate page; server actions are rate limited", async ({ page, request }) => {
  const ip = { "cf-connecting-ip": fakeIp() };
  for (let i = 0; i < 4; i++) expect((await request.get("/?kod=wrong", { headers: ip, maxRedirects: 0 })).status()).toBe(307);
  const fifth = await request.get("/?kod=wrong", { headers: ip, maxRedirects: 0 });
  expect(fifth.status()).toBe(429);
  expect(Number(fifth.headers()["retry-after"])).toBeGreaterThan(0);
  expect(await fifth.text()).toContain("Příliš mnoho pokusů");
  // Even the right code is refused while locked.
  expect((await request.get(`/?kod=${CODE}`, { headers: ip, maxRedirects: 0 })).status()).toBe(429);
  const en = await request.get("/en/?kod=wrong", { headers: ip, maxRedirects: 0 });
  expect(await en.text()).toContain("Too many attempts");

  await page.context().setExtraHTTPHeaders(ip);
  const res = await page.goto("/pristup/?kod=wrong");
  expect(res?.status()).toBe(429);
  await expect(page.locator("#access-error")).toContainText("Příliš mnoho pokusů");
  await page.screenshot({ path: "tmp/shots/access-gate-locked.png" });

  // A valid cookie still gets at most 60 server actions a minute.
  const other = { "cf-connecting-ip": fakeIp() };
  const login = await request.get(`/?kod=${CODE}`, { headers: other, maxRedirects: 0 });
  const cookie = (login.headers()["set-cookie"] ?? "").split(";")[0]!;
  const action = { ...other, cookie, "Next-Action": "0000000000000000000000000000000000000000", "Content-Type": "text/plain;charset=UTF-8" };
  const statuses: number[] = [];
  for (let i = 0; i < 61; i++) statuses.push((await request.post("/", { headers: action, data: "[]", maxRedirects: 0 })).status());
  expect(statuses.slice(0, 60)).not.toContain(429);
  expect(statuses[60]).toBe(429);
});
