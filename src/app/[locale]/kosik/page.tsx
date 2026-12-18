import type { Metadata } from "next";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { getCart, getCrossSell } from "@/lib/cart";
import { getCheckoutOptions } from "@/lib/cart/options";
import { CartPage } from "@/components/cart/CartPage";
import { HoodData } from "@/components/hood/HoodData";
import { getLayoutData } from "@/lib/layout/server";
import { getTips } from "@/lib/tips/server";
import { CART_TIPS } from "@/lib/tips/picks";

// Per visitor (cart cookie): never cached.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictFor(await pageLocale()).cart.ui.title, robots: { index: false, follow: false } };
}

export default async function CartRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const checkoutFailed = (await searchParams).pokladna === "chyba";
  const locale = await pageLocale();
  const cart = await getCart().catch((err: unknown) => {
    console.error("[cart] page read failed:", err instanceof Error ? err.message : err);
    return null;
  });
  const [crossSell, layout, options] = await Promise.all([
    getCrossSell(cart, locale),
    // Empty state data also for a one-line cart (cached reads): removing the last line shows it without a
    // server action after load (PERF-7: it was a POST /kosik/ on every page view).
    cart && cart.lines.length > 1 ? Promise.resolve({ departments: [] }) : getLayoutData(locale).catch(() => ({ departments: [] })),
    cart && cart.lines.length > 0 ? getCheckoutOptions(locale) : Promise.resolve(null),
  ]);
  const tips = layout.departments.length > 0 ? await getTips(layout.departments, CART_TIPS, locale) : [];
  return (
    <main>
      <CartPage initial={cart} crossSell={crossSell} options={options} checkoutFailed={checkoutFailed} departments={layout.departments} tips={tips} />
      <HoodData scope="page" mode="dynamic" />
    </main>
  );
}
