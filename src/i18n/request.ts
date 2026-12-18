import "server-only";
import { headers } from "next/headers";
import { LOCALE_HEADER, splitLocalePath, toLocale, type Locale } from "./locale";

/**
 * Locale of the current request outside page rendering: server actions, route handlers, the cart.
 * The proxy header wins; `/api/*` requests (not proxied) fall back to the Referer path.
 */
export async function requestLocale(): Promise<Locale> {
  // Outside a request scope (unit tests, build-time scripts) there are no headers: default locale.
  let h: Awaited<ReturnType<typeof headers>>;
  try {
    h = await headers();
  } catch {
    return toLocale(undefined);
  }
  const fromProxy = h.get(LOCALE_HEADER);
  if (fromProxy) return toLocale(fromProxy);
  const referer = h.get("referer");
  if (!referer) return toLocale(undefined);
  try {
    return splitLocalePath(new URL(referer).pathname).locale;
  } catch {
    return toLocale(undefined);
  }
}
