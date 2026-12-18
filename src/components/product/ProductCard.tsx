import { nbsp } from "@/lib/typography";
import { getDictFor, toLocale } from "@/i18n";
import Link from "next/link";
import { Availability } from "@/components/ui/Availability";
import type { FlagKind } from "@/components/ui/Flag";
import { Price } from "@/components/ui/Price";
import { ProductImage } from "@/components/ui/ProductImage";
import { worldOf, type World } from "@/config/catalog";
import { getProductStoryByName } from "@/lib/content/product-story";
import { guessPickKind } from "@/lib/domain/variant-pick";
import { formatMoney } from "@/lib/domain/money";
import { discountPercentOf, lowestPrice30d } from "@/lib/domain/pricing";
import type { ProductCard as ProductCardData } from "@/lib/domain/product";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { sizeFavoritePick, type SizeStock } from "@/lib/catalog/size-filter";
import { MorphSlot } from "./MorphSlot";
import { claimMorph } from "./morph-claim";
import { QuickAdd } from "./QuickAdd";
import { VariantQuickAdd } from "./VariantQuickAdd";

interface Props {
  /** Forces the morph name on or off (the caller already decided who owns it); default: first card of the product in this render. */
  morph?: boolean;
  product: ProductCardData;
  /** Department colour; defaults to the one of the product's first path segment. */
  world?: World;
  lang: string;
  /** Above-the-fold cards load eagerly. */
  priority?: boolean;
  sizes?: string;
  /** Size picked in the category filter; the PDP preselects it (`?size=`). */
  size?: string | null;
  /** Stock of that size on this product (variant to add, availability); null when unknown. */
  sizeStock?: SizeStock | null;
  /** Variant saved with the favourite: the link preselects it (`?variant=<id>`) and its label is shown. */
  pick?: { id: string; label: string; image?: ProductCardData["image"]; availability?: ProductCardData["availability"] } | null;
}

const CARD_SIZES = "(min-width: 1280px) 26vw, (min-width: 768px) 36vw, 54vw";

/** One visible flag: sale beats Výprodej beats Novinka beats Tip. */
function pickFlag(p: ProductCardData, saleLabel: string): { kind: FlagKind; label: string } | null {
  if (p.originalPrice) {
    // Percent from the real prices (API rounds down: 22.7 % showed as 22 %).
    const percent = discountPercentOf(p.originalPrice, p.price);
    return { kind: "sale", label: percent ? `−${percent} %` : saleLabel };
  }
  const byCode = (code: string) => p.flags.find((f) => f.code === code);
  const custom = byCode("custom1");
  if (custom) return { kind: "sale", label: custom.name };
  const fresh = byCode("new");
  if (fresh) return { kind: "new", label: fresh.name };
  const tip = byCode("tip");
  if (tip) return { kind: "tip", label: tip.name };
  return null;
}

/**
 * Listing card (category, search, homepage). Server component; the only client part is QuickAdd.
 * The whole card is one link (stretched on the title); "+" sits above it for products without variants.
 */
export async function ProductCard({ product: p, world, lang, priority = false, sizes = CARD_SIZES, size = null, sizeStock = null, pick = null, morph }: Props) {
  const cs = getDictFor(toLocale(lang));
  const flag = pickFlag(p, cs.catalog.sale);
  const w = world ?? worldOf(p.path.split("/")[1]);
  // Product URLs are flat, so the department can be unknown here: fall back to the product story's world.
  const pickWorld = w ?? (p.hasVariants ? getProductStoryByName(p.name)?.world : null);
  // A saved variant brings its own photo and stock; the product-level ones describe a different variant.
  const image = pick?.image ?? p.image;
  const availability = pick?.availability ?? p.availability;
  const soldOut = availability?.type === "SOLD_OUT" || availability?.type === "UNAVAILABLE";
  const sizeOut = Boolean(size && sizeStock && !sizeStock.available);
  const priced = p.price.amount !== p.priceMax.amount;
  const canAdd = p.isOrderable && !soldOut && !sizeOut && Boolean(p.quickVariantId || p.hasVariants);
  const lowest = lowestPrice30d(p.originalPrice, p.price);
  return (
    <article data-world={w} data-product-card="" data-hood-src="headless:CategoryProducts,headless:HomeFeature,headless:SearchCards" data-morph-path={p.path} className="group relative flex min-w-0 flex-col gap-3">
      <div className="relative">
        <MorphSlot path={p.path} named={morph ?? claimMorph(p.path)}>
          <ProductImage image={image} macro={pick ? null : (p.macro ?? null)} fit={p.fit} sizes={sizes} priority={priority} />
        </MorphSlot>
        {/* Outside the morphed photo, so the badge does not fly (and blur) along in the view transition. */}
        {flag ? (
          <span
            data-testid="card-flag"
            data-kind={flag.kind}
            className={`pointer-events-none absolute left-3 top-3 z-5 text-fine font-semibold ${flag.kind === "sale" ? "text-sale" : "text-ink"}`}
          >
            {flag.label}
          </span>
        ) : null}
        <FavoriteButton slug={p.slug} name={p.name} pick={pick ? { id: pick.id, label: pick.label } : sizeFavoritePick(size, sizeStock)} />
        {/* Taška+ (bottom right of the photo): adds at once, or slides the size row up over the photo edge. */}
        {canAdd ? (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-[3] flex flex-col items-end [&>*]:pointer-events-auto">
            {p.quickVariantId ? <QuickAdd variantId={p.quickVariantId} name={p.name} /> : null}
            {p.hasVariants ? (
              <VariantQuickAdd slug={p.slug} name={p.name} lang={lang} guess={guessPickKind(pickWorld)} sizeAdd={size && sizeStock ? { id: sizeStock.variantId, label: size } : pick?.label ? { id: pick.id, label: pick.label } : null} />
            ) : null}
          </div>
        ) : null}
      </div>
      {/* Inner padding: edge-to-edge grids put the price of one card right next to the name of the next. */}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 px-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h3 className="min-w-0 flex-[1_1_8rem] text-title-s text-pretty">
            <Link
              href={pick ? `${p.path}?variant=${encodeURIComponent(pick.id)}` : size && p.hasVariants ? `${p.path}?size=${encodeURIComponent(size)}` : p.path}
              className="no-underline after:absolute after:inset-0 after:z-[1] after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-accent"
            >
              {nbsp(p.name)}
            </Link>
          </h3>
          <div className="ml-auto flex shrink-0 flex-wrap items-baseline justify-end gap-x-2 text-sm tabular-nums">
            {priced ? <span className="text-ink-3">{cs.catalog.fromPrice}</span> : null}
            <Price price={p.price} from={p.originalPrice} lang={lang} />
          </div>
        </div>
        {p.materialLine ? (
          <p className="text-fine text-ink-2" data-testid="card-material">
            {p.materialLine}
          </p>
        ) : null}
        {pick?.label ? (
          <p className="text-fine text-ink-2" data-testid="card-variant">
            {pick.label}
          </p>
        ) : null}
        {lowest ? (
          <p className="text-fine leading-snug text-ink-3" data-testid="card-lowest-price">
            {cs.catalog.lowest30(formatMoney(lowest, lang))}
          </p>
        ) : null}
        {/* Availability stays only where it changes the decision: sold out, a sold-out size, a delivery wait. */}
        {sizeOut && size ? (
          <span data-testid="size-sold-out" className="text-sm font-medium text-ink-3">{cs.catalog.sizeSoldOut(size)}</span>
        ) : availability && availability.type !== "IN_STOCK" ? (
          <Availability type={availability.type} label={availability.label} />
        ) : null}
        {pick && soldOut ? (
          <Link
            href={`${p.path}?variant=${encodeURIComponent(pick.id)}`}
            data-testid="card-watch"
            className="relative z-[2] min-h-tap content-center text-sm font-medium text-ink underline underline-offset-4"
          >
            {cs.favorites.watch}
          </Link>
        ) : null}
      </div>
    </article>
  );
}
