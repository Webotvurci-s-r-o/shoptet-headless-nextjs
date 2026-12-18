import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import Link from "next/link";
import type { MenuItem } from "@/lib/domain/category";

interface Props {
  items: MenuItem[];
  /** Site path of the page being shown. */
  current: string;
}

/** Navigation between information pages (Shoptet menu `information`) as chips; scrolls sideways on a narrow screen. */
export async function InfoNav({ items, current }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const links = items.filter((i) => !i.external);
  if (links.length === 0) return null;
  return (
    <nav aria-label={cs.content.infoNav} className="-mx-(--spacing-gutter) overflow-x-auto px-(--spacing-gutter) [scrollbar-width:none] min-[56rem]:mx-0 min-[56rem]:px-0">
      <ul className="flex w-max gap-2 min-[56rem]:w-auto min-[56rem]:flex-wrap min-[56rem]:justify-center">
        {links.map((i) => {
          const active = i.href === current;
          return (
            <li key={i.href}>
              <Link
                href={localePath(locale, i.href)}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-tap items-center whitespace-nowrap rounded-control border-b-2 px-2 text-meta no-underline transition-colors duration-(--duration-fast) ${
                  active ? "border-ink font-semibold text-ink" : "border-transparent text-ink-2 hover:border-line hover:text-ink"
                }`}
              >
                {i.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
