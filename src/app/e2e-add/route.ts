import { addToCartImpl } from "@/lib/cart/service";

export const dynamic = "force-dynamic";

// Test helper for e2e only (until the cart UI exists): 404 unless the server runs with E2E=1.
// A route handler, not a page, because only handlers and actions may write the cart cookie.
export async function GET(request: Request): Promise<Response> {
  if (process.env.E2E !== "1") return new Response("Not found", { status: 404 });
  const variantId = new URL(request.url).searchParams.get("variantId") ?? "";
  const result = await addToCartImpl(variantId, 1);
  const ok = result.cart !== null && result.errors.length === 0;
  return new Response(ok ? "ok" : result.errors.join(", "), { status: ok ? 200 : 400 });
}
