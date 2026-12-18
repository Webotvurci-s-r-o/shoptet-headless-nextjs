"use client";

import { useDict } from "@/i18n/client";
import { useEffect, useRef, useState, useTransition } from "react";
import { notifyCartChanged, notifyHoodMutation } from "@/components/cart/events";
import { beginAddFlight, revertAddFlight } from "@/components/cart/flight";
import { Icon } from "@/components/ui/Icon";
import { addToCart } from "@/lib/cart/actions";
import { afterPaint } from "@/components/ui/after-paint";
import { loadCardVariants } from "@/lib/catalog/actions";
import { pickLabels } from "@/lib/domain/variant-pick";
import type { CardVariants } from "@/lib/catalog/card-variants";

interface Props {
  /** Shoptet indexName of the product. */
  slug: string;
  name: string;
  lang: string;
  /** Pill text before the variants are known; the loaded variant type replaces it. */
  guess?: "size" | "color" | "other";
  /** One size is filtered and in stock: the pill adds this variant at once ("Přidat M"). */
  sizeAdd?: { id: string; label: string } | null;
}



const BAG_BTN =
  "grid size-11 place-items-center bg-paper text-ink shadow-[0_1px_0_rgb(0_0_0/.08)] transition-colors duration-(--duration-fast) hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

/**
 * Taška+ of a card with variants (44 px square on the photo, bottom right). Opens a row of 40 px variant squares
 * over the bottom edge of the photo (loaded lazily, not part of the listing query); tapping an available one adds
 * it to the bag and opens the drawer. Name and price below the photo stay visible.
 */
export function VariantQuickAdd({ slug, name, lang, guess = "other", sizeAdd = null }: Props) {
  const cs = useDict();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<CardVariants | null | "error">(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const requested = useRef(false);

  function prefetch() {
    if (requested.current) return;
    requested.current = true;
    loadCardVariants(slug, lang).then((r) => setData(r ?? "error"), () => setData("error"));
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    prefetch();
    setOpen((o) => !o);
    setError(false);
  }

  function add(id: string, el: HTMLElement) {
    if (pending) return;
    const source = el.closest<HTMLElement>("[data-product-card]")?.querySelector<HTMLElement>("[data-product-img]") ?? el;
    const flight = beginAddFlight(source);
    setPicked(id);
    start(async () => {
      try {
        await afterPaint();
        const res = await addToCart(id, 1);
        notifyHoodMutation(res);
        if (res.cart && res.errors.length === 0) {
          notifyCartChanged(res.cart, { openDrawer: true, source, flightId: flight });
          setOpen(false);
          setPicked(null);
          return;
        }
      } catch {
        // falls through to the failure state
      }
      revertAddFlight(flight);
      setPicked(null);
      setError(true);
    });
  }

  const loaded = data && data !== "error" ? data : null;
  const kind = loaded?.kind ?? guess;
  const { long: label } = pickLabels(cs.catalog, kind);
  if (sizeAdd) {
    const adding = pending && picked === sizeAdd.id;
    return (
      <div data-variant-quick-add="" className="relative z-[2]">
        <button
          type="button"
          data-testid="size-add"
          disabled={pending}
          aria-busy={adding ? "true" : undefined}
          aria-label={`${cs.catalog.addSize(sizeAdd.label)}: ${name}`}
          onClick={(e) => add(sizeAdd.id, e.currentTarget)}
          className={`${BAG_BTN} !w-auto grid-flow-col gap-1.5 px-3 text-sm font-medium ${adding ? "animate-pulse" : ""}`}
        >
          <Icon name="bagplus" className="size-5" />
          {sizeAdd.label}
        </button>
        {error ? <p role="alert" className="bg-paper px-2 py-1 text-sm text-sale">{cs.catalog.quickAddFailed}</p> : null}
      </div>
    );
  }
  return (
    <div ref={root} onPointerEnter={prefetch} onFocus={prefetch} onTouchStart={prefetch} data-variant-quick-add="" className="relative z-[2] w-full">
      {open ? (
        <div role="group" aria-label={`${label}: ${name}`} className="size-row flex w-full flex-wrap items-center justify-end gap-1 bg-paper p-1 shadow-[0_1px_0_rgb(0_0_0/.08)]">
          <button
            type="button"
            autoFocus
            onClick={() => setOpen(false)}
            aria-label={cs.catalog.closeVariants}
            className="grid size-10 place-items-center rounded-control text-ink-2 hover:bg-hover"
          >
            <Icon name="close" className="size-4" />
          </button>
          {data === "error" || error ? (
            <p role="alert" className="px-2 py-2 text-sm text-sale">{cs.catalog.variantsFailed}</p>
          ) : !loaded ? (
            <span className="grid size-10 animate-pulse place-items-center text-sm text-ink-3" aria-busy="true">…</span>
          ) : (
            loaded.chips.map((c) => (
              <button
                key={c.id}
                type="button"
                data-testid="variant-chip"
                disabled={!c.available || pending}
                aria-busy={pending && picked === c.id ? "true" : undefined}
                data-pending={pending && picked === c.id ? "" : undefined}
                aria-label={c.available ? `${name}: ${c.label}` : `${name}: ${c.label}, ${cs.catalog.variantUnavailable}`}
                onClick={(e) => add(c.id, e.currentTarget)}
                className={`inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-control border border-line px-2 text-sm font-medium text-ink transition-colors duration-(--duration-fast) hover:border-ink enabled:active:scale-95 ${
                  !c.available ? "text-ink-3 line-through opacity-60" : pending ? (picked === c.id ? "animate-pulse" : "opacity-50") : ""
                }`}
              >
                {c.color && /^#[0-9a-f]{3,8}$/i.test(c.color) ? (
                  <span
                    aria-hidden
                    data-testid="chip-dot"
                    className="size-4 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: c.color }}
                  />
                ) : null}
                {c.label}
              </button>
            ))
          )}
        </div>
      ) : null}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        data-testid="variant-pill"
        aria-label={label}
        className={`${BAG_BTN} ml-auto ${open ? "hidden" : ""}`}
      >
        <Icon name="bagplus" className="size-5" />
        <span className="sr-only">{label}</span>
      </button>
    </div>
  );
}
