import { formatMoney, localeFor } from "@/lib/domain/money";
import type { CategoryFilters, FilterGroup, FilterSelection } from "@/lib/domain/filters";

export interface ActiveChip {
  key: string;
  /** Human label, e.g. "Velikost M" or "500–2 000 Kč". */
  label: string;
  /** Selection after removing just this filter (sort is kept). */
  next: FilterSelection;
}

export interface ChipLabels {
  inStock: string;
  priceFrom: string;
  priceTo: string;
}

/** Amount without its currency symbol ("2 000"), so a range reads "500–2 000 Kč". */
function bare(amount: string, currency: string, lang: string): string {
  const full = formatMoney({ amount, currency }, lang);
  const symbol = new Intl.NumberFormat(localeFor(lang), { style: "currency", currency })
    .formatToParts(0)
    .find((p) => p.type === "currency")?.value;
  return (symbol ? full.replace(symbol, "") : full).trim();
}

export function priceChipLabel(min: string | undefined, max: string | undefined, currency: string, lang: string, labels: ChipLabels): string {
  if (min && max) return `${bare(min, currency, lang)}–${formatMoney({ amount: max, currency }, lang)}`;
  if (min) return `${labels.priceFrom} ${formatMoney({ amount: min, currency }, lang)}`;
  return `${labels.priceTo} ${formatMoney({ amount: max ?? "0", currency }, lang)}`;
}

const valueLabel = (group: FilterGroup | null | undefined, id: string) => group?.values.find((v) => v.id === id)?.label ?? id;

/** One removable chip per active filter, in the order shown: price, stock, parameters, brands, flags. */
export function activeFilterChips(
  sel: FilterSelection,
  filters: CategoryFilters | null,
  opts: { lang: string; currency: string; labels: ChipLabels },
): ActiveChip[] {
  const out: ActiveChip[] = [];
  if (sel.minPrice || sel.maxPrice) {
    out.push({
      key: "price",
      label: priceChipLabel(sel.minPrice, sel.maxPrice, opts.currency, opts.lang, opts.labels),
      next: { ...sel, minPrice: undefined, maxPrice: undefined },
    });
  }
  if (sel.inStock) out.push({ key: "instock", label: opts.labels.inStock, next: { ...sel, inStock: false } });
  for (const p of sel.parametric) {
    const group = filters?.parametric.find((g) => g.id === p.code);
    for (const id of p.valueIds) {
      const left = p.valueIds.filter((x) => x !== id);
      const rest = sel.parametric.filter((x) => x.code !== p.code);
      const text = valueLabel(group, id);
      out.push({
        key: `p-${p.code}-${id}`,
        label: group?.label ? `${group.label} ${text}` : text,
        next: { ...sel, parametric: left.length ? [...rest, { code: p.code, valueIds: left }] : rest },
      });
    }
  }
  for (const id of sel.brands) out.push({ key: `b-${id}`, label: valueLabel(filters?.brands, id), next: { ...sel, brands: sel.brands.filter((x) => x !== id) } });
  for (const id of sel.flags) out.push({ key: `f-${id}`, label: valueLabel(filters?.flags, id), next: { ...sel, flags: sel.flags.filter((x) => x !== id) } });
  return out;
}

/** Selection with every filter dropped; the sort stays. */
export function clearedSelection(sel: FilterSelection): FilterSelection {
  return { ...sel, brands: [], flags: [], inStock: false, minPrice: undefined, maxPrice: undefined, parametric: [] };
}
