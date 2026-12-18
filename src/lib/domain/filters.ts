import type { Money } from "./money";

export type SortCode = "-priority" | "price" | "-price" | "bestseller" | "name";

export interface SortOption {
  code: string;
  label: string;
  selected: boolean;
}

export interface FilterValue {
  /** Value id sent back in the selection. */
  id: string;
  label: string;
  /** Products matching this value under the current selection (0 stays listed). */
  count: number;
  selected: boolean;
  /** Parametric values only: how to render the swatch. */
  display?: "text" | "color" | "image";
  color?: string | null;
  image?: string | null;
}

export interface FilterGroup {
  /** Selection key: parametric filters use their `code`, flags and brands a fixed group name. */
  id: string;
  label: string;
  values: FilterValue[];
}

export interface PriceFilter {
  label: string;
  min: Money;
  max: Money;
  /** Currently selected range, null when not narrowed. */
  selected: { min: Money; max: Money } | null;
}

export interface CategoryFilters {
  price: PriceFilter;
  inStock: FilterGroup | null;
  flags: FilterGroup | null;
  brands: FilterGroup | null;
  parametric: FilterGroup[];
  sortOptions: SortOption[];
}

/** What the visitor picked; maps 1:1 to the filteredCategoryProducts input. */
export interface FilterSelection {
  minPrice?: string;
  maxPrice?: string;
  parametric: Array<{ code: string; valueIds: string[] }>;
  flags: string[];
  brands: string[];
  inStock: boolean;
  sort: SortCode | null;
}

export const EMPTY_SELECTION: FilterSelection = {
  parametric: [],
  flags: [],
  brands: [],
  inStock: false,
  sort: null,
};

/** Query variables for CategoryProducts / CategoryFilters; empty selections are omitted (null). */
export function selectionVariables(sel: FilterSelection) {
  return {
    minPrice: sel.minPrice ?? null,
    maxPrice: sel.maxPrice ?? null,
    parametricFilters: sel.parametric.length > 0 ? sel.parametric : null,
    flags: sel.flags.length > 0 ? sel.flags : null,
    brands: sel.brands.length > 0 ? sel.brands : null,
    inStock: sel.inStock ? true : null,
  };
}
