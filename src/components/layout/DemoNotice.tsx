import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { agencyOfferUrlFor } from "@/config/agency";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";

/**
 * Thin band above everything: this is a demo, orders are not fulfilled. Server component, not dismissible.
 * It scrolls away; the sticky header sits below it.
 */
export async function DemoNotice({ locale = DEFAULT_LOCALE }: { locale?: Locale }) {
  const cs = getDictFor(await pageLocale());
  return (
    <div data-testid="demo-notice" role="note" className="demo-notice">
      <p className="demo-notice__row container-shop">
        <span className="demo-notice__long">{cs.layout.demoNotice}</span>
        <span className="demo-notice__short">{cs.layout.demoNoticeShort}</span>
        <a href={agencyOfferUrlFor("demo-notice", undefined, locale)} target="_blank" rel="noopener">{cs.layout.demoNoticeCta}</a>
      </p>
    </div>
  );
}
