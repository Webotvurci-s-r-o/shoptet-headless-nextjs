"use client";
import { nbsp } from "@/lib/typography";

import { useDict, useLocale } from "@/i18n/client";
import { useEffect, useState } from "react";
import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import type { CartLine } from "@/lib/domain/cart";
import { imageUrl } from "@/lib/domain/image";
import { formatMoney } from "@/lib/domain/money";
import { piecesOverStock } from "@/lib/domain/stock";
import { deliveryPromise, dispatchPromise } from "@/lib/domain/delivery";
import { Icon } from "@/components/ui/Icon";
import { Price } from "@/components/ui/Price";

interface Props {
  line: CartLine;
  /** Displayed quantity (optimistic while a change is in flight). */
  quantity: number;
  size: "drawer" | "page";
  isNew?: boolean;
  onQuantity: (line: CartLine, qty: number) => void;
  onRemove: (line: CartLine) => void;
  onNavigate?: () => void;
}

// "− 1 +" as plain text (v5): no frame, 44 px tap targets, hover underlines the sign.
const STEP_BTN =
  "grid size-11 place-items-center text-lg hover:text-ink hover:underline underline-offset-4 disabled:opacity-40 disabled:hover:no-underline";

export function CartLineRow({ line, quantity, size, isNew, onQuantity, onRemove, onNavigate }: Props) {
  const locale = useLocale();
  const cs = useDict();
  const page = size === "page";
  // Date-dependent, so computed after mount.
  const [promise, setPromise] = useState<{ kind: "today" | "tomorrow" | "weekday"; ship: number; arrive: number } | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const now = new Date();
      const d = dispatchPromise(now);
      setPromise({ kind: d.kind, ship: d.weekday, arrive: deliveryPromise(now).weekday });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const thumb = page ? "w-20 aspect-[4/5] sm:w-24" : "w-16 aspect-[4/5]";
  const variantLabel = line.name && line.name !== line.productName ? line.name.replace(line.productName, "").trim() || line.name : null;
  // The PDP preselects ?variant=<id>; its canonical stays the bare product path.
  const variantHref = `${line.productPath}?variant=${encodeURIComponent(line.variantId)}`;
  return (
    <li
      data-testid="cart-line"
      data-line-id={line.id}
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 ${page ? "border-b border-line py-4" : "border-b border-line px-3 py-4"} ${isNew ? "cart-line-new" : ""}`}
    >
      <Link
        href={variantHref}
        onClick={onNavigate}
        tabIndex={-1}
        aria-hidden="true"
        data-line-thumb={line.id}
        className={`relative block ${thumb} shrink-0 overflow-hidden bg-paper-2`}
      >
        {line.image ? (
          <Image
            src={imageUrl(line.image.src, "detail")}
            alt={line.image.alt}
            fill
            sizes={page ? "96px" : "64px"}
            className="object-contain mix-blend-multiply"
          />
        ) : null}
      </Link>
      <div className="min-w-0">
        <h3 className="text-title-s">
          <Link href={variantHref} onClick={onNavigate} className="no-underline hover:underline">
            {nbsp(line.productName)}
          </Link>
        </h3>
        {variantLabel ? <p className="text-sm text-ink-2">{variantLabel}</p> : null}
        {line.availabilityLabel ? <p className="text-sm text-ink-2">{line.availabilityLabel}</p> : null}
        {piecesOverStock(line.stock, quantity) > 0 ? (
          <p role="status" data-testid="cart-beyond-stock" className="mt-1 text-sm font-medium text-warn">
            {cs.cart.ui.beyondStock(line.stock ?? 0)}
          </p>
        ) : null}
        {promise && line.stock !== null && piecesOverStock(line.stock, quantity) > 0 && line.availabilityType === "IN_STOCK" ? (
          <p data-testid="cart-split-delivery" className="mt-1 text-sm text-ink-2">
            {cs.cart.ui.splitDelivery(
              line.stock,
              piecesOverStock(line.stock, quantity),
              promise.kind,
              cs.pdp.weekdayIn[promise.ship]!,
              cs.pdp.weekdayIn[promise.arrive]!,
            )}
          </p>
        ) : null}
        {line.issues.map((i) => (
          <p key={i.code} role="status" className="mt-1 text-sm font-medium text-warn">
            {i.message}
          </p>
        ))}
        <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
          <div
            role="group"
            aria-label={cs.cart.ui.quantity(line.productName)}
            className="inline-flex h-11 items-center"
          >
            <button
              type="button"
              className={STEP_BTN}
              aria-label={cs.cart.ui.decrease(line.productName)}
              disabled={quantity <= 1}
              onClick={() => onQuantity(line, quantity - 1)}
            >
              <span aria-hidden="true">−</span>
            </button>
            <output data-testid="cart-qty" aria-live="polite" className="min-w-6 text-center tabular-nums">
              {quantity}
            </output>
            <button
              type="button"
              className={STEP_BTN}
              aria-label={cs.cart.ui.increase(line.productName)}
              onClick={() => onQuantity(line, quantity + 1)}
            >
              <span aria-hidden="true">+</span>
            </button>
          </div>
          <button
            type="button"
            data-testid="cart-remove"
            aria-label={cs.cart.ui.removeLabel(line.productName)}
            onClick={() => onRemove(line)}
            className="inline-flex min-h-11 items-center gap-1 px-2 text-sm text-ink-2 underline underline-offset-4 hover:text-ink"
          >
            <Icon name="close" className="size-4" />
            {cs.cart.ui.remove}
          </button>
        </div>
      </div>
      <div className="text-right">
        <Price price={line.total} lang={locale} />
        {quantity > 1 ? <p className="text-sm text-ink-2">{cs.cart.ui.unitPrice(formatMoney(line.unitPrice, locale))}</p> : null}
      </div>
    </li>
  );
}
