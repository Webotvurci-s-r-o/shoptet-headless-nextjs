import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import Link from "next/link";
import type { Crumb } from "@/lib/domain/content";

interface Props {
  items: Crumb[];
}

/** The one breadcrumb trail: Úvod / … / current. A crumb without a path is the current page (aria-current). */
export async function Breadcrumbs({ items }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const all: Crumb[] = [{ name: cs.content.home, path: "/" }, ...items];
  return (
    <nav aria-label={cs.content.breadcrumbs} className={`text-sm text-ink-2`} data-testid="breadcrumbs">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {all.map((c, i) => (
          <li key={`${c.name}-${i}`} className="inline-flex items-center gap-2">
            {i > 0 ? <span aria-hidden="true">/</span> : null}
            {c.path ? (
              <Link href={localePath(locale, c.path)} className="tap-target inline-flex min-h-tap items-center no-underline hover:underline" prefetch={false}>
                {c.name}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {c.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
