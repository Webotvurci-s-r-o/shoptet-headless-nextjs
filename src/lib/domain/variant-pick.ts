import type { Dict } from "@/i18n/dict";

export type PickKind = "size" | "color" | "other";

/** Kind of a variant parameter from its name or code ("Velikost", "Size", "Barva", "Colour"). */
export function pickKindOf(parameterName: string | null | undefined): PickKind {
  if (!parameterName) return "other";
  if (/velikost|size/i.test(parameterName)) return "size";
  if (/barva|colou?r/i.test(parameterName)) return "color";
  return "other";
}

/**
 * Quick-add / "choose" label for a product with variants. One place for every listing, so the same product reads
 * the same in category, search, home, cross-sell and favorites. `guess` (clothing department) stands in for the
 * parameter name until the real variants are loaded.
 */
export function pickLabels(catalog: Dict["catalog"], kind: PickKind): { long: string; short: string } {
  if (kind === "size") return { long: catalog.chooseSize, short: catalog.chooseSizeShort };
  if (kind === "color") return { long: catalog.chooseColor, short: catalog.chooseColorShort };
  return { long: catalog.chooseVariant, short: catalog.chooseVariantShort };
}

/** Kind guess for a card before variants load: clothing sizes; everything else is a generic option. */
export function guessPickKind(world: string | null | undefined): PickKind {
  return world === "wear" ? "size" : "other";
}
