import { starFills } from "@/lib/domain/rating";

const STAR = "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z";

/** Five decorative stars, each filled by its exact percentage. Meaning is carried by the label next to it. */
export function StarRow({ average, className = "size-3.5" }: { average: number; className?: string }) {
  const fills = starFills(average);
  return (
    <span className="flex text-ink" aria-hidden="true" data-testid="star-row" data-fills={fills.join(",")}>
      {fills.map((pct, i) => (
        <span key={i} className={`relative inline-block ${className}`}>
          <svg viewBox="0 0 24 24" className="absolute inset-0 size-full opacity-35" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d={STAR} />
          </svg>
          <span className="absolute inset-0 overflow-hidden" style={{ width: `${pct}%` }}>
            <svg viewBox="0 0 24 24" className={`block max-w-none ${className}`} fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
              <path d={STAR} />
            </svg>
          </span>
        </span>
      ))}
    </span>
  );
}
