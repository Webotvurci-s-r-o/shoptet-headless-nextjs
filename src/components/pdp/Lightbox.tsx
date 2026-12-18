"use client";

import { useDict } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import type { Shot } from "@/lib/content/product-story";
import { imageUrl } from "@/lib/domain/image";
import { HOME, MIN_SCALE, clampView, maxScaleFor, pinch, swipeDirection, toggleZoom, wheelScale, zoomAt, type View } from "@/lib/domain/zoom";
import { Icon } from "@/components/ui/Icon";
import { isFullBleed } from "./Gallery";
import { ON_MODEL_FADE_FULL, hasModelCaption, modelCaptionOf, onModelBackdrop } from "./onmodel";

interface Props {
  shots: Shot[];
  index: number;
  open: boolean;
  onIndex: (i: number) => void;
  onClose: () => void;
}

/** Full-screen viewer: photo fitted to the viewport, then zoom (double-tap, pinch, wheel) and pan. */
export function Lightbox({ shots, index, open, onIndex, onClose }: Props) {
  const cs = useDict();
  const t = cs.pdp;
  const ref = useRef<HTMLDialogElement>(null);
  const shot = shots[index];

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const go = (delta: number) => onIndex((index + delta + shots.length) % shots.length);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "Tab") {
      // keep focus inside the dialog even where the browser would escape to its chrome
      const items = Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  if (!shot) return null;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onKeyDown={onKey}
      aria-label={t.gallery}
      style={onModelBackdrop(shot)}
      data-onmodel={shot.role === "onmodel" ? "" : undefined}
      className="pdp-lightbox m-0 size-full max-h-none max-w-none p-0 text-ink backdrop:bg-black/80"
    >
      {open ? (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 px-4 py-2 sm:px-6">
            <p className="text-sm text-ink-2">
              {t.shot(index + 1, shots.length)}
              {shot.caption ? <span className="ml-3 text-ink">{shot.caption}</span> : null}
              {hasModelCaption(shots) ? (
                <span data-testid="model-caption-lightbox" className="block min-h-5 text-sm leading-5 text-ink">
                  {modelCaptionOf(shot, t.modelCaption)}
                </span>
              ) : null}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeLightbox}
              className="grid size-tap place-items-center rounded-full hover:bg-ink/10"
              autoFocus
            >
              <Icon name="close" className="size-6" />
            </button>
          </div>

          <Viewer key={shot.image.src} shot={shot} onSwipe={go} />

          {shots.length > 1 ? (
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <button type="button" onClick={() => go(-1)} aria-label={t.prevShot} className="grid size-tap shrink-0 place-items-center rounded-full bg-ink/10 hover:bg-ink/20">
                <Icon name="left" />
              </button>
              <ul className="flex min-w-0 flex-1 justify-start gap-2 overflow-x-auto p-1 [justify-content:safe_center]">
                {shots.map((s, i) => (
                  <li key={s.image.src} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => onIndex(i)}
                      aria-label={s.caption ?? t.shot(i + 1, shots.length)}
                      aria-current={i === index ? "true" : undefined}
                      className={`block size-14 overflow-hidden rounded-[0.5rem] bg-white ring-2 ${i === index ? "ring-accent" : "opacity-60 ring-transparent hover:opacity-100"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- tiny CDN thumbnail */}
                      <img src={imageUrl(s.image.src, "related")} alt="" className="size-full object-contain" loading="lazy" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => go(1)} aria-label={t.nextShot} className="grid size-tap shrink-0 place-items-center rounded-full bg-ink/10 hover:bg-ink/20">
                <Icon name="right" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

interface Pt {
  x: number;
  y: number;
}

/** One photo. Keyed by source, so its zoom state resets on every photo change and on close. */
function Viewer({ shot, onSwipe }: { shot: Shot; onSwipe: (delta: number) => void }) {
  const cs = useDict();
  const t = cs.pdp;
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>(HOME);
  const pointers = useRef(new Map<number, Pt>());
  const pinchPrev = useRef<{ dist: number; cx: number; cy: number } | null>(null);
  const gesture = useRef({ startX: 0, startY: 0, startT: 0, moved: false, multi: false, panned: false, maxDist: 0 });
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);

  const [view, setView] = useState<View>(HOME);
  const [ease, setEase] = useState(false);
  const [ready, setReady] = useState(false);
  const [measured, setMeasured] = useState<number | null>(null);
  const [naturalW, setNaturalW] = useState(shot.image.width ?? 0);
  const fullBleed = isFullBleed(shot);

  const dims = shot.image.width && shot.image.height ? shot.image.width / shot.image.height : null;
  const ratio = measured ?? dims ?? 1;

  function apply(v: View, animate: boolean) {
    viewRef.current = v;
    setEase(animate);
    setView(v);
  }

  function geometry() {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return null;
    const rect = stage.getBoundingClientRect();
    return {
      stage: { w: stage.clientWidth, h: stage.clientHeight },
      frame: { w: frame.offsetWidth, h: frame.offsetHeight },
      max: maxScaleFor(naturalW, frame.offsetWidth),
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
  }

  // the wheel listener is registered once; it reads the latest geometry through this ref
  const geometryRef = useRef(geometry);
  useEffect(() => {
    geometryRef.current = geometry;
  });

  function zoomButton() {
    const g = geometry();
    if (g) apply(toggleZoom(viewRef.current, 0, 0, g.stage, g.frame, g.max), true);
  }

  // expose the zoom cap (the photo's natural size, at most 4x) for tests and debugging
  useEffect(() => {
    const g = geometry();
    if (g && stageRef.current) stageRef.current.dataset.maxScale = g.max.toFixed(2);
  });

  // wheel must be non-passive to stop the page scrolling behind the dialog
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const g = geometryRef.current();
      if (!g) return;
      const v = viewRef.current;
      apply(zoomAt(v, wheelScale(v.scale, e.deltaY, e.deltaMode), e.clientX - g.cx, e.clientY - g.cy, g.stage, g.frame, g.max), false);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = gesture.current;
    if (pointers.current.size === 1) {
      gs.startX = e.clientX;
      gs.startY = e.clientY;
      gs.startT = e.timeStamp;
      gs.moved = false;
      gs.multi = false;
      gs.panned = false;
      gs.maxDist = 0;
    } else {
      gs.multi = true;
      const g = geometry();
      const [a, b] = [...pointers.current.values()];
      if (g && a && b) pinchPrev.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2 - g.cx, cy: (a.y + b.y) / 2 - g.cy };
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    const gs = gesture.current;
    const dist = Math.hypot(e.clientX - gs.startX, e.clientY - gs.startY);
    gs.maxDist = Math.max(gs.maxDist, dist);
    if (dist > 8) gs.moved = true;
    const g = geometry();
    if (!g) return;
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const before = pinchPrev.current;
      if (!a || !b || !before) return;
      const now = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2 - g.cx, cy: (a.y + b.y) / 2 - g.cy };
      apply(pinch(viewRef.current, before, now, g.stage, g.frame, g.max), false);
      pinchPrev.current = now;
    } else if (viewRef.current.scale > MIN_SCALE || g.frame.w > g.stage.w + 1 || g.frame.h > g.stage.h + 1) {
      // zoomed, or the photo is fitted to the height and wider than the screen: drag pans
      const v = viewRef.current;
      const nv = clampView({ ...v, x: v.x + next.x - prev.x, y: v.y + next.y - prev.y }, g.stage, g.frame, g.max);
      if (nv.x !== v.x || nv.y !== v.y) gs.panned = true;
      apply(nv, false);
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    if (!pointers.current.delete(e.pointerId)) return;
    pinchPrev.current = null;
    const gs = gesture.current;
    if (pointers.current.size > 0 || e.type === "pointercancel") return;
    const v = viewRef.current;
    if (gs.multi) {
      // fingers lifted after a pinch: snap back to the whole photo if zoomed out far enough
      if (v.scale < MIN_SCALE + 0.05) apply(HOME, true);
      return;
    }
    if (e.pointerType === "mouse" && gs.maxDist <= 5) {
      // desktop: a plain click (moved at most 5 px) toggles zoom; anything more was a pan
      const g = geometry();
      if (g) apply(toggleZoom(v, e.clientX - g.cx, e.clientY - g.cy, g.stage, g.frame, g.max), true);
      return;
    }
    if (gs.moved) {
      if (v.scale <= MIN_SCALE + 0.01 && !gs.panned) {
        const dir = swipeDirection(e.clientX - gs.startX, e.clientY - gs.startY);
        if (dir) onSwipe(dir);
      }
      return;
    }
    // a tap: two in quick succession is a double tap
    const prevTap = lastTap.current;
    if (prevTap && e.timeStamp - prevTap.t < 320 && Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 32) {
      lastTap.current = null;
      const g = geometry();
      if (g) apply(toggleZoom(v, e.clientX - g.cx, e.clientY - g.cy, g.stage, g.frame, g.max), true);
    } else {
      lastTap.current = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    }
  }

  const zoomed = view.scale > MIN_SCALE + 0.01;
  const loRef = (el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth) setMeasured(el.naturalWidth / el.naturalHeight);
  };
  const hiRef = (el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth) {
      setNaturalW(el.naturalWidth);
      setReady(true);
    }
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={stageRef}
        className={`lb-stage absolute inset-0 flex items-center justify-center overflow-hidden ${zoomed ? "cursor-zoom-out active:cursor-grabbing" : "cursor-zoom-in"}`}
        data-testid="lightbox-stage"
        data-scale={view.scale.toFixed(2)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          ref={frameRef}
          className={`lb-frame relative shrink-0 ${fullBleed ? "lb-frame--photo" : ""} ${ease ? "lb-frame--ease" : ""}`}
          style={{
            aspectRatio: ratio,
            ["--r" as string]: ratio,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
          data-testid="lightbox-frame"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- instant preview rendition while the original loads */}
          <img
            ref={loRef}
            src={imageUrl(shot.image.src, "big")}
            alt=""
            aria-hidden="true"
            draggable={false}
            onLoad={(e) => setMeasured(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
            style={shot.role === "onmodel" ? ON_MODEL_FADE_FULL : undefined}
            className="lb-img absolute inset-0 size-full object-contain"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- original file, swapped in once decoded */}
          <img
            ref={hiRef}
            src={imageUrl(shot.image.src, "orig")}
            alt={shot.image.alt}
            draggable={false}
            onLoad={(e) => {
              setMeasured(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight);
              setNaturalW(e.currentTarget.naturalWidth);
              setReady(true);
            }}
            data-ready={ready ? "" : undefined}
            style={shot.role === "onmodel" ? ON_MODEL_FADE_FULL : undefined}
            className="lb-img lb-hires absolute inset-0 size-full object-contain"
            data-testid="lightbox-image"
          />
        </div>
      </div>

      {!ready ? (
        <div role="status" aria-label={t.loadingPhoto} className="pointer-events-none absolute right-4 top-4">
          <div className="lb-spin" />
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex items-end justify-between gap-3 px-4 sm:px-6">
        {/* both variants are rendered; the pointer media query picks one, so there is no hydration mismatch */}
        <p className="rounded-full bg-paper/80 px-3 py-1 text-fine text-ink backdrop-blur" aria-live="polite">
          <span className="pointer-coarse:hidden" data-testid="zoom-hint-mouse">{zoomed ? t.zoomedHintMouse : t.zoomHintMouse}</span>
          <span className="hidden pointer-coarse:inline" data-testid="zoom-hint-touch">{zoomed ? t.zoomedHintTouch : t.zoomHintTouch}</span>
        </p>
        <button
          type="button"
          onClick={zoomButton}
          aria-label={zoomed ? t.zoomOut : t.zoomIn}
          className="pointer-events-auto ml-auto grid size-tap place-items-center rounded-full bg-paper/70 text-ink shadow-sm backdrop-blur hover:bg-paper"
        >
          {zoomed ? <span aria-hidden="true" className="text-2xl leading-none">&minus;</span> : <Icon name="plus" className="size-6" />}
        </button>
      </div>
    </div>
  );
}
