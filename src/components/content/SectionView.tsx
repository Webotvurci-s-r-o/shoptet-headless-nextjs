import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { Container } from "@/components/ui/Container";
import type { ArticlesPage, BlogSection } from "@/lib/domain/content";
import { Breadcrumbs } from "./Breadcrumbs";
import { Pagination } from "./Pagination";
import { PostCard } from "./PostCard";
import { Prose } from "./Prose";
import { nbsp } from "@/i18n/typo";

interface Props {
  section: BlogSection;
  list: ArticlesPage;
}

/** Blog list: header with the section title, a lead post (page 1) and a grid of the rest, pagination. */
export async function SectionView({ section, list }: Props) {
  const cs = getDictFor(await pageLocale());
  const { articles, page, totalPages } = list;
  const crumbs = page > 1 ? [{ name: section.title, path: section.path }, { name: cs.content.goToPage(page), path: null }] : [{ name: section.title, path: null }];
  const lead = page === 1 ? articles[0] : undefined;
  const grid = page === 1 ? articles.slice(1) : articles;
  return (
    <main className="flex-1">
      <header className="relative overflow-hidden border-b border-line">
        <Container className="relative pt-5 pb-12 min-[56rem]:pb-20">
          <Breadcrumbs items={crumbs} />
          <p className="mt-8 text-meta font-semibold text-ink-2">{cs.content.blogEyebrow}</p>
          <h1 className="mt-2 text-display-xl text-balance">{section.title}</h1>
          {section.introHtml ? <Prose html={section.introHtml} className="mt-5 max-w-2xl" /> : null}
        </Container>
      </header>
      <Container className="py-10 min-[56rem]:py-section">
        {articles.length === 0 ? (
          <p className="py-16 text-center text-lead text-ink-2">{nbsp(cs.content.emptyBlog)}</p>
        ) : (
          <>
            {lead ? (
              <div className="pb-10 min-[56rem]:pb-14">
                <PostCard post={lead} variant="lead" priority />
              </div>
            ) : null}
            {grid.length > 0 ? (
              <ul className="grid gap-x-10 gap-y-12 border-t border-line pt-10 min-[56rem]:grid-cols-2 min-[56rem]:pt-14">
                {grid.map((a) => (
                  <li key={a.indexName}>
                    <PostCard post={a} variant="side" />
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
        <Pagination sectionPath={section.path} page={page} totalPages={totalPages} />
      </Container>
    </main>
  );
}
