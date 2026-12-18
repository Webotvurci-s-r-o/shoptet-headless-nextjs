import { cs } from "./cs";
import { en } from "./en";
import type { Dict } from "./dict";
import type { Locale } from "./locale";

export type { Dict } from "./dict";
export * from "./locale";

const DICTS: Readonly<Record<Locale, Dict>> = { cs, en };

/** UI dictionary of a locale. Pure: server code gets the locale from `@/i18n/server`, client code from `useDict()`. */
export function getDictFor(locale: Locale): Dict {
  return DICTS[locale];
}
