"use client";

import { useDict } from "@/i18n/client";
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { subscribeNewsletter, type NewsletterState } from "@/lib/newsletter/actions";
import { nbsp } from "@/i18n/typo";

const INITIAL: NewsletterState = { status: "idle", email: "" };

/**
 * Newsletter sign-up: e-mail, consent, hidden honeypot. The server action talks to Shoptet REST,
 * so this works without JS too.
 */
export function NewsletterForm({
  className = "",
  compact = false,
  testId = "newsletter-form",
  onTone = false,
}: {
  className?: string;
  /** Footer variant: smaller title, no lead paragraph. */
  compact?: boolean;
  testId?: string;
  /** On a tone panel (the wine band of the homepage): text inherits the panel's colour, field is a line, button is white. */
  onTone?: boolean;
}) {
  const cs = useDict();
  const t = cs.newsletter;
  const id = useId();
  const [state, action, pending] = useActionState(subscribeNewsletter, INITIAL);
  const muted = onTone ? "text-on-wine" : "text-ink-2";
  const field = onTone
    ? "news-field min-h-tap w-full min-w-0 border-0 border-b bg-transparent px-0 text-base"
    : "min-h-tap w-full min-w-0 rounded-control border px-3.5 text-base focus-visible:outline-2 focus-visible:outline-accent " +
      "border-line bg-paper text-ink placeholder:text-ink-3";

  if (state.status === "done") {
    return (
      <div data-testid={`${testId}-done`} role="status" className={`flex items-start gap-3 ${className}`}>
        <span className={`grid size-9 flex-none place-items-center rounded-full ${onTone ? "bg-on-wine text-tone-wine" : "bg-tape text-on-tape"}`}>
          <Icon name="check" className="size-5" />
        </span>
        <div>
          <p className="font-display text-display-s">{nbsp(t.doneTitle)}</p>
          <p className={`mt-1 ${muted}`}>{t.done(state.email)}</p>
        </div>
      </div>
    );
  }

  const error = state.status === "error" ? state.error : undefined;
  const errText = error === "email" ? t.errEmail : error === "consent" ? t.errConsent : error === "failed" ? t.errFailed : null;
  return (
    <form action={action} noValidate data-testid={testId} className={className} aria-labelledby={`${id}-title`}>
      <div>
      <h2 id={`${id}-title`} className={compact ? "text-title-m" : onTone ? "font-display text-display-l" : "font-display text-display-s"}>
        {nbsp(t.title)}
      </h2>
      <p className={`mt-2 max-w-sm ${muted}`}>{nbsp(compact ? t.leadShort : t.lead)}</p>
      </div>
      <div>
      <div className={`${compact ? "mt-3" : "mt-4"} flex ${onTone ? "max-w-none items-end" : "max-w-md"} flex-col gap-2 min-[30rem]:flex-row`}>
        <label htmlFor={`${id}-email`} className="sr-only">
          {t.emailLabel}
        </label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.email}
          placeholder={t.emailPlaceholder}
          aria-invalid={error === "email" || undefined}
          aria-describedby={errText ? `${id}-err` : undefined}
          className={field}
        />
        <Button type="submit" variant="primary" disabled={pending} className={`flex-none ${onTone ? "news-submit" : ""}`}>
          {pending ? t.sending : t.submit}
        </Button>
      </div>
      {/* Honeypot: off-screen, out of the tab order and the accessibility tree. Bots fill it, people do not. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          {t.honeypot}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className={`mt-2 flex min-h-tap max-w-md cursor-pointer items-center gap-2.5 text-caption ${muted}`}>
        <input type="checkbox" name="consent" className={`mt-0.5 size-5 flex-none ${onTone ? "accent-white" : "accent-[var(--c-tape)]"}`} />
        <span>{t.consent}</span>
      </label>
      <p id={`${id}-err`} role="alert" data-testid="newsletter-error" className={`mt-2 text-sm ${onTone ? "font-semibold text-on-wine" : "text-sale"}`}>
        {errText}
      </p>
      </div>
    </form>
  );
}
