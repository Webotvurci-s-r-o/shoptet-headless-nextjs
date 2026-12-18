"use client";

import { useEffect, useState } from "react";
import type { HoodPayload } from "@/lib/hood/types";
import { useLocale } from "@/i18n/client";
import { hoodFor, type HoodDict } from "@/i18n/hood";
import { blockLabel, type XrayKind } from "@/lib/hood/xray";

interface Frame {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: XrayKind;
  text: string;
  /** Full label (with costs), used as the tooltip when the text is compact. */
  title: string;
  /** Label placement: above the frame, below it, or (no room anywhere) inside its top edge. */
  place: "above" | "below" | "inside";
  /** Label top relative to the frame top (stacked clear of neighbouring labels). */
  ly: number;
  /** Horizontal shift and max width that keep the label inside the viewport. */
  dx: number;
  maxW: number;
  /** Estimated label width, for collision stacking. */
  lw: number;
  /** Header region (sticky header, perk bar): label sits below the perk bar and wraps, never truncates. */
  region: boolean;
  /** Narrow viewport: every label is one truncated line. */
  narrow: boolean;
  /** Estimated label height (taller when a region label wraps). */
  lh: number;
  /** Repeated or stuck block: outlined, but no label (the enclosing block / top of page carries it). */
  noLabel: boolean;
}

/** Frame colours: readable on both the light page and the dark panels. */
export const XRAY_COLOR: Record<XrayKind, string> = {
  headless: "#6f9bff",
  rest: "#4fd68f",
  search: "#ffa23d",
  static: "#b4b6c4",
};

const MIN_SIZE = 24;
/** Outlines sit this far outside the block so they never clip glyphs or box edges. */
const PAD = 6;
const LABEL_H = 22;
/** Monospace 13 px (text-fine) glyph width, used to estimate label widths for collision stacking. */
const CHAR_W = 7.85;
/** Breadcrumb items are 44 px tap targets around ~20 px of text. */
const CRUMB_TRIM = 10;
const GAP = 6;

/** Bottom edge of the stuck header and sticky filter bar once scrolled: frames are clipped below it. */
function stuckBottom(): number {
  if (scrollY <= 24) return 0;
  let bottom = 0;
  document.querySelectorAll<HTMLElement>('header.sticky, [data-testid="filter-bar"]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.top <= bottom + 1 && r.bottom > bottom) bottom = r.bottom;
  });
  return Math.max(0, Math.ceil(bottom));
}

function measure(payload: HoodPayload, t: HoodDict): Frame[] {
  const out: Frame[] = [];
  const vw = innerWidth;
  const vh = innerHeight;
  const isRegion = (el: HTMLElement) => el.matches("header.sticky");
  let regionBottom = 0;
  document.querySelectorAll<HTMLElement>("[data-hood-src]").forEach((el) => {
    if (isRegion(el)) regionBottom = Math.max(regionBottom, el.getBoundingClientRect().bottom);
  });
  const seenCards = new Set<string>();
  document.querySelectorAll<HTMLElement>("[data-hood-src]").forEach((el, id) => {
    const r = el.getBoundingClientRect();
    if (r.width < MIN_SIZE || r.height < MIN_SIZE) return;
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return;
    const src = el.dataset.hoodSrc ?? "";
    const narrow = vw < 640;
    const { kind, text: full0 } = blockLabel(src, payload, t);
    const text = narrow ? blockLabel(src, payload, t, true).text : full0;
    // Inflate by PAD (the overlay clips at the viewport); a tall block scrolled past the top is clipped
    // to the viewport so its label stays visible.
    const x0 = r.left - PAD;
    const x1 = r.right + PAD;
    const y0 = Math.max(0, r.top - PAD);
    const y1 = Math.min(vh, r.bottom + PAD);
    const dx = Math.max(0, 4 - x0);
    const maxW = Math.max(64, Math.min(x1 - x0 - dx, vw - (x0 + dx) - 4));
    const region = isRegion(el);
    // One label per repeated block: a block whose enclosing hood block says the same (cards in a grid) is
    // framed only; free-standing cards share one label per text. Stuck blocks are labelled only at the page top.
    const parent = el.parentElement?.closest<HTMLElement>("[data-hood-src]");
    const isCard = el.hasAttribute("data-product-card");
    let noLabel = !!parent && (isCard || blockLabel(parent.dataset.hoodSrc ?? "", payload, t, narrow).text === text);
    if (!noLabel && isCard) {
      noLabel = seenCards.has(text);
      seenCards.add(text);
    }
    if (!noLabel && scrollY > 24 && ["sticky", "fixed"].includes(getComputedStyle(el).position)) noLabel = true;
    const full = text.length * CHAR_W + 14;
    const lw = Math.min(maxW, full);
    const lh = region && !narrow ? Math.max(1, Math.ceil(full / maxW)) * 16 + 6 : LABEL_H;
    out.push({ id, x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0), kind, text, title: full0, place: "inside", ly: 0, dx: Math.round(dx), maxW: Math.round(maxW), lw: Math.round(lw), region, narrow, lh, noLabel });
  });
  placeLabels(out, vw, vh, regionBottom, crumbsBox(vh), [...headingBoxes(vh), ...protectedBoxes(vh)], panelBox());
  return out;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Hood panel rectangle (fixed, bottom corner): labels never sit under it. */
function panelBox(): Box | null {
  const el = document.querySelector<HTMLElement>("[data-hood-panel]");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

/** Text extent of the breadcrumbs in the viewport (tap-target padding trimmed): labels keep off it. */
function crumbsBox(vh: number): Box | null {
  const rs = [...document.querySelectorAll<HTMLElement>('[data-testid="breadcrumbs"] li')]
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.bottom > 0 && r.top < vh);
  if (!rs.length) return null;
  const x = Math.min(...rs.map((r) => r.left));
  const y = Math.min(...rs.map((r) => r.top)) + CRUMB_TRIM;
  return { x, y, w: Math.max(...rs.map((r) => r.right)) - x, h: Math.max(...rs.map((r) => r.bottom)) - CRUMB_TRIM - y };
}

/** Tight text extents of visible headings and paragraphs in the viewport: labels never cover them. */
function headingBoxes(vh: number): Box[] {
  const out: Box[] = [];
  document.querySelectorAll<HTMLElement>("h1, h2, h3, p").forEach((h) => {
    if (h.closest("[data-hood-panel]") || !h.checkVisibility({ visibilityProperty: true })) return;
    const range = document.createRange();
    range.selectNodeContents(h);
    for (const r of range.getClientRects()) {
      if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
  });
  return out;
}

/** Card text (name, price, availability) and interactive controls in the viewport: labels never cover them. */
function protectedBoxes(vh: number): Box[] {
  const out: Box[] = [];
  const push = (r: DOMRect) => {
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  };
  document.querySelectorAll<HTMLElement>("[data-product-card]").forEach((card) => {
    const cr = card.getBoundingClientRect();
    if (cr.bottom < 0 || cr.top > vh) return;
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent?.trim() || !n.parentElement?.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) push(r);
    }
  });
  document.querySelectorAll<HTMLElement>("main button, main input, main select, main [role=button], main [role=tab]").forEach((el) => {
    if (!el.closest("[data-hood-panel]")) push(el.getBoundingClientRect());
  });
  return out;
}

/**
 * Labels live outside their box (above its top-left corner, or below the bottom edge when there is no room
 * above) so they never cover the block's own text. Labels that would overlap an earlier one stack away from
 * the box; with no room on either side a label falls back to the inside of the top edge.
 */
function placeLabels(frames: Frame[], vw: number, vh: number, regionBottom: number, crumbs: Box | null, headings: Box[] = [], panel: Box | null = null) {
  const placed: Box[] = [...(crumbs ? [crumbs] : []), ...headings, ...(panel ? [panel] : [])];
  /** Slide a label sideways out of the panel when its row meets the panel (towards the free side). */
  const clearPanel = (x: number, y: number, w: number, h = LABEL_H): number => {
    if (!panel || y >= panel.y + panel.h || panel.y >= y + h || x >= panel.x + panel.w || panel.x >= x + w) return x;
    return panel.x + panel.w / 2 < vw / 2 ? panel.x + panel.w + GAP : panel.x - w - GAP;
  };
  let floor = 0;
  const free = (x: number, y: number, w: number, minY = floor) => y >= minY && y + LABEL_H <= vh && x >= 4 && x + w <= vw - 4 && !placed.some((p) => x < p.x + p.w + 2 && p.x < x + w + 2 && y < p.y + p.h && p.y < y + LABEL_H);
  // Header-region labels go first, under the perk bar (never over the logo or the perk items). Stacked when the
  // breadcrumbs leave room; otherwise one row (left, then right of the breadcrumbs), last resort below them.
  const regions = frames.filter((f) => f.region && !f.noLabel);
  const top = regionBottom + (regions[0]?.narrow ? 2 : PAD + 2);
  const blockers = [...(crumbs ? [crumbs] : []), ...headings];
  const hits = (y: number, h: number, x = 0, w = vw) => blockers.some((c) => y < c.y + c.h && c.y < y + h && x < c.x + c.w + GAP && c.x < x + w + GAP);
  const stackH = regions.reduce((sum, f) => sum + f.lh + 2, 0);
  // Narrow viewport: one line each, so a row that is too wide gives up width on its longest label (ellipsis).
  if (regions.length > 1 && regions.every((f) => f.narrow) && hits(top, stackH)) {
    const widest = regions.reduce((a, b) => (b.lw > a.lw ? b : a));
    const others = regions.reduce((sum, f) => sum + (f === widest ? 0 : f.lw + GAP), 0);
    const room = Math.max(64, vw - 8 - others);
    if (widest.lw > room) {
      widest.lw = room;
      widest.maxW = Math.min(widest.maxW, room);
    }
  }
  const rowW = regions.reduce((sum, f) => sum + f.lw + GAP, -GAP);
  const rowH = Math.max(0, ...regions.map((f) => f.lh));
  const left = regions[0] ? regions[0].x + regions[0].dx : 4;
  let rowX: number | null = null;
  if (regions.length > 1 && hits(top, stackH)) {
    // Candidates: left, right of a left panel, right edge, left of a right panel; the row never sits under the panel.
    const rowOk = (x: number) => x >= 4 && x + rowW <= vw - 4 && !hits(top, rowH, x, rowW) && clearPanel(x, top, rowW, rowH) === x;
    const candidates = [left, ...(panel ? [panel.x + panel.w + GAP, panel.x - GAP - rowW] : []), vw - 4 - rowW];
    rowX = candidates.find(rowOk) ?? null;
  }
  let regionY = top;
  if (rowX !== null) {
    for (const f of regions) {
      f.place = "below";
      f.ly = regionY - f.y;
      f.dx = rowX - f.x;
      placed.push({ x: rowX, y: regionY, w: f.lw, h: f.lh });
      rowX += f.lw + GAP;
    }
    regionY += rowH + 2;
  } else {
    if (crumbs && hits(top, stackH)) regionY = Math.round(crumbs.y + crumbs.h + 2);
    // Last resort under the breadcrumbs: never over a heading either (step below whatever the stack would cover).
    for (let guard = 0; guard < 6; guard++) {
      const hit = blockers.find((c) => regionY < c.y + c.h && c.y < regionY + stackH);
      if (!hit) break;
      regionY = Math.round(hit.y + hit.h + 2);
    }
    for (const f of regions) {
      f.dx += clearPanel(f.x + f.dx, regionY, f.lw, f.lh) - (f.x + f.dx);
      f.place = "below";
      f.ly = regionY - f.y;
      placed.push({ x: f.x + f.dx, y: regionY, w: f.lw, h: f.lh });
      regionY += f.lh + 2;
    }
  }
  if (regionBottom > 0) floor = regionY;
  for (const f of frames) {
    if (f.region || f.noLabel) continue;
    let x = f.x + f.dx;
    let done = false;
    for (let slot = 0; slot < 6 && !done; slot++) {
      const y = f.y - LABEL_H * (slot + 1);
      const cx = clearPanel(x, y, f.lw);
      if (free(cx, y, f.lw)) {
        f.dx += cx - x;
        x = cx;
        f.place = "above";
        f.ly = y - f.y;
        placed.push({ x, y, w: f.lw, h: LABEL_H });
        done = true;
      }
    }
    for (let slot = 0; slot < 6 && !done; slot++) {
      const y = f.y + f.h + LABEL_H * slot;
      const cx = clearPanel(x, y, f.lw);
      if (free(cx, y, f.lw)) {
        f.dx += cx - x;
        x = cx;
        f.place = "below";
        f.ly = y - f.y;
        placed.push({ x, y, w: f.lw, h: LABEL_H });
        done = true;
      }
    }
    // No clear spot outside: inside the frame, top-right first, then top-left, stepping down past headings and labels.
    for (let slot = 0; slot < 12 && !done; slot++) {
      const ly = Math.max(0, floor - f.y) + LABEL_H * slot;
      if (ly + LABEL_H > f.h) break;
      for (const ldx of [Math.max(f.dx, Math.min(f.w - f.lw - 4, vw - 4 - f.lw - f.x)), f.dx]) {
        const lx = f.x + ldx;
        if (free(lx, f.y + ly, f.lw, 0)) {
          f.place = "inside";
          f.ly = ly;
          f.dx = ldx;
          placed.push({ x: lx, y: f.y + ly, w: f.lw, h: LABEL_H });
          done = true;
          break;
        }
      }
    }
    // Nowhere clear: rather no label than one covering text.
    if (!done) f.noLabel = true;
  }
}

function same(a: Frame[], b: Frame[]): boolean {
  return a.length === b.length && a.every((f, i) => f.id === b[i]!.id && f.x === b[i]!.x && f.y === b[i]!.y && f.w === b[i]!.w && f.h === b[i]!.h && f.dx === b[i]!.dx && f.place === b[i]!.place && f.ly === b[i]!.ly && f.noLabel === b[i]!.noLabel && f.text === b[i]!.text && f.title === b[i]!.title);
}

/**
 * Rentgen: a pointer-transparent overlay that outlines every `[data-hood-src]` block in the viewport
 * with a hairline in the colour of its data source and a small label. Positions come from
 * getBoundingClientRect; scroll, resize, ResizeObserver and DOM changes schedule one rAF recount.
 */
export function Xray({ payload, onCount }: { payload: HoodPayload | null; onCount?: (n: number) => void }) {
  const t = hoodFor(useLocale());
  const [frames, setFrames] = useState<Frame[]>([]);
  const [clip, setClip] = useState(0);

  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      if (!payload) return;
      const next = measure(payload, t);
      setFrames((prev) => (same(prev, next) ? prev : next));
      setClip(stuckBottom());
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    schedule();
    addEventListener("scroll", schedule, { passive: true, capture: true });
    addEventListener("resize", schedule);
    // Entry animations move text after the first count: recount when they settle.
    document.addEventListener("animationend", schedule, true);
    document.addEventListener("transitionend", schedule, true);
    const settle = window.setTimeout(schedule, 900);
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      removeEventListener("scroll", schedule, true);
      removeEventListener("resize", schedule);
      document.removeEventListener("animationend", schedule, true);
      document.removeEventListener("transitionend", schedule, true);
      clearTimeout(settle);
      ro.disconnect();
      mo.disconnect();
    };
  }, [payload, t]);

  useEffect(() => {
    onCount?.(frames.length);
  }, [frames.length, onCount]);

  return (
    <div aria-hidden data-hood-xray="" className="pointer-events-none fixed inset-0 z-54 overflow-hidden" style={clip ? { clipPath: `inset(${clip}px 0 0 0)` } : undefined}>
      {frames.map((f) => {
        const color = XRAY_COLOR[f.kind];
        return (
          <div
            key={f.id}
            data-hood-frame={f.kind}
            data-hood-frame-id={f.id}
            className="absolute top-0 left-0 rounded-[2px] will-change-transform"
            style={{
              transform: `translate3d(${f.x}px, ${f.y}px, 0)`,
              width: f.w,
              height: f.h,
              outline: `1px solid ${color}`,
              outlineOffset: 0,
                            background: `color-mix(in srgb, ${color} 5%, transparent)`,
            }}
          >
            {!f.noLabel && <span
              data-hood-label=""
              title={f.title}
              className={`absolute top-0 left-0 ${f.region && !f.narrow ? "whitespace-normal" : "truncate whitespace-nowrap"} border px-1.5 py-0.5 font-mono text-fine leading-4 ${f.place === "above" ? "rounded-t-[2px] border-b-0" : f.place === "below" ? "rounded-b-[2px] border-t-0" : "rounded-b-[2px] border-t-0"}`}
              style={{
                transform: `translate3d(${f.dx}px, ${f.ly}px, 0)`,
                maxWidth: f.maxW,
                color,
                borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
                background: "var(--c-panel)",
              }}
            >
              {f.text}
            </span>}
          </div>
        );
      })}
    </div>
  );
}
