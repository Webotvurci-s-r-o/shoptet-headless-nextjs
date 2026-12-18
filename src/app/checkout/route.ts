import { handleCheckout } from "@/lib/cart/checkout";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return handleCheckout();
}
