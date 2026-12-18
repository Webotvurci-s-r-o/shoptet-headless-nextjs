import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import type { Department } from "@/lib/domain/layout";
import { IconLink } from "@/components/ui/IconButton";
import { BagCount } from "./BagCount";
import { FavCount } from "./FavCount";
import { Logo } from "./Logo";
import { MegaMenu } from "./MegaMenu";
import { MobileMenu, type ShopLinks } from "./MobileMenu";
import { SearchOverlay } from "./SearchOverlay";

/** Sticky header (V5-3): departments left, logo centred, tools right; always paper on a hairline. Static (no cookies); the bag count hydrates from /api/cart/count. */
export async function Header({ departments, shopLinks }: { departments: Department[]; shopLinks: ShopLinks }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  // One featured product per department for the empty search sheet ("Teď ve výloze").
  const showcase = departments.flatMap((d) => (d.featured ? [{ ...d.featured, world: d.world }] : [])).slice(0, 4);
  return (
    <header
      data-hood-src="headless:Menu,headless:ShopLayout,headless:DepartmentStats"
      className="sticky top-0 z-50 border-b border-line bg-paper"
      style={{ viewTransitionName: "site-header" }}
    >
      <div className="container-shop grid h-header grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex min-w-0 items-center">
          <MobileMenu departments={departments} shopLinks={shopLinks} />
          <MegaMenu departments={departments} />
        </div>
        <Logo />
        <div className="flex items-center justify-end gap-1 min-[40rem]:gap-2">
          <SearchOverlay showcase={showcase} departments={departments.map(({ slug, title, href, world }) => ({ slug, title, href, world }))} />
          <IconLink icon="heart" label={cs.favorites.headerLabel} href={localePath(locale, "/oblibene/")} prefetch={false} className="max-[40rem]:hidden" data-testid="fav-link" iconClassName="size-6" stroke={1.5}>
            <FavCount />
          </IconLink>
          <BagCount href={localePath(locale, "/kosik/")} />
        </div>
      </div>
    </header>
  );
}
