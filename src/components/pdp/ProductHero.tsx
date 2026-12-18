"use client";
import { nbsp } from "@/lib/typography";

import { useDict } from "@/i18n/client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { World } from "@/config/catalog";
import { FREE_SHIPPING_BY_CURRENCY } from "@/config/delivery";
import type { Shot } from "@/lib/content/product-story";
import { addToCart } from "@/lib/cart/actions";
import { loadCartSnapshot } from "@/components/cart/snapshot";
import { afterPaint } from "@/components/ui/after-paint";
import { CART_STATE_EVENT, notifyCartChanged, notifyHoodMutation } from "@/components/cart/events";
import type { CartView } from "@/lib/domain/cart";
import { knownStock, stockSplit } from "@/lib/domain/stock";
import { deliveryPromise, dispatchPromise, lastPiecesCount, type DeliveryPromise, type DispatchPromise } from "@/lib/domain/delivery";
import { beginAddFlight, revertAddFlight } from "@/components/cart/flight";
import { brandInfo } from "@/config/brands";
import { compareMoney, formatMoney, multiplyMoney, type Money } from "@/lib/domain/money";
import { discountPercentOf, lowestPrice30d, savingOf } from "@/lib/domain/pricing";
import type { Variant } from "@/lib/domain/product";
import {
  alternatives,
  findVariant,
  initialSelection,
  selectionForSize,
  selectionOf,
  valueState,
  variantLabel,
  type OptionAxis,
  type Selection,
} from "@/lib/domain/variant-select";
import { Availability } from "@/components/ui/Availability";
import { shotsOfColor } from "@/lib/content/gallery-order";
import { Gallery } from "./Gallery";
const Lightbox = dynamic(() => import("./Lightbox").then((m) => m.Lightbox), { ssr: false });
import { StickyBuy } from "./StickyBuy";
import { UrlSelectionWatcher } from "./UrlSelectionWatcher";
import { PICK_SIZE_EVENT, SIZE_ATTR, SIZE_EVENT, selectedSizeLabel, sizeKeyByLabel } from "@/lib/domain/size-sync";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { SizeChartModal, type SizeChartData } from "./SizeChartModal";
import { StockWatch } from "./StockWatch";
import { rememberRecent } from "./recent-store";
import { PdpIcon } from "./icons";
import { Img } from "@/components/ui/Img";
import { imageUrl } from "@/lib/domain/image";
import { morphName } from "@/components/product/morph";


type CartActionResult = Awaited<ReturnType<typeof addToCart>>;

export interface HeroProps {
  name: string;
  brand: string | null;
  lead: string | null;
  price: Money;
  priceMax: Money;
  rating: { average: number; count: number } | null;
  variants: Variant[];
  axes: OptionAxis[];
  /** Variant id → gallery index of its own photo. */
  variantShots: Record<string, number>;
  shots: Shot[];
  world: World | undefined;
  hasSizeChart: boolean;
  /** Catalog size chart for the modal (null = no chart). */
  sizeChart?: SizeChartData | null;
  /** Product indexName, key of the favourites list. */
  slug?: string;
  /** Product path: the view-transition name is shared with cards and megamenu photos (morphName). */
  transitionKey: string;
  locale: string;
  /** Server-rendered accordion (material, dimensions, parameters, delivery). */
  panels?: React.ReactNode;
}

const MAX_QTY = 99;

function lowStock(v: Variant): number | null {
  return v.availability?.isAvailable ? lastPiecesCount(v.availability.stockAmount) : null;
}

export function ProductHero(p: HeroProps) {
  const cs = useDict();
  const t = cs.pdp;
  const { variants, axes, locale } = p;
  const [sel, setSel] = useState<Selection>(() => initialSelection(variants, axes, null));
  const [qty, setQty] = useState(1);
  const [shotIndex, setShotIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [zoomed, setZoomed] = useState(false); // Lightbox chunk loads on first zoom
  const [hint, setHint] = useState(false);
  const [shake, setShake] = useState(0);
  const [result, setResult] = useState<CartActionResult | null>(null);
  const [pending, start] = useTransition();
  const cta = useRef<HTMLButtonElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const slide = useRef<HTMLElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // Date-dependent, so computed after mount (the page itself is static).
  const [delivery, setDelivery] = useState<DeliveryPromise | null>(null);
  const [dispatch, setDispatch] = useState<DispatchPromise | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const now = new Date();
      setDelivery(deliveryPromise(now));
      setDispatch(dispatchPromise(now));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  // Pieces of each variant already in the cart (stock is shared with what is being added). Shared with the header bag (one GET per page view): no cart id here.
  const [inCartById, setInCartById] = useState<Record<string, number>>({});
  const stockKnown = variants.some((v) => v.availability?.isAvailable && knownStock(v.availability.stockAmount) !== null);
  useEffect(() => {
    if (!stockKnown) return;
    let alive = true;
    void loadCartSnapshot().then(({ lines }) => {
      if (alive) setInCartById(Object.fromEntries(lines.map((r) => [r.variantId, r.quantity])));
    });
    const onState = (e: Event) => {
      const cart = (e as CustomEvent<CartView>).detail;
      setInCartById(Object.fromEntries(cart.lines.map((l) => [l.variantId, l.quantity])));
    };
    addEventListener(CART_STATE_EVENT, onState);
    return () => {
      alive = false;
      removeEventListener(CART_STATE_EVENT, onState);
    };
  }, [stockKnown]);
  // Marks the island as interactive (e2e waits for it before clicking).
  useEffect(() => root.current?.setAttribute("data-ready", ""), []);
  const setSlide = useCallback((el: HTMLElement | null) => {
    slide.current = el;
  }, []);

  const sizeLabel = selectedSizeLabel(axes, sel);
  const variant = useMemo(() => findVariant(variants, axes, sel), [variants, axes, sel]);
  // "Recently viewed" remembers the variant that was on screen, so its card shows the same photo and stock.
  const variantId = variant?.id ?? null;
  useEffect(() => {
    if (p.slug) rememberRecent(p.slug, variantId);
  }, [p.slug, variantId]);

  // The chosen colour's own shot goes first; detail shots from the main colour follow with a note.
  const colorAxis = axes.find((a) => a.kind === "color");
  const colorKey = colorAxis ? sel[colorAxis.code] : undefined;
  // A pick from the gallery itself keeps the current order (the photo stays under the finger); swatches reorder.
  const [pinned, setPinned] = useState<{ color: string; order: string | undefined } | null>(null);
  const orderColor = pinned && pinned.color === colorKey ? pinned.order : colorKey;
  const shots = useMemo(() => {
    if (!colorAxis || !orderColor) return p.shots;
    const at = new Map<string, number>();
    for (const v of variants) {
      const key = selectionOf(v, axes)[colorAxis.code];
      const i = p.variantShots[v.id] ?? -1;
      if (key && i >= 0 && !(at.get(key) != null && at.get(key)! >= 0)) at.set(key, i);
    }
    return shotsOfColor(p.shots, at, orderColor);
  }, [p.shots, p.variantShots, variants, axes, colorAxis, orderColor]);
  const favLabel = axes.flatMap((a) => (sel[a.code] ? [a.values.find((v) => v.key === sel[a.code])?.label ?? []] : [])).join(", ");
  const missing = axes.find((a) => !sel[a.code]) ?? null;
  const soldOut = variant ? !variant.availability?.isAvailable : false;
  const fmt = (m: Money) => formatMoney(m, locale);

  const showVariant = useCallback(
    (v: Variant | null) => {
      if (!v) return;
      // With a colour axis the gallery is reordered (colour's shot first); otherwise jump to the variant's shot.
      if (colorAxis) return setShotIndex(0);
      const i = p.variantShots[v.id];
      if (i != null && i >= 0) setShotIndex(i);
    },
    [colorAxis, p.variantShots],
  );

  // ?variant= (id or code) / ?size= select on every URL change (also client navigation on the same route).
  // Our own replaceState writes the current variant id, which is skipped here, so there is no loop.
  const currentId = useRef<string | null>(null);
  useEffect(() => {
    currentId.current = variant?.id ?? null;
  }, [variant]);
  const [search, setSearch] = useState<string | null>(null);
  const hadParam = useRef(false);
  useEffect(() => {
    if (search === null) return;
    const qs = new URLSearchParams(search);
    const requested = qs.get("variant");
    const size = qs.get("size");
    if (!requested && !size) {
      // The param vanished (client navigation to the clean URL): back to the default selection of a first load.
      if (!hadParam.current) return;
      hadParam.current = false;
      const frame = requestAnimationFrame(() => {
        const def = initialSelection(variants, axes, null);
        setSel(def);
        setResult(null);
        setHint(false);
        setQty(1);
        showVariant(findVariant(variants, axes, def) ?? variants.find((v) => v.availability?.isAvailable) ?? variants[0] ?? null);
      });
      return () => cancelAnimationFrame(frame);
    }
    hadParam.current = true;
    let next = initialSelection(variants, axes, requested);
    if (!requested) next = selectionForSize(variants, axes, size, next);
    const target = findVariant(variants, axes, next);
    if (requested && target && target.id === currentId.current) return;
    const frame = requestAnimationFrame(() => {
      setSel(next);
      setResult(null);
      showVariant(target);
    });
    return () => cancelAnimationFrame(frame);
  }, [search, variants, axes, showVariant]);

  function choose(axis: OptionAxis, key: string, fromGallery = false) {
    if (!fromGallery) setPinned(null);
    let next: Selection = { ...sel, [axis.code]: key };
    if (!findVariant(variants, axes, next) && axes.every((a) => next[a.code])) {
      // The combination does not exist (e.g. colour without that size): keep only this choice.
      next = { [axis.code]: key };
    }
    setSel(next);
    setHint(false);
    setResult(null);
    const v = findVariant(variants, axes, next);
    if (v) {
      if (axis.kind === "color" || !colorAxis) showVariant(v);
      const url = new URL(location.href);
      url.searchParams.set("variant", v.id);
      history.replaceState(history.state, "", url);
    } else if (axis.kind === "color") {
      const first = variants.find((x) => selectionOf(x, axes)[axis.code] === key);
      showVariant(first ?? null);
    }
  }

  // A gallery image tied to exactly one colour selects that colour (like its swatch); neutral images keep the selection.
  function onGalleryPick(i: number) {
    const shot = shots[i];
    if (!colorAxis || !shot) return;
    const at = p.shots.findIndex((x) => x.image.src === shot.image.src);
    // Only colour swatch photos and the main colour's front shot are colour-bound; back/detail shots stay neutral.
    if (at < 0 || (shot.role !== "color" && at !== 0)) return;
    const keys = new Set(variants.filter((v) => p.variantShots[v.id] === at).map((v) => selectionOf(v, axes)[colorAxis.code]));
    const only = keys.size === 1 ? [...keys][0] : undefined;
    if (only && only !== colorKey) {
      setPinned({ color: only, order: orderColor });
      choose(colorAxis, only, true);
      setShotIndex(i);
    }
  }

  // The dimension drawing follows the chosen size and can ask for another one.
  useEffect(() => {
    document.documentElement.setAttribute(SIZE_ATTR, sizeLabel);
    window.dispatchEvent(new CustomEvent(SIZE_EVENT, { detail: sizeLabel }));
  }, [sizeLabel]);
  const chooseRef = useRef(choose);
  useEffect(() => {
    chooseRef.current = choose;
  });
  useEffect(() => {
    const axis = axes.find((a) => a.kind === "size");
    const onPick = (e: Event) => {
      const key = sizeKeyByLabel(axis, String((e as CustomEvent).detail ?? ""));
      if (axis && key) chooseRef.current(axis, key);
    };
    window.addEventListener(PICK_SIZE_EVENT, onPick);
    return () => window.removeEventListener(PICK_SIZE_EVENT, onPick);
  }, [axes]);

  function demandPick(fromSticky = false) {
    setHint(true);
    setShake((n) => n + 1);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // From the docked mobile bar the picker may be far above: bring it in just under the header.
    options.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: fromSticky ? "start" : "center" });
    // The fieldset remounts (restarts the shake), so focus after the commit.
    const code = missing?.code;
    requestAnimationFrame(() => {
      options.current?.querySelector<HTMLElement>(`[data-axis="${code}"] [data-available="true"]`)?.focus({ preventScroll: true });
    });
  }

  // Sold-out shade: move focus to the in-stock options of that parameter.
  function focusAvailable() {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = options.current?.querySelector<HTMLElement>(`[data-axis="${pickAxis?.code}"] [data-available="true"]`);
    options.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    target?.focus({ preventScroll: true });
  }

  // Nothing purchasable: the sticky bar leads to the back-in-stock form instead of an option picker.
  function focusWatch() {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const find = () => document.querySelector<HTMLInputElement>("[data-stock-watch-email]");
    if (!variant) {
      const v = variants[0] ?? null;
      if (v) setSel(selectionOf(v, axes));
    }
    requestAnimationFrame(() => {
      const el = find();
      if (!el) return;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      el.focus({ preventScroll: true });
    });
  }

  function add(fromSticky = false) {
    if (!variant) return demandPick(fromSticky);
    if (soldOut) return;
    // One start for the main button and the mobile sticky bar: once the server confirms, the photo flies
    // into the bag. When the gallery has scrolled out of view, it leaves from the sticky bar instead.
    // Getters: the gallery may re-render its slide before the answer, and visibility is read at landing.
    const flight = beginAddFlight(
      () => slide.current,
      () => {
        const r = slide.current?.getBoundingClientRect();
        const visible = Boolean(r && r.bottom > 0 && r.top < innerHeight);
        return visible ? slide.current : document.querySelector<HTMLElement>('[data-testid="pdp-sticky"] button');
      },
    );
    start(async () => {
      try {
        await afterPaint();
        const r = await addToCart(variant.id, qty);
        const sent = qty;
        notifyHoodMutation(r);
        setResult(r);
        if (r.cart && r.errors.length === 0) notifyCartChanged(r.cart, { openDrawer: true, source: slide.current, flightId: flight, added: { count: sent, of: sent } });
        else revertAddFlight(flight);
      } catch {
        revertAddFlight(flight);
        setResult({ cart: null, errors: [t.addFailed], warnings: [] });
      }
    });
  }

  // Before a size is picked the cheapest orderable variant speaks for the product (sale, VAT, stock),
  // so none of it waits for the choice and the layout stays put.
  const lead = variant ?? variants.filter((v) => v.availability?.isAvailable).sort((a, b) => compareMoney(a.price, b.price))[0] ?? variants[0] ?? null;
  const price = variant?.price ?? p.price;
  const shownOriginal = (variant ?? (lead && compareMoney(lead.price, p.price) === 0 ? lead : null))?.originalPrice ?? null;
  const percent = discountPercentOf(shownOriginal, price);
  const saving = savingOf(shownOriginal, price);
  const lowest = lowestPrice30d(shownOriginal, price);
  const vatLead = variant ?? (lead && compareMoney(lead.price, p.price) === 0 ? lead : null);
  const stockLead = lead && lead.availability?.isAvailable ? lead : null;
  const brand = brandInfo(p.brand, locale);
  const ranged = !variant && p.priceMax.amount !== p.price.amount;
  const total = fmt(multiplyMoney(price, qty));
  const ctaLabel = pending ? t.adding : missing ? t.pickFirst(missing.name) : sizeLabel ? t.addSize(sizeLabel) : t.add;
  const noneAvailable = variants.length > 0 && variants.every((v) => !v.availability?.isAvailable);
  const stickyPickMode = Boolean(missing) || soldOut || noneAvailable;
  const pickAxis = missing ?? axes.find((a) => a.kind === "color") ?? axes[0] ?? null;
  const stickyLabel = pending
    ? t.adding
    : noneAvailable
      ? t.stickyWatch
      : missing
        ? t.stickyPick(missing.name)
        : soldOut
          ? t.stickyPickAvailable(pickAxis?.name ?? t.variant)
          : t.stickyAdd;
  const stickyPrice = stickyPickMode ? fmt(price) : total;
  // Same threshold as the cart's free-shipping meter (see src/config/delivery.ts).
  // Before a variant is picked it holds when every orderable variant clears the threshold.
  const over = (m: { amount: string; currency: string }) => m.currency in FREE_SHIPPING_BY_CURRENCY && Number(m.amount) >= (FREE_SHIPPING_BY_CURRENCY[m.currency] ?? Infinity);
  const orderable = variants.filter((v) => v.availability?.isAvailable);
  const freeShip = !soldOut && (variant ? over(price) : orderable.length > 0 && orderable.every((v) => over(v.price)));
  const alts = variant && soldOut ? alternatives(variants, variant, axes) : [];
  const low = variant ? lowStock(variant) : null;
  const stock = variant?.availability?.isAvailable ? knownStock(variant.availability.stockAmount) : null;
  const inCart = variant ? (inCartById[variant.id] ?? 0) : 0;
  const { ship: shipNow, rest: beyond } = stockSplit(stock, inCart, qty);
  const maxQty = Math.min(variant?.maxAmount ?? MAX_QTY, MAX_QTY);
  const minQty = Math.max(1, variant?.minAmount ?? 1);

  return (
    <div ref={root} className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(22rem,28rem)] lg:justify-between lg:gap-12 xl:gap-16">
      <div data-hood-src="headless:ProductDetail">
        <Gallery
          shots={shots}
          orderKey={shots[0]?.image.src ?? ""}
          index={shotIndex}
          onIndex={setShotIndex}
          onPick={onGalleryPick}
          onZoom={() => {
            setZoomed(true);
            setZoom(true);
          }}
          photoTransition={morphName(p.transitionKey)}
          activeRef={setSlide}
        />
      </div>

      <div data-pdp-buy data-hood-src="headless:ProductDetail,rest:GET /api/products/:id" className="flex flex-col gap-6 lg:sticky lg:top-[calc(var(--spacing-header)+1rem)] lg:-m-1 lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)] lg:max-w-[28rem] lg:self-start lg:overflow-y-auto lg:p-1 lg:[scrollbar-width:thin]">
        <header>
          {p.brand ? <p className="text-[15px] text-ink underline underline-offset-4">{p.brand}</p> : null}
          <div className="mt-1">
            <h1 data-pdp-title className="font-display text-display-l text-balance text-ink">{nbsp(p.name)}</h1>
          </div>
          {p.rating && p.rating.count > 0 ? (() => {
            const ratingAvg = p.rating.average.toLocaleString(locale, { maximumFractionDigits: 1 });
            return (
            <a href="#recenze" className="mt-2 inline-flex min-h-tap items-center gap-2 text-sm text-ink-2 hover:text-ink" aria-label={`${t.rating(ratingAvg)}, ${t.reviewCount(p.rating.count)}`} data-testid="pdp-rating">
              <span aria-hidden="true" className="underline underline-offset-4">{t.ratingSummary(ratingAvg, p.rating.count)}</span>
            </a>
            );
          })() : null}
        </header>

        {/* Phones: price straight under the title, the lead after it (both above the fold); desktop: lead first. */}
        <div className="flex flex-col-reverse gap-4 lg:-mt-2 lg:flex-col lg:gap-6">
          {p.lead ? <p data-pdp-lead className="max-w-[52ch] text-[1.0625rem] leading-relaxed text-ink-2">{p.lead}</p> : null}
        <div>
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={`font-display text-[2rem] leading-none tabular-nums ${shownOriginal ? "text-sale" : "text-ink"}`} data-testid="pdp-price">
              {ranged ? `${t.priceFrom} ` : ""}
              {fmt(price)}
            </span>
            {shownOriginal ? <s className="text-lg text-ink-3" data-testid="pdp-original-price">{fmt(shownOriginal)}</s> : null}
            {percent && saving ? (
              <span className="rounded-[.2rem] bg-tape px-2 py-0.5 text-[.8125rem] font-semibold text-on-tape" data-testid="pdp-sale-badge">
                {t.saveBadge(percent, fmt(saving))}
              </span>
            ) : null}
          </p>
          {lowest ? (
            <p className="mt-1 text-sm text-ink-3" data-testid="pdp-lowest-price">
              {t.lowest30(fmt(lowest))}
            </p>
          ) : null}
          <p className="mt-1 min-h-5 text-sm text-ink-3" data-testid="pdp-vat">
            {t.inclVat}
            {vatLead?.priceExclVat ? `, ${t.exclVat(fmt(vatLead.priceExclVat))}` : ""}
          </p>
          {freeShip ? (
            <p data-pdp-free-shipping className="mt-2 flex items-center gap-2 text-[15px] font-medium text-ok" data-testid="pdp-free-shipping">
              <PdpIcon name="truck" className="size-5" />
              {t.freeShippingWith}
            </p>
          ) : null}
        </div>
        </div>

        <div ref={options} data-pdp-options className="flex scroll-mt-[calc(var(--spacing-header)+1rem)] flex-col gap-5">
          {axes.map((axis) => (
            <fieldset
              // Remount restarts the shake animation on every unsuccessful click.
              key={hint && missing?.code === axis.code ? `${axis.code}-${shake}` : axis.code}
              className={hint && missing?.code === axis.code ? "pdp-shake rounded-control outline-2 outline-offset-4 outline-sale" : undefined}
              data-axis={axis.code}
              aria-invalid={hint && missing?.code === axis.code ? true : undefined}
              aria-describedby={hint && missing?.code === axis.code ? "pdp-pick-hint" : undefined}
            >
              <legend className="flex w-full items-baseline justify-between gap-3 text-[15px]">
                <span className="text-ink-2">
                  {axis.name}
                  {sel[axis.code] ? (
                    <span className="ml-2 font-semibold text-ink">{axis.values.find((v) => v.key === sel[axis.code])?.label}</span>
                  ) : null}
                </span>
                {axis.kind === "size" && p.hasSizeChart ? (
                  p.sizeChart ? (
                    <SizeChartModal chart={p.sizeChart} productName={p.name} />
                  ) : (
                    <a href="#velikosti" className="text-sm text-accent underline underline-offset-4 max-sm:-my-3 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
                      {t.sizeChart}
                    </a>
                  )
                ) : null}
              </legend>
              <div className={`mt-2.5 ${axis.kind === "color" ? "flex flex-wrap gap-2" : "grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2"}`}>
                {axis.values.map((val) => {
                  const st = valueState(variants, sel, axis.code, val.key);
                  const active = sel[axis.code] === val.key;
                  if (axis.kind === "color") {
                    const own = variants.find((x) => selectionOf(x, axes)[axis.code] === val.key);
                    const at = own ? p.variantShots[own.id] : undefined;
                    const photo = at !== undefined && at >= 0 ? p.shots[at]?.image : undefined;
                    return (
                      <button
                        key={val.key}
                        type="button"
                        onClick={() => choose(axis, val.key)}
                        aria-pressed={active}
                        disabled={!st.exists}
                        data-available={st.available && st.exists && !active}
                        title={val.label}
                        className={`relative size-14 overflow-hidden rounded-photo bg-photo transition-[box-shadow,opacity] duration-(--duration-fast) ${
                          active ? "shadow-[0_0_0_1.5px_var(--color-ink)]" : "shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_var(--color-ink)]"
                        } ${st.available ? "" : "opacity-50"}`}
                      >
                        {photo ? (
                          <Img src={imageUrl(photo.src, "big")} alt="" fill sizes="3.5rem" className="object-contain mix-blend-multiply" />
                        ) : (
                          <span className="absolute inset-0" style={{ background: val.color ?? "var(--color-w-wall)" }} aria-hidden="true" />
                        )}
                        <span className="sr-only">{val.label}</span>
                        {!st.available && st.exists ? <span className="sr-only">, {t.soldOutValue}</span> : null}
                      </button>
                    );
                  }
                  return (
                    <button
                      key={val.key}
                      type="button"
                      onClick={() => choose(axis, val.key)}
                      aria-pressed={active}
                      disabled={!st.exists}
                      data-available={st.available && st.exists && !active}
                      className={`relative min-h-12 rounded-control border px-2 text-[15px] font-semibold transition-colors duration-(--duration-fast) ${
                        active ? "border-ink bg-ink text-paper" : "border-line text-ink hover:border-ink"
                      } ${st.available ? "" : "pdp-struck text-ink-3"}`}
                    >
                      {val.label}
                      {!st.available && st.exists ? <span className="sr-only">, {t.soldOutValue}</span> : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        {/* Always rendered with a reserved line, so the buy button does not jump when a size is picked. */}
        <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 text-[15px]" data-testid="pdp-availability">
          {variant?.availability ? (
            <>
              <Availability
                type={variant.availability.type}
                label={axes.length > 0 ? t.variantStock(variantLabel(variant, p.name), variant.availability.label) : variant.availability.label}
              />
              {low ? <span className="text-warn">{t.lastPieces(low)}</span> : null}
              {variant.code ? (
                <span className="text-ink-3">
                  {t.code} <span data-testid="pdp-code">{variant.code}</span>
                </span>
              ) : null}
            </>
          ) : stockLead?.availability ? (
            <Availability
              type={stockLead.availability.type}
              label={
                stockLead.availability.type === "IN_STOCK" && delivery
                  ? `${stockLead.availability.label}, ${t.deliveryShort(t.weekdayIn[delivery.weekday]!)}`
                  : stockLead.availability.label
              }
            />
          ) : (
            <Availability type="UNAVAILABLE" label={t.stockNone} />
          )}
        </div>

        {soldOut && variant ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-ink">{t.soldOut}</p>
              {p.slug ? <FavoriteButton slug={p.slug} name={p.name} variant="inline" pick={variant ? { id: variant.id, label: favLabel } : null} /> : null}
            </div>
            {alts.length > 0 ? (
              <div>
                <p className="text-sm text-ink-2">{t.alternatives}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {alts.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => {
                          const s = selectionOf(a, axes);
                          setSel(s);
                          showVariant(a);
                          const url = new URL(location.href);
                          url.searchParams.set("variant", a.id);
                          history.replaceState(history.state, "", url);
                        }}
                        className="min-h-tap rounded-control border border-line px-4 text-sm text-ink hover:border-ink"
                      >
                        {variantLabel(a, p.name)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <StockWatch key={variant.id} variantName={variantLabel(variant, p.name)} />
          </div>
        ) : (
          <div className="flex gap-3">
            <div className="flex items-center rounded-control border border-line" role="group" aria-label={t.quantity}>
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(minQty, q - 1))}
                disabled={qty <= minQty}
                aria-label={t.decrease}
                className="grid size-tap place-items-center text-ink disabled:opacity-35"
              >
                <PdpIcon name="minus" className="size-4.5" />
              </button>
              <output className="w-8 text-center font-semibold text-ink" aria-live="polite" data-testid="pdp-qty">
                {qty}
              </output>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                disabled={qty >= maxQty}
                aria-label={t.increase}
                className="grid size-tap place-items-center text-ink disabled:opacity-35"
              >
                <PdpIcon name="plus" className="size-4.5" />
              </button>
            </div>
            <button
              ref={cta}
              type="button"
              onClick={() => add()}
              disabled={pending}
              data-testid="pdp-add"
              className="inline-flex min-h-13 flex-1 items-center justify-center rounded-control bg-ink px-6 text-[1.0625rem] font-semibold text-paper transition-[background-color,transform] duration-(--duration-fast) hover:bg-ink-2 active:scale-[.98] disabled:opacity-60"
            >
              {ctaLabel}
            </button>
            {p.slug ? <FavoriteButton slug={p.slug} name={p.name} variant="inline" pick={variant ? { id: variant.id, label: favLabel } : null} /> : null}
          </div>
        )}

        {/* One reserved row under the CTA: delivery promise plus any message (pick-a-size hint, error, "added"), so the button never jumps. */}
        {!soldOut ? (
          <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <div className="empty:hidden" aria-live="polite" data-testid="pdp-msg">
              {hint && missing ? (
                <p id="pdp-pick-hint" role="alert" className="font-semibold text-sale">
                  {t.pickHint(missing.name)}
                </p>
              ) : result && result.errors.length > 0 ? (
                <p role="alert" className="text-sale">
                  {result.errors.join(" ")}
                </p>
              ) : result && result.cart ? (
                <p role="status" className="flex items-center gap-2 text-ok">
                  <PdpIcon name="check" className="size-4" />
                  {t.added}
                </p>
              ) : null}
              {beyond > 0 && stock !== null ? (
                <p role="status" className="text-warn" data-testid="pdp-beyond-stock">
                  {t.beyondStock(stock)}
                </p>
              ) : null}
              {result && result.warnings.length > 0 ? <p className="text-warn">{result.warnings.join(" ")}</p> : null}
            </div>

            {delivery && dispatch && variant && !soldOut && variant.availability?.type === "IN_STOCK" && !(beyond > 0 && shipNow <= 0) ? (
              <p className="flex items-center gap-2 text-[15px] font-medium text-ink" data-testid="pdp-delivery">
                <PdpIcon name="truck" className="size-5" />
                {beyond > 0 && stock !== null
                  ? t.splitDelivery(shipNow, beyond, dispatch.kind, t.weekdayIn[dispatch.weekday]!, t.weekdayIn[delivery.weekday]!)
                  : t.deliveryLine(
                      dispatch.kind === "today" ? t.dispatchToday : dispatch.kind === "tomorrow" ? t.dispatchTomorrow : t.dispatchOn(t.weekdayIn[dispatch.weekday]!),
                      t.weekdayIn[delivery.weekday]!,
                    )}
              </p>
            ) : null}
          </div>
        ) : null}

        {p.panels}
        {brand ? (
          <details className="group -mt-2 border-t border-line pt-3 text-[15px]" data-testid="pdp-gpsr">
            <summary className="flex min-h-tap cursor-pointer list-none items-center justify-between gap-3 font-medium text-ink [&::-webkit-details-marker]:hidden">
              {t.manufacturer}
              <span aria-hidden="true" className="text-xl leading-none font-light text-ink-2 transition-transform group-open:rotate-45">+</span>
            </summary>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-ink-2">
              <dt className="text-ink-3">{t.manufacturerName}</dt>
              <dd>
                {brand.brand}, {brand.company}
                {brand.address ? `, ${brand.address}` : ""}
              </dd>
              <dt className="text-ink-3">{t.manufacturerContact}</dt>
              <dd>
                <a href={`mailto:${brand.email}`} className="underline underline-offset-4">
                  {brand.email}
                </a>
              </dd>
              <dt className="text-ink-3">{t.safetyTitle}</dt>
              <dd>{brand.safety}</dd>
            </dl>
          </details>
        ) : null}
      </div>

      <UrlSelectionWatcher onChange={setSearch} />
      {zoomed ? <Lightbox shots={shots} index={shotIndex} open={zoom} onIndex={setShotIndex} onClose={() => setZoom(false)} /> : null}
      <StickyBuy
        label={stickyLabel}
        price={stickyPrice}
        image={shots[0] ? { src: shots[0].image.src, alt: shots[0].image.alt } : null}
        anchor={cta}
        name={p.name}
        variantLabel={axes.flatMap((a) => (sel[a.code] ? [a.values.find((v) => v.key === sel[a.code])?.label ?? []] : [])).join(", ")}
        disabled={pending}
        onClick={() => (noneAvailable ? focusWatch() : variant && soldOut ? focusAvailable() : variant ? add(true) : demandPick(true))}
      />
    </div>
  );
}
