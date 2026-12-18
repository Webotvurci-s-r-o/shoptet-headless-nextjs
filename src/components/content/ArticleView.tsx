import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import { nbsp } from "@/i18n/typo";
import { Container } from "@/components/ui/Container";
import type { Article, ArticleSummary, MentionedProduct } from "@/lib/domain/content";
import { formatDate, worldForArticle } from "@/lib/content/format";
import { Breadcrumbs } from "./Breadcrumbs";
import { Cover } from "./Cover";
import { PostCard } from "./PostCard";
import { ProductMentions } from "./ProductMentions";
import { Prose } from "./Prose";

interface Props {
  article: Article;
  products: MentionedProduct[];
  more: ArticleSummary[];
}

/** Article: header with the cover photo, a 42 rem reading column, mentioned products, more posts. */
export async function ArticleView({ article, products, more }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const world = worldForArticle(article.indexName);
  const crumbs = [
    ...(article.section ? [{ name: article.section.title, path: article.section.path }] : []),
    { name: article.title, path: null },
  ];
  const touched = article.updatedAt.slice(0, 10) !== article.publishedAt.slice(0, 10);
  return (
    <main className="flex-1" data-world={world}>
      <header className="relative overflow-hidden border-b border-line">
        <Container className="relative grid gap-8 pt-5 pb-10 min-[56rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-[56rem]:items-center min-[56rem]:gap-14 min-[56rem]:pb-16">
          <div className="min-[56rem]:py-6">
            <Breadcrumbs items={crumbs} />
            <p className="mt-6 flex flex-wrap gap-x-3 text-sm text-ink-2">
              <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, locale)}</time>
              <span>{cs.content.readingTime(article.readingMinutes)}</span>
            </p>
            <h1 className="mt-3 text-display-m text-balance min-[56rem]:text-display-l">{nbsp(article.title)}</h1>
            {article.perex ? <p className="mt-7 max-w-xl text-lead text-ink-2 text-pretty">{nbsp(article.perex)}</p> : null}
          </div>
          <Cover world={world} image={article.image} sizes="(min-width: 90rem) 760px, (min-width: 56rem) 52vw, 100vw" priority className="aspect-3/2 rounded-window" />
        </Container>
      </header>

      <Container className="py-10 min-[56rem]:py-section">
        <article className="mx-auto max-w-prose">
          <Prose html={article.html} />
          {touched ? (
            <p className="mt-10 text-sm text-ink-3">
              {cs.content.updated}: <time dateTime={article.updatedAt}>{formatDate(article.updatedAt, locale)}</time>
            </p>
          ) : null}
          <ProductMentions products={products} />
        </article>
      </Container>

      {more.length > 0 ? (
        <section aria-labelledby="more-h" className="border-t border-line bg-paper-2 py-section">
          <Container>
            <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="more-h" className="font-display text-display-m">
                {cs.content.moreArticles}
              </h2>
              {article.section ? (
                <a href={localePath(locale, article.section.path)} className="inline-flex min-h-tap items-center font-semibold">
                  {cs.content.allPosts}
                </a>
              ) : null}
            </div>
            <ul className="grid gap-x-8 gap-y-10 min-[40rem]:grid-cols-2 min-[68rem]:grid-cols-3">
              {more.map((p) => (
                <li key={p.indexName}>
                  <PostCard post={p} variant="stack" />
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null}
    </main>
  );
}
