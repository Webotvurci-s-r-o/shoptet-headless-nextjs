import type { Department } from "@/lib/domain/layout";
import type { World } from "@/config/catalog";
import { splitLocalePath } from "@/i18n/locale";
import type { DeptTag } from "./types";

const firstSegment = (path: string): string => splitLocalePath(path).path.split("/").find(Boolean) ?? "";

/**
 * Resolver "site path → department" for search UI. The first path segment of a product or category
 * is a department root or one of its subcategories. Pure: pass `LayoutData.departments`.
 */
export function createDeptResolver(departments: Department[]) {
  const bySegment = new Map<string, DeptTag>();
  for (const d of departments) {
    const tag: DeptTag = { slug: d.slug, title: d.title, world: d.world };
    bySegment.set(firstSegment(d.href), tag);
    for (const c of d.children) bySegment.set(firstSegment(c.href), tag);
  }
  return (path: string): DeptTag | null => bySegment.get(firstSegment(path)) ?? null;
}

export interface DeptCount extends DeptTag {
  count: number;
}

/** Counts per department in department order (as in the menu); zero counts left out. */
export function countByDept(departments: Department[], tags: (DeptTag | null)[]): DeptCount[] {
  const counts = new Map<string, number>();
  for (const t of tags) if (t) counts.set(t.slug, (counts.get(t.slug) ?? 0) + 1);
  return departments.flatMap((d) => {
    const count = counts.get(d.slug) ?? 0;
    return count > 0 ? [{ slug: d.slug, title: d.title, world: d.world as World, count }] : [];
  });
}

export interface ResultPage {
  /** Tabs over the whole result set (not just the current page). */
  tabs: DeptCount[];
  /** Active department slug; "" = all (also when the requested one has no hits). */
  dept: string;
  /** The requested department had no hits and was ignored. */
  deptIgnored: boolean;
  /** Hits of the active department. */
  total: number;
  totalPages: number;
  /** Hits on the requested page. */
  ids: string[];
  /** Per-hit department, aligned with `ids`. */
  tags: (DeptTag | null)[];
}

/** Groups ALL hits by department, filters by `dept` and paginates locally. Pure. */
export function selectResultPage(
  departments: Department[],
  hits: { id: string; tag: DeptTag | null }[],
  { dept, page, perPage }: { dept: string; page: number; perPage: number },
): ResultPage {
  const tabs = countByDept(departments, hits.map((h) => h.tag));
  const known = dept !== "" && tabs.some((t) => t.slug === dept);
  const active = known ? dept : "";
  const picked = active ? hits.filter((h) => h.tag?.slug === active) : hits;
  const slice = picked.slice((page - 1) * perPage, page * perPage);
  return {
    tabs,
    dept: active,
    deptIgnored: dept !== "" && !known,
    total: picked.length,
    totalPages: Math.ceil(picked.length / perPage),
    ids: slice.map((h) => h.id),
    tags: slice.map((h) => h.tag),
  };
}
