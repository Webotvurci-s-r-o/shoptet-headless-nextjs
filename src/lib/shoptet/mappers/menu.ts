import type { MenuItem, MenuItemKind, Menus } from "@/lib/domain/category";
import type { MenuQuery } from "../gql/graphql";

interface ApiMenuItem {
  title: string;
  url: string | null;
  indexName: string | null;
  type: string;
  openInNewTab: boolean;
  imageUrl?: string | null;
  items?: ApiMenuItem[] | null;
}

/** Last non-empty path segment: "/clanky/jak-nakupovat/" gives "jak-nakupovat". */
function slugFromUrl(url: string): string | null {
  const path = url.split(/[?#]/)[0] ?? "";
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? null;
}

/**
 * The API leaves `url` null on nested items and `indexName` null in footer/information groups,
 * so the link is rebuilt from whichever of the two is there.
 */
export function mapMenuItem(i: ApiMenuItem): MenuItem {
  const external = i.type === "EXTERNAL_LINK";
  const slug = external ? null : (i.indexName ?? (i.url ? slugFromUrl(i.url) : null));
  let href: string;
  if (external) href = i.url ?? "#";
  else if (i.url && i.url.startsWith("/")) href = i.url;
  else href = slug ? `/${slug}/` : "/";
  return {
    title: i.title,
    href,
    slug,
    kind: i.type as MenuItemKind,
    external,
    openInNewTab: i.openInNewTab,
    image: i.imageUrl ?? null,
    children: (i.items ?? []).map(mapMenuItem),
  };
}

export function mapMenus(m: MenuQuery): Menus {
  return {
    header: m.header.map(mapMenuItem),
    footer: m.footer.map(mapMenuItem),
    information: m.information.map(mapMenuItem),
  };
}
