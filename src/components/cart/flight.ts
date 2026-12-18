/** Fly-to-bag after a confirmed add (AB6): ~420 ms ease-out arc (PERF-5: was 550 ms + 160 ms pause, 1 s of waiting after the server already answered), then the bag hops (BagCount). */
export const FLIGHT_MS = 420;
/** Pause between the landing and the drawer, so the lit bag is seen before the drawer covers it. */
export const LAND_TO_DRAWER_MS = 60;

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function imageOf(source: HTMLElement): HTMLImageElement | null {
  return source instanceof HTMLImageElement ? source : source.querySelector("img");
}

function visibleBag(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>("[data-cart-trigger]")) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) return el;
  }
  return null;
}

/** Viewport rect of the visible bag button (header), with a top-right fallback. */
export function bagRect(): DOMRect {
  const bag = visibleBag();
  return bag ? bag.getBoundingClientRect() : new DOMRect(innerWidth - 56, 16, 32, 32);
}

/** Where the photo lands: the bag icon, or the edge the drawer slides in from when the bag is off-screen. */
function landingRect(): DOMRect {
  const bag = visibleBag();
  if (bag) return bag.getBoundingClientRect();
  return new DOMRect(innerWidth - 44, innerHeight * 0.3, 32, 32);
}

const ARC_EASING = "cubic-bezier(.3,.55,.35,1)"; // soft ease-out: leaves briskly, settles into the bag

interface Flyer {
  el: HTMLDivElement;
  frames: Keyframe[];
}

function buildFlyer(source: HTMLElement, target: DOMRect, from: HTMLElement): Flyer | null {
  const img = imageOf(source);
  if (prefersReducedMotion() || !img || !(img.currentSrc || img.src)) return null;
  const a = from.getBoundingClientRect();
  if (a.width === 0 || a.height === 0) return null;

  const size = Math.min(120, Math.max(64, a.width * 0.45));
  const sx = a.left + a.width / 2;
  const sy = a.top + a.height / 2;
  const ex = target.left + target.width / 2;
  const ey = target.top + target.height / 2;
  const endScale = Math.max(0.12, (target.width * 0.7) / size);
  // Control point: rises first, then curves over into the bag (the apex stays inside the viewport).
  const ctrlX = sx + (ex - sx) * 0.25;
  const ctrlY = Math.max(size / 2 + 8, Math.min(sy, ey) - Math.min(140, Math.abs(sy - ey) * 0.35));

  const el = document.createElement("div");
  el.className = "cart-flyer";
  el.dataset.testid = "cart-flyer";
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `left:${sx - size / 2}px;top:${sy - size / 2}px;width:${size}px;height:${size}px`;
  const wall = getComputedStyle(source).getPropertyValue("--w-wall").trim();
  if (wall) el.style.setProperty("--w-wall", wall);
  const copy = document.createElement("img");
  copy.alt = "";
  copy.decoding = "sync";
  copy.src = img.currentSrc || img.src;
  el.appendChild(copy);
  document.body.appendChild(el);

  // Quadratic arc sampled into keyframes; the easing runs over the whole path, so the photo leaves quickly
  // and settles into the bag. Scale and a slight fade follow the path.
  const frames: Keyframe[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const u = 1 - t;
    const x = u * u * sx + 2 * u * t * ctrlX + t * t * ex;
    const y = u * u * sy + 2 * u * t * ctrlY + t * t * ey;
    const s = 1 + (endScale - 1) * t * t;
    frames.push({
      transform: `translate(${x - sx}px, ${y - sy}px) scale(${s}) rotate(${Math.sin(t * Math.PI) * -6}deg)`,
      opacity: t < 0.6 ? 1 : 1 - (t - 0.6) * 1.25,
      offset: t,
    });
  }
  return { el, frames };
}

/**
 * Flies a copy of the product photo from `source` (or `opts.from`, where the flight starts) to `target`
 * (viewport coordinates) along a quadratic arc whose apex stays inside the viewport. Resolves when
 * the flight ends. Does nothing (resolves at once) under reduced motion or without a usable source image.
 */
export function flyImage(source: HTMLElement, target: DOMRect, opts: { from?: HTMLElement } = {}): Promise<void> {
  const f = buildFlyer(source, target, opts.from ?? source);
  if (!f) return Promise.resolve();
  return f.el.animate(f.frames, { duration: FLIGHT_MS, easing: ARC_EASING }).finished.then(
    () => f.el.remove(),
    () => f.el.remove(),
  );
}

/** An element, or a getter for one when React may replace the node before the server answers (PDP gallery). */
export type FlightAnchor = HTMLElement | (() => HTMLElement | null | undefined);

interface PendingFlight {
  source: FlightAnchor;
  from: FlightAnchor;
}

function resolve(a: FlightAnchor): HTMLElement | null {
  const el = typeof a === "function" ? a() : a;
  return el && el.isConnected ? el : null;
}

const flights = new Map<number, PendingFlight>();
let latestId = 0;

/**
 * Common start of every "add to cart" action (PDP button, mobile sticky bar, card quick add, corner popover).
 * Only remembers where the photo will fly from (no layout read, nothing animates: the click stays cheap).
 * Nothing flies before the server confirms: `notifyCartChanged(cart, { openDrawer: true, flightId })` lands it,
 * `revertAddFlight` drops it after a failure.
 */
export function beginAddFlight(source: FlightAnchor | null | undefined, from?: FlightAnchor | null): number {
  latestId += 1;
  if (source) flights.set(latestId, { source, from: from ?? source });
  return latestId;
}

export function revertAddFlight(id: number): void {
  flights.delete(id);
}

/**
 * Confirmed add: flies the remembered photo into the bag (or towards the drawer when the bag is off-screen).
 * Resolves `true` after the landing, `false` at once when nothing flew (no flight, reduced motion, no image).
 */
export function landAddFlight(id: number | undefined): Promise<boolean> {
  const f = id === undefined ? undefined : flights.get(id);
  if (id !== undefined) flights.delete(id);
  const source = f ? resolve(f.source) : null;
  if (!f || !source) return Promise.resolve(false);
  const flyer = buildFlyer(source, landingRect(), resolve(f.from) ?? source);
  if (!flyer) return Promise.resolve(false);
  const anim = flyer.el.animate(flyer.frames, { duration: FLIGHT_MS, easing: ARC_EASING, fill: "forwards" });
  const end = () => {
    flyer.el.remove();
    return true;
  };
  return anim.finished.then(end, end);
}
