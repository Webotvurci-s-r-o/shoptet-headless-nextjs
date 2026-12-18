"use client";

import { useState, useTransition } from "react";
import { notifyCartChanged, notifyHoodMutation } from "@/components/cart/events";
import { beginAddFlight, revertAddFlight } from "@/components/cart/flight";
import { useDict } from "@/i18n/client";
import { addToCart } from "@/lib/cart/actions";

/**
 * "Nakoupit scénu, X Kč": adds every orderable thing of the scene, one server action (one cart mutation) after the
 * other. Each item is the exact variant of the photo, so nothing has to be chosen. Success and a partial result
 * are confirmed by the cart drawer ("Do košíku se dostalo 3 z 4 věcí") and the text under the button.
 */
export function BuyScene({ variantIds, label }: { variantIds: string[]; label: string }) {
  const cs = useDict();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function buyAll() {
    if (pending || variantIds.length === 0) return;
    setMsg(null);
    const flight = beginAddFlight(() => document.querySelector<HTMLElement>("[data-scene-photo] img"));
    start(async () => {
      let last = null;
      const ok: string[] = [];
      const errors: string[] = [];
      for (const id of variantIds) {
        let res: Awaited<ReturnType<typeof addToCart>>;
        try {
          res = await addToCart(id, 1);
          notifyHoodMutation(res);
        } catch {
          res = { cart: null, errors: [cs.cart.failed], warnings: [] };
        }
        if (res.cart && res.errors.length === 0) {
          last = res.cart;
          ok.push(id);
        } else errors.push(...res.errors);
      }
      if (ok.length === 0) revertAddFlight(flight);
      if (last) notifyCartChanged(last, { openDrawer: true, added: { count: ok.length, of: variantIds.length }, variantIds: ok, flightId: flight });
      setMsg(
        ok.length === variantIds.length
          ? { ok: true, text: cs.home.sceneBought }
          : { ok: false, text: errors.length ? [...new Set(errors)].join(" ") : cs.home.scenePartial(ok.length, variantIds.length) },
      );
    });
  }

  return (
    <div>
      <button type="button" onClick={buyAll} disabled={pending || variantIds.length === 0} data-testid="buy-scene" className="scene-buy">
        {pending ? cs.home.sceneBuying : label}
      </button>
      <p role="status" className="scene-msg" data-ok={msg?.ok ? "" : undefined}>
        {msg?.text ?? ""}
      </p>
    </div>
  );
}
