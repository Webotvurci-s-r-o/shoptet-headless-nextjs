const WEEK_MS = 7 * 24 * 3600 * 1000;

/** Product of the week: rotates through the pool, stable within one week. */
export function pickWeekly<T>(pool: readonly T[], now: number = Date.now()): T | null {
  if (pool.length === 0) return null;
  return pool[Math.floor(now / WEEK_MS) % pool.length] ?? null;
}
