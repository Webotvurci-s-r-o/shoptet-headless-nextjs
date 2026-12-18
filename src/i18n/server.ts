import "server-only";
import { locale as rootLocale } from "next/root-params";
import { toLocale, type Locale } from "./locale";

export { requestLocale } from "./request";

/** Locale of the page being rendered (root param of `app/[locale]`). Server components only. */
export async function pageLocale(): Promise<Locale> {
  return toLocale(await rootLocale());
}
