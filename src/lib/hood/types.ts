/**
 * "Pod kapotou" (K2) data contract shared by the server collector and the client panel.
 * Client-safe: no secrets, only operation names and numbers.
 *
 * Server → client: every page renders `<script type="application/json" data-hood="page|layout">` with a
 * `HoodPayload` (see src/components/hood/HoodData.tsx). The panel reads all of them from the DOM; scripts
 * with the same `renderId` belong to one render (root layout + page on a full load). After a soft navigation
 * only the page script is new; the layout script then has a different `renderId` and is ignored.
 *
 * Rentgen (K2b) contract: a block marks its data source with `data-hood-src`, e.g.
 * `<section data-hood-src="headless:ProductDetail">`. Value = `<kind>:<operation name>[,<kind>:<name>…]`
 * where kind is `HoodKind` or `static` (no API data). The panel joins the operation name with the
 * entries of the current payload to show cost and time (`blockSources()` in src/lib/hood/payload.ts).
 */

export type HoodKind = "headless" | "rest" | "search";

export type HoodMode = "static" | "isr" | "dynamic";

export interface HoodEntry {
  /** Order of the call within the render (1-based). */
  seq: number;
  /** GraphQL operation name or REST path template (`GET /api/products/:id`). Never variables or ids. */
  name: string;
  kind: HoodKind;
  /** Query cost in points (Headless `extensions.cost.queryCost`), null when unknown (REST, search). */
  cost: number | null;
  /** Remaining API budget after the query as a coarse band (never the exact number), null when unknown. */
  remaining: "high" | "mid" | "low" | null;
  /** Duration of the network call (or the data cache read) in ms. */
  ms: number;
  /** `hit` = answered from the Next.js data cache or React request memo (under 5 ms). */
  cache: "hit" | "miss";
  /** Cache tags of the call (capped, see MAX_TAGS_PER_ENTRY). */
  tags: string[];
  /** Data cache lifetime in seconds; false = forever, null = not cached. */
  revalidate: number | false | null;
  /** The call failed (the page may have used a fallback). */
  error?: true;
}

export interface HoodTotals {
  count: number;
  /** Sum of known costs in points. */
  cost: number;
  /** Points actually spent by this render: costs of calls that missed the data cache. */
  spent: number;
  /** Sum of call durations (calls run partly in parallel, so this is an upper bound of wait time). */
  ms: number;
  hits: number;
}

export interface HoodPayload {
  v: 1;
  scope: "page" | "layout";
  /** Random id shared by all HoodData scripts of one render. */
  renderId: string;
  /** When the HTML was rendered (build, ISR regeneration or request). ISO 8601. */
  generatedAt: string;
  mode: HoodMode;
  /** Page revalidate in seconds (ISR), null for dynamic pages. */
  revalidate: number | null;
  /** Union of cache tags of all calls (capped, see MAX_TAGS). */
  tags: string[];
  entries: HoodEntry[];
  totals: HoodTotals;
}

/** Cart mutation summary returned by cart server actions (no cart or item ids). */
export interface HoodMutation {
  /** GraphQL operation name of the mutation (e.g. `CartProductAdd`). */
  name: string;
  cost: number | null;
  ms: number;
  /** Number of API calls of the action (adding to a new cart = create + add). */
  calls: number;
}

/** Budget of one Headless API window (points), see docs/01-analyza-headless-api.md. */
export const HEADLESS_BUDGET = 20_000;
export const MAX_TAGS_PER_ENTRY = 8;
export const MAX_TAGS = 40;
/** A data cache read is a few ms; a network call to Shoptet is tens of ms or more. */
export const HIT_THRESHOLD_MS = 5;

/** sessionStorage key: panel open in this tab. */
export const HOOD_STORAGE_KEY = "vt-hood";
/** URL switch that opens the panel (link sent by sales to a client). */
export const HOOD_QUERY_PARAM = "kapota";
/** window event: open the panel (footer button). */
export const HOOD_OPEN_EVENT = "hood:open";
/** window event: a cart server action finished; detail = HoodMutation. */
export const HOOD_MUTATION_EVENT = "hood:mutation";
/** window event: part of the page was re-rendered by a server action (listing filters); detail = HoodPayload. */
export const HOOD_STATE_EVENT = "hood:state";
