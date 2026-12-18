/**
 * Card → detail photo flight (S1). Every place that shows a product photo linking to its detail names it
 * after the product path, the PDP gallery uses the same name, and the browser morphs one into the other.
 */

/** CSS ident from a product path: "/obleceni/tricko-1/" -> "p-obleceni-tricko-1". */
export function morphName(path: string): string {
  const core = path
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `p-${core || "x"}`;
}

/**
 * For photos that stay mounted across the navigation (megamenu in the persistent header), React never names
 * them on the old side. Name the clicked case by hand; the PDP gallery enters with the same name
 * (`enter="morph"`), so the browser pairs them. The caller must disarm before the new state is captured
 * (a layout effect on the path change), else two elements share the name and the transition is skipped.
 */
export function armMorph(link: Element | null, name: string): () => void {
  const box = link?.querySelector<HTMLElement>("[data-photo]");
  if (!box || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  box.style.viewTransitionName = name;
  box.style.setProperty("view-transition-class", "morph");
  const disarm = () => {
    clearTimeout(timer);
    box.style.viewTransitionName = "";
    box.style.removeProperty("view-transition-class");
  };
  const timer = setTimeout(disarm, 4000);
  return disarm;
}
