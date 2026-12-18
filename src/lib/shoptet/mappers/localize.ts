import {
  AVAILABILITY_EN,
  COLOUR_NAME_EN,
  FILTER_GROUP_EN,
  FILTER_VALUE_EN,
  FLAG_EN,
  FLAG_FILTER_EN,
  VARIANT_PARAM_NAME_EN,
  VARIANT_VALUE_EN,
} from "@/config/labels-en";
import type { CartView } from "@/lib/domain/cart";
import type { AvailabilityType, VariantOption } from "@/lib/domain/product";

/** Shop data the Headless API leaves in Czech on `/en/`. Czech (default) and unknown values pass through. */
const isEn = (locale: string | undefined): boolean => locale === "en";

export function localizeAvailabilityLabel(type: AvailabilityType, label: string, locale?: string): string {
  return isEn(locale) ? (AVAILABILITY_EN[type] ?? label) : label;
}

export function localizeFlagName(code: string, name: string, locale?: string): string {
  return isEn(locale) ? (FLAG_EN[code] ?? name) : name;
}

export function localizeFlagFilterLabel(id: string, label: string, locale?: string): string {
  return isEn(locale) ? (FLAG_FILTER_EN[id] ?? label) : label;
}

/** Variant parameter (REST): name by `paramIndex`, value by `paramIndex` + `rawValue`. */
export function localizeVariantParam(
  p: { code: string; name: string; value: string; rawValue: string },
  locale?: string,
): { name: string; value: string } {
  if (!isEn(locale)) return { name: p.name, value: p.value };
  return {
    name: VARIANT_PARAM_NAME_EN[p.code] ?? p.name,
    value: VARIANT_VALUE_EN[p.code]?.[p.rawValue] ?? p.value,
  };
}

export function localizeFilterGroupLabel(code: string, label: string, locale?: string): string {
  return isEn(locale) ? (FILTER_GROUP_EN[code] ?? label) : label;
}

export function localizeFilterValueLabel(id: string, label: string, locale?: string): string {
  return isEn(locale) ? (FILTER_VALUE_EN[id] ?? label) : label;
}

/** REST variant options are cached language-neutral (Czech); translate them per request. */
export function localizeVariantOptions(options: VariantOption[], locale?: string): VariantOption[] {
  if (!isEn(locale)) return options;
  return options.map((o) => ({ ...o, ...localizeVariantParam(o, locale) }));
}

/** Cart line availability labels come untranslated, like the catalogue ones. */
export function localizeCart(cart: CartView, locale?: string): CartView {
  if (!isEn(locale)) return cart;
  return {
    ...cart,
    lines: cart.lines.map((l) => ({
      ...l,
      name: localizeVariantName(l.name, locale),
      availabilityLabel: localizeAvailabilityLabel(l.availabilityType, l.availabilityLabel, locale),
    })),
  };
}

/** Variant names are "<product> <colour>" or "<product> <size>": swap a trailing Czech colour name. */
export function localizeVariantName(name: string, locale?: string): string {
  if (!isEn(locale)) return name;
  const i = name.lastIndexOf(" ");
  const tail = i >= 0 ? COLOUR_NAME_EN[name.slice(i + 1)] : undefined;
  if (tail) return `${name.slice(0, i)} ${tail}`;
  for (const [cs, en] of Object.entries(COLOUR_NAME_EN)) {
    if (cs.includes(" ") && name.endsWith(` ${cs}`)) return `${name.slice(0, name.length - cs.length)}${en}`;
  }
  return name;
}

/** Short variant label ("Mandarinková", "M"): a bare Czech colour name, or a name ending with one. */
export function localizeVariantLabel(label: string, locale?: string): string {
  if (!isEn(locale)) return label;
  return COLOUR_NAME_EN[label] ?? localizeVariantName(label, locale);
}
