import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { FreeBand } from "./FreeBand";
import { PayGlyph } from "@/components/cart/CartParts";
import { sortPayments } from "@/lib/domain/payments";

export interface ShippingCard {
  name: string;
  price: string | null;
  term: string | null;
  note: string | null;
}
export interface PaymentCard {
  code: string;
  name: string;
  price: string | null;
  note: string | null;
}

/** Cards of carriers and payments: names from REST, prices from src/config/delivery.ts. */
export async function ShippingCards({ shipping, payments, freeFrom }: { shipping: ShippingCard[]; payments: PaymentCard[]; freeFrom: string }) {
  const cs = getDictFor(await pageLocale());
  return (
    <div className="mb-12 grid gap-10" data-testid="shipping-cards">
      <FreeBand freeFrom={freeFrom} />
      {shipping.length ? (
        <section aria-labelledby="sc-ship-h">
          <h2 id="sc-ship-h" className="mb-4 text-title-l">
            {cs.content.shippingTitle}
          </h2>
          <ul className="grid gap-4 min-[40rem]:grid-cols-3">
            {shipping.map((s) => (
              <li key={s.name} data-testid="ship-card" className="flex flex-col gap-3 rounded-panel border border-line bg-paper p-5">
                <h3 className="text-title-m">{s.name}</h3>
                <dl className="grid gap-2 text-meta">
                  {s.price ? (
                    <div>
                      <dt className="text-ink-3">{cs.content.shippingPrice}</dt>
                      <dd className="font-semibold text-ink">{s.price}</dd>
                    </div>
                  ) : null}
                  {s.term ? (
                    <div>
                      <dt className="text-ink-3">{cs.content.shippingTerm}</dt>
                      <dd className="font-semibold text-ink">{s.term}</dd>
                    </div>
                  ) : null}
                </dl>
                {s.note ? <p className="mt-auto text-caption text-ink-2">{s.note}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {payments.length ? (
        <section aria-labelledby="sc-pay-h">
          <h2 id="sc-pay-h" className="mb-4 text-title-l">
            {cs.content.paymentTitle}
          </h2>
          <ul className="grid gap-3 min-[40rem]:grid-cols-2">
            {sortPayments(payments).map((p) => (
              <li key={p.name} data-testid="pay-card" className="flex items-start gap-3 rounded-panel border border-line bg-paper-2 p-4">
                <span className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-tape text-on-tape">
                  <PayGlyph code={p.code} />
                </span>
                <span className="grid gap-0.5">
                  <b className="font-semibold">{p.name}</b>
                  {p.price ? <span className="text-meta text-ink-2">{p.price}</span> : null}
                  {p.note ? <span className="text-caption text-ink-2">{p.note}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
