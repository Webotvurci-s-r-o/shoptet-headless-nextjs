import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { Img as Image } from "@/components/ui/Img";
import type { ProductStory, Shot } from "@/lib/content/product-story";
import { sanitizeHtml } from "@/lib/content/sanitize";
import { imageUrl } from "@/lib/domain/image";
import { compositionBar } from "@/lib/domain/composition";
import type { ProductParameter, ProductRating, ProductReview, Variant } from "@/lib/domain/product";
import { variantLabel } from "@/lib/domain/variant-select";
import { shortColumnLabel } from "@/lib/domain/size-chart";
import { chartNumber, drawingMeasures, frontMeasures, garmentColumns } from "@/lib/domain/dimensions";
import { DimSizeSync } from "./DimSizeSync";
import { DimensionDrawing, type DimLabel } from "./DimensionDrawing";
import { CareIcon, PdpIcon } from "./icons";
import { AccordionItem } from "./Accordion";


function H2({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="font-display text-display-m text-balance">
      {children}
    </h2>
  );
}


/** Pull quote from a real customer review, below the description. */
async function PullQuote({ review }: { review: ProductReview | null | undefined }) {
  const cs = getDictFor(await pageLocale());
  const t = cs.pdp;
  const pl = await pageLocale();
  if (!review?.text) return null;
  return (
    <figure className="mt-10 max-w-[34ch]" data-testid="pdp-side-quote">
      {pl !== "cs" ? <p className="mb-2 text-fine text-ink-3" data-testid="review-lang">{t.reviewInCzech}</p> : null}
      <blockquote lang="cs" className="font-display text-title-l text-balance">„{review.text.trim()}“</blockquote>
      <figcaption className="mt-3 text-sm text-ink-2">{review.author ?? t.anonymous}</figcaption>
    </figure>
  );
}

/** "Detail, který dělá produkt": only when a real macro shot exists. */
export async function Highlight({ story, shot }: { story: ProductStory; shot: Shot | undefined }) {
  const h = story.highlight;
  if (!h || !shot) return null;
  return (
    <section data-hood-src="static" aria-labelledby="pdp-highlight" className="container-shop">
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:gap-10">
        <div className="relative aspect-[4/3] overflow-hidden rounded-photo bg-photo lg:aspect-auto lg:min-h-[28rem]">
          <Image
            src={imageUrl(shot.image.src, "orig")}
            alt={shot.image.alt}
            fill
            sizes="(min-width: 64rem) 58vw, 100vw"
            className="object-cover"
            style={{ objectPosition: `${h.focus[0] * 100}% ${h.focus[1] * 100}%` }}
          />
        </div>
        <div className="flex flex-col justify-center gap-4">
          <H2 id="pdp-highlight">{h.title}</H2>
          <p className="max-w-[46ch] text-[1.0625rem] leading-relaxed text-ink-2">{h.text}</p>
        </div>
      </div>
    </section>
  );
}

const BAR_TONES = ["bg-ink", "bg-accent", "bg-ink-3", "bg-line"];

/** What it is made of (a bar split by share, always 100 %) and how to look after it: the first accordion panel. */
export async function MaterialCare({ story, open }: { story: ProductStory; open?: boolean }) {
  const cs = getDictFor(await pageLocale());
  const t = cs.pdp;
  if (story.materials.length === 0 && story.care.length === 0 && !story.careNote) return null;
  const hasCare = story.care.length > 0 || Boolean(story.careNote);
  const bar = compositionBar(story.materials);
  return (
    <AccordionItem id="material" title={t.materialCare} open={open} testId="pdp-material" hoodSrc="static">
  <div className="flex flex-col gap-6">
    {story.materials.length > 0 ? (
      <div data-testid="pdp-composition">
        <h3 className="text-meta text-ink-3">{t.material}</h3>
        {bar ? (
          <div className="mt-3 flex h-2 gap-px overflow-hidden rounded-photo" role="img" aria-label={bar.map((m) => `${m.name} ${m.pct} %`).join(", ")}>
            {bar.map((m, i) => (
              <span key={m.name} data-composition-part={m.pct} className={BAR_TONES[i % BAR_TONES.length]} style={{ width: `${m.pct}%` }} />
            ))}
          </div>
        ) : null}
        <ul className="mt-3 flex flex-col gap-1">
          {story.materials.map((m, i) => (
            <li key={m.name} className="flex items-baseline gap-3">
              {bar && bar.length > 1 ? <span aria-hidden="true" className={`size-2 shrink-0 self-center rounded-[1px] ${BAR_TONES[i % BAR_TONES.length]}`} /> : null}
              <span>{m.name}</span>
              {m.pct != null && m.pct < 100 ? <span className="text-ink-2 tabular-nums">{m.pct} %</span> : null}
            </li>
          ))}
        </ul>
        {story.materialNote ? <p className="mt-3 max-w-[44ch] text-ink-2">{story.materialNote}</p> : null}
      </div>
    ) : null}
    {hasCare ? (
      <div>
        <h3 className="text-meta text-ink-3">{t.care}</h3>
        {story.care.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
            {story.care.map((c) => (
              <li key={c} className="flex items-center gap-2.5">
                <CareIcon symbol={c} className="size-8 shrink-0" />
                <span className="text-[15px] leading-snug">{t.careSymbols[c]}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {story.careNote ? <p className="mt-3 max-w-[44ch] text-ink-2">{story.careNote}</p> : null}
      </div>
    ) : null}
  </div>
    </AccordionItem>
  );
}

const DIM_ALT_ID = "pdp-dim-alt";

const norm = (s: string) => s.trim().toLowerCase();

/** Size chart with stock per size; inside a garment drawing its size cells are the radios that switch the dimensions. */
async function SizeChartTable({
  chart,
  stockBySize,
  pickName,
  defaultIndex,
}: {
  chart: NonNullable<ProductStory["sizeChart"]>;
  stockBySize: Map<string, boolean>;
  pickName: string | null;
  defaultIndex: number;
}) {
  const cs = getDictFor(await pageLocale());
  const t = cs.pdp;
  return (
    <div className="max-w-full min-w-0">
      <div className="max-w-full min-w-0 overflow-x-auto" data-testid="size-table-scroll">
      <table className="w-full text-left text-[15px] tabular-nums" data-testid="size-table">
        <thead>
          <tr className="border-b border-ink text-sm text-ink-2">
            <th scope="col" className="sticky left-0 bg-paper py-2 pr-3 align-bottom font-normal">{t.size}</th>
            {chart.columns.map((c) => (
              <th key={c} scope="col" className="py-2 pr-3 align-bottom font-normal leading-tight">
                {shortColumnLabel(c, { chest: t.circChest, waist: t.circWaist })}
              </th>
            ))}
            {stockBySize.size > 0 ? <th scope="col" className="py-2 text-right align-bottom font-normal">{t.inStockCol}</th> : null}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((r, i) => {
            const stock = stockBySize.get(norm(r.size));
            return (
              <tr key={r.size} className="border-b border-line">
                <th scope="row" className="sticky left-0 bg-paper py-1.5 pr-3 font-semibold">
                  {pickName ? (
                    <span className="dim-pick inline-flex">
                      <input
                        type="radio"
                        name={pickName}
                        id={`${pickName}-${i}`}
                        data-i={i}
                        defaultChecked={i === defaultIndex}
                        className="sr-only"
                        aria-label={`${t.drawingSize} ${r.size}`}
                      />
                      <label htmlFor={`${pickName}-${i}`}>{r.size}</label>
                    </span>
                  ) : (
                    r.size
                  )}
                </th>
                {r.values.map((v, j) => (
                  <td key={j} className="py-2.5 pr-3">{v}</td>
                ))}
                {stockBySize.size > 0 ? (
                  <td className="py-2.5 text-right">
                    {stock === undefined ? "" : stock ? <><PdpIcon name="check" className="ml-auto size-4.5 text-ok" /><span className="sr-only">{t.inStockValue}</span></> : <span className="text-ink-3">{t.soldOutValue}</span>}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <p className="mt-2 text-sm text-ink-3" data-testid="size-table-unit">{t.sizeUnitNote(chart.unit)}</p>
    </div>
  );
}

/**
 * Dimensions as a technical drawing over the front packshot (objects: width/depth and height from the
 * catalog; garments: chest and length per size from the size chart), then the remaining parameters.
 */
export async function Specs({
  open,
  story,
  parameters,
  variants,
  productName,
  locale,
  front,
}: {
  /** Opens the dimensions panel (when there is no material panel before it). */
  open?: boolean;
  story: ProductStory | null;
  parameters: ProductParameter[];
  variants: Variant[];
  productName: string;
  locale: string;
  /** Front packshot with its silhouette box; without it the section is a plain table. */
  front?: Shot | null;
}) {
  const cs = getDictFor(await pageLocale());
  const t = cs.pdp;
  const num = (n: number, d = 0) => n.toLocaleString(locale, { maximumFractionDigits: d });
  const cm = (n: number) => `${num(n, 1)} cm`;
  const dim = story?.dimensions;
  const chart = story?.sizeChart ?? null;
  const box = front?.box;

  // Object drawing (catalog dimensions) or garment drawing (size chart columns).
  let across: DimLabel | null = null;
  let up: DimLabel | null = null;
  let summary: string | null = null;
  let drawn = new Set<string>();
  const garment = chart ? garmentColumns(chart.columns) : null;
  const flatName = (c: string) => (/\bpas\b|waist/i.test(c) ? t.flatWaist : t.flatChest);
  const defaultIndex = chart ? Math.floor((chart.rows.length - 1) / 2) : 0;
  if (box && dim && (dim.w != null || dim.h != null)) {
    const m = frontMeasures(box, dim);
    const name = { w: t.width, d: t.depth } as const;
    if (m.across) across = { name: name[m.across.key], values: [cm(m.across.cm)] };
    if (m.up != null) up = { name: t.height, values: [cm(m.up)] };
    const parts = [dim.w, dim.h, dim.d].filter((v): v is number => v != null);
    if (parts.length >= 2) {
      summary = `${parts.map((v) => num(v, 1)).join(" × ")} cm`;
      drawn = new Set([t.width, t.height, t.depth].map(norm));
    }
  } else if (box && chart && garment && (garment.across != null || garment.up != null)) {
    // `flat`: the chart holds a circumference, the line drawn across the garment is half of it.
    const col = (i: number | null, flat = false): DimLabel | null => {
      if (i == null) return null;
      const values = chart.rows.map((r) => {
        const v = chartNumber(r.values[i]);
        return v == null ? String(r.values[i] ?? "") : `${num(flat ? v / 2 : v, 1)} ${chart.unit}`;
      });
      const name = (chart.columns[i] ?? "").replace(/\s*\(.*\)\s*$/, "");
      return { name: flat ? flatName(name) : name, values };
    };
    across = col(garment.across, true);
    up = col(garment.up);
  }
  const drawing = front && box && (across || up) ? { front, box } : null;

  const rows: Array<[string, string]> = [];
  if (dim) {
    if (dim.w != null) rows.push([t.width, cm(dim.w)]);
    if (dim.h != null) rows.push([t.height, cm(dim.h)]);
    if (dim.d != null) rows.push([t.depth, cm(dim.d)]);
    if (dim.volume != null) rows.push([t.volume, `${num(dim.volume / 1000, 1)} l`]);
    if (dim.weight != null) rows.push([t.weight, dim.weight >= 1000 ? `${num(dim.weight / 1000, 2)} kg` : `${num(dim.weight)} g`]);
    if (dim.fits.length > 0) rows.push([t.fits, dim.fits.join(", ")]);
  }
  const seen = new Set(rows.map(([k]) => norm(k)));
  for (const p of parameters) {
    if (seen.has(norm(p.label)) || /^100\s*%$/.test(p.value.trim())) continue;
    seen.add(norm(p.label));
    rows.push([p.label, p.value]);
  }
  const listed = rows.filter(([k]) => !drawn.has(norm(k)));

  const stockBySize = new Map<string, boolean>();
  for (const v of variants) {
    const size = v.options.find((o) => /velikost|size/i.test(o.name))?.value ?? variantLabel(v, productName);
    stockBySize.set(norm(size), (stockBySize.get(norm(size)) ?? false) || Boolean(v.availability?.isAvailable));
  }

  if (rows.length === 0 && !chart) return null;
  const garmentDrawing = Boolean(drawing && chart && !summary);
  const alt = t.drawingAlt(drawingMeasures([across, up], garmentDrawing ? defaultIndex : 0, garmentDrawing ? chart?.rows[defaultIndex]?.size : undefined));
  // One description per size; DimSizeSync announces the drawn one in a live region the figure is labelled by.
  const altBySize = garmentDrawing && chart ? chart.rows.map((r, i) => t.drawingAlt(drawingMeasures([across, up], i, r.size))) : null;

  const hasDims = Boolean(summary || chart || drawing);
  const dims = (
    <div className={`flex min-w-0 flex-col gap-6 ${drawing ? "dim-set" : ""}`}>
      {drawing ? (
        <div data-testid="pdp-dim-drawing">
          <DimensionDrawing shot={drawing.front} box={drawing.box} across={across} up={up} alt={alt} labelledBy={altBySize ? DIM_ALT_ID : undefined} chest={garmentDrawing} />
        </div>
      ) : null}
      {summary ? (
        <p className="flex flex-col gap-1" data-testid="pdp-dims-summary">
          <span className="font-display text-display-s">{summary}</span>
          <span className="text-sm text-ink-2">{[t.width, t.height, t.depth].filter((_, i) => [dim?.w, dim?.h, dim?.d][i] != null).join(" × ").toLowerCase()}</span>
        </p>
      ) : null}
      {chart ? (
        <div id="velikosti" className="scroll-mt-[calc(var(--spacing-header)+5rem)]">
          <h3 className="text-meta text-ink-2">{t.sizeChart}</h3>
          <div className="mt-3">
            <SizeChartTable chart={chart} stockBySize={stockBySize} pickName={garmentDrawing ? "pdp-dim-size" : null} defaultIndex={defaultIndex} />
          </div>
          {story?.fitNote ? <p className="mt-3 text-ink-2">{story.fitNote}</p> : null}
          {garmentDrawing && chart ? (
            <DimSizeSync
              sizes={chart.rows.map((r) => r.size)}
              pickName="pdp-dim-size"
              labelId={DIM_ALT_ID}
              labels={altBySize ?? []}
              pickable={[...stockBySize.keys()]}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {hasDims ? (
        <AccordionItem id="dimensions" title={t.dimensions} open={open} testId="pdp-dimensions" hoodSrc="headless:ProductDetail,rest:GET /api/products/:id">
          {dims}
        </AccordionItem>
      ) : null}
      {listed.length > 0 ? (
        <AccordionItem id="params" title={t.parameters} testId="pdp-params" hoodSrc="headless:ProductDetail,rest:GET /api/products/:id">
          <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] text-[15px]">
            {listed.map(([k, v]) => (
              <div key={k} className="col-span-2 grid grid-cols-subgrid gap-x-4 border-b border-line py-2.5 last:border-b-0">
                <dt className="text-ink-2">{k}</dt>
                <dd className="text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </AccordionItem>
      ) : null}
    </>
  );
}

/** Delivery and returns: the last accordion panel (static copy, the live delivery date is under the buy button). */
export async function ShippingReturns({ open }: { open?: boolean }) {
  const t = getDictFor(await pageLocale()).pdp;
  return (
    <AccordionItem id="shipping" title={t.shippingReturns} open={open} testId="pdp-shipping">
      <ul className="flex flex-col gap-3 text-[15px] text-ink-2">
        <li className="flex items-start gap-3">
          <PdpIcon name="truck" className="size-5 flex-none text-ink" />
          {t.shipping}
        </li>
        <li className="flex items-start gap-3">
          <PdpIcon name="back" className="size-5 flex-none text-ink" />
          {t.returns}
        </li>
      </ul>
    </AccordionItem>
  );
}

const HISTOGRAM_MIN = 5;

/** Editorial description: a lead paragraph in a readable measure, a customer's words below it. */
async function DescriptionBody({ clean, quote }: { clean: string; quote?: ProductReview | null }) {
  const t = getDictFor(await pageLocale()).pdp;
  return (
    <>
      <H2 id="pdp-description">{t.description}</H2>
      <div className="pdp-prose pdp-prose-lead mt-4 max-w-[62ch]" dangerouslySetInnerHTML={{ __html: clean }} />
      <PullQuote review={quote} />
    </>
  );
}

/** Average, count, a histogram only from 5 ratings (two votes make a wall of zeros), then the review texts. */
async function ReviewsBody({ rating, reviews, locale, single }: { rating: ProductRating; reviews: ProductReview[]; locale: string; single: boolean }) {
  const pl = await pageLocale();
  const t = getDictFor(pl).pdp;
  const dist = rating.count >= HISTOGRAM_MIN ? rating.distribution : null;
  const max = dist ? Math.max(...dist, 1) : 1;
  return (
    <>
      <div>
        <H2 id="pdp-reviews">{t.reviews}</H2>
        <p className="mt-5 flex items-baseline gap-3">
          <span className="font-display text-[3.5rem] leading-none">
            {rating.average.toLocaleString(locale, { maximumFractionDigits: 1 })}
          </span>
          <span className="text-ink-2">{t.reviewsOf(rating.count)}</span>
        </p>
        {dist ? (
          <ul className="mt-5 flex max-w-xs flex-col gap-1.5 text-sm" data-testid="pdp-histogram">
            {[5, 4, 3, 2, 1].map((n) => (
              <li key={n} className="grid grid-cols-[1.5rem_1fr_2rem] items-center gap-2 tabular-nums" aria-label={`${t.starsRow(n)}: ${dist[n - 1]}`}>
                <span>{n}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${((dist[n - 1] ?? 0) / max) * 100}%` }} />
                </span>
                <span className="text-right text-ink-2">{dist[n - 1]}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {reviews.length > 0 ? (
        <ul className={`${single ? "mt-6" : "mt-4"} grid gap-x-10 ${single ? "sm:grid-cols-2" : ""}`}>
          {reviews.map((r) => (
            <li key={r.id} className="border-t border-line py-5">
              <div className="flex items-center justify-between gap-4">
                <Stars score={r.score} />
                <time dateTime={r.createdAt} className="text-sm text-ink-3">
                  {new Date(r.createdAt).toLocaleDateString(locale)}
                </time>
              </div>
              {r.text && pl !== "cs" ? <p className="mt-2 text-fine text-ink-3" data-testid="review-lang">{t.reviewInCzech}</p> : null}
              {r.text ? (
                <p lang="cs" className="mt-1 text-[1.0625rem] leading-relaxed">
                  {r.text}
                </p>
              ) : null}
              <p className="mt-2 text-sm text-ink-2">{r.author ?? t.anonymous}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

async function Stars({ score, className = "size-4" }: { score: number; className?: string }) {
  const cs = getDictFor(await pageLocale());
  const t = cs.pdp;
  return (
    <span className="flex text-ink" role="img" aria-label={t.stars(score)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <PdpIcon key={n} name="star" className={`${className} ${n <= Math.round(score) ? "fill-current" : "opacity-30"}`} />
      ))}
    </span>
  );
}

/**
 * Description and reviews as one section: two columns from 1024 px (description left, reviews right),
 * stacked on mobile. Either half alone keeps the full width; both empty renders nothing.
 */
export async function DescriptionReviews({
  html,
  quote,
  rating,
  reviews,
  locale,
}: {
  html: string;
  quote?: ProductReview | null;
  rating: ProductRating | null;
  reviews: ProductReview[];
  locale: string;
}) {
  const clean = sanitizeHtml(html).trim();
  const hasReviews = Boolean(rating && rating.count > 0);
  if (!clean && !hasReviews) return null;
  const both = Boolean(clean) && hasReviews;
  return (
    <section
      id={hasReviews ? "recenze" : undefined}
      aria-labelledby={clean ? "pdp-description" : "pdp-reviews"}
      data-hood-src="headless:ProductDetail"
      data-testid="pdp-desc-reviews"
      className={`container-shop grid scroll-mt-[calc(var(--spacing-header)+1rem)] gap-x-14 gap-y-12 ${both ? "lg:grid-cols-2 lg:items-start" : ""}`}
    >
      {clean ? (
        <div className="min-w-0" data-testid="pdp-description-col">
          <DescriptionBody clean={clean} quote={quote} />
        </div>
      ) : null}
      {hasReviews && rating ? (
        <div className="min-w-0" data-testid="pdp-reviews-col">
          <ReviewsBody rating={rating} reviews={reviews} locale={locale} single={!both} />
        </div>
      ) : null}
    </section>
  );
}
