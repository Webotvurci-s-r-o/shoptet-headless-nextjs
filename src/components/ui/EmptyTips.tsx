import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import type { Locale } from "@/i18n/locale";
import { imageUrl } from "@/lib/domain/image";
import { formatMoney } from "@/lib/domain/money";
import type { Tip } from "@/lib/domain/tips";

/**
 * Plain list of up to three products under an empty state (404, empty search, empty cart).
 * Flat rows: small photo, name, price. No glass or plinth. Renders nothing without tips.
 */
export function EmptyTips({ tips, heading, locale, className = "" }: { tips: Tip[]; heading: string; locale: Locale; className?: string }) {
  const items = tips.slice(0, 3);
  if (items.length === 0) return null;
  return (
    <section data-testid="empty-tips" aria-label={heading} className={`w-full text-left ${className}`}>
      <h2 className="border-b border-line pb-2 text-meta font-semibold text-ink-2">{heading}</h2>
      <ul className="grid sm:grid-cols-3 sm:gap-x-6">
        {items.map((t) => (
          <li key={t.path} className="border-b border-line">
            <Link href={t.path} prefetch={false} className="flex min-h-tap items-center gap-4 py-3 no-underline hover:underline hover:underline-offset-4">
              <span className="block size-16 flex-none overflow-hidden rounded-photo bg-[#f3f3f1]">
                {t.image ? (
                  <Image src={imageUrl(t.image.src, "big")} alt="" width={128} height={128} sizes="64px" className="size-full object-contain mix-blend-multiply" />
                ) : null}
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span className="line-clamp-2 leading-snug font-medium">{t.name}</span>
                <span className="text-meta text-ink-2 tabular-nums">{formatMoney(t.price, locale)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
