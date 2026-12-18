import { formatMoney, type Money } from "@/lib/domain/money";

interface Props {
  price: Money;
  /** Original price, shown struck through; marks the price as sale. */
  from?: Money | null;
  lang: string;
  className?: string;
}

export function Price({ price, from, lang, className = "" }: Props) {
  const sale = Boolean(from);
  return (
    <span data-price="" className={`whitespace-nowrap font-semibold ${sale ? "text-sale" : ""} ${className}`}>
      {formatMoney(price, lang)}
      {from ? <s className="ml-[.35em] font-normal text-ink-3">{formatMoney(from, lang)}</s> : null}
    </span>
  );
}
