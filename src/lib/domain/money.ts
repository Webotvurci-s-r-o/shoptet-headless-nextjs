/**
 * Money is an exact decimal kept as a string. No floats anywhere: the catalog sends "500.00",
 * the cart "500", and both are parsed into a scaled bigint for arithmetic and comparison.
 */
export interface Money {
  /** Normalised decimal string, e.g. "500" or "19.50" (no exponent, no thousands separators). */
  amount: string;
  /** ISO 4217 code, e.g. "CZK". */
  currency: string;
}

interface Scaled {
  units: bigint;
  scale: number;
}

// BigInt literals need target ES2020; the project targets ES2017.
const ZERO = BigInt(0);
const TEN = BigInt(10);

const DECIMAL_RE = /^(-)?(\d+)(?:\.(\d+))?$/;

function parseScaled(amount: string): Scaled {
  const m = DECIMAL_RE.exec(amount.trim());
  if (!m) throw new Error(`Invalid decimal amount: "${amount}"`);
  const [, sign, whole = "0", frac = ""] = m;
  const units = BigInt(whole + frac);
  return { units: sign ? -units : units, scale: frac.length };
}

function rescale(v: Scaled, scale: number): bigint {
  return v.units * TEN ** BigInt(scale - v.scale);
}

function formatScaled(units: bigint, scale: number): string {
  const negative = units < ZERO;
  const digits = (negative ? -units : units).toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, digits.length - scale);
  const frac = digits.slice(digits.length - scale);
  return `${negative ? "-" : ""}${whole}${scale > 0 ? `.${frac}` : ""}`;
}

/** Builds a Money from an API decimal (string or any scalar value) and a currency code. */
export function toMoney(amount: unknown, currency: string): Money {
  const { units, scale } = parseScaled(String(amount));
  return { amount: formatScaled(units, scale), currency };
}

function sameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
}

/** Returns -1, 0 or 1. */
export function compareMoney(a: Money, b: Money): -1 | 0 | 1 {
  sameCurrency(a, b);
  const pa = parseScaled(a.amount);
  const pb = parseScaled(b.amount);
  const scale = Math.max(pa.scale, pb.scale);
  const x = rescale(pa, scale);
  const y = rescale(pb, scale);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function isZeroMoney(m: Money): boolean {
  return parseScaled(m.amount).units === ZERO;
}

export function addMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  const pa = parseScaled(a.amount);
  const pb = parseScaled(b.amount);
  const scale = Math.max(pa.scale, pb.scale);
  return { amount: formatScaled(rescale(pa, scale) + rescale(pb, scale), scale), currency: a.currency };
}

export function subtractMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  const pa = parseScaled(a.amount);
  const pb = parseScaled(b.amount);
  const scale = Math.max(pa.scale, pb.scale);
  return { amount: formatScaled(rescale(pa, scale) - rescale(pb, scale), scale), currency: a.currency };
}

const LOCALES: Record<string, string> = { cs: "cs-CZ", en: "en-GB", sk: "sk-SK" };

/** Maps a shop language code ("cs", "en") to a BCP 47 locale for Intl. */
export function localeFor(lang: string): string {
  return LOCALES[lang] ?? lang;
}

/**
 * Formats via Intl.NumberFormat. Whole amounts drop the decimals ("260 Kč"), others keep two
 * ("19,50 Kč"). The decimal string goes to Intl as is, so no float rounding happens.
 */
export function formatMoney(m: Money, lang: string, opts: { marketing?: boolean } = {}): string {
  const { units, scale } = parseScaled(m.amount);
  // EUR always shows cents ("€4.00" next to "€3.20"); other currencies drop decimals on whole amounts.
  // The marketing format (prose such as "free shipping from €60") drops decimals on any whole amount.
  const isWhole = units % TEN ** BigInt(scale) === ZERO;
  const whole = isWhole && (opts.marketing === true || m.currency !== "EUR");
  const fmt = new Intl.NumberFormat(localeFor(lang), {
    style: "currency",
    currency: m.currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
  return fmt.format(m.amount as `${number}`);
}

/** Multiplies by a whole quantity (cart amounts are integers only). */
export function multiplyMoney(m: Money, qty: number): Money {
  if (!Number.isInteger(qty)) throw new Error(`Quantity must be an integer: ${qty}`);
  const { units, scale } = parseScaled(m.amount);
  return { amount: formatScaled(units * BigInt(qty), scale), currency: m.currency };
}

/** `percent` % of an amount, rounded half up to 2 decimals (percentage coupons). Exact, no floats. */
export function percentOfMoney(m: Money, percent: number): Money {
  const a = parseScaled(m.amount);
  const p = parseScaled(String(percent));
  const scale = a.scale + p.scale + 2;
  const raw = a.units * p.units;
  const drop = TEN ** BigInt(Math.max(scale - 2, 0));
  const half = drop / BigInt(2);
  const rounded = scale > 2 ? (raw >= ZERO ? (raw + half) / drop : -((-raw + half) / drop)) : raw * TEN ** BigInt(2 - scale);
  return { amount: formatScaled(rounded, 2), currency: m.currency };
}
