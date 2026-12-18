import { getDictFor, toLocale } from "@/i18n";
import { StarRow } from "@/components/ui/StarRow";

/** Five stars filled by exact percentage, with the vote count. Stars are decorative, the label carries the meaning. */
export async function Stars({ average, count, lang, className = "" }: { average: number; count: number; lang: string; className?: string }) {
  const cs = getDictFor(toLocale(lang));
  const avg = average.toLocaleString(lang === "cs" ? "cs-CZ" : "en-GB", { maximumFractionDigits: 1 });
  return (
    <span className={`inline-flex items-center gap-1.5 text-[.8125rem] text-ink-3 ${className}`} data-testid="card-rating">
      <StarRow average={average} />
      <span className="sr-only">{`${cs.pdp.rating(avg)}, ${cs.pdp.reviewCount(count)}`}</span>
      <span aria-hidden="true">{avg} ({count})</span>
    </span>
  );
}
