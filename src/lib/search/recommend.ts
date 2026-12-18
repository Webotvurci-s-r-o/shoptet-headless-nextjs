import "server-only";
import { isRevelorAvailable, getCatalogLookup, reportRevelorError, revelorRecommend, type RevelorPlacement } from "./revelor-client";
import { mapRecommendations } from "./revelor";

/**
 * Revelor recommendations as product indexNames, best first. Empty when Revelor has no key, its index is
 * empty or down, or it has nothing for the placement: callers then use the local rules (src/config/crosssell.ts),
 * so the offer is always there and Revelor takes the lead as soon as its index fills.
 */
export async function getRevelorPicks(
  placement: RevelorPlacement,
  opts: { productGuid?: string | null; cartProductGuids?: string[]; lang: string; exclude?: Iterable<string> },
): Promise<string[]> {
  if (!opts.productGuid && !opts.cartProductGuids?.length) return [];
  try {
    if (!(await isRevelorAvailable())) return [];
    const [res, catalog] = await Promise.all([
      revelorRecommend(placement, { productGuid: opts.productGuid ?? undefined, cartProductGuids: opts.cartProductGuids, lang: opts.lang }),
      getCatalogLookup(opts.lang),
    ]);
    return mapRecommendations(res, catalog, opts.exclude);
  } catch (err) {
    reportRevelorError(err);
    return [];
  }
}
