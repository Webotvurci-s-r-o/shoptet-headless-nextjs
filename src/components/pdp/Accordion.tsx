/** One row of the buy box accordion: native <details>, so Enter/Space and find-in-page work without script. */
export function AccordionItem({
  id,
  title,
  open,
  testId,
  hoodSrc,
  children,
}: {
  id: string;
  title: string;
  open?: boolean;
  testId?: string;
  /** Rentgen annotation: where the content comes from. */
  hoodSrc?: string;
  children: React.ReactNode;
}) {
  return (
    <details id={id} open={open} data-hood-src={hoodSrc} data-testid={testId ?? `pdp-acc-${id}`} className="group border-b border-line scroll-mt-[calc(var(--spacing-header)+1rem)]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 text-[0.9375rem] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="w-5 text-center text-xl leading-none font-light text-ink-2">
          <span className="group-open:hidden">+</span>
          <span className="hidden group-open:inline">−</span>
        </span>
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  );
}

export function AccordionGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-t border-line" data-testid="pdp-accordions">
      {children}
    </div>
  );
}
