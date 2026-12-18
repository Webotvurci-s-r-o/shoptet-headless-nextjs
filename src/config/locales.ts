/** Default locale has no URL prefix (as in Shoptet); others live under `/{locale}/…`. */
export const DEFAULT_LOCALE = "cs";
/** Locales served by the app (`en` = Shoptet `/en/…`, F4-1). */
export const ENABLED_LOCALES: readonly string[] = ["cs", "en"];
/** Prefixes reserved for locales even before they are enabled, so they never resolve as a category. */
export const RESERVED_LOCALE_PREFIXES: readonly string[] = ["en"];
