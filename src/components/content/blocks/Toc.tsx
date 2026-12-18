import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import type { Section } from "@/lib/content/blocks";

/** Table of contents of a long text: anchors to the h2 sections. */
export async function Toc({ sections }: { sections: Section[] }) {
  const cs = getDictFor(await pageLocale());
  const items = sections.filter((s) => s.id && s.title);
  if (items.length < 3) return null;
  return (
    <nav aria-label={cs.content.tocTitle} className="mb-10 rounded-panel border border-line bg-paper-2 p-5" data-testid="page-toc">
      <p className="mb-2 text-meta font-semibold text-ink-2">{cs.content.tocTitle}</p>
      <ol className="grid gap-x-8 min-[40rem]:grid-cols-2">
        {items.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className="inline-flex min-h-tap items-center text-ink no-underline hover:text-accent hover:underline">
              {s.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
