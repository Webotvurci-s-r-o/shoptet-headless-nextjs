"use client";

import { useDict, useLocale } from "@/i18n/client";
import type { CartThreshold } from "@/lib/domain/cart";
import { formatMoney } from "@/lib/domain/money";
import { useDispatchLine } from "@/components/layout/DispatchText";

/** Progress 0..1 from the API threshold: (threshold - remaining) / threshold, parsed as numbers for display only. */
export function shipProgress(t: CartThreshold): number {
  const total = Number(t.threshold.amount);
  const left = Number(t.remaining.amount);
  if (!(total > 0)) return 1;
  return Math.min(1, Math.max(0, (total - left) / total));
}

/**
 * Free shipping meter: one sentence and a 2 px line (ink, stays ink once the threshold is reached).
 * The line eases to its new width (300 ms); reduced motion jumps. No finale, the sentence changes at once.
 */
export function ShipMeter({
  freeShipping,
  variant = "drawer",
  split = false,
}: {
  freeShipping: CartThreshold;
  variant?: "drawer" | "page";
  /** A line is split (part ships later): free shipping stays, the date is left to the lines. */
  split?: boolean;
}) {
  const locale = useLocale();
  const cs = useDict();
  const reached = freeShipping.reached;
  const p = reached ? 1 : shipProgress(freeShipping);
  const left = formatMoney(freeShipping.remaining, locale, { marketing: true });
  const dispatchText = useDispatchLine(cs.cart.ui.shipFreeLead);
  return (
    <div
      data-testid="ship-meter"
      data-free={reached ? "true" : "false"}
      className={`ship ${variant === "page" ? "ship--page" : ""} ${reached ? "is-free" : ""}`}
      style={{ "--p": p } as React.CSSProperties}
    >
      <p className="ship__msg" aria-live="polite">
        {reached ? (
          <>
            <b className="text-ok">{cs.cart.ui.shipFree}</b>
            {split ? null : <> {dispatchText}</>}
          </>
        ) : (
          <>
            {cs.cart.ui.shipLeft} <b>{left}</b>
          </>
        )}
      </p>
      <div className="ship__line" role="progressbar" aria-label={cs.cart.ui.shipLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} />
    </div>
  );
}
