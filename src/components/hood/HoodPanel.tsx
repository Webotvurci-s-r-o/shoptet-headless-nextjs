"use client";

import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n/client";
import { payloadSummary } from "@/lib/hood/summary";
import { hoodFor, type HoodDict } from "@/i18n/hood";
import { groupEntries, type EntryGroup } from "@/lib/hood/group";
import { mergePayloads } from "@/lib/hood/payload";
import { currentHoodState } from "@/lib/hood/state";
import { XRAY_COLOR, Xray } from "./Xray";
import { HEADLESS_BUDGET, HOOD_MUTATION_EVENT, HOOD_STATE_EVENT, type HoodMutation, type HoodPayload } from "@/lib/hood/types";
import {
  VITAL_NAMES,
  formatVital,
  observeVitals,
  rateVital,
  vitalsSnapshot,
  type VitalName,
} from "@/lib/hood/vitals";

type ReportFn = Parameters<typeof useReportWebVitals>[0];

const MAX_CHIPS = 6;
const num = new Intl.NumberFormat("cs-CZ");
const clocks = {
  cs: new Intl.DateTimeFormat("cs-CZ", { hour: "2-digit", minute: "2-digit" }),
  en: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }),
};

function duration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86_400)} d`;
}

function readPayload(): HoodPayload | null {
  const scripts = document.querySelectorAll<HTMLScriptElement>("script[data-hood]");
  return mergePayloads([...scripts].map((s) => s.textContent ?? ""));
}

const RATING_CLASS = {
  good: "text-[#7ee2a8]",
  "needs-improvement": "text-[#ffd27a]",
  poor: "text-[#ff8f86]",
} as const;

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-white/10 px-4 py-3">
      <h3 className="mb-2 text-[.8125rem] font-semibold text-on-panel">{title}</h3>
      {children}
    </section>
  );
}


const XRAY_KEY = "vt-hood-xray";
const COLLAPSE_KEY = "vt-hood-min";

function readFlag(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/** True once the visitor has chosen (either way) on this tab; the mobile default is collapsed until then. */
function readFlagSet(key: string): boolean {
  try {
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

function writeFlag(key: string, on: boolean): void {
  try {
    sessionStorage.setItem(key, on ? "1" : "0");
  } catch {
    // storage blocked
  }
}

/**
 * What this visit cost, only as far as the data proves it. Static/ISR HTML comes from cache, so the visit
 * spent nothing (unless the page was generated moments ago, then the request may be the one that built it).
 * Dynamic pages: points of calls that missed the data cache in this request.
 */
function visitSummary(t: HoodDict, p: HoodPayload, now: number): { kind: string; cost: number; note: string } | null {
  const calls = p.totals.count;
  if (p.mode !== "dynamic") {
    const age = (now - new Date(p.generatedAt).getTime()) / 1000;
    if (age < 10) return { kind: "fresh", cost: p.totals.spent, note: t.visitFresh };
    return { kind: "cached", cost: 0, note: t.visitCached };
  }
  if (calls === 0) return null;
  return { kind: "dynamic", cost: p.totals.spent, note: p.totals.spent === 0 ? t.visitAllCached : t.visitDynamic };
}

function costText(t: HoodDict, cost: number | null, hit = false): string {
  if (cost === null) return "–";
  return hit ? t.costCached(num.format(cost)) : `${num.format(cost)} ${t.points}`;
}

function Group({ group, t }: { group: EntryGroup; t: HoodDict }) {
  const [open, setOpen] = useState(false);
  const many = group.entries.length > 1;
  const timing = group.error ? t.failed : group.allHits ? t.fromCache : `${Math.round(group.ms)} ms`;
  const title = `${t.kinds[group.kind]}: ${group.name}`;
  if (!many) {
    return (
      <li className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate" title={title}>{group.name}</span>
        {group.allHits && !group.error ? null : <span className="text-on-panel-2">{timing}</span>}
        <span className={`text-right whitespace-nowrap ${group.allHits && group.cost !== null ? "min-w-14 text-on-panel-2" : "w-14"}`}>{costText(t, group.cost, group.allHits)}</span>
      </li>
    );
  }
  return (
    <li data-hood-group={group.name}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? t.groupClose(group.name) : t.groupOpen(group.name)}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 sm:min-h-7 sm:items-baseline rounded-control text-left hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span aria-hidden className={`w-2 flex-none text-on-panel-2 transition-transform ${open ? "rotate-90" : ""}`}>›</span>
        <span className="min-w-0 flex-1 truncate" title={title}>
          {group.name} <span className="text-on-panel">×{group.entries.length}</span>
        </span>
        {group.allHits && !group.error ? null : <span className="text-on-panel-2">{timing}</span>}
        <span className={`text-right whitespace-nowrap ${group.allHits && group.cost !== null ? "min-w-14 text-on-panel-2" : "w-14"}`}>{costText(t, group.cost, group.allHits)}</span>
      </button>
      {open ? (
        <ul className="mt-0.5 space-y-0.5 border-l border-white/10 pl-3" data-hood-group-items>
          {group.entries.map((e) => (
            <li key={e.seq} className="flex items-baseline gap-2 text-on-panel-2">
              <span className="min-w-0 flex-1 truncate">#{e.seq}</span>
              {e.cache === "hit" && !e.error ? null : <span>{e.error ? t.failed : `${e.ms} ms`}</span>}
              <span className="min-w-14 text-right whitespace-nowrap">{costText(t, e.cost, e.cache === "hit")}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Desktop: the expanded panel survives client navigations (it does not cover the page there). */
const DESKTOP = "(min-width: 64rem)";
const isDesktop = () => typeof matchMedia === "function" && matchMedia(DESKTOP).matches;

/**
 * Initial collapsed state. An explicit open (CTA, ?kapota=1, key K) is expanded; on desktop a restored panel
 * keeps the visitor's last choice (expanded only if they expanded it); below desktop it starts collapsed.
 */
function initialMin(explicit: boolean, restored: boolean): boolean {
  if (explicit) return false;
  if (isDesktop()) return !readFlagSet(COLLAPSE_KEY) ? restored : readFlag(COLLAPSE_KEY);
  return restored || readFlag(COLLAPSE_KEY) || (typeof matchMedia === "function" && matchMedia("(max-width: 639px)").matches && !readFlagSet(COLLAPSE_KEY));
}

/** Wide enough for the expanded panel to sit beside the PDP gallery without covering it. */
const PDP_WIDE = 1600;
const pdpHoldNow = () => typeof document !== "undefined" && innerWidth < PDP_WIDE && isDesktop() && !!document.querySelector(".pdp-sticky");

/** Primary controls an expanded desktop panel never covers. */
const AVOID = '.pdp-arrow, [data-testid="pdp-add"], [data-testid^="checkout-link"]';

/** Smallest height an expanded desktop panel keeps when dodging PDP controls. */
const MIN_PANEL_H = 160;

/** "Pod kapotou" panel (K2a minimal version; K2b adds Rentgen and polish). Loaded lazily by HoodLauncher. */
export default function HoodPanel({ onClose, agencyHref, startCollapsed = false, expandNonce = 0 }: { onClose: () => void; agencyHref: string; startCollapsed?: boolean; expandNonce?: number }) {
  const locale = useLocale();
  const t = hoodFor(locale);
  const pathname = usePathname();
  // Client only (ssr: false): the page data is in the DOM already, so the first paint has its final size.
  const [payload, setPayload] = useState<HoodPayload | null>(() => currentHoodState() ?? readPayload());
  // Client only (loaded with ssr: false): buffered TTFB/FCP are there right away.
  const [vitals, setVitals] = useState<Partial<Record<VitalName, number>>>(() => vitalsSnapshot());
  const [mutation, setMutation] = useState<HoodMutation | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [xray, setXray] = useState(() => readFlag(XRAY_KEY));
  const [minStored, setMin] = useState(() => initialMin(expandNonce > 0, startCollapsed));
  // PDP on a viewport under 1600 px: a panel that is only restored from the tab state shows as the icon (the stored
  // state is untouched), because expanded it covers the gallery. Decided before the first paint, like the restore.
  const [hold, setHold] = useState(() => expandNonce === 0 && pdpHoldNow());
  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);
  const min = minStored || hold;

  // An explicit open counts as the visitor expanding the panel; another one while it is up expands it again.
  const seenNonce = useRef(0);
  useEffect(() => {
    if (seenNonce.current === expandNonce) return;
    seenNonce.current = expandNonce;
    writeFlag(COLLAPSE_KEY, false);
    setMin(false);
    setHold(false);
  }, [expandNonce]);
  const [frameCount, setFrameCount] = useState(0);
  // Mobile: with Rentgen on the panel shrinks to a low bar so the outlines stay visible; `barOpen` expands it back.
  const [narrow, setNarrow] = useState(false);
  const [barOpen, setBarOpen] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(max-width: 639px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [lift, setLift] = useState(0);
  const [maxH, setMaxH] = useState<number | undefined>(undefined);
  const [side, setSide] = useState<"left" | "right">("right");

  const put = useCallback((name: VitalName, value: number) => setVitals((v) => ({ ...v, [name]: value })), []);
  const report = useCallback<ReportFn>((m) => put(m.name as VitalName, m.value), [put]);
  useReportWebVitals(report);

  // After a navigation, before the new page paints: re-read its data (soft navigations bring their own page
  // script) and, below desktop, collapse (there the panel would cover half the page). Desktop keeps the state.
  const lastPath = useRef(pathname);
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    /* eslint-disable react-hooks/set-state-in-effect -- sync with the newly committed page before paint */
    setPayload(currentHoodState() ?? readPayload());
    setNow(Date.now());
    if (!isDesktop()) {
      setMin(true);
      setBarOpen(false);
    }
    setHold(pdpHoldNow());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pathname]);

  useEffect(() => {
    const stop = observeVitals(put);
    const onMutation = (e: Event) => setMutation((e as CustomEvent<HoodMutation>).detail);
    const onState = (e: Event) => {
      setPayload((e as CustomEvent<HoodPayload | null>).detail ?? readPayload());
      setNow(Date.now());
    };
    const onKey = (e: KeyboardEvent) => {
      // Esc only collapses: the panel stays on to show how the next page costs. An open dialog takes Esc itself.
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (holdRef.current) return; // already shown as the icon; the stored state stays
      writeFlag(COLLAPSE_KEY, true);
      writeFlag(XRAY_KEY, false);
      setXray(false);
      setMin(true);
    };
    addEventListener(HOOD_MUTATION_EVENT, onMutation);
    addEventListener(HOOD_STATE_EVENT, onState);
    addEventListener("keydown", onKey);
    return () => {
      stop();
      removeEventListener(HOOD_MUTATION_EVENT, onMutation);
      removeEventListener(HOOD_STATE_EVENT, onState);
      removeEventListener("keydown", onKey);
    };
  }, [put]);

  // Bottom stack. Mobile: cookie bar, then the sticky buy bar (above the cookie bar via --cookie-h), then this
  // panel. Desktop: the panel is bottom-right and only rises above the cookie bar if the two would overlap
  // horizontally (narrow desktop). Lift = distance from the viewport bottom to the top of the fixed bars.
  // Runs before the first paint of every placement (layout effect), so the panel never appears in one spot and
  // then jumps: a moving fixed element counts as a layout shift. On desktop the side and height cap are chosen
  // once per page and state; later DOM changes or scrolling do not move the panel (only a resize does).
  useLayoutEffect(() => {
    let raf = 0;
    let locked: { left: boolean; cap: number | undefined } | null = null;
    const measure = () => {
      raf = 0;
      if (!matchMedia("(max-width: 639px)").matches) {
        // An expanded panel hides the cookie bar (see globals.css), so only a collapsed pill dodges it.
        const c = min ? document.querySelector<HTMLElement>(".cookie-bar") : null;
        // The PDP buy box fills the right column, so there the panel takes the gallery side (left). A collapsed
        // pill gives way to the cookie bar (bottom-left) by moving to the free bottom-right corner, which is
        // clear of the buy box; an expanded panel stays left and rises above the cookie bar.
        const pdp = !!document.querySelector(".pdp-sticky");
        const cr = c?.getBoundingClientRect();
        const cookieLeft = !!cr && cr.width > 0 && cr.left - 8 < 16 + 320;
        let left = pdp && !(min && cookieLeft);
        const r = c?.getBoundingClientRect();
        const lift0 = (from: number) => {
          const overlaps = !!r && r.width > 0 && r.right + 8 > from && r.left - 8 < from + 320;
          return overlaps && r ? Math.max(16, Math.round(innerHeight - r.top + 8)) : 0;
        };
        // An expanded panel must not cover the PDP gallery arrows, the buy CTA or the cart checkout CTA: pick the
        // side with more room and cap its height so its top stays below whatever it would otherwise cover (it
        // scrolls inside). Off the PDP it keeps the right side unless the left has clearly more room.
        let cap: number | undefined;
        const avoid = locked || min ? [] : [...document.querySelectorAll<HTMLElement>(AVOID)]
          .map((e) => e.getBoundingClientRect())
          .filter((b) => b.width > 0 && b.bottom > 0 && b.top < innerHeight);
        if (locked) ({ left, cap } = locked);
        else if (!min && (pdp || avoid.length)) {
          const room = (isLeft: boolean) => {
            const from = isLeft ? 16 : innerWidth - 16 - 320;
            let top = 0;
            for (const b of avoid) if (b.right + 8 > from && b.left - 8 < from + 320) top = Math.max(top, b.bottom + 8);
            return innerHeight - Math.max(16, lift0(from)) - top;
          };
          const rl = room(true);
          const rr = room(false);
          left = pdp ? rl >= rr - 20 : rl > rr + 20;
          cap = Math.max(MIN_PANEL_H, Math.round(Math.min(left ? rl : rr, pdp ? Infinity : innerHeight * 0.65)));
        }
        // The collapsed 44 px chip may still hop to the free corner (cookie bar); it is too small to matter.
        if (!min) locked = { left, cap };
        setSide(left ? "left" : "right");
        setMaxH(cap);
        const from = left ? 16 : innerWidth - 16 - 320;
        let l = lift0(from);
        if (min) {
          // The collapsed chip hops above the buy or checkout CTA when it would sit on top of it.
          const x0 = left ? 16 : innerWidth - 16 - 44;
          for (const e of document.querySelectorAll<HTMLElement>(AVOID)) {
            const b = e.getBoundingClientRect();
            const hitsX = b.width > 0 && b.right + 8 > x0 && b.left - 8 < x0 + 44;
            const hitsY = b.bottom > innerHeight - 16 - 44 - l - 8 && b.top < innerHeight - 16 - l + 8;
            if (hitsX && hitsY && b.top > 0) l = Math.max(l, Math.round(innerHeight - b.top - 8));
          }
        }
        return setLift(l);
      }
      setMaxH(undefined);
      const bar = document.querySelector<HTMLElement>(".pdp-sticky");
      const cookie = min ? parseFloat(document.documentElement.style.getPropertyValue("--cookie-h")) || 0 : 0;
      let top = innerHeight - cookie;
      if (bar && getComputedStyle(bar).position === "fixed" && getComputedStyle(bar).visibility !== "hidden" && bar.dataset.hidden !== "true") {
        // Layout size, not the transformed rect: the bar may still be sliding when this runs.
        top = Math.min(top, innerHeight - cookie - bar.offsetHeight);
      }
      setLift(Math.max(0, Math.round(innerHeight - top)));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const onResize = () => {
      locked = null;
      schedule();
    };
    // Mobile: the sticky buy bar slides with scrolling and the panel rides on it. Desktop ignores scrolling.
    const onScroll = () => {
      if (matchMedia("(max-width: 639px)").matches) schedule();
    };
    measure();
    addEventListener("resize", onResize);
    addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("transitionend", schedule, true);
    document.addEventListener("transitioncancel", schedule, true);
    const mo = new MutationObserver(schedule);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-hidden"] });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", onResize);
      removeEventListener("scroll", onScroll);
      document.removeEventListener("transitionend", schedule, true);
      document.removeEventListener("transitioncancel", schedule, true);
      mo.disconnect();
    };
  }, [pathname, min]);

  // Footer agency strip: the collapsed bulb rides up above it while the strip is in view, so it never covers the
  // CTA (follows the scroll, so it is a transform only and causes no layout shift).
  const [stripLift, setStripLift] = useState(0);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const strip = document.querySelector<HTMLElement>('[data-testid="agency-strip"]');
      const desktop = !matchMedia("(max-width: 639px)").matches;
      const top = strip && desktop && min ? strip.getBoundingClientRect().top : Infinity;
      setStripLift(Math.max(0, Math.round(innerHeight - top - 8)));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, [min, pathname]);

  // Mobile: the bottom bar is fixed, so the footer gets bottom padding of its height (signature and CTA stay reachable).
  const asideRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = asideRef.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => {
      const mobile = matchMedia("(max-width: 639px)").matches;
      root.style.setProperty("--hood-bar-h", mobile ? `${el.offsetHeight}px` : "0px");
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      removeEventListener("resize", apply);
      root.style.removeProperty("--hood-bar-h");
    };
  }, []);

  const compact = xray && narrow && !barOpen && !min;
  const toggleXray = () => {
    setBarOpen(false);
    setXray((v) => {
      writeFlag(XRAY_KEY, !v);
      return !v;
    });
  };
  const toggleMin = () => {
    // Expanding by choice also leaves the low Rentgen bar.
    if (min || hold) setBarOpen(true);
    // Collapsing also switches Rentgen off; expanding again leaves it off.
    if (!min) {
      writeFlag(XRAY_KEY, false);
      setXray(false);
    }
    if (hold) {
      // The icon of a held panel: expanding is the visitor's explicit choice.
      writeFlag(COLLAPSE_KEY, false);
      setMin(false);
      setHold(false);
      return;
    }
    setMin((v) => {
      writeFlag(COLLAPSE_KEY, !v);
      return !v;
    });
  };

  const totals = payload?.totals;
  const groups = payload ? groupEntries(payload.entries) : [];
  const generated = payload ? new Date(payload.generatedAt) : null;
  const visit = payload ? visitSummary(t, payload, now) : null;
  const summary = payload ? payloadSummary(t, payload, num.format) : null;

  return (
    <>
      {xray ? <Xray payload={payload} onCount={setFrameCount} /> : null}
      <aside
        data-hood-panel="v1"
        data-hood-side={side}
        data-min={min || compact ? "" : undefined}
        data-compact={compact ? "" : undefined}
        aria-label={t.title}
        ref={asideRef}
        style={{ ...(lift || stripLift ? { transform: `translateY(${-Math.max(lift, stripLift)}px)` } : null), ...(maxH ? { "--hood-cap": `${maxH}px` } : null), "--hood-fit": `calc(100svh - var(--spacing-header) - 2.25rem - 1px - 2rem - ${Math.max(lift, stripLift)}px)` } as CSSProperties}
        className={`fixed inset-x-0 bottom-0 z-55 flex max-h-[min(var(--hood-cap,60vh),var(--hood-fit))] flex-col overflow-hidden rounded-t-panel border border-b-0 border-white/20 bg-panel text-on-panel shadow-none sm:inset-x-auto sm:bottom-4 ${side === "left" ? "sm:left-4" : "sm:right-4"} ${min ? "sm:size-11 sm:rounded-control sm:border-b" : "sm:w-[320px] sm:rounded-panel sm:border-b"} sm:max-h-[min(var(--hood-cap,65vh),var(--hood-fit))]`}
      >
        {min ? (
          <button
            type="button"
            onClick={toggleMin}
            aria-label={t.expand}
            title={t.title}
            aria-expanded={false}
            data-hood-icon=""
            className="hidden size-11 flex-none place-items-center rounded-control text-on-panel hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent sm:grid"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" />
            </svg>
          </button>
        ) : null}
        {compact ? (
          <div data-hood-bar="" className="relative flex h-16 items-center gap-2 px-4">
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[.8125rem] font-semibold text-on-panel">{t.xrayLabel}</p>
              <p className="truncate text-fine text-on-panel-2" data-hood-xray-count="">{t.xrayCount(frameCount)}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked
              aria-label={t.xrayLabel}
              data-hood-bar-toggle=""
              onClick={toggleXray}
              className="relative h-6 w-11 flex-none rounded-control border border-white/20 bg-accent before:absolute before:-inset-x-px before:-inset-y-3 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span aria-hidden className="absolute top-0.5 left-0.5 size-4.5 translate-x-5 rounded-[2px] bg-white" />
            </button>
            <button
              type="button"
              onClick={() => setBarOpen(true)}
              aria-label={t.expand}
              aria-expanded={false}
              data-hood-bar-expand=""
              className="relative grid size-11 flex-none place-items-center rounded-control text-on-panel-2 before:absolute before:-inset-1 before:content-[''] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span aria-hidden className="text-lg leading-none rotate-180">⌄</span>
            </button>
          </div>
        ) : null}
        <button
          type="button"
          onClick={toggleMin}
          aria-label={min ? t.expand : t.collapse}
          aria-expanded={!min}
          className={`h-11 w-full flex-none place-items-center sm:hidden ${compact ? "hidden" : "grid"}`}
        >
          <span aria-hidden className="h-1 w-10 rounded-[2px] bg-white/30" />
        </button>
        <header className={`relative items-center justify-between gap-1 px-4 pb-1 sm:pt-3 sm:pb-2 ${compact ? "hidden" : "flex"} ${min ? "sm:hidden" : ""}`}>
          <h2 className="text-title-s font-semibold">{t.title}</h2>
          {min && totals && totals.count > 0 ? (
            <p className="min-w-0 flex-1 truncate text-fine text-on-panel-2 sm:hidden" data-hood-summary="">
              {summary?.short}
            </p>
          ) : null}
          <div className="flex items-center">
            <button
              type="button"
              onClick={toggleMin}
              aria-label={min ? t.expand : t.collapse}
              aria-expanded={!min}
              data-hood-collapse=""
              className="relative hidden size-9 place-items-center rounded-control before:absolute before:-inset-1 before:content-[''] text-on-panel-2 hover:bg-white/10 hover:text-on-panel focus-visible:outline-2 focus-visible:outline-accent sm:grid"
            >
              <span aria-hidden className={`text-lg leading-none transition-transform ${min ? "rotate-180" : ""}`}>⌄</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="relative grid size-9 place-items-center rounded-control before:absolute before:-inset-1 before:content-[''] text-on-panel-2 hover:bg-white/10 hover:text-on-panel focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span aria-hidden className="text-xl leading-none">×</span>
            </button>
          </div>
        </header>

      <div hidden={min || compact} className="relative overflow-y-auto overscroll-contain pb-2 text-[.8125rem] leading-snug tabular-nums">
        {payload ? (
          <p className="px-4 pb-2 font-semibold text-on-panel" data-hood-intro="" data-hood-proof="" data-hood-proof-calls={summary?.calls ?? 0} data-hood-proof-cost={totals?.cost ?? 0}>
            {t.proofPage}: {t.modes[payload.mode]}, {summary?.full}
          </p>
        ) : (
          <p className="px-4 pb-3 text-on-panel-2" data-hood-intro="">{t.noData}</p>
        )}
        <section className="border-t border-white/10 px-4 py-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <h3 id="hood-xray-label" className="text-[.8125rem] font-semibold text-on-panel">{t.xrayLabel}</h3>
                {xray ? <span className="text-fine text-on-panel-2" data-hood-xray-count="">{t.xrayCount(frameCount)}</span> : null}
              </div>
              {/* Help and legend share one grid cell, so switching never changes the panel height (no shift). */}
              <div className="grid">
                <p className={`[grid-area:1/1] text-fine text-on-panel-2 ${xray ? "invisible" : ""}`} aria-hidden={xray}>{t.xrayHelp}</p>
                <ul className={`[grid-area:1/1] flex flex-wrap content-start gap-x-3 text-fine text-on-panel-2 ${xray ? "" : "invisible"}`} aria-hidden={!xray} data-hood-legend="">
                  {(Object.keys(t.xray.legend) as Array<keyof typeof t.xray.legend>).map((k) => (
                    <li key={k} className="flex items-center gap-1.5">
                      <span aria-hidden className="size-2 rounded-[1px]" style={{ background: XRAY_COLOR[k] }} />
                      {t.xray.legend[k]}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={xray}
              aria-labelledby="hood-xray-label"
              data-hood-xray-toggle=""
              onClick={toggleXray}
              className={`relative mt-1 h-6 w-11 flex-none rounded-control border before:absolute before:-inset-x-px before:-inset-y-3 before:content-[''] border-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${xray ? "bg-accent" : "bg-white/10"}`}
            >
              <span aria-hidden className={`absolute top-0.5 left-0.5 size-4.5 rounded-[2px] transition-transform ${xray ? "translate-x-5 bg-white" : "bg-on-panel-2"}`} />
            </button>
          </div>
        </section>
        <section className="border-t border-white/10 px-4 py-2" data-hood-cta="">
          <a
            href={agencyHref}
            target="_blank"
            rel="noopener"
            data-testid="hood-agency-cta"
            className="inline-flex min-h-9 items-center justify-center rounded-control border border-white/25 px-4 font-semibold text-on-panel hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t.cta}<span className="sr-only"> {t.ctaNewTab}</span>
          </a>
        </section>
        <details className="border-t border-white/10 px-4 py-2" data-hood-how="">
          <summary className="flex min-h-9 cursor-pointer items-center text-[.8125rem] font-semibold text-on-panel focus-visible:outline-2 focus-visible:outline-accent">{t.howTitle}</summary>
          <p className="pb-1 text-on-panel-2">{t.intro}</p>
        </details>
        {!payload ? (
          <p className="px-4 py-3 text-on-panel-2">{t.noData}</p>
        ) : (
          <>
            <Block title={t.page}>
              <p data-hood-mode={payload.mode}>{t.modes[payload.mode]}</p>
              {generated ? (
                <p className="text-on-panel-2">
                  {t.generated(clocks[locale === "en" ? "en" : "cs"].format(generated))}, {t.age(duration((now - generated.getTime()) / 1000))}
                </p>
              ) : null}
              {payload.revalidate ? <p className="text-on-panel-2">{t.revalidate(duration(payload.revalidate))}</p> : null}
              {payload.tags.length ? (
                <ul className="mt-2 flex flex-wrap gap-1">
                  {payload.tags.slice(0, MAX_CHIPS).map((tag) => (
                    <li key={tag} className="rounded-[2px] bg-white/8 px-2 py-0.5 font-mono text-fine text-on-panel-2">
                      {tag}
                    </li>
                  ))}
                  {payload.tags.length > MAX_CHIPS ? (
                    <li className="px-1 py-0.5 font-mono text-fine text-on-panel-2">+{payload.tags.length - MAX_CHIPS}</li>
                  ) : null}
                </ul>
              ) : null}
            </Block>

            <Block title={t.queries}>
              {payload.entries.length === 0 ? (
                <p className="text-on-panel-2">{t.noQueries}</p>
              ) : (
                <details className="mb-2" data-hood-queries-details="">
                  <summary className="flex min-h-9 cursor-pointer items-center text-on-panel focus-visible:outline-2 focus-visible:outline-accent">{t.queriesTitle(payload.entries.length)}</summary>
                  <ul className="space-y-1 font-mono text-fine" data-hood-queries>
                    {groups.map((g) => (
                      <Group key={`${g.kind}:${g.name}`} group={g} t={t} />
                    ))}
                  </ul>
                </details>
              )}
              {totals && totals.count > 0 ? (
                <>
                  <p className="mt-2 flex justify-between gap-2 border-t border-white/10 pt-2 font-semibold">
                    <span>{t.totalGenerated}</span>
                    <span data-hood-total className="font-mono whitespace-nowrap">{num.format(totals.cost)} {t.points}</span>
                  </p>
                  <div className="mt-1 h-1 overflow-hidden bg-white/10" aria-hidden>
                    <div
                      className="h-full bg-accent"
                      style={{ width: `${Math.min(100, (totals.cost / HEADLESS_BUDGET) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-fine text-on-panel-2">{t.budget(num.format(HEADLESS_BUDGET))}</p>
                </>
              ) : null}
              {visit ? (
                <div className="mt-2 border-t border-white/10 pt-2" data-hood-visit={visit.kind}>
                  <p className="flex justify-between gap-2 font-semibold">
                    <span>{t.totalVisit}</span>
                    <span data-hood-visit-cost className="font-mono whitespace-nowrap text-on-panel">{num.format(visit.cost)} {t.points}</span>
                  </p>
                  <p className="text-fine text-on-panel-2">{visit.note}</p>
                </div>
              ) : null}
            </Block>

            <Block title={t.live}>
              <dl className="grid grid-cols-5 gap-1 text-center font-mono" data-hood-vitals>
                {VITAL_NAMES.map((name) => {
                  const value = vitals[name];
                  const rating = value === undefined ? null : rateVital(name, value);
                  return (
                    <div key={name} className="rounded-control bg-white/6 px-1 py-2">
                      <dt className="text-fine text-on-panel-2">{name}</dt>
                      <dd
                        className={rating ? RATING_CLASS[rating] : "text-on-panel-2"}
                        title={rating ? t.ratings[rating] : t.waiting}
                        data-vital={name}
                      >
                        {value === undefined ? "–" : formatVital(name, value).replace(" ms", "")}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </Block>

            {mutation ? (
              <Block title={t.cart}>
                <p className="flex items-baseline gap-2 font-mono text-fine" data-hood-mutation>
                  <span className="min-w-0 flex-1 truncate">{mutation.name}</span>
                  <span className="text-on-panel-2">{mutation.ms} ms</span>
                  <span>{mutation.cost === null ? "–" : `${num.format(mutation.cost)} ${t.points}`}</span>
                </p>
                <p className="text-fine text-on-panel-2">
                  {t.lastMutation}: {t.calls(mutation.calls)}
                </p>
              </Block>
            ) : null}
          </>
        )}
        <p className="px-4 pt-1 text-fine text-on-panel-2">{t.hint}</p>
      </div>
      </aside>
    </>
  );
}
