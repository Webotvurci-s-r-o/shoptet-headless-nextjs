/** Delivery promise for in-stock items, computed in the shop's time zone. Pure: `now` is passed in. */

export const SHOP_TZ = "Europe/Prague";
/** Orders placed before this hour (shop time) on a working day ship the same day. */
export const CUTOFF_HOUR = 14;

interface Ymd {
  y: number;
  m: number; // 1-12
  d: number;
}

/** Calendar date and hour of an instant in the shop's time zone. */
export function shopParts(now: Date, tz = SHOP_TZ): Ymd & { hour: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" })
    .formatToParts(now)
    .reduce<Record<string, number>>((acc, p) => (p.type === "literal" ? acc : { ...acc, [p.type]: Number(p.value) }), {});
  return { y: parts.year!, m: parts.month!, d: parts.day!, hour: parts.hour! };
}

/** Western Easter Sunday (anonymous Gregorian algorithm). */
function easter(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}

const FIXED_HOLIDAYS = ["1-1", "5-1", "5-8", "7-5", "7-6", "9-28", "10-28", "11-17", "12-24", "12-25", "12-26"];

export function isHoliday(date: Date): boolean {
  const y = date.getUTCFullYear();
  if (FIXED_HOLIDAYS.includes(`${date.getUTCMonth() + 1}-${date.getUTCDate()}`)) return true;
  const e = easter(y).getTime();
  const t = date.getTime();
  const day = 86_400_000;
  return t === e - 2 * day || t === e + day; // Good Friday, Easter Monday
}

/** Mon-Fri and not a public holiday. `date` is a UTC-midnight calendar date. */
export function isWorkingDay(date: Date): boolean {
  const wd = date.getUTCDay();
  return wd !== 0 && wd !== 6 && !isHoliday(date);
}

function nextWorkingDay(date: Date): Date {
  const next = new Date(date);
  do next.setUTCDate(next.getUTCDate() + 1);
  while (!isWorkingDay(next));
  return next;
}

export interface DeliveryPromise {
  /** Delivery calendar date as UTC midnight. */
  date: Date;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** True when the order is placed in time for same-day dispatch (a working day before the cutoff). */
  beforeCutoff: boolean;
}

/**
 * In stock: dispatched the same working day when ordered before the cutoff, otherwise the next working day;
 * delivered the working day after dispatch.
 */
export function deliveryPromise(now: Date, cutoffHour = CUTOFF_HOUR, tz = SHOP_TZ): DeliveryPromise {
  const p = shopParts(now, tz);
  const today = new Date(Date.UTC(p.y, p.m - 1, p.d));
  const beforeCutoff = isWorkingDay(today) && p.hour < cutoffHour;
  const dispatch = isWorkingDay(today) && beforeCutoff ? today : nextWorkingDay(today);
  const date = nextWorkingDay(dispatch);
  return { date, weekday: date.getUTCDay(), beforeCutoff };
}

/**
 * Remaining stock when it is a real "last pieces" signal (1-4), else null.
 * Accepts the API's decimal string ("3", "3.00").
 */
export function lastPiecesCount(stockAmount: string | null | undefined, limit = 5): number | null {
  if (!stockAmount) return null;
  const n = Number(stockAmount);
  return Number.isInteger(n) && n > 0 && n < limit ? n : null;
}

export interface DispatchPromise {
  /** "today" only on a working day before the cutoff; "tomorrow" when the next working day is the next calendar day. */
  kind: "today" | "tomorrow" | "weekday";
  /** Dispatch calendar date as UTC midnight. */
  date: Date;
  /** 0 = Sunday … 6 = Saturday (of the dispatch date). */
  weekday: number;
}

/**
 * The one dispatch promise of the shop: orders before the cutoff on a working day leave the same day,
 * otherwise on the next working day ("tomorrow", or the weekday when that is not the next calendar day).
 */
export function dispatchPromise(now: Date, cutoffHour = CUTOFF_HOUR, tz = SHOP_TZ): DispatchPromise {
  const p = shopParts(now, tz);
  const today = new Date(Date.UTC(p.y, p.m - 1, p.d));
  if (isWorkingDay(today) && p.hour < cutoffHour) return { kind: "today", date: today, weekday: today.getUTCDay() };
  const date = nextWorkingDay(today);
  const tomorrow = new Date(today);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return { kind: date.getTime() === tomorrow.getTime() ? "tomorrow" : "weekday", date, weekday: date.getUTCDay() };
}
