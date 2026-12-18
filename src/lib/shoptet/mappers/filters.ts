import { compareSizes, isSizeGroupLabel, isSizeSet } from "@/lib/domain/size-order";
import type { CategoryFilters, FilterGroup, FilterValue } from "@/lib/domain/filters";
import type { CategoryFiltersQuery } from "../gql/graphql";
import { mapMoney } from "./common";
import { localizeFilterGroupLabel, localizeFilterValueLabel, localizeFlagFilterLabel } from "./localize";

type ApiFilters = NonNullable<CategoryFiltersQuery["filteredCategoryProducts"]>;

interface ApiGroup {
  id?: string;
  label?: string;
  code?: string;
  values: Array<{
    id: string;
    label: string;
    productCount: number;
    isSelected: boolean;
    type?: string;
    color?: string | null;
    image?: string | null;
  }>;
}

function mapValue(v: ApiGroup["values"][number], parametric: boolean, label: string): FilterValue {
  const out: FilterValue = { id: v.id, label, count: v.productCount, selected: v.isSelected };
  if (parametric) {
    // The filters query does not select `type`: a value with a color is a swatch.
    out.display = v.type ? (v.type === "COLOR" ? "color" : v.type === "IMAGE" ? "image" : "text") : v.color ? "color" : "text";
    out.color = v.color ?? null;
    out.image = v.image ?? null;
  }
  return out;
}

function mapGroup(
  id: string,
  g: ApiGroup | null | undefined,
  fallbackLabel: string,
  parametric = false,
  locale?: string,
): FilterGroup | null {
  if (!g || g.values.length === 0) return null;
  const valueLabel = (v: ApiGroup["values"][number]): string =>
    parametric ? localizeFilterValueLabel(v.id, v.label, locale) : id === "flags" ? localizeFlagFilterLabel(v.id, v.label, locale) : v.label;
  return {
    id,
    label: parametric ? localizeFilterGroupLabel(id, g.label ?? fallbackLabel, locale) : (g.label ?? fallbackLabel),
    values: g.values.map((v) => mapValue(v, parametric, valueLabel(v))),
  };
}

/** Returns null when the category does not exist. */
export function mapCategoryFilters(c: ApiFilters | null | undefined, locale?: string): CategoryFilters | null {
  if (!c) return null;
  const f = c.filters;
  const price = f.price as typeof f.price & { label?: string; selectedRange?: { min: Parameters<typeof mapMoney>[0]; max: Parameters<typeof mapMoney>[0] } | null };
  const sel = price.selectedRange;
  return {
    price: {
      label: price.label ?? "",
      min: mapMoney(f.price.range.min),
      max: mapMoney(f.price.range.max),
      selected: sel ? { min: mapMoney(sel.min), max: mapMoney(sel.max) } : null,
    },
    inStock: mapGroup("inStock", f.inStock, "In stock", false, locale),
    flags: mapGroup("flags", f.flags, "Flags", false, locale),
    brands: mapGroup("brands", f.brands, "Brands", false, locale),
    parametric: f.parametric.flatMap((g) => {
      const mapped = mapGroup(g.code, g, g.label, true, locale);
      if (!mapped) return [];
      // Sizes read XS → XL, numbers ascending (the API sends them in arbitrary order).
      if (isSizeGroupLabel(mapped.label) && isSizeSet(mapped.values.map((v) => v.label))) {
        mapped.values.sort((a, b) => compareSizes(a.label, b.label));
      }
      return [mapped];
    }),
    sortOptions: c.sortOptions.map((s) => ({ code: s.code, label: s.label, selected: s.isSelected })),
  };
}
