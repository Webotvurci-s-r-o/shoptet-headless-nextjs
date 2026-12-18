import Link from "next/link";
import { Img } from "@/components/ui/Img";
import { CATEGORY_SCENES, type World } from "@/config/catalog";
import { getDictFor } from "@/i18n";
import { localePath, pagePathFor } from "@/i18n/locale";
import { pageLocale } from "@/i18n/server";

/** Editorial scene inside the grid: 2x2 cells on desktop, full width on mobile; caption and link to the journal article. */
export async function CategoryScene({ world }: { world: World }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const scene = CATEGORY_SCENES[world];
  const href = localePath(locale, pagePathFor(`/denik-vylohy/${scene.article}/`, locale));
  return (
    <aside
      data-testid="category-scene"
      data-world={world}
      aria-label={cs.catalog.sceneLabel}
      className="relative col-span-2 aspect-16/10 overflow-hidden bg-plate text-white md:col-span-2 md:row-span-2 md:aspect-auto"
    >
      <Img
        src={`/editorial/v5/${scene.image}.webp`}
        alt=""
        fill
        sizes="(min-width: 64rem) 50vw, 100vw"
        className="object-cover"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/60 to-transparent to-50%" />
      <div className="absolute inset-x-(--spacing-pad) bottom-(--spacing-pad) grid gap-2">
        <p className="font-display text-display-m text-balance">
          <Link href={href} className="after:absolute after:inset-0 no-underline hover:underline">
            {cs.catalog.scene[world]}
          </Link>
        </p>
        <p className="text-[.9375rem]">{cs.catalog.sceneRead}</p>
      </div>
    </aside>
  );
}
