import type { Metadata } from "next";
import Link from "next/link";
import { SearchPill } from "@/components/content/SearchPill";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { EmptyTips } from "@/components/ui/EmptyTips";
import { getDictFor } from "@/i18n";
import { localePath, DEFAULT_LOCALE } from "@/i18n/locale";
import { pageLocale } from "@/i18n/server";
import { getLayoutData } from "@/lib/layout/server";
import { getTips } from "@/lib/tips/server";
import { NOT_FOUND_TIPS } from "@/lib/tips/picks";
import { nbsp } from "@/i18n/typo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await pageLocale().catch(() => undefined);
  return { title: getDictFor(locale ?? DEFAULT_LOCALE).notFound.metaTitle };
}

export default async function NotFound() {
  // Tips are decoration here: on failure the page keeps title, search, departments and the home link.
  const locale = await pageLocale().catch(() => undefined);
  const cs = getDictFor(locale ?? DEFAULT_LOCALE);
  const { departments } = await getLayoutData(locale).catch(() => ({ departments: [] }));
  const tips = await getTips(departments, NOT_FOUND_TIPS, locale).catch(() => []);
  return (
    <main id="main" className="flex-1">
      <Container className="grid max-w-4xl gap-8 py-14 md:py-24">
        <header className="grid gap-4">
          <h1 className="text-display-l text-balance">{nbsp(cs.notFound.title)}</h1>
          <p className="mt-2 max-w-[56ch] text-lead text-ink-2 text-pretty">{nbsp(cs.notFound.lead)}</p>
        </header>
        <SearchPill />
        {departments.length > 0 ? (
          <nav aria-label={cs.notFound.departments} className="grid gap-2">
            <p className="text-meta text-ink-2">{cs.notFound.departments}</p>
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {departments.map((d) => (
                <li key={d.slug}>
                  <Link href={d.href} className="inline-flex min-h-tap items-center font-medium underline decoration-1 underline-offset-4 hover:decoration-2">
                    {d.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <div>
          <ButtonLink href={localePath(locale ?? DEFAULT_LOCALE, "/")}>{cs.notFound.home}</ButtonLink>
        </div>
        <EmptyTips tips={tips} heading={cs.darkCase.variants.notFound.tips} locale={locale ?? DEFAULT_LOCALE} />
      </Container>
    </main>
  );
}
