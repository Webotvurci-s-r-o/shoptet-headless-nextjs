"use client";

import { useDict } from "@/i18n/client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PdpIcon } from "./icons";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Back-in-stock form. UI only for the demo: nothing is sent yet
 * (TODO: wire to a watchdog backend once one exists).
 */
export function StockWatch({ variantName }: { variantName: string }) {
  const cs = useDict();
  const t = cs.pdp;
  const id = useId();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "invalid" | "done">("idle");

  if (state === "done") {
    return (
      <p role="status" data-testid="stock-watch-done" className="flex items-start gap-2 rounded-control bg-w-wash px-4 py-3 text-sm text-ink">
        <PdpIcon name="check" className="mt-0.5 size-4.5 shrink-0 text-ok" />
        {email.trim() ? t.watchDone(email) : t.watchDoneNoEmail}
      </p>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setState(EMAIL.test(email.trim()) ? "done" : "invalid");
      }}
      className="rounded-control border border-line p-4"
      aria-label={`${t.watchDemo}: ${variantName}`}
    >
      <p className="flex items-center gap-2 font-semibold text-ink">
        <PdpIcon name="bell" className="size-4.5" />
        {t.watchDemo}
      </p>
      <p className="mt-1 text-sm text-ink-2">{t.watchDemoNote}</p>
      <div className="mt-3 flex gap-2">
        <label htmlFor={id} className="sr-only">
          {t.watchLabel}
        </label>
        <input
          id={id}
          data-stock-watch-email
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          placeholder={t.watchLabel}
          onChange={(e) => {
            setEmail(e.target.value);
            if (state === "invalid") setState("idle");
          }}
          aria-invalid={state === "invalid"}
          aria-describedby={state === "invalid" ? `${id}-err` : undefined}
          className="min-h-tap min-w-0 flex-1 rounded-control border border-line bg-paper px-3 text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-accent"
        />
        <Button type="submit" variant="ghost">
          {t.watchSubmit}
        </Button>
      </div>
      <button
        type="button"
        data-testid="stock-watch-try"
        onClick={() => {
          setEmail("");
          setState("done");
        }}
        className="mt-2 min-h-tap text-sm font-medium text-ink underline underline-offset-4 hover:text-accent"
      >
        {t.watchTry}
      </button>
      {state === "invalid" ? (
        <p id={`${id}-err`} role="alert" className="mt-2 text-sm text-sale">
          {t.watchInvalid}
        </p>
      ) : null}
    </form>
  );
}
