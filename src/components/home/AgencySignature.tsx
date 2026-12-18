import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { agencyUrlFor } from "@/config/agency";
import { HoodLink } from "@/components/hood/HoodLink";

/** Quiet credit under the hero actions: who built the shop, plus the link that opens "Pod kapotou". Server-rendered. */
export async function AgencySignature() {
  const locale = await pageLocale();
  const t = getDictFor(locale).home;
  const link = "underline decoration-line underline-offset-4 hover:text-ink hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  return (
    <p data-testid="agency-signature" className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-3">
      <a href={agencyUrlFor("signature", undefined, locale)} target="_blank" rel="noopener" data-testid="agency-signature-agency" className={`${link} tap-target inline-flex min-h-7 items-center`}>
        {t.signature}
      </a>
      <HoodLink testId="signature-hood-open" className={`${link} tap-target inline-flex min-h-7 items-center`}>{t.signatureHood}</HoodLink>
    </p>
  );
}
