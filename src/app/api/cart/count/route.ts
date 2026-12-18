import { getCart } from "@/lib/cart";

/**
 * GET /api/cart/count: item count for the header bag and pieces per variant for the product detail (one cart read
 * per page view, src/components/cart/snapshot.ts). Reads the httpOnly cartId cookie server-side; no cart or line ids.
 */
export async function GET(): Promise<Response> {
  try {
    const cart = await getCart();
    const lines = cart ? cart.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })) : [];
    return Response.json({ count: cart?.itemCount ?? 0, lines }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("[cart] count failed:", err instanceof Error ? err.message : err);
    return Response.json({ count: 0, lines: [] }, { status: 200, headers: { "Cache-Control": "private, no-store" } });
  }
}
