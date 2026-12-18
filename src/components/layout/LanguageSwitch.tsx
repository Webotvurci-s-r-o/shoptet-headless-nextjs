"use client";

import { usePathname } from "next/navigation";
import { useDict, useLocale } from "@/i18n/client";
import { LOCALES, switchLocalePath, switchLocaleSearch, type Locale } from "@/i18n/locale";

// Currency part is dropped below 90rem to keep the header inside the window.
const SHORT: Readonly<Record<Locale, readonly [string, string]>> = { cs: ["CZ", " Kč"], en: ["EN", " €"] };

/**
 * Language and currency switch ("CZ Kč" / "EN €"): two links to the same page in the other locale.
 * Plain anchors: the locale is a root param, so the change is a full navigation anyway. The query string
 * (search term, filters) is carried over on click.
 */
export function LanguageSwitch({ className = "", testId = "lang-switch" }: { className?: string; testId?: string }) {
  const cs = useDict();
  const locale = useLocale();
  const pathname = usePathname();
  const names: Readonly<Record<Locale, string>> = { cs: cs.layout.langCs, en: cs.layout.langEn };
  return (
    <nav aria-label={cs.layout.langSwitch} className={className}>
      <ul
        data-testid={testId}
        className="inline-flex items-center gap-3 text-[.8125rem] whitespace-nowrap"
      >
        {LOCALES.map((l) => {
          const current = l === locale;
          const href = switchLocalePath(pathname, l);
          return (
            <li key={l}>
              <a
                href={href}
                onClick={(e) => {
                  if (!current) e.currentTarget.search = switchLocaleSearch(window.location.search, locale, l);
                }}
                hrefLang={l}
                lang={l}
                aria-current={current ? "true" : undefined}
                data-lang={l}
                className={`tap-target inline-flex min-h-8 max-md:min-h-11 items-center rounded-control no-underline ${
                  current ? "font-semibold text-ink underline underline-offset-4" : "text-ink-2 hover:text-ink hover:underline"
                }`}
              >
                {SHORT[l][0]}
                <span className="whitespace-pre ">{SHORT[l][1]}</span>
                {/* Visible text first, full name for screen readers after it (label-content-name-mismatch). */}
                <span className="sr-only">, {names[l]}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
