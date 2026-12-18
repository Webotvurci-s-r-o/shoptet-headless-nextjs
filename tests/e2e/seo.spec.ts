import { expect, test, type Page } from "@playwright/test";

const PRODUCT = "/bundy-a-kabaty/vlneny-kabat/";
const CATEGORY = "/odevy/";

type Ld = Record<string, unknown>;

async function jsonLd(page: Page): Promise<Ld[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t) as Ld | Ld[];
    return Array.isArray(v) ? v : [v];
  });
}

const ofType = (all: Ld[], type: string) => all.find((o) => o["@type"] === type);

test("product page has valid Product and BreadcrumbList JSON-LD, canonical and OG", async ({ page }) => {
  await page.goto(PRODUCT);
  const all = await jsonLd(page);
  const product = ofType(all, "Product") as Ld & { offers: Ld; image: string[] };
  expect(product.name).toBeTruthy();
  expect(String(product.url)).toContain(PRODUCT);
  expect(product.image[0]).toContain("/big/");
  expect(["Offer", "AggregateOffer"]).toContain(product.offers["@type"]);
  expect(product.offers.priceCurrency).toBe("CZK");
  const crumbs = ofType(all, "BreadcrumbList") as Ld & { itemListElement: Array<{ position: number; item: string }> };
  expect(crumbs.itemListElement.length).toBeGreaterThanOrEqual(2);
  expect(crumbs.itemListElement[0]!.position).toBe(1);
  expect(ofType(all, "Organization")).toBeTruthy();
  const site = ofType(all, "WebSite") as Ld & { potentialAction: Ld };
  expect(site.potentialAction["@type"]).toBe("SearchAction");

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${PRODUCT}$`));
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/big\//);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
});

test("category page has BreadcrumbList JSON-LD and canonical", async ({ page }) => {
  await page.goto(CATEGORY);
  const crumbs = ofType(await jsonLd(page), "BreadcrumbList") as Ld & { itemListElement: Array<{ item: string }> };
  expect(crumbs.itemListElement.at(-1)!.item).toContain(CATEGORY);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${CATEGORY}$`));
});

test("robots.txt and sitemap.xml are served", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const text = await robots.text();
  for (const p of ["/kosik/", "/checkout/", "/oblibene/", "/api/"]) expect(text).toContain(`Disallow: ${p}`);
  expect(text).toContain("Sitemap:");

  const map = await request.get("/sitemap.xml");
  expect(map.status()).toBe(200);
  const xml = await map.text();
  expect(xml).toContain(`${CATEGORY}</loc>`);
  expect(xml).toContain(`${PRODUCT}</loc>`);
});
