import "server-only";
import { DEFAULT_LOCALE } from "@/config/locales";
import type { Department } from "@/lib/domain/layout";
import { buyOf, pickTips, tipSlug, type Tip } from "@/lib/domain/tips";
import { getProductStoryByName } from "@/lib/content/product-story";
import { isThinProduct } from "@/lib/domain/tips";
import { getProductCards } from "@/lib/search";

/**
 * Tips for the dark case with their buy mode ("+" adds, or links to pick a variant).
 * One cached SearchCards query for 3 products (about 240 points, see queries/search.ts).
 * Failure keeps the plain tips: the "+" then resolves the product on click.
 */
export async function getTips(
  departments: Department[],
  opts: Parameters<typeof pickTips>[1] = {},
  locale: string = DEFAULT_LOCALE,
): Promise<Tip[]> {
  // Bulky products only: a hairline silhouette (incense sticks) looks like a glitch in the case.
  const tips = pickTips(departments, { ...opts, exclude: (p) => isThinProduct(getProductStoryByName(p.name)?.code) });
  if (tips.length === 0) return tips;
  try {
    const cards = await getProductCards(tips.map((t) => tipSlug(t.path)), locale);
    const bySlug = new Map(cards.map((c) => [c.slug, c]));
    return tips.map((t) => {
      const card = bySlug.get(tipSlug(t.path));
      return card ? { ...t, buy: buyOf(card) } : t;
    });
  } catch {
    return tips;
  }
}
