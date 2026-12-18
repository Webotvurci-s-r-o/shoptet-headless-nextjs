import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { SHOP_CONTACT } from "@/config/shop";
import { agencyOfferUrlFor } from "@/config/agency";

/** Contact of the fictional shop, the same values as the footer (src/config/shop.ts). */
export async function ContactCard() {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const c = SHOP_CONTACT;
  const link = "tap-target text-title-m font-semibold text-ink no-underline hover:underline decoration-line underline-offset-4";
  return (
    <>
      <section aria-labelledby="contact-agency-h" className="border border-line bg-paper-2 mb-4 flex flex-col gap-3 p-4 text-ink min-[40rem]:mb-6 min-[40rem]:flex-row min-[40rem]:items-center min-[40rem]:justify-between min-[40rem]:gap-6 min-[40rem]:p-6" data-testid="contact-agency">
        <div>
          <h2 id="contact-agency-h" className="text-title-l font-semibold">
            {cs.content.contactAgencyTitle}
          </h2>
          <p className="mt-1 text-meta text-ink-2">{cs.content.contactAgencyText}</p>
        </div>
        <a
          href={agencyOfferUrlFor("contact", undefined, locale)}
          target="_blank"
          rel="noopener"
          data-testid="contact-agency-cta"
          className="inline-flex min-h-tap flex-none items-center justify-center rounded-control bg-ink px-5 font-semibold text-paper no-underline hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {cs.content.contactAgencyCta}
        </a>
      </section>
      <section aria-labelledby="contact-h" className="border border-line bg-paper-2 mb-10 p-6 text-ink min-[40rem]:p-8" data-testid="contact-card">
      <h2 id="contact-h" className="text-display-s">
        {cs.content.contactTitle}
      </h2>
      <dl className="mt-6 grid gap-6 min-[40rem]:grid-cols-3">
        <div>
          <dt className="text-meta text-ink-2">{cs.content.contactEmail}</dt>
          <dd className="mt-1 break-words">
            <a href={`mailto:${c.email}`} className={link}>
              {c.email}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-meta text-ink-2">{cs.content.contactPhone}</dt>
          <dd className="mt-1">
            <a href={`tel:${c.phone.replace(/\s+/g, "")}`} className={link}>
              {c.phone}
            </a>
            <span className="block text-meta text-ink-2">{locale === "en" ? c.hoursEn : c.hours}</span>
          </dd>
        </div>
        <div>
          <dt className="text-meta text-ink-2">{cs.content.contactAddress}</dt>
          <dd className="mt-1 text-title-m font-semibold">
            {c.address.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </dd>
        </div>
      </dl>
      <p className="mt-6 text-caption text-ink-2">{cs.content.contactDemo}</p>
    </section>
    </>
  );
}
