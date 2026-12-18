import type { HoodEntry, HoodKind } from "./types";

/** Calls of one operation name on a page (e.g. CategoryProducts ×5), for the panel list. */
export interface EntryGroup {
  name: string;
  kind: HoodKind;
  entries: HoodEntry[];
  /** Sum of known costs, null when no call reported one. */
  cost: number | null;
  ms: number;
  /** Every call came from the cache. */
  allHits: boolean;
  error: boolean;
}

/** Groups entries by kind and name, keeping the order of the first call. */
export function groupEntries(entries: readonly HoodEntry[]): EntryGroup[] {
  const groups = new Map<string, EntryGroup>();
  for (const e of entries) {
    const key = `${e.kind}:${e.name}`;
    let g = groups.get(key);
    if (!g) {
      g = { name: e.name, kind: e.kind, entries: [], cost: null, ms: 0, allHits: true, error: false };
      groups.set(key, g);
    }
    g.entries.push(e);
    if (e.cost !== null) g.cost = (g.cost ?? 0) + e.cost;
    g.ms += e.ms;
    if (e.cache !== "hit") g.allHits = false;
    if (e.error) g.error = true;
  }
  return [...groups.values()];
}
