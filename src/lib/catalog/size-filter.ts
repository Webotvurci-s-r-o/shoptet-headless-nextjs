import { pickKindOf } from "@/lib/domain/variant-pick";
import type { CategoryFilters, FilterSelection } from "@/lib/domain/filters";
import type { ProductCard } from "@/lib/domain/product";

/** Stock of the filtered size on one card: variant id to add, and whether it is available. */
export interface SizeStock {
  variantId: string;
  available: boolean;
}

/** Label of the size when exactly one value of the size parameter is filtered, else null. */
export function singleSizeLabel(sel: FilterSelection, filters: CategoryFilters | null): string | null {
  const sizes = sel.parametric.filter((p) => {
    const group = filters?.parametric.find((g) => g.id === p.code);
    return pickKindOf(group?.label ?? p.code) === "size";
  });
  const only = sizes.length === 1 && sizes[0]?.valueIds.length === 1 ? sizes[0] : null;
  if (!only) return null;
  const group = filters?.parametric.find((g) => g.id === only.code);
  return group?.values.find((v) => v.id === only.valueIds[0])?.label ?? null;
}

interface NamedVariant {
  id: string;
  name: string;
  availability: { isAvailable: boolean } | null;
}

/** The variant of the filtered size: its name ends with the label ("Lněná košile XS"). Null when none matches. */
export function findSizeVariant(variants: NamedVariant[], size: string): SizeStock | null {
  const want = size.trim().toLowerCase();
  const hit = variants.find((v) => {
    const n = v.name.trim().toLowerCase();
    return n === want || n.endsWith(` ${want}`) || n.endsWith(`/ ${want}`);
  });
  return hit ? { variantId: hit.id, available: hit.availability?.isAvailable ?? false } : null;
}

/** Cards whose filtered size is sold out go last, order otherwise kept (stable). Explicit sorting is left alone. */
export function sortSizeSoldOutLast<T extends Pick<ProductCard, "slug">>(
  products: T[],
  stock: ReadonlyMap<string, SizeStock>,
  sorted: boolean,
): T[] {
  if (sorted || stock.size === 0) return products;
  const out = (p: T) => (stock.get(p.slug)?.available === false ? 1 : 0);
  return products.map((p, i) => ({ p, i })).sort((a, b) => out(a.p) - out(b.p) || a.i - b.i).map((x) => x.p);
}

/** Variant the card heart saves when a single size is filtered (null without a filter or a matching variant). */
export function sizeFavoritePick(size: string | null, stock: SizeStock | null): { id: string; label: string } | null {
  return size && stock ? { id: stock.variantId, label: size } : null;
}
