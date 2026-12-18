import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import { IntentLink } from "@/components/ui/IntentLink";

/** Wordmark: the shop name set in the display serif, nothing else. Prefetches the home page on intent only (PERF-7). */
export async function Logo() {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  return (
    <IntentLink
      href={localePath(locale, "/")}
      aria-label={cs.layout.home}
      className="font-display inline-flex min-h-tap items-center text-[1.625rem] leading-none tracking-[-0.02em] no-underline"
    >
      {cs.layout.brand}
    </IntentLink>
  );
}
