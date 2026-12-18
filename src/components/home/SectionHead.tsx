import Link from "next/link";

/** Heading of a homepage section (v5): a big display title and an optional text link on the right, no rule under it. */
export function SectionHead({ id, title, href, linkLabel }: { id: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-(--spacing-gutter) pb-[clamp(1.25rem,1rem+1vw,2rem)] pt-[clamp(3.5rem,2rem+5vw,6.5rem)]">
      <h2 id={id} className="font-display text-display-l">
        {title}
      </h2>
      {href && linkLabel ? (
        <Link href={href} className="inline-flex min-h-tap items-center text-sm font-medium underline underline-offset-4">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
