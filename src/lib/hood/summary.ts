import type { HoodDict } from "@/i18n/hood";
import type { HoodMode, HoodPayload } from "./types";

export interface HoodSummary {
  /** Live API calls of this visit (cache misses of Headless/REST); 0 for static/ISR pages and fully cached pages. */
  calls: number;
  /** Queries answered from the data cache (dynamic pages). */
  cached: number;
  /** Local, non-API work (the local search). */
  local: number;
  /** Desktop panel sentence, e.g. "5 dotazů z cache, 1 lokální hledání, tato návštěva 0 b.". */
  full: string;
  /** Mobile bar text, e.g. "5 z cache, 1 lokálně, 0 b.". */
  short: string;
}

/** What the list "API queries (N)" holds, split by who answered. */
export interface HoodCounts {
  /** Headless/REST/Revelor calls that missed the data cache (real network calls). */
  live: number;
  /** Headless/REST calls answered from the data cache. */
  cached: number;
  /** Local search (no Shoptet API). */
  local: number;
}

/** Search entries answered by a remote search API (Revelor) count as API calls, not local work. */
export const REMOTE_SEARCH_NAMES: readonly string[] = ["Revelor"];

export function countEntries(entries: HoodPayload["entries"]): HoodCounts {
  const c: HoodCounts = { live: 0, cached: 0, local: 0 };
  for (const e of entries) {
    if (e.kind === "search" && !REMOTE_SEARCH_NAMES.includes(e.name)) c.local += 1;
    else if (e.cache === "hit") c.cached += 1;
    else c.live += 1;
  }
  return c;
}

/**
 * One summary of a page for the desktop panel and the mobile bar, so the numbers cannot disagree.
 * Dynamic pages: live API calls, cache hits and local work are listed separately, plus the points
 * this visit actually spent (`spent`). Static/ISR pages make no calls on a visit; `cost` is the generation price.
 */
export function hoodSummary(
  t: HoodDict,
  mode: HoodMode,
  counts: HoodCounts,
  cost: number,
  spent: number,
  format: (n: number) => string = String,
): HoodSummary {
  if (mode !== "dynamic") {
    const tail = `${format(cost)} ${t.points} ${t.whenGenerated}`;
    return {
      calls: 0,
      cached: 0,
      local: 0,
      full: `${t.apiCalls(0)} ${t.onVisit}, ${tail}`,
      short: `${t.calls(0)}, ${tail}`,
    };
  }
  const visit = `${format(spent)} ${t.points}`;
  const empty = counts.live + counts.cached + counts.local === 0;
  const full: string[] = [];
  const short: string[] = [];
  if (counts.live > 0 || empty) {
    full.push(`${t.apiCalls(counts.live)} ${t.onVisit}`);
    short.push(t.calls(counts.live));
  }
  if (counts.cached > 0) {
    full.push(t.cachedQueries(counts.cached));
    short.push(t.cachedShort(counts.cached));
  }
  if (counts.local > 0) {
    full.push(t.localSearches(counts.local));
    short.push(t.localShort(counts.local));
  }
  full.push(`${t.thisVisit} ${visit}`);
  short.push(visit);
  return { calls: counts.live, cached: counts.cached, local: counts.local, full: full.join(", "), short: short.join(", ") };
}

export function payloadSummary(t: HoodDict, p: HoodPayload, format?: (n: number) => string): HoodSummary {
  return hoodSummary(t, p.mode, countEntries(p.entries), p.totals.cost, p.totals.spent, format);
}
