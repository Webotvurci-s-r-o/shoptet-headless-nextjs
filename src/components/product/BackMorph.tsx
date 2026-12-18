"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";
// A listing restored with extra "Zobrazit další" pages is re-rendered by a server action; keep trying until it is tall enough.
const WAIT_MS = 2500;

function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight && r.width > 0;
}

/**
 * Holds the restored scroll position while the page settles: late content (extra "Zobrazit další" pages, images)
 * would otherwise move it, and the browser's scroll anchoring would compensate for growth above the viewport
 * and drift. Ends after WAIT_MS or at the first user input.
 */
function pin(y: number) {
  const root = document.documentElement;
  root.style.overflowAnchor = "none";
  const start = performance.now();
  const stop = () => {
    root.style.overflowAnchor = "";
    for (const ev of INPUT) removeEventListener(ev, stop);
  };
  for (const ev of INPUT) addEventListener(ev, stop, { once: true, passive: true });
  const tick = () => {
    if (root.style.overflowAnchor !== "none") return;
    if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: "instant" });
    if (performance.now() - start < WAIT_MS) requestAnimationFrame(tick);
    else stop();
  };
  tick();
}

const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/** The bits of the Navigation API (Chromium 102+) used here; TypeScript's DOM lib does not ship it yet. */
interface Nav extends EventTarget {
  currentEntry: { key: string } | null;
}

const STORE = "vt-scroll";

function load(): Map<string, number> {
  try {
    return new Map(JSON.parse(sessionStorage.getItem(STORE) ?? "[]") as [string, number][]);
  } catch {
    return new Map();
  }
}

/**
 * Browser Back from a product detail: the photo flies back into its card (Z5).
 *
 * React skips view transitions for a real popstate (to keep scroll and form restoration), so the event is
 * caught first (capture) and handed to the Next router a task later, which React then animates like any
 * navigation: the gallery and the card share a name and the page crossfades. Scroll restoration is ours
 * (manual), else the browser would scroll the detail to the list's position before the old snapshot:
 * positions are recorded per history entry and put back in the commit (layout effect), before the new
 * snapshot. Without the View Transitions or Navigation API nothing changes: the browser restores as usual.
 */
export function BackMorph() {
  const pathname = usePathname();
  const restore = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (restore.current === null) return;
    const y = restore.current;
    scrollTo({ top: y, behavior: "instant" });
    restore.current = null;
    pin(y);
  }, [pathname]);

  useEffect(() => {
    const nav = (window as unknown as { navigation?: Nav }).navigation;
    if (typeof document.startViewTransition !== "function" || !nav) return;
    const seen = load();
    const save = (e: Event) => {
      // Record the entry being left; a replace stays on it (Next replaces after a traversal, mid-commit).
      if ((e as Event & { navigationType?: string }).navigationType === "replace") return;
      const key = nav.currentEntry?.key;
      if (!key) return;
      seen.set(key, Math.round(scrollY));
      try {
        sessionStorage.setItem(STORE, JSON.stringify([...seen].slice(-50)));
      } catch {}
    };
    history.scrollRestoration = "manual";
    let replaying = false;
    const onPop = (e: PopStateEvent) => {
      if (replaying) return;
      const y = seen.get(nav.currentEntry?.key ?? "") ?? 0;
      const photo = document.querySelector<HTMLElement>("[data-morph-photo]");
      if (!photo || !onScreen(photo) || matchMedia(REDUCED).matches) {
        // Plain traversal: Next commits synchronously; scroll back once the page is tall enough.
        pin(y);
        return;
      }
      e.stopImmediatePropagation();
      restore.current = y;
      const state: unknown = e.state;
      setTimeout(() => {
        replaying = true;
        try {
          window.dispatchEvent(new PopStateEvent("popstate", { state }));
        } finally {
          replaying = false;
        }
      });
    };
    nav.addEventListener("navigate", save);
    window.addEventListener("popstate", onPop, true);
    // A reload restores scroll the browser's way.
    const onHide = () => (history.scrollRestoration = "auto");
    window.addEventListener("pagehide", onHide);
    return () => {
      nav.removeEventListener("navigate", save);
      window.removeEventListener("popstate", onPop, true);
      window.removeEventListener("pagehide", onHide);
      history.scrollRestoration = "auto";
    };
  }, []);
  return null;
}
