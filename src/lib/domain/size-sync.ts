import type { OptionAxis } from "./variant-select";

/** Fired on window when the buy box size changes; detail is the size label ("" when none is picked). */
export const SIZE_EVENT = "pdp:size";
/** Fired on window to ask the buy box to select a size by its label. */
export const PICK_SIZE_EVENT = "pdp:pick-size";
/** Last selected size, so late-mounting listeners can read it. */
export const SIZE_ATTR = "data-pdp-size";

export const normSize = (s: string) => s.trim().toLowerCase();

/** Key of the size axis value with this label, or null. */
export function sizeKeyByLabel(axis: OptionAxis | undefined, label: string): string | null {
  if (!axis || axis.kind !== "size") return null;
  const n = normSize(label);
  return axis.values.find((v) => normSize(v.label) === n)?.key ?? null;
}

/** Label of the selected size, or "" when the product has no size axis or none is picked. */
export function selectedSizeLabel(axes: readonly OptionAxis[], sel: Readonly<Record<string, string>>): string {
  const axis = axes.find((a) => a.kind === "size");
  if (!axis) return "";
  return axis.values.find((v) => v.key === sel[axis.code])?.label ?? "";
}

/** True when the drawing shows a size other than the selected one and that size can be picked. */
export function offerSizePick(drawn: string, selected: string, pickable: ReadonlySet<string>): boolean {
  return Boolean(drawn) && normSize(drawn) !== normSize(selected) && pickable.has(normSize(drawn));
}
