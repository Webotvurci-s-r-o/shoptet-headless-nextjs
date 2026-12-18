import {
  HIT_THRESHOLD_MS,
  MAX_TAGS,
  MAX_TAGS_PER_ENTRY,
  type HoodEntry,
  type HoodKind,
  type HoodMode,
  type HoodPayload,
  type HoodTotals,
} from "./types";

// Pure helpers of the "Pod kapotou" payload: sanitizing (server) and merging (client). No secrets in, none out.

const SAFE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,79}$/;
const SAFE_TAG = /^[a-z][a-z0-9-]*(?::[A-Za-z0-9._-]{1,80})?$/;
const STATIC_SEGMENT = /^[a-z][a-z-]*$/;
const LINE_SEPARATORS = new RegExp("[\\u2028\\u2029]", "g");

/** GraphQL operation name, or "anonymous" when it does not look like one. */
export function safeOperationName(name: string): string {
  return SAFE_NAME.test(name) ? name : "anonymous";
}

/**
 * REST path template: query string dropped, every segment that is not a plain word becomes `:id`
 * (`/api/products/ABC-123?include=x` → `GET /api/products/:id`).
 */
export function restOperationName(method: string, path: string): string {
  const clean = path.split(/[?#]/, 1)[0] ?? "";
  const segments = clean
    .split("/")
    .filter(Boolean)
    .map((s) => (STATIC_SEGMENT.test(s) ? s : ":id"));
  return `${method.toUpperCase()} /${segments.join("/")}`;
}

export function safeTags(tags: readonly string[] | undefined, max = MAX_TAGS_PER_ENTRY): string[] {
  if (!tags) return [];
  return [...new Set(tags.filter((t) => SAFE_TAG.test(t)))].slice(0, max);
}

const finite = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);

export interface RawHoodCall {
  name: string;
  kind: HoodKind;
  cost?: unknown;
  remaining?: unknown;
  ms: number;
  tags?: readonly string[];
  revalidate?: number | false | null;
  /** Calls that are never cached (REST, mutations) are always a miss. */
  cacheable?: boolean;
  /** Known outcome of a data-cache lookup (the cached function did not run); overrides the timing guess. */
  hit?: boolean;
  error?: boolean;
}

/** Size of the Headless budget (8.1 M points); only the share left is published, in bands. */
export const BUDGET_TOTAL = 8_100_000;

/** More than 50 % left = high, 10–50 % = mid, under 10 % = low. The exact figure is not shown to visitors. */
export function budgetBand(remaining: unknown): "high" | "mid" | "low" | null {
  const n = finite(remaining);
  if (n === null) return null;
  const share = n / BUDGET_TOTAL;
  return share > 0.5 ? "high" : share >= 0.1 ? "mid" : "low";
}

/** Turns a raw call into a log entry. Only names that pass the allow-list patterns survive. */
export function toEntry(seq: number, call: RawHoodCall): HoodEntry {
  const ms = Math.max(0, Math.round(call.ms));
  const name = call.kind === "headless" ? safeOperationName(call.name) : call.name.slice(0, 80);
  const entry: HoodEntry = {
    seq,
    name,
    kind: call.kind,
    cost: finite(call.cost),
    remaining: budgetBand(call.remaining),
    ms,
    cache: call.cacheable !== false && !call.error && (call.hit ?? ms < HIT_THRESHOLD_MS) ? "hit" : "miss",
    tags: safeTags(call.tags),
    revalidate: call.revalidate === undefined ? null : call.revalidate,
  };
  if (call.error) entry.error = true;
  return entry;
}

export function summarize(entries: readonly HoodEntry[]): HoodTotals {
  let cost = 0;
  let spent = 0;
  let ms = 0;
  let hits = 0;
  for (const e of entries) {
    cost += e.cost ?? 0;
    if (e.cache === "miss") spent += e.cost ?? 0;
    else hits++;
    ms += e.ms;
  }
  return { count: entries.length, cost, spent, ms, hits };
}

export interface PayloadMeta {
  scope: HoodPayload["scope"];
  renderId: string;
  generatedAt: Date;
  mode: HoodMode;
  revalidate: number | null;
}

export function buildPayload(entries: readonly HoodEntry[], meta: PayloadMeta): HoodPayload {
  const tags = safeTags(
    entries.flatMap((e) => e.tags),
    MAX_TAGS,
  );
  return {
    v: 1,
    scope: meta.scope,
    renderId: meta.renderId,
    generatedAt: meta.generatedAt.toISOString(),
    mode: meta.mode,
    revalidate: meta.revalidate,
    tags,
    entries: [...entries],
    totals: summarize(entries),
  };
}

/** Payload of a server action that re-rendered part of a page (listing filters): always dynamic, never ISR. */
export function actionPayload(entries: readonly HoodEntry[], renderId: string, now: Date = new Date()): HoodPayload {
  return buildPayload(entries, { scope: "page", renderId, generatedAt: now, mode: "dynamic", revalidate: null });
}

/** JSON safe to put inside a `<script>` element (no `</script>`, no HTML comments, no line separators). */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(LINE_SEPARATORS, (c) => (c === "\u2028" ? "\\u2028" : "\\u2029"));
}

function isPayload(v: unknown): v is HoodPayload {
  if (!v || typeof v !== "object") return false;
  const p = v as Partial<HoodPayload>;
  return p.v === 1 && typeof p.renderId === "string" && Array.isArray(p.entries) && typeof p.generatedAt === "string";
}

/**
 * Client side: merges the payloads found on the page into one view of the current render.
 * The page payload wins; layout payloads join only when they come from the same render
 * (after a soft navigation the root layout script is stale).
 */
export function mergePayloads(raw: readonly string[]): HoodPayload | null {
  const list: HoodPayload[] = [];
  for (const text of raw) {
    try {
      const v: unknown = JSON.parse(text);
      if (isPayload(v)) list.push(v);
    } catch {
      // ignore broken payloads
    }
  }
  const page = list.findLast((p) => p.scope === "page") ?? list.at(-1);
  if (!page) return null;
  const same = list.filter((p) => p.renderId === page.renderId);
  const bySeq = new Map<number, HoodEntry>();
  for (const p of same) for (const e of p.entries) bySeq.set(e.seq, e);
  const entries = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  return {
    ...page,
    tags: safeTags(
      same.flatMap((p) => p.tags),
      MAX_TAGS,
    ),
    entries,
    totals: summarize(entries),
  };
}

export interface BlockSource {
  kind: HoodKind | "static";
  name: string;
  entries: HoodEntry[];
}

/** Rentgen (K2b): parses a `data-hood-src` value and joins it with the log entries of the render. */
export function blockSources(attr: string, entries: readonly HoodEntry[]): BlockSource[] {
  return attr
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const i = part.indexOf(":");
      const kind = (i < 0 ? part : part.slice(0, i)) as BlockSource["kind"];
      const name = i < 0 ? "" : part.slice(i + 1);
      return { kind, name, entries: entries.filter((e) => e.kind === kind && e.name === name) };
    });
}
