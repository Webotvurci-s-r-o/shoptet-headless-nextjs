import type { Breadcrumb } from "./product";

export interface SubcategoryLink {
  name: string;
  slug: string;
  path: string;
  /** CDN image (`orig`), null when the category has none. */
  image: string | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  path: string;
  descriptionHtml: string | null;
  secondDescriptionHtml: string | null;
  image: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  subcategories: SubcategoryLink[];
  /** Ends with the category itself. */
  breadcrumbs: Breadcrumb[];
}

export type MenuItemKind = "CATEGORY" | "ARTICLE" | "ARTICLE_SECTION" | "EXTERNAL_LINK" | "BRANDS" | "OTHER";

export interface MenuItem {
  title: string;
  /** Link target: site path ("/obleceni/") or absolute URL for external links. */
  href: string;
  /** indexName; null for external links. */
  slug: string | null;
  kind: MenuItemKind;
  external: boolean;
  openInNewTab: boolean;
  /** Category thumbnail (nested items only), null when none is uploaded. */
  image: string | null;
  children: MenuItem[];
}

export interface Menus {
  header: MenuItem[];
  footer: MenuItem[];
  information: MenuItem[];
}
