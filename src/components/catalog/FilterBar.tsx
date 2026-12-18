"use client";

import { useCurrency, useDict, useLocale } from "@/i18n/client";
import { useEffect, useId, useOptimistic, type FocusEvent, useRef, useState } from "react";
import { ICON_BUTTON } from "@/components/ui/IconButton";
import { Icon } from "@/components/ui/Icon";
import { useListingNav } from "./ListingShell";
import { activeFilterCount, categoryHref, isInvertedPriceRange, livePriceRange, normalizePriceRange, parsePriceBound, sanitizePriceInput } from "@/lib/catalog/url-state";
import { activeFilterChips, clearedSelection } from "@/lib/catalog/active-chips";
import { isSizeGroupLabel } from "@/lib/domain/size-order";
import type { CategoryFilters, FilterGroup, FilterSelection } from "@/lib/domain/filters";

interface Props {
  path: string;
  filters: CategoryFilters | null;
  selection: FilterSelection;
  total: number;
}

/** Text button of the filter row: plain label, underlined while its filter is active (v5). */
const TEXT_BTN =
  "inline-flex min-h-tap items-center gap-2 px-1 text-[.875rem] font-medium whitespace-nowrap underline-offset-[.35em] decoration-2 decoration-transparent underline transition-colors duration-(--duration-fast) " +
  "hover:decoration-line aria-pressed:decoration-ink";

const CHIP =
  "inline-flex min-h-tap items-center gap-2 rounded-control px-4 text-[.9375rem] font-medium whitespace-nowrap transition-colors duration-(--duration-fast) " +
  "shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-paper-2 aria-pressed:bg-ink aria-pressed:text-paper aria-pressed:shadow-none";

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** Range hint in the shop's price precision: whole units in CZK, cents in EUR. Min rounds down, max up, so typing a hint never drops a product. */
function priceHint(amount: string, bound: "min" | "max", cents: boolean): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return amount;
  const k = cents ? 100 : 1;
  const scaled = Math.round(n * k * 1e6) / 1e6;
  const v = (bound === "min" ? Math.floor(scaled) : Math.ceil(scaled)) / k;
  return cents && !Number.isInteger(v) ? v.toFixed(2) : String(v);
}

/**
 * One-line toolbar (stock, "Více filtrů", sort on the right) + filter sheet. State lives in the URL:
 * every change pushes a history entry (scroll kept) and ListingShell re-renders the body; the grid dims meanwhile.
 */
export function FilterBar({ path, filters, selection: serverSelection, total }: Props) {
  const cs = useDict();
  // Optimistic: checkboxes and chips respond at once, the URL and the results follow.
  const [selection, setSelection] = useOptimistic(serverSelection);
  const { navigate, sheet: sheetState } = useListingNav();
  const sheet = useRef<HTMLDialogElement>(null);
  const [priceInvalid, setPriceInvalid] = useState(false);

  // The body swap after the first filter change remounts this bar: reopen the sheet the visitor was working in.
  useEffect(() => {
    if (sheetState.isOpen() && sheet.current && !sheet.current.open) sheet.current.showModal();
  }, [sheetState]);

  function go(next: FilterSelection) {
    navigate(categoryHref(path, { page: 1, selection: next }), { optimistic: () => setSelection(next) });
  }

  function toggleGroup(group: "brands" | "flags", id: string) {
    go({ ...selection, [group]: toggle(selection[group], id) });
  }

  function toggleParametric(code: string, id: string) {
    const current = selection.parametric.find((p) => p.code === code)?.valueIds ?? [];
    const valueIds = toggle(current, id);
    const rest = selection.parametric.filter((p) => p.code !== code);
    go({ ...selection, parametric: valueIds.length ? [...rest, { code, valueIds }] : rest });
  }

  /** Opens the sheet and brings the group (`data-group`) to the top of it. */
  function openSheet(group?: string) {
    sheetState.setOpen(true);
    sheet.current?.showModal();
    if (!group) return;
    requestAnimationFrame(() => sheet.current?.querySelector<HTMLElement>(`[data-group="${group}"]`)?.scrollIntoView({ block: "start" }));
  }

  const count = activeFilterCount(selection);
  const locale = useLocale();
  const currency = useCurrency();
  const chips = activeFilterChips(selection, filters, {
    lang: locale,
    currency,
    labels: { inStock: cs.catalog.inStock, priceFrom: cs.catalog.priceFrom, priceTo: cs.catalog.priceTo },
  });
  const sortValue = selection.sort ?? "";

  return (
    <>
    <div data-hood-src="headless:CategoryFilters" className="sticky top-header z-20 -mx-(--spacing-gutter) border-b border-line bg-paper px-(--spacing-gutter)" data-testid="filter-bar">
      <div className="flex min-h-14 items-center gap-4 md:gap-7">
        <div className="flex min-w-0 items-center gap-4 overflow-x-auto py-1 [scrollbar-width:none] md:gap-7" data-testid="filter-chips">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => openSheet()}
          className={TEXT_BTN}
          data-testid="more-filters"
        >
          <Icon name="sliders" className="size-5" />
          <span>
            <span className="max-sm:hidden">{cs.catalog.moreFilters}</span>
            <span className="sm:hidden">{cs.catalog.filters}</span>
          </span>
          {count > 0 ? (
            <span className="grid min-w-5 place-items-center bg-ink px-1 text-xs text-paper" data-testid="filter-count">
              {count}
            </span>
          ) : null}
        </button>
        {filters?.parametric.map((g) => {
          const active = (selection.parametric.find((p) => p.code === g.id)?.valueIds.length ?? 0) > 0;
          return (
            <button key={g.id} type="button" aria-haspopup="dialog" aria-pressed={active} onClick={() => openSheet(`p-${g.id}`)} className={`${TEXT_BTN} max-sm:hidden`} data-testid="filter-group">
              {g.label}
            </button>
          );
        })}
        {filters ? (
          <button type="button" aria-haspopup="dialog" aria-pressed={Boolean(selection.minPrice || selection.maxPrice)} onClick={() => openSheet("price")} className={`${TEXT_BTN} max-sm:hidden`} data-testid="filter-group">
            {cs.catalog.price}
          </button>
        ) : null}
        {filters?.inStock ? (
          <button
            type="button"
            aria-pressed={selection.inStock}
            onClick={() => go({ ...selection, inStock: !selection.inStock })}
            className={TEXT_BTN}
            data-testid="filter-instock"
          >
            {cs.catalog.inStock}
          </button>
        ) : null}
        </div>
        <label className="relative ml-auto flex flex-none items-center gap-2 text-[.875rem]">
          <span className="hidden text-ink-3 sm:inline">{cs.catalog.sortLabel}</span>
          <span
            aria-hidden="true"
            data-testid="sort-label"
            className={`${CHIP} sm:hidden`}
          >
            <Icon name="sort" className="size-5" />
            {cs.catalog.sortLabel}
          </span>
          <select
            value={sortValue}
            aria-label={cs.catalog.sortLabel}
            onChange={(e) => go({ ...selection, sort: (e.target.value || null) as FilterSelection["sort"] })}
            className="min-h-tap cursor-pointer bg-transparent px-1 text-[.875rem] font-medium underline underline-offset-[.35em] decoration-line max-sm:absolute max-sm:inset-0 max-sm:w-full max-sm:cursor-pointer max-sm:opacity-0"
            data-testid="sort"
          >
            {Object.entries(cs.catalog.sort).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <dialog
        ref={sheet}
        aria-label={cs.catalog.filters}
        className="sheet sheet--right sheet--filters"
        onClose={() => {
          sheetState.setOpen(false);
        }}
        onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-header flex-none items-center justify-between px-gutter">
            <h2 className="text-title-l">{cs.catalog.filters}</h2>
            <button type="button" aria-label={cs.catalog.close} onClick={() => sheet.current?.close()} className={ICON_BUTTON}>
              <Icon name="close" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-gutter pb-6">
            {filters ? (
              <>
                {filters.parametric.filter((g) => isSizeGroupLabel(g.label)).map((g) => (
                  <Group
                    key={g.id}
                    title={g.label}
                    group={g}
                    selected={selection.parametric.find((p) => p.code === g.id)?.valueIds ?? []}
                    onToggle={(id) => toggleParametric(g.id, id)}
                  />
                ))}
                <PriceFields
                  filters={filters}
                  selection={selection}
                  onCommit={(minPrice, maxPrice) => go({ ...selection, minPrice, maxPrice })}
                  onInvalid={setPriceInvalid}
                />
                {filters.inStock ? (
                  <label className="mb-6 flex min-h-tap items-center gap-3 font-semibold">
                    <input
                      type="checkbox"
                      checked={selection.inStock}
                      onChange={() => go({ ...selection, inStock: !selection.inStock })}
                      className="size-5 accent-[var(--c-accent)]"
                    />
                    {cs.catalog.inStock}
                  </label>
                ) : null}
                <Group title={cs.catalog.brands} group={filters.brands} selected={selection.brands} onToggle={(id) => toggleGroup("brands", id)} />
                <Group title={cs.catalog.flags} group={filters.flags} selected={selection.flags} onToggle={(id) => toggleGroup("flags", id)} />
                {filters.parametric.filter((g) => !isSizeGroupLabel(g.label)).map((g) => (
                  <Group
                    key={g.id}
                    title={g.label}
                    group={g}
                    selected={selection.parametric.find((p) => p.code === g.id)?.valueIds ?? []}
                    onToggle={(id) => toggleParametric(g.id, id)}
                  />
                ))}
              </>
            ) : null}
          </div>
          <div className="flex flex-none gap-2 border-t border-line p-4">
            {count > 0 ? (
              <button type="button" onClick={() => go(clearedSelection(selection))} className={CHIP}>
                {cs.catalog.clearFilters}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                // Inverted bounds are never applied: keep the sheet open and send focus to the offending field.
                if (priceInvalid) {
                  sheet.current?.querySelector<HTMLInputElement>("input[aria-invalid='true']")?.focus();
                  return;
                }
                if (total > 0) sheet.current?.close();
              }}
              aria-disabled={total === 0 || priceInvalid}
              className={`min-h-tap flex-1 rounded-control px-5 font-semibold ${total === 0 || priceInvalid ? "cursor-not-allowed bg-paper-2 text-ink-3" : "bg-accent text-on-accent hover:bg-accent-hover"}`}
              data-testid="filters-apply"
            >
              {priceInvalid ? cs.catalog.fixPrice : cs.catalog.showResults(total)}
            </button>
          </div>
        </div>
      </dialog>
    </div>
    {chips.length > 0 ? (
      <ul aria-label={cs.catalog.activeFilters} className="-mx-(--spacing-gutter) flex items-center gap-2 overflow-x-auto px-(--spacing-gutter) pt-3 [scrollbar-width:none]" data-testid="active-chips">
        {chips.map((c) => (
          <li key={c.key} className="flex-none">
            <button
              type="button"
              aria-label={cs.catalog.removeChip(c.label)}
              onClick={() => go(c.next)}
              className="inline-flex min-h-tap items-center gap-2 rounded-control shadow-[inset_0_0_0_1px_var(--c-line)] pl-4 pr-3 text-[.9375rem] font-medium whitespace-nowrap transition-colors duration-(--duration-fast) hover:bg-paper-2"
              data-testid="active-chip"
            >
              {c.label}
              <Icon name="close" className="size-4" />
            </button>
          </li>
        ))}
        {chips.length >= 2 ? (
          <li className="flex-none">
            <button type="button" onClick={() => go(clearedSelection(selection))} className="min-h-tap px-3 text-[.9375rem] font-medium whitespace-nowrap underline underline-offset-4" data-testid="active-chips-clear">
              {cs.catalog.clearAllFilters}
            </button>
          </li>
        ) : null}
      </ul>
    ) : null}
    </>
  );
}

function Group({
  title,
  group,
  selected,
  onToggle,
}: {
  title: string;
  group: FilterGroup | null;
  selected: string[];
  onToggle: (id: string) => void;
}) {
  if (!group) return null;
  const swatches = group.values.some((v) => v.display === "color");
  return (
    <fieldset className="mb-6" data-group={`p-${group.id}`}>
      <legend className="mb-2 font-semibold">{title}</legend>
      {swatches ? (
        <div className="flex flex-wrap gap-2">
          {group.values.map((v) => {
            const on = selected.includes(v.id);
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                aria-label={`${v.label} (${v.count})`}
                title={v.label}
                disabled={v.count === 0 && !on}
                onClick={() => onToggle(v.id)}
                className="tap grid place-items-center rounded-full disabled:opacity-35 aria-pressed:shadow-[0_0_0_2px_var(--c-paper),0_0_0_4px_var(--c-ink)]"
              >
                <span className="size-7 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/.18)]" style={{ background: v.color ?? "var(--c-paper-2)" }} />
              </button>
            );
          })}
        </div>
      ) : (
        <ul>
          {group.values.map((v) => {
            const on = selected.includes(v.id);
            return (
              <li key={v.id}>
                <label className={`flex min-h-tap items-center gap-3 ${v.count === 0 && !on ? "opacity-45" : ""}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={v.count === 0 && !on}
                    onChange={() => onToggle(v.id)}
                    className="size-5 accent-[var(--c-accent)]"
                  />
                  <span className="flex-1">{v.label}</span>
                  <span className="text-sm text-ink-3">{v.count}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}

function PriceFields({
  filters,
  selection,
  onCommit,
  onInvalid,
}: {
  filters: CategoryFilters;
  selection: FilterSelection;
  onCommit: (min: string | undefined, max: string | undefined) => void;
  onInvalid: (invalid: boolean) => void;
}) {
  const cs = useDict();
  const eur = useCurrency() === "EUR";
  const symbol = eur ? "€" : "Kč";
  const [min, setMin] = useState(selection.minPrice ?? "");
  const [max, setMax] = useState(selection.maxPrice ?? "");
  // Follow outside changes (clear, back) field by field, without remounting: the other field may be mid-edit.
  const [prev, setPrev] = useState({ min: selection.minPrice, max: selection.maxPrice });
  if (prev.min !== selection.minPrice || prev.max !== selection.maxPrice) {
    // Never overwrite what the visitor is typing: only adopt the outside value when the field differs from it.
    if (prev.min !== selection.minPrice && parsePriceBound(min) !== selection.minPrice) setMin(selection.minPrice ?? "");
    if (prev.max !== selection.maxPrice && parsePriceBound(max) !== selection.maxPrice) setMax(selection.maxPrice ?? "");
    setPrev({ min: selection.minPrice, max: selection.maxPrice });
  }
  function commit() {
    // Inverted bounds are never swapped or confirmed: the message stays until the visitor fixes them.
    if (isInvertedPriceRange(min, max)) return;
    const { minPrice: nextMin, maxPrice: nextMax } = normalizePriceRange(min, max);
    setMin(nextMin ?? "");
    setMax(nextMax ?? "");
    if (nextMin !== selection.minPrice || nextMax !== selection.maxPrice) onCommit(nextMin, nextMax);
  }
  // Moving between the two fields only edits; the range is confirmed on Enter or when focus leaves the group.
  function onBlur(e: FocusEvent<HTMLInputElement>) {
    const next = e.relatedTarget;
    if (next instanceof Node && e.currentTarget.closest("fieldset")?.contains(next)) return;
    commit();
  }
  const errorId = useId();
  const inverted = isInvertedPriceRange(min, max);
  useEffect(() => {
    onInvalid(inverted);
    return () => onInvalid(false);
  }, [inverted, onInvalid]);
  // Live count: commit 300 ms after the last keystroke (one request per pause, not per key). Inverted or
  // half-typed ranges wait for blur/Enter (inverted ones never confirm).
  useEffect(() => {
    const live = livePriceRange(min, max);
    if (!live) return;
    const { minPrice: nextMin, maxPrice: nextMax } = live;
    if (nextMin === selection.minPrice && nextMax === selection.maxPrice) return;
    const timer = setTimeout(() => onCommit(nextMin, nextMax), 300);
    return () => clearTimeout(timer);
    // onCommit is a fresh closure every render; the values it needs are in the deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min, max, selection.minPrice, selection.maxPrice]);
  return (
    <fieldset className="mb-6 grid gap-2" data-group="price">
      <legend className="mb-2 font-semibold">{cs.catalog.price}</legend>
      <div className="flex items-center gap-2">
        <div className="relative w-full">
          <input
            inputMode="decimal"
            aria-label={cs.catalog.priceFrom}
            placeholder={`${cs.catalog.priceFrom} ${priceHint(filters.price.min.amount, "min", eur)}`}
            value={min}
            onChange={(e) => setMin(sanitizePriceInput(e.target.value))}
            onBlur={onBlur}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            className="min-h-tap w-full rounded-control bg-paper-2 pl-3 pr-9"
          />
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-3">{symbol}</span>
        </div>
        <span aria-hidden="true">–</span>
        <div className="relative w-full">
          <input
            inputMode="decimal"
            aria-label={cs.catalog.priceTo}
            aria-invalid={inverted || undefined}
            aria-describedby={inverted ? errorId : undefined}
            placeholder={`${cs.catalog.priceTo} ${priceHint(filters.price.max.amount, "max", eur)}`}
            value={max}
            onChange={(e) => setMax(sanitizePriceInput(e.target.value))}
            onBlur={onBlur}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            className="min-h-tap w-full rounded-control bg-paper-2 pl-3 pr-9"
          />
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-3">{symbol}</span>
        </div>
      </div>
      {inverted && (
        <p id={errorId} role="alert" className="text-sm text-sale">
          {cs.catalog.priceInverted}
        </p>
      )}
    </fieldset>
  );
}
