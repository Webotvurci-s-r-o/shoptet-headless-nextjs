import Link from "next/link";
import { Cover } from "@/components/content/Cover";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import { nbsp } from "@/i18n/typo";
import { formatDate, worldForArticle } from "@/lib/content/format";
import type { ArticleSummary } from "@/lib/domain/content";
import { SectionHead } from "./SectionHead";

/**
 * "Deník" (v5 §6.8): a mosaic of the three newest posts, one large and two small. Title and date lie on the photo over
 * a dark gradient (white text, AA). Each tile is one link. Hidden when there are no posts.
 */
export async function BlogTeaser({ posts, href }: { posts: ArticleSummary[]; href: string }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  if (!posts[0]) return null;
  return (
    <section data-hood-src="headless:ContentSection" aria-labelledby="blog-title">
      <SectionHead id="blog-title" title={cs.home.blogTitle} href={href} linkLabel={cs.content.allPosts} />
      <div className="journal">
        {posts.slice(0, 3).map((post, n) => (
          <article key={post.indexName} className={`journal__tile group/post ${n === 0 ? "journal__tile--lead" : ""}`}>
            <Cover
              world={worldForArticle(post.indexName)}
              image={post.image}
              sizes={n === 0 ? "(min-width: 56rem) 58vw, 100vw" : "(min-width: 56rem) 42vw, 50vw"}
              className="journal__img"
            />
            <div className="journal__text">
              <p className="text-sm">
                <time dateTime={post.publishedAt}>{formatDate(post.publishedAt, locale)}</time>
              </p>
              <h3 className={`font-display text-balance ${n === 0 ? "text-display-m" : "text-title-l"}`}>
                <Link
                  href={localePath(locale, post.path)}
                  prefetch={false}
                  className="no-underline after:absolute after:inset-0 after:content-[''] group-hover/post:underline"
                >
                  {nbsp(post.title)}
                </Link>
              </h3>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
