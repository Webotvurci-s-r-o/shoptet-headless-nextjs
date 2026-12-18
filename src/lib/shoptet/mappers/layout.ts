import { compareMoney } from "@/lib/domain/money";
import { worldOf } from "@/config/catalog";
import type { MenuItem } from "@/lib/domain/category";
import type { CookieNotice, Department, DepartmentLink, FeaturedProduct, ShopInfo } from "@/lib/domain/layout";
import type { ShopLayoutQuery } from "../gql/graphql";
import { type DepartmentStatsResult, type StatsEntry, type StatsFeaturedNode, newAlias, statsAlias } from "../queries/departments";
import { mapImage, mapMoney, pathOf } from "./common";

function count(entry: StatsEntry | null | undefined): number | null {
  return entry ? entry.pageInfo.totalCount : null;
}

function featured(entry: StatsEntry | null | undefined): FeaturedProduct | null {
  const node = entry?.edges?.[0]?.node;
  if (!node) return null;
  const price = mapMoney(node.priceRange.min);
  const first = node.variants?.edges[0]?.node.price;
  const from = first?.discount && compareMoney(mapMoney(first.current), price) === 0 ? mapMoney(first.discount.from) : null;
  return {
    name: node.name,
    path: pathOf(node.url, "/"),
    image: mapImage(node.image, node.name),
    price,
    originalPrice: from,
  };
}

function node(n: StatsFeaturedNode): FeaturedProduct {
  return { name: n.name, path: pathOf(n.url, "/"), image: mapImage(n.image, n.name), price: mapMoney(n.priceRange.min) };
}

function freshOf(entry: StatsEntry | null | undefined): FeaturedProduct[] {
  return (entry?.edges ?? []).slice(0, 3).map((e) => node(e.node));
}

function brandsOf(entry: StatsEntry | null | undefined, href: string): Department["brands"] {
  const values = entry?.filters?.brands?.values ?? [];
  return [...values]
    .sort((a, b) => b.productCount - a.productCount)
    .slice(0, 6)
    .map((b) => ({ name: b.label, href: `${href}?brands=${encodeURIComponent(b.id)}` }));
}

function link(item: MenuItem, stats: DepartmentStatsResult): DepartmentLink {
  const slug = item.slug ?? "";
  return { title: item.title, slug, href: item.href, image: item.image, count: count(stats[statsAlias(slug)]) };
}

/**
 * Header departments in whitelist order. Menu items outside the whitelist are dropped,
 * whitelisted categories missing from the menu are skipped (nothing to link to).
 */
export function mapDepartments(
  header: readonly MenuItem[],
  whitelist: readonly string[],
  stats: DepartmentStatsResult = {},
): Department[] {
  const out: Department[] = [];
  for (const slug of whitelist) {
    const item = header.find((i) => i.kind === "CATEGORY" && i.slug === slug);
    const world = worldOf(slug);
    if (!item || !world) continue;
    out.push({
      ...link(item, stats),
      world,
      children: item.children.filter((c) => c.kind === "CATEGORY" && c.slug).map((c) => link(c, stats)),
      featured: featured(stats[statsAlias(slug)]),
      fresh: freshOf(stats[newAlias(slug)]),
      brands: brandsOf(stats[statsAlias(slug)], item.href),
    });
  }
  return out;
}

function plain(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cookie notice HTML from the admin → plain text around its first link (the admin escapes quotes oddly). */
export function mapCookieNotice(c: ShopLayoutQuery["shop"]["cookieSettings"]): CookieNotice | null {
  if (!c.showNotice) return null;
  const html = typeof c.notice === "string" ? c.notice : "";
  const m = /<a\b[^>]*?\bhref=\\?"([^"\\]+)\\?"[^>]*>([\s\S]*?)<\/a>/i.exec(html);
  const href = m?.[1] ?? "";
  const safe = href.startsWith("/") || href.startsWith("https://");
  if (!m || !safe) {
    return { text: plain(m ? html.replace(m[0], m[2] ?? "") : html), link: null, after: "", showReject: c.showRejectAllButton, ttlDays: c.consentTtlDays };
  }
  return {
    text: plain(html.slice(0, m.index)),
    link: { text: plain(m[2] ?? ""), href },
    after: plain(html.slice(m.index + m[0].length)),
    showReject: c.showRejectAllButton,
    ttlDays: c.consentTtlDays,
  };
}

export function mapShopInfo(shop: ShopLayoutQuery["shop"]): ShopInfo {
  return {
    title: shop.title,
    url: shop.url,
    email: shop.contact?.email ?? null,
    phone: shop.contact?.phone ?? null,
    cookies: mapCookieNotice(shop.cookieSettings),
  };
}
