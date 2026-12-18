import "server-only";
import { localePath } from "@/i18n/locale";
import { requestLocale } from "@/i18n/request";
import { getEnv } from "@/lib/env";
import { describeError } from "@/lib/shoptet/errors";
import { getCheckoutPath } from "./service";

const NO_STORE = { "Cache-Control": "no-store" };

function redirect(location: string, status: 302 | 303): Response {
  return new Response(null, { status, headers: { ...NO_STORE, Location: location } });
}

/** Joins the shop origin and a root-relative path without doubling the slash. */
export function joinShopUrl(shopUrl: string, path: string): string {
  return `${shopUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/**
 * Empty or missing cart goes back to the cart page. Otherwise the one-time checkout link is read
 * right now and the visitor is sent straight to the shop. The link is never stored or rendered.
 * One cheap query (items + link, cost 70) instead of the full cart (≈600) plus the link: one API round trip.
 * An API failure lands on the cart page with a message (?pokladna=chyba) instead of a blank screen.
 */
export async function handleCheckout(): Promise<Response> {
  // Relative Location: behind the proxy request.url carries the internal origin (https://localhost:3100).
  const cartPath = localePath(await requestLocale(), "/kosik/");
  try {
    const path = await getCheckoutPath();
    if (!path) return redirect(cartPath, 303);
    return redirect(joinShopUrl(getEnv().shopUrl, path), 302);
  } catch (err) {
    console.error("[checkout] failed", describeError(err));
    return redirect(`${cartPath}?pokladna=chyba`, 303);
  }
}
