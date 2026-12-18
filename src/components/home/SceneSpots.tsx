"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { notifyCartChanged, notifyHoodMutation } from "@/components/cart/events";
import { beginAddFlight, revertAddFlight } from "@/components/cart/flight";
import { Img } from "@/components/ui/Img";
import { useDict } from "@/i18n/client";
import { addToCart } from "@/lib/cart/actions";
import { afterPaint } from "@/components/ui/after-paint";
import { imageUrl } from "@/lib/domain/image";

export interface SpotData {
  name: string;
  path: string;
  image: { src: string; alt: string; width: number | null; height: number | null } | null;
  /** Price formatted on the server. */
  price: string;
  variantId: string;
  available: boolean;
  /** Percent of the wide photo. */
  x: number;
  y: number;
  /** Percent of the mobile crop; null = no hotspot on a phone. */
  mx: number | null;
}

/**
 * Hotspots on the hero scene (v5 §6): a 28 px white dot per thing, a card that grows from the dot (180 ms) with
 * photo, price and "Do košíku". Buttons with a name; Esc and a click outside close the card, focus returns to the dot.
 * Hover or focus on a dot lights the matching row in the list (CSS, `[data-scene] :has()` in home.css).
 */
export function SceneSpots({ spots }: { spots: SpotData[] }) {
  const cs = useDict();
  const [open, setOpen] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const dots = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      dots.current[open]?.focus();
      setOpen(null);
    };
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(null);
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={root} className="scene-spots">
      {spots.map((s, i) => (
        <div
          key={s.variantId}
          className="scene-spot"
          data-open={open === i ? "" : undefined}
          data-d-only={s.mx === null ? "" : undefined}
          data-side={s.x > 58 ? "l" : "r"}
          style={{ "--x": s.x, "--y": s.y, "--mx": s.mx ?? 0 } as React.CSSProperties}
        >
          <button
            type="button"
            ref={(el) => {
              dots.current[i] = el;
            }}
            data-spot={i}
            data-testid="scene-spot"
            aria-expanded={open === i}
            aria-label={cs.home.sceneSpot(s.name, s.price)}
            className="scene-spot__dot"
            onClick={() => setOpen(open === i ? null : i)}
          />
          {open === i ? <SpotCard spot={s} onClose={() => setOpen(null)} /> : null}
        </div>
      ))}
    </div>
  );
}

function SpotCard({ spot, onClose }: { spot: SpotData; onClose: () => void }) {
  const cs = useDict();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const photo = useRef<HTMLDivElement>(null);

  function add() {
    if (pending) return;
    const source = photo.current?.querySelector<HTMLElement>("img") ?? null;
    const flight = beginAddFlight(source);
    start(async () => {
      let res: Awaited<ReturnType<typeof addToCart>>;
      try {
        await afterPaint();
        res = await addToCart(spot.variantId, 1);
        notifyHoodMutation(res);
      } catch {
        res = { cart: null, errors: [cs.cart.failed], warnings: [] };
      }
      const ok = res.cart !== null && res.errors.length === 0;
      if (!ok) revertAddFlight(flight);
      if (res.cart) notifyCartChanged(res.cart, { openDrawer: ok, source, variantIds: ok ? [spot.variantId] : undefined, flightId: flight });
      setStatus(ok ? "done" : "error");
    });
  }

  return (
    <div role="group" aria-label={spot.name} data-testid="scene-card" className="scene-card">
      <div ref={photo} className="scene-card__photo">
        {spot.image ? (
          <Img src={imageUrl(spot.image.src, "big")} alt={spot.image.alt} width={spot.image.width ?? 1200} height={spot.image.height ?? 900} sizes="120px" className="size-full object-contain mix-blend-multiply" />
        ) : null}
      </div>
      <div className="scene-card__body">
        <Link href={spot.path} className="scene-card__name">
          {spot.name}
        </Link>
        <span className="tabular-nums">{spot.price}</span>
        <button type="button" onClick={add} disabled={pending || !spot.available} data-testid="scene-card-add" data-status={status} className="scene-card__add">
          {!spot.available ? cs.home.cornerSoldOut : status === "done" ? cs.home.sceneAdded : cs.home.sceneAdd}
        </button>
      </div>
      <button type="button" onClick={onClose} aria-label={cs.home.sceneCardClose} className="scene-card__close">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
