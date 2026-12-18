import "server-only";

export interface ServerEnv {
  shopUrl: string;
  headlessMerchantToken: string;
  privateApiToken: string;
}

const NAMES = {
  shopUrl: "SHOPTET_SHOP_URL",
  headlessMerchantToken: "SHOPTET_HEADLESS_MERCHANT_TOKEN",
  privateApiToken: "SHOPTET_PRIVATE_API_TOKEN",
} as const;

/** Validates the raw env record. Throws one error listing every missing variable. */
export function parseEnv(source: Record<string, string | undefined>): ServerEnv {
  const missing = Object.values(NAMES).filter((n) => !source[n]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing environment variables: ${missing.join(", ")}. Copy .env.example to .env.local and fill them in.`,
    );
  }
  const shopUrl = source[NAMES.shopUrl]!.trim().replace(/\/+$/, "");
  try {
    new URL(shopUrl);
  } catch {
    throw new Error(`${NAMES.shopUrl} is not a valid URL.`);
  }
  return {
    shopUrl,
    headlessMerchantToken: source[NAMES.headlessMerchantToken]!.trim(),
    privateApiToken: source[NAMES.privateApiToken]!.trim(),
  };
}

let cached: ServerEnv | undefined;

/** Lazy, so importing the module never fails at build time without env. */
export function getEnv(): ServerEnv {
  cached ??= parseEnv(process.env);
  return cached;
}
