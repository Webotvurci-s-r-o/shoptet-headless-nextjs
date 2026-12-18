import "server-only";
import { hoodSettled, hoodStore } from "@/lib/hood/collect";
import { buildPayload, scriptJson } from "@/lib/hood/payload";
import type { HoodMode, HoodPayload } from "@/lib/hood/types";

interface Props {
  scope: HoodPayload["scope"];
  mode: HoodMode;
  /** Page revalidate in seconds (ISR); omit for dynamic pages. */
  revalidate?: number;
}

/**
 * "Pod kapotou" data of this render as an inert JSON script (no JS for customers, a few hundred bytes).
 * Put it last in the page JSX (`scope="page"`) and in the root layout (`scope="layout"`). On static and
 * ISR pages the numbers are those of the build / regeneration, which is what the panel says.
 */
export async function HoodData({ scope, mode, revalidate }: Props) {
  const store = hoodStore();
  await hoodSettled(store);
  const payload = buildPayload(store.entries, {
    scope,
    renderId: store.renderId,
    generatedAt: new Date(),
    mode,
    revalidate: revalidate ?? null,
  });
  return <script type="application/json" data-hood={scope} dangerouslySetInnerHTML={{ __html: scriptJson(payload) }} />;
}
