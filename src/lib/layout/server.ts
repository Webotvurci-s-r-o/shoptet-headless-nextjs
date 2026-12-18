import "server-only";
import { cache } from "react";
import { CATALOG_WHITELIST } from "@/config/catalog";
import { DEFAULT_LOCALE } from "@/config/locales";
import { REVALIDATE, TAGS, categoryTag } from "@/lib/cache/tags";
import type { LayoutData } from "@/lib/domain/layout";
import { headlessQuery } from "@/lib/shoptet/headless";
import { mapDepartments, mapShopInfo } from "@/lib/shoptet/mappers/layout";
import { mapMenus } from "@/lib/shoptet/mappers/menu";
import { buildDepartmentStatsQuery, type DepartmentStatsResult } from "@/lib/shoptet/queries/departments";
import { MenuDocument } from "@/lib/shoptet/queries/menu";
import { ShopLayoutDocument } from "@/lib/shoptet/queries/shop";

/**
 * Header + footer data, cached with the fetch cache (tags `menu`, `shop`, `category:<root>`).
 * Three queries, together about 640 points per regeneration, 0 on a cache hit.
 */
export const getLayoutData = cache(async (locale: string = DEFAULT_LOCALE): Promise<LayoutData> => {
  const lang = locale === DEFAULT_LOCALE ? undefined : locale;
  const opts = { lang, revalidate: REVALIDATE.content };
  const [menuRes, shopRes] = await Promise.all([
    headlessQuery(MenuDocument, {}, { ...opts, tags: [TAGS.menu] }),
    headlessQuery(ShopLayoutDocument, {}, { ...opts, tags: [TAGS.shop] }),
  ]);
  const menus = mapMenus(menuRes);
  const bare = mapDepartments(menus.header, CATALOG_WHITELIST);

  let stats: DepartmentStatsResult = {};
  try {
    stats = await headlessQuery(
      buildDepartmentStatsQuery(
        bare.map((d) => d.slug),
        bare.flatMap((d) => d.children.map((c) => c.slug)),
      ),
      {},
      { lang, revalidate: REVALIDATE.catalog, tags: [TAGS.menu, ...bare.map((d) => categoryTag(d.slug))] },
    );
  } catch (err) {
    // Counts and featured products are decoration; the menu still works without them.
    console.warn("[layout] department stats failed:", err instanceof Error ? err.message : err);
  }

  return {
    departments: mapDepartments(menus.header, CATALOG_WHITELIST, stats),
    footer: menus.footer,
    information: menus.information,
    shop: mapShopInfo(shopRes.shop),
  };
});
