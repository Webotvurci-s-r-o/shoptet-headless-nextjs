import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import Link from "next/link";
import { HoodLink } from "@/components/hood/HoodLink";
import { AGENCY_NAME, agencyOfferUrlFor, agencyUrlFor } from "@/config/agency";
import { FOOTER_ABOUT_TITLE, FOOTER_HIDDEN_PATHS, SHOP_CONTACT } from "@/config/shop";
import type { MenuItem } from "@/lib/domain/category";
import type { Department } from "@/lib/domain/layout";
import { NewsletterForm } from "@/components/newsletter/NewsletterForm";
import { HideOnHome } from "./HideOnHome";
import { CookieSettingsButton } from "./CookieSettingsButton";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageSwitch } from "./LanguageSwitch";
import { nbsp } from "@/i18n/typo";

interface Props {
  departments: Department[];
  information: MenuItem[];
  footer: MenuItem[];
}

const SHOPTET_PREMIUM_URL = "https://www.shoptetpremium.cz/?utm_source=footer&utm_medium=link&utm_campaign=create_by_shoptet";

const SOURCE_CODE_URL = "https://github.com/Webotvurci-s-r-o/shoptet-headless-nextjs";

// 44 px tap target on touch, a denser 32 px row on desktop.
const LINK = "tap-target inline-flex min-h-tap items-center no-underline hover:underline min-[56rem]:min-h-8";

function MenuLink({ item }: { item: MenuItem }) {
  return item.external ? (
    <a href={item.href} className={LINK} {...(item.openInNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {item.title}
    </a>
  ) : (
    <Link href={item.href} className={LINK} prefetch={false}>
      {item.title}
    </Link>
  );
}

function Column({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h2 className="text-meta font-semibold text-ink-2">{title}</h2>
      <ul className="mt-1 text-meta">{children}</ul>
    </div>
  );
}

/**
 * Footer (v5 section 6.10): paper, claim + newsletter (not on home), 4 text columns, switches, big wordmark, colophon.
 * Below it the paper strip of the agency that built the demo, always the last element of the page.
 */
export async function Footer({ departments, information, footer }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  // "O nás" is about the shop, not about buying: it moves from the information menu to the "Obchod" column.
  const aboutLinks = information.filter((i) => FOOTER_ABOUT_TITLE.test(i.title));
  const buyLinks = information.filter((i) => !FOOTER_ABOUT_TITLE.test(i.title));
  const seen = new Set(information.map((i) => i.href));
  const shopLinks = [...aboutLinks, ...footer.filter((i) => !seen.has(i.href) && !FOOTER_HIDDEN_PATHS.includes(i.href))];
  return (
    <footer data-hood-src="headless:Menu,headless:ShopLayout" className="mt-auto overflow-hidden pb-[var(--hood-bar-h,0px)] [container-type:inline-size]">
      <div className="border-t border-line bg-paper pt-8 text-ink">
        <HideOnHome>
          <div className="container-shop grid gap-x-12 gap-y-6 pb-8 min-[56rem]:grid-cols-2 min-[56rem]:items-start">
            <p className="font-display text-display-s">{nbsp(cs.layout.footerLine)}</p>
            <div className="relative">
              <NewsletterForm compact />
            </div>
          </div>
        </HideOnHome>
        <div className="container-shop grid grid-cols-2 gap-x-6 gap-y-6 border-t border-line pt-6 min-[56rem]:grid-cols-4">
          <Column title={cs.layout.departments}>
            {departments.map((d) => (
              <li key={d.slug}>
                <Link href={d.href} className={LINK}>
                  {d.title}
                </Link>
              </li>
            ))}
          </Column>
          <Column title={cs.layout.footerShopping}>
            {buyLinks.map((i) => (
              <li key={i.href}>
                <MenuLink item={i} />
              </li>
            ))}
          </Column>
          <Column title={cs.layout.footerShop}>
            {shopLinks.map((i) => (
              <li key={i.href}>
                <MenuLink item={i} />
              </li>
            ))}
            <li>
              <CookieSettingsButton className={`${LINK} cursor-pointer`} />
            </li>
            <li>
              <Link href={localePath(locale, "/prohlaseni-o-pristupnosti/")} className={LINK} prefetch={false}>
                {cs.layout.footerA11y}
              </Link>
            </li>
            <li>
              <Link href={localePath(locale, "/pravidla-zverejnovani-recenzi/")} className={LINK} prefetch={false}>
                {cs.layout.footerReviews}
              </Link>
            </li>
          </Column>
          <Column title={cs.layout.footerContact} className="col-span-2 min-[56rem]:col-span-1">
            <li>
              <a href={`mailto:${SHOP_CONTACT.email}`} className={LINK}>
                {SHOP_CONTACT.email}
              </a>
            </li>
            <li className="py-1 text-ink-2">{SHOP_CONTACT.address.join(", ")}</li>
            <li className="py-1 text-ink-2">{locale === "en" ? SHOP_CONTACT.hoursEn : SHOP_CONTACT.hours}</li>
          </Column>
        </div>
        <div className="container-shop mt-6 flex flex-wrap items-center gap-x-6 text-meta">
          <ThemeToggle className="no-underline hover:underline" />
          <LanguageSwitch testId="footer-lang-switch" />
        </div>
        <div className="container-shop mt-6 border-t border-line pb-5 pt-4">
          <p aria-hidden="true" data-testid="footer-wordmark" className="font-display select-none text-[clamp(4rem,2rem+14vw,12rem)] leading-[0.9] tracking-[-0.03em] text-ink">
            {cs.layout.brand}
          </p>
          <p data-testid="colophon" className="mt-4 max-w-[64ch] text-caption text-ink-3">
            {nbsp(cs.layout.colophon)}
          </p>
        </div>
      </div>
      <div data-testid="agency-strip" className="border-t border-line bg-paper text-ink">
        <div className="container-shop flex flex-col gap-3 py-4 min-[56rem]:flex-row min-[56rem]:items-center min-[56rem]:gap-8">
          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-0.5 text-caption text-ink-3 min-[72rem]:flex-row min-[72rem]:items-center min-[72rem]:justify-between min-[72rem]:gap-6">
              <p>
                © {new Date().getFullYear()} {AGENCY_NAME}
              </p>
              <p id="signature" data-testid="signature" className="flex flex-none flex-wrap items-center gap-x-2 gap-y-1">
                <a href={SHOPTET_PREMIUM_URL} target="_blank" rel="noopener" className="sig-link inline-flex items-center gap-2 max-[72rem]:min-h-tap no-underline hover:underline">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/shoptet-premium-logo.svg" width={17} height={17} alt="" className="sig-logo" />
                  {cs.layout.signatureCreated}
                  <span className="sr-only"> {cs.layout.agencyNewTab}</span>
                </a>
                <span aria-hidden="true">&amp;</span>
                <a
                  href={agencyUrlFor("footer-signature", undefined, locale)}
                  target="_blank"
                  rel="noopener"
                  data-testid="signature-agency"
                  className="sig-link sig-agency inline-flex items-center gap-2 max-[72rem]:min-h-tap no-underline hover:underline"
                >
                  <span className="sig-icon" aria-hidden="true" />
                  {AGENCY_NAME}
                  <span className="sr-only"> {cs.layout.agencyNewTab}</span>
                </a>
              </p>
            </div>
          </div>
          <a
            href={SOURCE_CODE_URL}
            target="_blank"
            rel="noopener"
            data-testid="footer-source"
            className="inline-flex min-h-tap flex-none items-center justify-start text-meta text-ink-2 no-underline hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {cs.layout.footerSource}
            <span className="sr-only"> {cs.layout.agencyNewTab}</span>
          </a>
          <HoodLink className="inline-flex min-h-tap flex-none items-center justify-center rounded-control px-3 text-meta text-ink-2 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
          <a
            href={agencyOfferUrlFor("footer", undefined, locale)}
            target="_blank"
            rel="noopener"
            data-testid="agency-cta"
            className="inline-flex min-h-tap flex-none items-center justify-center rounded-control bg-ink px-5 text-meta font-semibold text-paper no-underline hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {cs.layout.agencyCta}
            <span className="sr-only"> {cs.layout.agencyNewTab}</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
