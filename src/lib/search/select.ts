import type { SearchProvider } from "./types";

/**
 * - `local`: MiniSearch over the demo catalog only.
 * - `hybrid`: local first, Revelor when local finds nothing (default with a Revelor key, BA1 comparison).
 * - `revelor`: Revelor first; local keeps its intents (price cap, colour, code), English and every miss.
 */
export type SearchProviderName = "local" | "hybrid" | "revelor";

/**
 * `SEARCH_PROVIDER` env: "local", "hybrid" or "revelor" wins when set. Empty or unknown value picks
 * hybrid when the server has a Revelor key (`REVELOR_API`), otherwise local.
 */
export function resolveProviderName(value: string | undefined, hasRevelorKey = false): SearchProviderName {
  const v = value?.trim().toLowerCase();
  if (v === "revelor" || v === "local" || v === "hybrid") return v;
  return hasRevelorKey ? "hybrid" : "local";
}

export function selectProvider(
  value: string | undefined,
  factories: Record<SearchProviderName, () => SearchProvider>,
  hasRevelorKey = false,
): SearchProvider {
  return factories[resolveProviderName(value, hasRevelorKey)]();
}
