import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import Link from "next/link";
import type { ArticleSummary } from "@/lib/domain/content";
import { formatDate, worldForArticle } from "@/lib/content/format";
import { Cover } from "./Cover";
import { nbsp } from "@/i18n/typo";

interface Props {
  post: ArticleSummary;
  /** lead: big card with the cover beside the text; side: cover next to the text (stacked on mobile). */
  variant?: "lead" | "side" | "stack";
  priority?: boolean;
}

/** Article card: lit cover, date, title, perex. The whole card is one link (title is the accessible name). */
export async function PostCard({ post, variant = "side", priority = false }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const world = worldForArticle(post.indexName);
  const lead = variant === "lead";
  const layout =
    variant === "lead"
      ? "min-[56rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] min-[56rem]:items-center min-[56rem]:gap-10"
      : variant === "side"
        ? "min-[40rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-[40rem]:items-center"
        : "";
  const sizes = lead
    ? "(min-width: 90rem) 700px, (min-width: 56rem) 55vw, 100vw"
    : "(min-width: 90rem) 330px, (min-width: 56rem) 25vw, (min-width: 40rem) 45vw, 100vw";
  return (
    <article data-world={world} className={`group/post relative grid gap-4 min-[40rem]:gap-6 ${layout}`}>
      <Cover
        world={world}
        image={post.image}
        sizes={sizes}
        priority={priority}
        className={lead ? "aspect-4/3 rounded-window" : "aspect-3/2 rounded-window"}
      />
      <div className="grid content-start gap-2.5">
        <p className="text-sm text-ink-3">
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt, locale)}</time>
        </p>
        <h3 className={`font-display text-balance ${variant === "side" ? "text-title-l" : "text-display-m"}`}>
          <Link
            href={localePath(locale, post.path)}
            prefetch={false}
            className="no-underline decoration-2 underline-offset-[.15em] group-hover/post:underline after:absolute after:inset-0 after:content-['']"
          >
            {nbsp(post.title)}
          </Link>
        </h3>
        {post.perex ? <p className={`text-ink-2 ${lead ? "text-lead" : ""}`}>{nbsp(post.perex)}</p> : null}
        <p aria-hidden="true" className="mt-1 text-sm font-semibold text-accent">
          {cs.content.readPost}
        </p>
      </div>
    </article>
  );
}
