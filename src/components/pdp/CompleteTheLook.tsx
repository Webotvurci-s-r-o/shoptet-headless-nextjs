"use client";

import { useDict } from "@/i18n/client";
import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import { MorphSlot } from "@/components/product/MorphSlot";
import { useEffect, useId, useState, useTransition } from "react";
import { addToCart } from "@/lib/cart/actions";
import { CART_STATE_EVENT, notifyCartChanged, notifyHoodMutation } from "@/components/cart/events";
import { imageUrl } from "@/lib/domain/image";
import type { CartView } from "@/lib/domain/cart";
import { addMoney, formatMoney, type Money } from "@/lib/domain/money";
import type { Pairing, PairingScene } from "@/lib/domain/pairing";
import { VariantChips } from "@/components/ui/VariantChips";
import { PdpIcon } from "./icons";


interface Row {
  on: boolean;
  variantId: string | null;
  /** Variant the server confirmed; survives a partial failure so a retry never doubles pieces. */
  done: string | null;
}

/** Cross-sell with a reason per item; variant items ask for a variant before adding. */
export function CompleteTheLook({
  pairings,
  locale,
  named,
  scene = null,
}: {
  pairings: Pairing[];
  locale: string;
  /** Per pairing: carries the morph name (decided on the server by `claimMorph`, never on the client). */
  named: boolean[];
  scene?: PairingScene | null;
}) {
  const cs = useDict();
  const t = cs.pdp;
  const uid = useId();
  // Nothing is preselected: the shopper ticks a piece and picks a size (single-variant pieces are ready at once).
  const [rows, setRows] = useState<Row[]>(() => pairings.map(() => ({ on: false, variantId: null, done: null })));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  // The confirmed cart is the truth: a piece removed in the drawer (or anywhere) is "to add" again.
  useEffect(() => {
    const onState = (e: Event) => {
      const inCart = new Set((e as CustomEvent<CartView>).detail.lines.map((l) => l.variantId));
      setRows((rs) => (rs.some((r) => r.done && !inCart.has(r.done)) ? rs.map((r) => (r.done && !inCart.has(r.done) ? { ...r, done: null } : r)) : rs));
    };
    addEventListener(CART_STATE_EVENT, onState);
    return () => removeEventListener(CART_STATE_EVENT, onState);
  }, []);

  if (pairings.length === 0) return null;

  const update = (i: number, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    setMsg(null);
  };


  const single = (p: Pairing) => {
    const avail = p.product.variants.filter((v) => v.available);
    return p.product.variants.length <= 1 && avail.length === 1 ? avail[0]!.id : null;
  };
  const picked = rows.map((r, i) => ({ r, p: pairings[i]! })).filter(({ r }) => r.on);
  // Only items with a chosen (or single) variant count towards the total and the button.
  const chosen = picked.filter(({ r }) => r.variantId);
  const unresolved = picked.length - chosen.length;
  const todo = chosen.filter(({ r }) => r.done !== r.variantId);
  const anyDone = chosen.some(({ r }) => r.done === r.variantId);
  const total = todo.reduce<Money | null>((sum, { r, p }) => {
    const price = p.product.variants.find((v) => v.id === r.variantId)?.price ?? p.product.price;
    return sum ? addMoney(sum, price) : price;
  }, null);

  function addAll() {
    const queue = todo.map(({ r, p }) => ({ id: p.product.id, variantId: r.variantId! }));
    setMsg(null);
    start(async () => {
      let last = null;
      const ok: string[] = [];
      let failed = 0;
      const errors: string[] = [];
      for (const item of queue) {
        // One mutation per request: items are added one after another.
        let res;
        try {
          res = await addToCart(item.variantId, 1);
          notifyHoodMutation(res);
        } catch {
          res = { cart: null, errors: [cs.cart.failed], warnings: [] };
        }
        if (res.cart && res.errors.length === 0) {
          last = res.cart;
          ok.push(item.id);
          setRows((rs) => rs.map((r, j) => (pairings[j]!.product.id === item.id ? { ...r, done: item.variantId } : r)));
        } else {
          failed += 1;
          errors.push(...res.errors);
        }
      }
      if (last) notifyCartChanged(last, { openDrawer: true, added: { count: ok.length, of: queue.length }, variantIds: queue.filter((q) => ok.includes(q.id)).map((q) => q.variantId) });
      setMsg(failed ? { ok: false, text: errors.length ? errors.join(" ") : t.completePartial(ok.length, queue.length, failed) } : { ok: true, text: t.completeAdded });
    });
  }

  const complete = chosen.length > 0 && todo.length === 0;
  const buttonLabel = pending ? t.adding : complete ? t.completeDone : anyDone ? t.completeAddRest(todo.length, total ? formatMoney(total, locale) : undefined) : t.completeAdd(todo.length, total ? formatMoney(total, locale) : undefined);

  const sceneAlt = scene ? (locale === "en" ? scene.alt.en : scene.alt.cs) : "";
  const tiles = (
    <ul className={`grid gap-x-4 gap-y-8 ${scene ? "grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3" : "grid-cols-1 sm:grid-cols-3"}`}>
      {pairings.map((pair, i) => {
        const row = rows[i]!;
        const p = pair.product;
        const multi = p.variants.length > 1;
        return (
          <li key={p.id} data-testid="pair-tile" className="flex gap-4 sm:flex-col sm:gap-3">
            <MorphSlot path={p.path} named={named[i] ?? false}>
              <Link href={p.path} data-morph-path={p.path} className="relative block aspect-[4/5] w-28 shrink-0 overflow-hidden bg-photo sm:w-auto">
                {p.image ? (
                  <Image src={imageUrl(p.image.src, "big")} alt={p.image.alt} fill sizes="(min-width: 1024px) 14rem, 30vw" className="object-contain mix-blend-multiply" />
                ) : null}
              </Link>
            </MorphSlot>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={p.path} className="-my-3 inline-block py-3 text-body font-semibold text-ink hover:underline">
                  {p.name}
                </Link>
                <span className="shrink-0 text-ink tabular-nums">{formatMoney(p.price, locale)}</span>
              </div>
              {pair.reason ? <p className="mt-1 text-caption leading-snug text-ink-2">{pair.reason}</p> : null}
              {multi ? (
                <div className="mt-3">
                  <VariantChips
                    choices={p.variants.map((v) => ({ id: v.id, label: v.label, available: v.available }))}
                    value={row.variantId ?? ""}
                    onChange={(id) => update(i, { variantId: id, on: true })}
                    invalid={row.on && !row.variantId}
                    label={`${t.variant}: ${p.name}`}
                  />
                </div>
              ) : null}
              <label className="mt-2 flex min-h-tap cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={row.on}
                  onChange={(e) => update(i, { on: e.target.checked, variantId: e.target.checked ? (row.variantId ?? single(pair)) : row.variantId })}
                  className="size-5 accent-[var(--color-accent)]"
                  aria-label={t.completeInclude(p.name)}
                />
                {t.completeSelected}
              </label>
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section data-hood-src="headless:ProductPairings" aria-labelledby={`${uid}-h`} className="container-shop">
      <div>
        <h2 id={`${uid}-h`} className="font-display text-display-m">
          {t.completeTitle}
        </h2>
        {scene ? (
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-8">
            <div data-testid="pair-scene" className="relative aspect-[3/2] overflow-hidden bg-photo lg:aspect-auto lg:min-h-full">
              <Image src={scene.src} alt={sceneAlt} fill sizes="(min-width: 1024px) 58vw, 100vw" className="object-cover" />
            </div>
            {tiles}
          </div>
        ) : (
          <div className="mt-6">{tiles}</div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-4">
          {unresolved > 0 ? <p className="text-sm text-ink-2">{t.completeUnresolved(unresolved)}</p> : null}
          {msg ? (
            <p role={msg.ok ? "status" : "alert"} className={`flex items-center gap-2 text-sm ${msg.ok ? "text-ok" : "text-sale"}`}>
              {msg.ok ? <PdpIcon name="check" className="size-4" /> : null}
              {msg.text}
            </p>
          ) : null}
          {picked.length === 0 && !complete ? <p className="text-sm text-ink-2">{t.completePickHint}</p> : null}
          <button
            type="button"
            data-sticky-yield=""
            onClick={addAll}
            disabled={pending || todo.length === 0}
            className="inline-flex min-h-tap items-center bg-accent px-5 font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
