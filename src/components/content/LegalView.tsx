import { Container } from "@/components/ui/Container";
import { LEGAL_EN_NOTE, type LegalPage } from "@/i18n/legal";
import type { Locale } from "@/i18n/locale";

/**
 * Static legal page: heading, lead and numbered sections, in the prose typography of the shop.
 * On `/en/` the heading and a short note are English; the legal text stays Czech (it is the binding version).
 */
export function LegalView({ page, locale = "cs" }: { page: LegalPage; locale?: Locale }) {
  const en = locale === "en";
  return (
    <main>
      <Container className="max-w-3xl pt-8 pb-section sm:pt-10">
        {en ? (
          <>
            <h1 className="text-5xl sm:text-6xl">{page.en.title}</h1>
            <p className="mt-3 text-lg text-ink-2">{page.en.lead}</p>
            <p className="mt-2 text-caption text-ink-3" data-testid="legal-binding-note">
              {LEGAL_EN_NOTE}
            </p>
          </>
        ) : null}
        <div lang="cs" className={en ? "mt-10 border-t border-line pt-6" : undefined}>
          {en ? <h2 className="text-title-m">{page.title}</h2> : <h1 className="text-5xl sm:text-6xl">{page.title}</h1>}
          <p className="mt-3 text-lg text-ink-2">{page.lead}</p>
          <p className="mt-2 text-caption text-ink-3">Platné od {page.updated}</p>
          {page.sections.map((s) => (
            <section key={s.title} className="mt-8">
              <h2 className="text-title-m">{s.title}</h2>
              {s.paragraphs.map((p) => (
                <p key={p} className="mt-3 text-ink-2">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
      </Container>
    </main>
  );
}
