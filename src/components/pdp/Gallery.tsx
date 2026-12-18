"use client";

import { useDict } from "@/i18n/client";
import { Img as Image } from "@/components/ui/Img";
import { ViewTransition, useEffect, useRef, type CSSProperties } from "react";
import { useMotionOk } from "@/components/product/useMotionOk";
import type { Shot } from "@/lib/content/product-story";
import { imageUrl } from "@/lib/domain/image";
import { Icon } from "@/components/ui/Icon";
import { PdpIcon } from "./icons";
import { ProductImage } from "@/components/ui/ProductImage";
import { hasModelCaption, modelCaptionOf } from "./onmodel";


/** Photos shot in context fill the frame; packshots sit whole on the photo plate. */
export function isFullBleed(shot: Shot): boolean {
  return shot.role === "macro" || shot.role === "scene";
}

interface Props {
  shots: Shot[];
  /** Changes when the gallery is reordered (colour switch): resets the track with a soft fade. */
  orderKey: string;
  index: number;
  onIndex: (i: number) => void;
  /** The user picked or settled on a slide (thumbnail, arrow, swipe end), never on intermediate scroll positions. */
  onPick?: (i: number) => void;
  onZoom: () => void;
  photoTransition: string;
  /** Receives the active slide element (source of the fly-to-bag animation). */
  activeRef: (el: HTMLElement | null) => void;
}

/** Colour names come lowercase from the catalog; captions show them capitalised. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Gallery({ shots, orderKey, index, onIndex, onPick, onZoom, photoTransition, activeRef }: Props) {
  const cs = useDict();
  const t = cs.pdp;
  const motion = useMotionOk();
  const track = useRef<HTMLDivElement>(null);
  const fromScroll = useRef(false);
  const pickRef = useRef(onPick);
  useEffect(() => {
    pickRef.current = onPick;
  });
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Thumbnails and variant changes scroll the track; swipes on the track update the index.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    const left = el.clientWidth * index;
    if (Math.abs(el.scrollLeft - left) > 4) {
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
    }
  }, [index]);

  const lastKey = useRef(orderKey);
  useEffect(() => {
    const el = track.current;
    if (!el || lastKey.current === orderKey) return;
    lastKey.current = orderKey;
    el.scrollTo({ left: 0, behavior: "auto" });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
    }
  }, [orderKey]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    // Desktop shows the whole mosaic: the bag flight leaves from its first tile.
    const mosaic = matchMedia("(min-width: 64rem)").matches;
    activeRef(el.children[mosaic ? 0 : index] as HTMLElement | null);
    // Shots change with the colour (new slide nodes at the same index): the ref must follow them.
  }, [index, activeRef, shots]);

  function onScroll() {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index && i >= 0 && i < shots.length) {
      fromScroll.current = true;
      onIndex(i);
    }
    // Report only where the scroll comes to rest (swipes and smooth scrolls pass through other slides).
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const j = Math.round(el.scrollLeft / el.clientWidth);
      if (j >= 0) pickRef.current?.(j);
    }, 160);
  }
  useEffect(() => () => clearTimeout(settle.current), []);

  const pick = (i: number) => {
    onIndex(i);
    onPick?.(i);
  };
  const go = (d: number) => pick((index + d + shots.length) % shots.length);

  const sizes = "(min-width: 64rem) 30vw, 100vw";
  // Desktop mosaic order: front, its partner (on model / second shot), macro across, the rest in pairs.
  // The DOM order stays the shot order (index, swipe, lightbox); only the visual order changes.
  const partner = shots.findIndex((s, i) => i > 0 && s.role === "onmodel") > 0 ? shots.findIndex((s, i) => i > 0 && s.role === "onmodel") : shots.length > 1 ? (shots[1]?.role === "macro" ? shots.findIndex((s, i) => i > 1 && s.role !== "macro") : 1) : -1;
  const macroAt = shots.findIndex((s, i) => i > 0 && s.role === "macro");
  const rank = (i: number) => (i === 0 ? 0 : i === partner ? 1 : i === macroAt ? 2 : 3 + i);
  const open = (i: number) => {
    if (!matchMedia("(min-width: 64rem)").matches) return;
    onIndex(i);
    onZoom();
  };
  return (
    <section aria-label={t.gallery} className="pdp-stage max-md:[&_[data-photo]]:max-h-[56svh] [--pdp-ratio:1/1] max-md:[--pdp-ratio:5/4] md:[--pdp-ratio:4/5]">
      <div className="relative">
        <div
          ref={track}
          onScroll={onScroll}
          className="pdp-track isolate flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain lg:grid lg:snap-none lg:grid-cols-2 lg:gap-3 lg:overflow-visible"
          tabIndex={-1}
        >
          {shots.map((shot, i) => {
            const slide = (
              <figure
                key={shot.image.src}
                data-morph-photo={i === 0 ? photoTransition : undefined}
                className={`relative w-full shrink-0 snap-center overflow-hidden lg:order-(--o) lg:cursor-zoom-in ${shots.length === 1 || (shot.role === "macro" && i === macroAt) ? "lg:col-span-2 lg:[--pdp-ratio:3/2]" : ""}`}
                style={{ "--o": rank(i) } as CSSProperties}
                data-tile={i}
                onClick={() => open(i)}
                aria-roledescription="slide"
                aria-label={t.shot(i + 1, shots.length)}
              >
                {isFullBleed(shot) || shot.role === "onmodel" ? (
                  <div data-photo="" className="relative aspect-(--pdp-ratio) overflow-hidden rounded-photo bg-photo">
                    <Image
                      src={imageUrl(shot.image.src, "orig")}
                      alt={shot.image.alt}
                      fill
                      sizes={sizes}
                      className={shot.role === "onmodel" ? "object-contain md:object-cover" : "object-cover"}
                      priority={i === 0}
                      fetchPriority={i === 0 ? "high" : undefined}
                      loading={i === partner ? "eager" : undefined}
                    />
                  </div>
                ) : (
                  <ProductImage
                    image={shot.image}
                    fit="contain"
                    ratio="var(--pdp-ratio)"
                    size="orig"
                    sizes={sizes}
                    priority={i === 0}
                    fetchPriority={i === 0 ? "high" : undefined}
                    eager={i === partner}
                  />
                )}
                {shot.role === "scene" || shot.note || (shot.role === "onmodel" && shot.model) ? (
                  <figcaption className="absolute bottom-3 left-3 rounded-control bg-paper px-2.5 py-1 text-[13px] text-ink">
                    {shot.role === "scene" ? t.illustrative : (shot.note ?? <span className="max-lg:hidden">{modelCaptionOf(shot, t.modelCaption)}</span>)}
                  </figcaption>
                ) : null}
              </figure>
            );
            return i === 0 ? (
              <ViewTransition key={shot.image.src} name={motion ? photoTransition : undefined} default="none" share="morph" enter="morph">
                {slide}
              </ViewTransition>
            ) : (
              slide
            );
          })}
        </div>

        <button
          type="button"
          onClick={onZoom}
          className="absolute right-3 bottom-3 z-20 inline-flex lg:top-3 lg:bottom-auto min-h-tap items-center gap-2 rounded-control bg-paper px-4 text-sm font-semibold text-ink hover:bg-paper-2"
        >
          <PdpIcon name="zoom" className="size-4.5" />
          {t.zoom}
        </button>
        {shots.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={t.prevShot}
              className="pdp-arrow absolute top-1/2 right-[3.75rem] z-20 hidden size-tap -translate-y-1/2 place-items-center rounded-control bg-paper text-ink hover:bg-paper-2 md:grid lg:hidden"
            >
              <Icon name="left" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={t.nextShot}
              className="pdp-arrow absolute top-1/2 right-3 z-20 hidden size-tap -translate-y-1/2 place-items-center rounded-control bg-paper text-ink hover:bg-paper-2 md:grid lg:hidden"
            >
              <Icon name="right" />
            </button>
            <p className="absolute top-3 left-3 z-10 rounded-control bg-paper px-2.5 py-0.5 text-[13px] text-ink tabular-nums md:hidden" aria-hidden="true">
              {index + 1}/{shots.length}
            </p>
          </>
        ) : null}
      </div>

      {/* On-model caption sits below the photo (never over it or the zoom button); the row is reserved for the whole gallery, so no layout shift. */}
      {hasModelCaption(shots) ? (
        <p data-testid="model-caption" className="mt-2 min-h-6 text-sm leading-6 text-ink-2 lg:hidden" aria-live="polite">
          {modelCaptionOf(shots[index], t.modelCaption)}
        </p>
      ) : null}

      {shots.length > 1 ? (
        <ul className="mt-2 hidden gap-2 overflow-x-auto pb-1 md:flex lg:hidden">
          {shots.map((shot, i) => (
            <li key={shot.image.src} className="w-14 shrink-0 lg:w-full">
              <button
                type="button"
                onClick={() => pick(i)}
                aria-label={shot.caption ? cap(shot.caption) : t.shot(i + 1, shots.length)}
                aria-current={i === index ? "true" : undefined}
                className="group block w-full text-left"
              >
                <span
                  className={`relative block aspect-[4/5] overflow-hidden rounded-photo border bg-photo transition-opacity duration-(--duration-fast) ${
                    i === index ? "border-ink" : "border-transparent opacity-70 group-hover:opacity-100"
                  }`}
                >
                  <Image
                    src={imageUrl(shot.image.src, "detail")}
                    alt=""
                    fill
                    sizes="6rem"
                    className={isFullBleed(shot) || shot.role === "onmodel" ? "object-cover" : "object-contain mix-blend-multiply"}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
