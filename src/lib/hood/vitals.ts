// Web vitals helpers for the panel: Google thresholds and a buffered snapshot (client only, no library).

export type VitalName = "TTFB" | "FCP" | "LCP" | "CLS" | "INP";
export type VitalRating = "good" | "needs-improvement" | "poor";

export const VITAL_NAMES: readonly VitalName[] = ["TTFB", "FCP", "LCP", "CLS", "INP"];

/** [good up to, poor from] per https://web.dev/articles/vitals. */
export const VITAL_THRESHOLDS: Record<VitalName, readonly [number, number]> = {
  TTFB: [800, 1800],
  FCP: [1800, 3000],
  LCP: [2500, 4000],
  CLS: [0.1, 0.25],
  INP: [200, 500],
};

export function rateVital(name: VitalName, value: number): VitalRating {
  const [good, poor] = VITAL_THRESHOLDS[name];
  if (value <= good) return "good";
  if (value > poor) return "poor";
  return "needs-improvement";
}

export function formatVital(name: VitalName, value: number): string {
  return name === "CLS" ? value.toFixed(2) : `${Math.round(value)} ms`;
}

/**
 * Values already measured by the browser when the panel opens late (buffered entries). `useReportWebVitals`
 * reports LCP and CLS only on page hide, so the panel shows these and lets the hook overwrite them.
 */
export function vitalsSnapshot(perf: Performance = performance): Partial<Record<VitalName, number>> {
  const out: Partial<Record<VitalName, number>> = {};
  const nav = perf.getEntriesByType("navigation")[0] as (PerformanceNavigationTiming & { activationStart?: number }) | undefined;
  if (nav && nav.responseStart > 0) out.TTFB = Math.max(0, nav.responseStart - (nav.activationStart ?? 0));
  const fcp = perf.getEntriesByName("first-contentful-paint")[0];
  if (fcp) out.FCP = fcp.startTime;
  return out;
}

interface LayoutShiftEntry extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

/** Observes LCP and CLS with buffered entries; returns a stop function. */
export function observeVitals(onChange: (name: VitalName, value: number) => void): () => void {
  const observers: PerformanceObserver[] = [];
  const supported = typeof PerformanceObserver !== "undefined" ? PerformanceObserver.supportedEntryTypes : [];
  if (supported.includes("largest-contentful-paint")) {
    const o = new PerformanceObserver((list) => {
      const last = list.getEntries().at(-1);
      if (last) onChange("LCP", last.startTime);
    });
    o.observe({ type: "largest-contentful-paint", buffered: true });
    observers.push(o);
  }
  if (supported.includes("layout-shift")) {
    // Session windows: max 1 s gap, max 5 s per window; CLS = the worst window.
    let worst = 0;
    let current = 0;
    let first = 0;
    let prev = 0;
    const o = new PerformanceObserver((list) => {
      for (const e of list.getEntries() as LayoutShiftEntry[]) {
        if (e.hadRecentInput) continue;
        if (current && e.startTime - prev < 1000 && e.startTime - first < 5000) current += e.value;
        else {
          current = e.value;
          first = e.startTime;
        }
        prev = e.startTime;
        worst = Math.max(worst, current);
      }
      onChange("CLS", worst);
    });
    o.observe({ type: "layout-shift", buffered: true });
    observers.push(o);
    onChange("CLS", 0);
  }
  return () => observers.forEach((o) => o.disconnect());
}
