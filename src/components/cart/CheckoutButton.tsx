"use client";

import { useDict, useLocalePath } from "@/i18n/client";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/Button";

/** After this long without leaving the page, offer a retry (slow mobile network, Shoptet waking up). */
const SLOW_MS = 8000;

/**
 * "K pokladně": a plain anchor to the /checkout/ route handler (it redirects to Shoptet; never prefetched).
 * The tap switches the button to "Připravujeme pokladnu…" at once, so a slow redirect never looks like a dead page.
 * With `settle`, the redirect waits for queued cart mutations first, so Shoptet gets the final quantities.
 * Works without JS; back/forward cache resets the state.
 */
export function CheckoutButton({
  testId = "checkout-link",
  className = "w-full",
  settle,
}: {
  testId?: string;
  className?: string;
  /** Waits for pending cart mutations; the redirect starts only after it resolves (checkout reads the cart then). */
  settle?: () => Promise<void> | null;
}) {
  const cs = useDict();
  const lp = useLocalePath();
  const T = cs.cart.ui;
  const [state, setState] = useState<"idle" | "preparing" | "slow">("idle");

  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setState("idle");
    addEventListener("pageshow", reset);
    return () => removeEventListener("pageshow", reset);
  }, []);

  useEffect(() => {
    if (state !== "preparing") return;
    const t = setTimeout(() => setState("slow"), SLOW_MS);
    return () => clearTimeout(t);
  }, [state]);

  const busy = state !== "idle";
  return (
    <div className="grid gap-1.5">
      <a
        data-testid={testId}
        href={lp("/checkout/")}
        aria-busy={busy}
        aria-live="polite"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          if (state === "preparing") {
            e.preventDefault(); // a second tap would mint a second one-time link
            return;
          }
          setState("preparing");
          const pending = settle?.();
          if (!pending) return; // idle cart: the plain anchor navigates right away
          e.preventDefault();
          const href = e.currentTarget.href;
          void pending.then(() => location.assign(href));
        }}
        className={buttonClass("primary", "lg", `${className} gap-2.5 ${busy ? "cursor-progress" : ""}`)}
      >
        {busy ? (
          <>
            <span
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
            />
            <span data-testid="checkout-preparing">{T.checkoutPreparing}</span>
          </>
        ) : (
          T.checkout
        )}
      </a>
      {state === "slow" ? (
        <p role="status" className="text-center text-caption text-ink-2">
          {T.checkoutSlow}{" "}
          <a href={lp("/checkout/")} className="font-medium text-ink underline underline-offset-4">
            {T.checkoutRetry}
          </a>
        </p>
      ) : null}
    </div>
  );
}
