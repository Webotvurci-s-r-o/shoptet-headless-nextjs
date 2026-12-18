import type { World } from "@/config/catalog";
import type { Image } from "./image";
import type { MenuItem } from "./category";
import type { Money } from "./money";

/** Product shown in a lit case (megamenu, hero placeholder). */
export interface FeaturedProduct {
  name: string;
  path: string;
  image: Image | null;
  price: Money;
  /** Strikethrough price when the shown price is discounted (featured products only). */
  originalPrice?: Money | null;
}

/** Featured product as the search sheet shows it: with the department's world for the case colour. */
export interface ShowcaseProduct extends FeaturedProduct {
  world?: World;
}

export interface DepartmentLink {
  title: string;
  slug: string;
  href: string;
  /** Thumbnail from Shoptet, null until uploaded. */
  image: string | null;
  /** Product count, null when unknown. */
  count: number | null;
}

/** Whitelisted root category with its visual world (header, megamenu, hero). */
export interface Department extends DepartmentLink {
  world: World;
  children: DepartmentLink[];
  featured: FeaturedProduct | null;
  /** Up to 3 newest products of the department (megamenu "Nově"). */
  fresh: FeaturedProduct[];
  /** Brands sold in the department, biggest first (megamenu "Značky"). */
  brands: { name: string; href: string }[];
}

export interface CookieNotice {
  /** Plain text before the first link (HTML stripped). */
  text: string;
  /** First link in the notice (privacy page): its text, safe href and the text after it. */
  link: { text: string; href: string } | null;
  after: string;
  showReject: boolean;
  ttlDays: number;
}

export interface ShopInfo {
  title: string;
  url: string;
  email: string | null;
  phone: string | null;
  cookies: CookieNotice | null;
}

export interface LayoutData {
  departments: Department[];
  footer: MenuItem[];
  information: MenuItem[];
  shop: ShopInfo;
}
