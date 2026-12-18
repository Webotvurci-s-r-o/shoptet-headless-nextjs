import Link from "next/link";
import { Img } from "@/components/ui/Img";
import { Price } from "@/components/ui/Price";
import { ProductImage } from "@/components/ui/ProductImage";
import { TonePanel } from "@/components/ui/TonePanel";
import { toneOfScene } from "@/config/tones";
import { HOME_SCENE } from "@/content/home-scene";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { addMoney, formatMoney, type Money } from "@/lib/domain/money";
import type { SceneItemData } from "@/lib/home/server";
import { nbsp } from "@/lib/typography";
import { AgencySignature } from "./AgencySignature";
import { BuyScene } from "./BuyScene";
import { SceneSpots, type SpotData } from "./SceneSpots";
import "./home.css";

/**
 * Hero of the homepage (design v5 §6.1): the scene photo takes 8/12 from the edge, the tone panel (colour of the
 * blanket) 4/12 with the title, the list of things and "Nakoupit scénu". Text never lies on the photo. The photo is
 * the LCP element (priority, AVIF/WebP through Img); on a phone it is a 4:5 crop with the panel and a rail of the
 * things below it, so the title and the first products are above the fold.
 */
export async function HomeScene({ items }: { items: SceneItemData[] }) {
  const locale = await pageLocale();
  const lang = locale === "en" ? "en" : "cs";
  const cs = getDictFor(locale);
  const scene = HOME_SCENE;
  const tone = toneOfScene(scene.id);
  const orderable = items.filter((i) => i.available);
  const total = orderable.reduce<Money | null>((sum, i) => (sum ? addMoney(sum, i.price) : i.price), null);
  const spots: SpotData[] = items.map((i) => ({
    name: i.product.name,
    path: i.product.path,
    image: i.product.image ? { src: i.product.image.src, alt: i.product.image.alt, width: i.product.image.width ?? null, height: i.product.image.height ?? null } : null,
    price: formatMoney(i.price, locale),
    variantId: i.variantId,
    available: i.available,
    x: i.x,
    y: i.y,
    mx: i.mx,
  }));
  return (
    <section data-testid="hero" data-scene="" data-hood-src="headless:HomeFeature" aria-labelledby="hero-title" className="home-scene" style={{ "--fx": `${scene.mobileFocusX}%` } as React.CSSProperties}>
      <div className="home-scene__fig">
        <div data-scene-photo="" className="home-scene__photo">
          <Img
            src={scene.src}
            alt={scene.alt[lang]}
            width={scene.width}
            height={scene.height}
            sizes="(min-width: 56rem) 67vw, 100vw"
            quality={75}
            priority
            fetchPriority="high"
            className="home-scene__img"
          />
        </div>
        <SceneSpots spots={spots} />
      </div>
      <TonePanel tone={tone} className="home-scene__panel">
        <div>
          <h1 id="hero-title" className="home-scene__title font-display">
            {nbsp(scene.title[lang])}
          </h1>
          <p className="home-scene__lead">{nbsp(scene.lead[lang])}</p>
        </div>
        <ul className="home-scene__rail" aria-label={cs.home.sceneItems} data-testid="scene-rail">
          {items.map((i) => (
            <li key={i.variantId}>
              <Link href={i.product.path} className="home-scene__mini">
                <ProductImage image={i.product.image} fit="contain" ratio="4 / 5" sizes="160px" />
                <span>{nbsp(i.product.name)}</span>
                <span className="tabular-nums">{formatMoney(i.price, locale)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div>
          <ol className="home-scene__list" aria-label={cs.home.sceneItems} data-testid="scene-list">
            {items.map((i, n) => (
              <li key={i.variantId} data-row={n} style={{ "--n": n } as React.CSSProperties}>
                <Link href={i.product.path}>{nbsp(i.product.name)}</Link>
                {i.available ? <Price price={i.price} lang={locale} className="tabular-nums" /> : <span>{cs.home.cornerSoldOut}</span>}
              </li>
            ))}
          </ol>
          {total ? <BuyScene variantIds={orderable.map((i) => i.variantId)} label={cs.home.sceneBuy(formatMoney(total, locale))} /> : null}
          <AgencySignature />
        </div>
      </TonePanel>
    </section>
  );
}
