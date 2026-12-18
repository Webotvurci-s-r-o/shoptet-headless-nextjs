"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { getDictFor, type Dict } from "./index";
import { DEFAULT_LOCALE, LOCALE_CONFIG, localePath, type Locale } from "./locale";

interface I18nValue {
  locale: Locale;
  dict: Dict;
}

const I18nContext = createContext<I18nValue>({ locale: DEFAULT_LOCALE, dict: getDictFor(DEFAULT_LOCALE) });

/** Sets the locale for client components (rendered once in the `[locale]` layout; only the locale code crosses the boundary). */
export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ locale, dict: getDictFor(locale) }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** UI dictionary of the visited locale. */
export function useDict(): Dict {
  return useContext(I18nContext).dict;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

/** Currency of the visited locale ("CZK" | "EUR"). */
export function useCurrency(): "CZK" | "EUR" {
  return LOCALE_CONFIG[useContext(I18nContext).locale].currency;
}

/** Prefixes an app path with the visited locale. */
export function useLocalePath(): (path: string) => string {
  const { locale } = useContext(I18nContext);
  return (path) => localePath(locale, path);
}
