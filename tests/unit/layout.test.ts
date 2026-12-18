import { print } from "graphql";
import { describe, expect, it } from "vitest";
import { worldOf } from "@/config/catalog";
import type { MenuItem } from "@/lib/domain/category";
import { mapCookieNotice, mapDepartments } from "@/lib/shoptet/mappers/layout";
import { buildDepartmentStatsQuery, statsAlias } from "@/lib/shoptet/queries/departments";

const item = (slug: string, children: MenuItem[] = [], kind: MenuItem["kind"] = "CATEGORY"): MenuItem => ({
  title: slug.toUpperCase(),
  href: `/${slug}/`,
  slug,
  kind,
  external: false,
  openInNewTab: false,
  image: null,
  children,
});

describe("mapDepartments", () => {
  const header = [item("test-cat"), item("domov", [item("svicky")]), item("odevy", [item("trika"), item("clanek", [], "ARTICLE")])];

  it("keeps whitelist order, drops other menu items and non-category children", () => {
    const out = mapDepartments(header, ["odevy", "doplnky", "domov"]);
    expect(out.map((d) => d.slug)).toEqual(["odevy", "domov"]);
    expect(out[0]!.world).toBe("wear");
    expect(out[0]!.children.map((c) => c.slug)).toEqual(["trika"]);
    expect(out[0]!.featured).toBeNull();
    expect(out[0]!.count).toBeNull();
  });

  it("adds counts and the featured product from stats", () => {
    const out = mapDepartments(header, ["domov"], {
      [statsAlias("domov")]: {
        pageInfo: { totalCount: 22 },
        edges: [
          {
            node: {
              name: "Vonné tyčinky",
              url: "https://656562.myshoptet.com/svicny-a-vune/vonne-tycinky/",
              image: { src: "https://cdn.myshoptet.com/x/detail/a.jpg", description: null, width: 423, height: 318 },
              priceRange: { min: { amount: "290.00", currencyCode: "CZK" } },
            },
          },
        ],
      },
      [statsAlias("svicky")]: { pageInfo: { totalCount: 5 } },
    });
    expect(out[0]!.count).toBe(22);
    expect(out[0]!.children[0]!.count).toBe(5);
    expect(out[0]!.featured).toMatchObject({ name: "Vonné tyčinky", path: "/svicny-a-vune/vonne-tycinky/" });
    expect(out[0]!.featured!.image!.alt).toBe("Vonné tyčinky");
  });
});

describe("buildDepartmentStatsQuery", () => {
  it("aliases every category and fetches a product only for departments", () => {
    const q = print(buildDepartmentStatsQuery(["stul-a-kuchyne"], ["nadobi", "stul-a-kuchyne"]));
    expect(q).toContain("c_stul_a_kuchyne: filteredCategoryProducts");
    expect(q).toContain("c_nadobi: filteredCategoryProducts");
    // featured + newest, both only for departments
    expect(q.match(/\.\.\.Featured/g)).toHaveLength(2);
    expect(q).toContain("n_stul_a_kuchyne: filteredCategoryProducts");
    expect(q).not.toContain("n_nadobi");
  });

  it("rejects unsafe indexNames", () => {
    expect(() => buildDepartmentStatsQuery(['x") { a }'], [])).toThrow();
  });
});

describe("mapCookieNotice", () => {
  const base = { showNotice: true, showRejectAllButton: true, consentTtlDays: 7 };

  it("splits the admin HTML around its first link and fixes double dots", () => {
    const notice =
      'Tento web používá soubory cookie.. Více informací <a href="/podminky-ochrany-osobnich-udaju/" target=\\"_blank\\">zde</a>.';
    expect(mapCookieNotice({ ...base, notice })).toEqual({
      text: "Tento web používá soubory cookie. Více informací",
      link: { text: "zde", href: "/podminky-ochrany-osobnich-udaju/" },
      after: ".",
      showReject: true,
      ttlDays: 7,
    });
  });

  it("drops unsafe links and hidden notices", () => {
    expect(mapCookieNotice({ ...base, notice: 'A <a href="javascript:x">b</a>' })?.link).toBeNull();
    expect(mapCookieNotice({ ...base, showNotice: false, notice: "x" })).toBeNull();
  });
});

describe("worldOf", () => {
  it("maps whitelisted departments to worlds", () => {
    expect(worldOf("psaci-stul")).toBe("desk");
    expect(worldOf("neco")).toBeUndefined();
  });
});
