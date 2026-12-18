import type { Dict } from "@/i18n";
import { cs } from "@/i18n/cs";
import type { DispatchPromise } from "./delivery";

/** One sentence for the dispatch promise, shared by the perk bar, the homepage perks and the cart. */
export function dispatchLine(d: DispatchPromise, t: Dict["dispatch"] = cs.dispatch, weekdayIn: readonly string[] = cs.pdp.weekdayIn): string {
  if (d.kind === "today") return t.today;
  if (d.kind === "tomorrow") return t.tomorrow;
  return t.on(weekdayIn[d.weekday] ?? "");
}
