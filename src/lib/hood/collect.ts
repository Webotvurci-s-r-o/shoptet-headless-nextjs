import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { toEntry, type RawHoodCall } from "./payload";
import type { HoodEntry, HoodMutation } from "./types";

/**
 * Request-scoped log of API calls for the "Pod kapotou" panel (K2a).
 * Rendering: one store per React server render (`cache`), shared by the root layout, the page and
 * generateMetadata. Server actions and route handlers: an explicit scope via `withHoodTrace`.
 * Cost: a push to an array per API call; nothing is sent anywhere.
 */
export interface HoodStore {
  renderId: string;
  entries: HoodEntry[];
  inflight: number;
  seq: number;
}

function createStore(): HoodStore {
  return { renderId: randomUUID().slice(0, 8), entries: [], inflight: 0, seq: 0 };
}

const traceScope = new AsyncLocalStorage<HoodStore>();
// Outside a React render (route handler, unit test) `cache` does not memoize: calls then go nowhere.
const renderStore = cache(createStore);

export function hoodStore(): HoodStore {
  return traceScope.getStore() ?? renderStore();
}

/** Marks the start of an API call; the returned function records it (exactly once). */
export function beginHoodCall(): (call: RawHoodCall) => void {
  const store = hoodStore();
  store.inflight++;
  let done = false;
  return (call) => {
    if (done) return;
    done = true;
    store.inflight--;
    store.seq++;
    store.entries.push(toEntry(store.seq, call));
  };
}

/** Times `run` and records it as one call (local search, other adapters without their own client). */
export async function traceCall<T>(call: Omit<RawHoodCall, "ms" | "error">, run: () => Promise<T>): Promise<T> {
  const end = beginHoodCall();
  const started = performance.now();
  try {
    const out = await run();
    end({ ...call, ms: performance.now() - started });
    return out;
  } catch (err) {
    end({ ...call, ms: performance.now() - started, error: true });
    throw err;
  }
}

/** Runs `fn` with its own call log (server actions). */
export async function withHoodTrace<T>(fn: () => Promise<T>): Promise<{ result: T; entries: HoodEntry[] }> {
  const store = createStore();
  const result = await traceScope.run(store, fn);
  return { result, entries: store.entries };
}

/** Mutation summary for the panel: the last call names the action, costs and times add up. */
export function mutationSummary(entries: readonly HoodEntry[]): HoodMutation | null {
  const last = entries.at(-1);
  if (!last) return null;
  const costs = entries.map((e) => e.cost).filter((c): c is number => c !== null);
  return {
    name: last.name,
    cost: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    ms: entries.reduce((a, e) => a + e.ms, 0),
    calls: entries.length,
  };
}

const tick = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Waits until no API call of this render is in flight and none started for a few ticks.
 * HoodData sits at the end of the tree, but React renders siblings concurrently, so it waits for the
 * queries of the rest of the page instead of reading a half-filled log. Capped so it can never hang.
 */
export async function hoodSettled(store: HoodStore = hoodStore(), { quietTicks = 3, tickMs = 2, maxMs = 4000 } = {}): Promise<void> {
  const until = Date.now() + maxMs;
  let quiet = 0;
  let seen = -1;
  while (Date.now() < until) {
    await tick(tickMs);
    const idle = store.inflight === 0 && store.seq === seen;
    seen = store.seq;
    quiet = idle ? quiet + 1 : 0;
    if (quiet >= quietTicks) return;
  }
}
