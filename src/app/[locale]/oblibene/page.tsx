import type { Metadata } from "next";
import { FavoritesView } from "@/components/favorites/FavoritesView";
// Cards arrive from a server action; importing ProductCard here puts its client islands into this route's client manifest
// (otherwise production fails with "Could not find the module ... in the React Client Manifest", React error #441).
import "@/components/product/ProductCard";
import { Container } from "@/components/ui/Container";
import { pageLocale } from "@/i18n/server";
import { getDictFor } from "@/i18n";
import { nbsp } from "@/i18n/typo";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictFor(await pageLocale()).favorites.title, robots: { index: false, follow: true } };
}

/** Static shell: the list lives in the visitor's localStorage, cards arrive from a server action. */
export default async function FavoritesPage() {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  return (
    <main>
      <Container className="pt-8 pb-section sm:pt-10">
        <h1 className="text-5xl sm:text-6xl">{cs.favorites.title}</h1>
        <p className="mt-3 mb-8 text-ink-2">{nbsp(cs.favorites.lead)}</p>
        <FavoritesView locale={locale} />
      </Container>
    </main>
  );
}
