import { requestLocale } from "@/i18n/request";
import { getCart, getCrossSell } from "@/lib/cart";

export const dynamic = "force-dynamic";

/** GET /api/cart: the cart as CartView for the drawer. The cartId cookie is read server-side and never returned. */
export async function GET(): Promise<Response> {
  try {
    const cart = await getCart();
    const crossSell = await getCrossSell(cart, await requestLocale());
    return Response.json({ cart, crossSell }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("[cart] read failed:", err instanceof Error ? err.message : err);
    return Response.json({ cart: null, failed: true }, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
