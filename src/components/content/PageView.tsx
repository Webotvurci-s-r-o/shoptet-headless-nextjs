import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { currencyOf } from "@/i18n/locale";
import type { ReactNode } from "react";
import { CookieSettingsButton } from "@/components/layout/CookieSettingsButton";
import { Container } from "@/components/ui/Container";
import { DEFAULT_PAGE_CONFIG, PAGE_CONFIG, ABOUT_SCENES } from "@/config/content";
import { freeShippingFrom } from "@/config/delivery";
import { editorialImage } from "@/content/editorial";
import type { CheckoutOptions } from "@/lib/cart/options";
import { dropContactDuplicates, splitSections } from "@/lib/content/blocks";
import { buildShippingCards, dropAllTables } from "@/lib/content/shipping";
import type { MenuItem } from "@/lib/domain/category";
import type { ContentPage } from "@/lib/domain/content";
import { formatMoney } from "@/lib/domain/money";
import { Breadcrumbs } from "./Breadcrumbs";
import { BrandRow } from "./blocks/BrandRow";
import { ContactCard } from "./blocks/ContactCard";
import { Scene } from "./blocks/Scene";
import { ShippingCards } from "./blocks/ShippingCards";
import { Toc } from "./blocks/Toc";
import { Cover } from "./Cover";
import { InfoNav } from "./InfoNav";
import { Prose } from "./Prose";

interface Props {
  page: ContentPage;
  information: MenuItem[];
  /** Shipping and payment methods from REST (only the shipping page uses them). */
  options?: CheckoutOptions | null;
  /** Brand names of the shop (only "O nás" uses them). */
  brands?: string[];
}

/**
 * Information page: header with a small cover photo, information menu as chips, a centred 38 rem text column.
 * Pages with a template in src/config/content.ts get their own blocks (cards, scenes, brands, contact, contents).
 */
export async function PageView({ page, information, options = null, brands = [] }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const cfg = PAGE_CONFIG[page.indexName] ?? DEFAULT_PAGE_CONFIG;
  const headerScene = editorialImage(cfg.scene);
  const sections = splitSections(page.html);
  const prose = (html: string, key: string | number) => (html.trim() ? <Prose key={key} html={html} className="max-w-none" /> : null);

  let wide: ReactNode = null;
  let body: ReactNode;
  if (cfg.template === "about") {
    const parts: ReactNode[] = [];
    sections.forEach((s, i) => {
      parts.push(prose(s.html, `s${i}`));
      const scene = ABOUT_SCENES[i - 1];
      if (scene) parts.push(<Scene key={`sc${i}`} id={scene} />);
      if (i === 3) parts.push(<BrandRow key="brands" brands={brands} />);
    });
    if (sections.length < 4) parts.push(<BrandRow key="brands" brands={brands} />);
    body = parts;
  } else if (cfg.template === "shipping") {
    const cards = buildShippingCards(options, cs.content.shippingFreePrice, locale);
    wide = (
      <ShippingCards
        shipping={cards.shipping}
        payments={cards.payments}
        freeFrom={formatMoney(freeShippingFrom(currencyOf(locale)), locale, { marketing: true })}
      />
    );
    body = prose(dropAllTables(page.html), "p");
  } else if (cfg.template === "contact") {
    const [lead, ...rest] = sections;
    wide = <ContactCard />;
    body = [prose(lead?.html ?? "", "lead"), prose(dropContactDuplicates(rest.map((s) => s.html).join("")), "rest")];
  } else if (cfg.template === "legal") {
    wide = <Toc sections={sections} />;
    body = prose(sections.map((s) => s.html).join(""), "p");
  } else {
    body = prose(sections.map((s) => s.html).join(""), "p");
  }

  return (
    <main className="flex-1" data-route-type="page" data-template={cfg.template}>
      <header className="relative overflow-hidden border-b border-line" data-world={cfg.world}>
        <Container className="relative grid items-center gap-6 pt-5 pb-8 min-[56rem]:grid-cols-[minmax(0,1fr)_20rem] min-[56rem]:gap-14 min-[56rem]:pb-12">
          <div>
            <Breadcrumbs items={[{ name: page.title, path: null }]} />
            <h1 className="mt-4 max-w-4xl text-display-l text-balance">{page.title}</h1>
          </div>
          {headerScene ? (
            <div className="hidden min-[40rem]:block" aria-hidden="true">
              <Cover world={cfg.world} image={{ src: headerScene.src, alt: "", width: headerScene.width, height: headerScene.height }} sizes="320px" priority className="aspect-3/2 rounded-photo" />
            </div>
          ) : null}
        </Container>
      </header>
      <Container className="pt-5 min-[56rem]:pt-8">
        <InfoNav items={information} current={page.path} />
      </Container>
      <Container className="py-10 min-[56rem]:py-section">
        {wide ? <div className="mx-auto mb-2 max-w-4xl">{wide}</div> : null}
        <div className="mx-auto min-w-0 max-w-[38rem]">
          {body}
          {page.path === "/cookies/" ? (
            <CookieSettingsButton className="mt-8 inline-flex min-h-tap cursor-pointer items-center rounded-control border border-line px-5 font-semibold hover:bg-hover" />
          ) : null}
        </div>
      </Container>
    </main>
  );
}
