import type { Variant } from "./product";

/**
 * Variant picker model: option axes (Barva, Velikost…) built from REST variant parameters,
 * with a fallback single axis from variant names when parameters are missing.
 */
export type AxisKind = "color" | "size" | "other";

export interface AxisValue {
  key: string;
  label: string;
  /** CSS colour (#rrggbb) for colour swatches. */
  color: string | null;
}

export interface OptionAxis {
  code: string;
  name: string;
  kind: AxisKind;
  values: AxisValue[];
}

export type Selection = Readonly<Record<string, string>>;

const NAME_AXIS = "variant";

function kindOf(code: string, hasColor: boolean): AxisKind {
  if (hasColor || /barva|colou?r/i.test(code)) return "color";
  if (/velikost|size/i.test(code)) return "size";
  return "other";
}

function hex(c: string | null): string | null {
  if (!c) return null;
  const v = c.trim().replace(/^#/, "");
  return /^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) ? `#${v.toLowerCase()}` : null;
}

/** "Městský batoh Černá" → "Černá"; names that do not start with the product name stay whole. */
export function variantLabel(variant: Pick<Variant, "name">, productName: string): string {
  const n = variant.name.trim();
  if (n.toLowerCase().startsWith(productName.toLowerCase())) {
    const rest = n.slice(productName.length).replace(/^[\s,–-]+/, "").trim();
    if (rest) return rest;
  }
  return n;
}

function valueKey(v: Variant, axis: string): string | undefined {
  return axis === NAME_AXIS ? v.id : v.options.find((o) => o.code === axis)?.rawValue;
}

export function buildAxes(variants: readonly Variant[], productName: string): OptionAxis[] {
  if (variants.length < 2) return [];
  const withOptions = variants.every((v) => v.options.length > 0);
  if (!withOptions) {
    return [
      {
        code: NAME_AXIS,
        name: "",
        kind: "other",
        values: variants.map((v) => ({ key: v.id, label: variantLabel(v, productName), color: null })),
      },
    ];
  }
  const axes = new Map<string, OptionAxis>();
  for (const v of variants) {
    for (const o of v.options) {
      let axis = axes.get(o.code);
      if (!axis) {
        axis = { code: o.code, name: o.name, kind: "other", values: [] };
        axes.set(o.code, axis);
      }
      if (!axis.values.some((x) => x.key === o.rawValue)) {
        axis.values.push({ key: o.rawValue, label: o.value, color: hex(o.color) });
      }
    }
  }
  return [...axes.values()].map((a) => ({ ...a, kind: kindOf(a.code, a.values.some((v) => v.color)) }));
}

export function selectionOf(variant: Variant | null, axes: readonly OptionAxis[]): Selection {
  const out: Record<string, string> = {};
  if (!variant) return out;
  for (const a of axes) {
    const k = valueKey(variant, a.code);
    if (k) out[a.code] = k;
  }
  return out;
}

function matches(v: Variant, sel: Selection): boolean {
  return Object.entries(sel).every(([axis, key]) => valueKey(v, axis) === key);
}

/** The variant matching every axis, or null while some axis is still unselected. */
export function findVariant(variants: readonly Variant[], axes: readonly OptionAxis[], sel: Selection): Variant | null {
  if (variants.length === 1) return variants[0] ?? null;
  if (axes.some((a) => !sel[a.code])) return null;
  return variants.find((v) => matches(v, sel)) ?? null;
}

export interface ValueState {
  /** Some variant exists with this value and the other selected values. */
  exists: boolean;
  available: boolean;
  variant: Variant | null;
}

/** State of one value given the selection on the other axes (for crossing out sold-out swatches). */
export function valueState(
  variants: readonly Variant[],
  sel: Selection,
  axis: string,
  key: string,
): ValueState {
  const rest: Record<string, string> = { ...sel, [axis]: key };
  const hits = variants.filter((v) => matches(v, rest));
  const available = hits.find((v) => v.availability?.isAvailable ?? false) ?? null;
  return { exists: hits.length > 0, available: Boolean(available), variant: available ?? hits[0] ?? null };
}

/**
 * Initial selection: the variant from `?variant=` (id or code), else the only variant, else
 * the first available colour with size left open (a size must be a conscious choice).
 */
export function initialSelection(
  variants: readonly Variant[],
  axes: readonly OptionAxis[],
  requested: string | null,
): Selection {
  const wanted = requested?.trim().toLowerCase();
  const byParam = wanted ? variants.find((v) => v.id === wanted || v.code?.toLowerCase() === wanted) : undefined;
  if (byParam) return selectionOf(byParam, axes);
  if (variants.length === 1) return selectionOf(variants[0] ?? null, axes);
  const first = variants.find((v) => v.availability?.isAvailable) ?? variants[0] ?? null;
  const sel: Record<string, string> = {};
  for (const a of axes) {
    if (a.kind === "color" && first) {
      const k = valueKey(first, a.code);
      if (k) sel[a.code] = k;
    }
  }
  return sel;
}

/** In-stock alternatives to a sold-out variant: same colour first, then anything available. */
export function alternatives(variants: readonly Variant[], current: Variant, axes: readonly OptionAxis[]): Variant[] {
  const color = axes.find((a) => a.kind === "color");
  const key = color ? valueKey(current, color.code) : undefined;
  return variants
    .filter((v) => v.id !== current.id && v.availability?.isAvailable)
    .sort((a, b) => Number(color && valueKey(b, color.code) === key) - Number(color && valueKey(a, color.code) === key))
    .slice(0, 3);
}

/**
 * Selection for a size picked in the category filter (`?size=XS`): the variant of that size, preferring
 * an available one and the colour already selected in `base`. A sold-out size is still selected, so the
 * page can say so and offer a stock watch. Unknown sizes leave `base` untouched.
 */
export function selectionForSize(
  variants: readonly Variant[],
  axes: readonly OptionAxis[],
  label: string | null,
  base: Selection,
): Selection {
  const axis = axes.find((a) => a.kind === "size");
  const wanted = label?.trim().toLowerCase();
  const key = wanted ? axis?.values.find((v) => v.label.trim().toLowerCase() === wanted)?.key : undefined;
  if (!axis || !key) return base;
  const hits = variants.filter((v) => valueKey(v, axis.code) === key);
  if (hits.length === 0) return base;
  const colorCode = axes.find((a) => a.kind === "color")?.code;
  const inStock = (v: Variant) => v.availability?.isAvailable ?? false;
  const sameColor = (v: Variant) => Boolean(colorCode) && valueKey(v, colorCode!) === base[colorCode!];
  const pick =
    hits.find((v) => inStock(v) && sameColor(v)) ??
    hits.find(inStock) ??
    hits.find(sameColor) ??
    hits[0] ??
    null;
  return selectionOf(pick, axes);
}
