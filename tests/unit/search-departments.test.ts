import { describe, expect, it } from "vitest";
import type { Department } from "@/lib/domain/layout";
import { countByDept, createDeptResolver, selectResultPage } from "@/lib/search/departments";

const link = (slug: string) => ({ title: slug, slug, href: `/${slug}/`, image: null, count: null });
const dept = (slug: string, world: Department["world"], children: string[]): Department => ({
  ...link(slug),
  title: slug.toUpperCase(),
  world,
  children: children.map(link),
  featured: null,
  fresh: [],
  brands: [],
});
const departments = [dept("odevy", "wear", ["panske"]), dept("domov", "home", ["svicny"])];

describe("department resolver", () => {
  const deptOf = createDeptResolver(departments);

  it("maps root and subcategory paths to their department", () => {
    expect(deptOf("/panske/triko/")?.slug).toBe("odevy");
    expect(deptOf("/odevy/")?.world).toBe("wear");
    expect(deptOf("/svicny/svicka/")?.slug).toBe("domov");
    expect(deptOf("/neznama/x/")).toBeNull();
  });

  it("counts in department order and skips empty departments", () => {
    const tags = [deptOf("/svicny/a/"), deptOf("/panske/b/"), deptOf("/panske/c/"), null];
    expect(countByDept(departments, tags).map((d) => [d.slug, d.count])).toEqual([
      ["odevy", 2],
      ["domov", 1],
    ]);
    expect(countByDept(departments, [deptOf("/x/")])).toEqual([]);
  });
});

describe("selectResultPage", () => {
  const deptOf = createDeptResolver(departments);
  // 45 hits: 33 in odevy, 12 in domov, spread so that domov also lands beyond page 1.
  const hits = Array.from({ length: 45 }, (_, i) => ({
    id: `p${i}`,
    tag: deptOf(i % 4 === 3 ? "/svicny/x/" : "/panske/x/"),
  }));

  it("counts tabs over all hits, not just the page", () => {
    const r = selectResultPage(departments, hits, { dept: "", page: 1, perPage: 20 });
    expect(r.ids).toHaveLength(20);
    expect(r.total).toBe(45);
    expect(r.totalPages).toBe(3);
    expect(r.tabs.map((t) => [t.slug, t.count])).toEqual([
      ["odevy", 34],
      ["domov", 11],
    ]);
  });

  it("filters the whole set by department and paginates locally", () => {
    const r1 = selectResultPage(departments, hits, { dept: "domov", page: 1, perPage: 5 });
    expect(r1.total).toBe(11);
    expect(r1.totalPages).toBe(3);
    expect(r1.ids).toHaveLength(5);
    const r3 = selectResultPage(departments, hits, { dept: "domov", page: 3, perPage: 5 });
    expect(r3.ids).toEqual(["p43"]);
    expect(r3.dept).toBe("domov");
    expect(r3.tags.every((t) => t?.slug === "domov")).toBe(true);
  });

  it("ignores an unknown department and says so", () => {
    const r = selectResultPage(departments, hits, { dept: "nic", page: 1, perPage: 20 });
    expect(r.dept).toBe("");
    expect(r.deptIgnored).toBe(true);
    expect(r.total).toBe(45);
  });
});
