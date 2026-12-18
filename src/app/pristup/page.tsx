import { getDictFor } from "@/i18n";
import { requestLocale } from "@/i18n/server";
import { safeReturnPath } from "@/lib/access/gate";
import { buttonClass } from "@/components/ui/Button";

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; locked?: string }> }) {
  const { next, error, locked } = await searchParams;
  // `locked` = minutes left after too many wrong codes (set by the proxy together with status 429).
  const lockedMin = Math.min(60, Math.max(1, Number.parseInt(locked ?? "", 10) || 0));
  const dict = getDictFor(await requestLocale());
  const t = dict.access;
  const message = locked ? t.locked(lockedMin) : error ? t.error : null;
  return (
    <main id="main" className="flex min-h-dvh flex-1 items-center justify-center bg-paper px-5 py-10 text-ink">
      <div className="w-full max-w-md">
        <p className="font-display mb-8 inline-flex items-center gap-1.5 text-[1.9rem] leading-none tracking-[-0.02em]">
          <i aria-hidden="true" className="size-[.6rem] rounded-[2px] bg-ink" />
          {dict.layout.brand}
        </p>
        <h1 className="text-[clamp(2.25rem,9vw,3.5rem)]">{t.title}</h1>
        <p className="mt-4 text-[1.0625rem] text-ink-2">{t.lead}</p>
        {/* Plain POST to this page: the proxy checks the code (no server action, so `Next-Action` stays blocked without the cookie). */}
        <form method="post" className="mt-8 flex flex-col gap-3">
          <input type="hidden" name="next" value={safeReturnPath(next)} />
          <label htmlFor="access-code" className="text-sm font-semibold">
            {t.label}
          </label>
          <input
            id="access-code"
            name="code"
            type="password"
            required
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? "access-error" : undefined}
            className="min-h-13 rounded-control border-0 bg-paper px-4 text-[1.0625rem] text-ink shadow-[inset_0_0_0_1.5px_var(--c-line)] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--c-accent)]"
          />
          {message ? (
            <p id="access-error" role="alert" className="text-sm font-semibold text-sale">
              {message}
            </p>
          ) : null}
          <button type="submit" className={buttonClass("primary", "lg", "mt-2")}>
            {t.submit}
          </button>
        </form>
      </div>
    </main>
  );
}
