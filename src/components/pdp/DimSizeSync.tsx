"use client";

import { useDict } from "@/i18n/client";
import { useEffect, useState } from "react";
import { PICK_SIZE_EVENT, SIZE_ATTR, SIZE_EVENT, normSize, offerSizePick } from "@/lib/domain/size-sync";


/**
 * Keeps the size toggles of the dimension drawing (radios `${pickName}-<i>`) in step with the buy box and offers
 * to select the drawn size when it differs from the selected one.
 */
export function DimSizeSync({ sizes, pickName, pickable, labelId, labels }: { sizes: string[]; pickName: string; pickable: string[]; labelId: string; labels: string[] }) {
  const cs = useDict();
  const t = cs.pdp;
  const [selected, setSelected] = useState("");
  const [drawn, setDrawn] = useState<string | null>(null);

  useEffect(() => {
    const radios = sizes.map((_, i) => document.getElementById(`${pickName}-${i}`) as HTMLInputElement | null);
    const drawnNow = () => {
      const i = radios.findIndex((r) => r?.checked);
      return i >= 0 ? (sizes[i] ?? null) : null;
    };
    const follow = (label: string) => {
      setSelected(label);
      const i = sizes.findIndex((s) => normSize(s) === normSize(label));
      const radio = i >= 0 ? radios[i] : null;
      if (radio) radio.checked = true;
      setDrawn(drawnNow());
    };
    const onSize = (e: Event) => follow(String((e as CustomEvent).detail ?? ""));
    const onChange = () => setDrawn(drawnNow());
    follow(document.documentElement.getAttribute(SIZE_ATTR) ?? "");
    window.addEventListener(SIZE_EVENT, onSize);
    radios.forEach((r) => r?.addEventListener("change", onChange));
    return () => {
      window.removeEventListener(SIZE_EVENT, onSize);
      radios.forEach((r) => r?.removeEventListener("change", onChange));
    };
  }, [sizes, pickName]);

  const drawnIndex = drawn ? sizes.indexOf(drawn) : -1;
  const liveLabel = labels[drawnIndex >= 0 ? drawnIndex : Math.floor((sizes.length - 1) / 2)] ?? "";
  const touched = selected !== "" || drawn !== sizes[Math.floor((sizes.length - 1) / 2)];
  const offer = drawn && touched && offerSizePick(drawn, selected, new Set(pickable));
  return (
    <>
      <p id={labelId} className="sr-only" aria-live="polite" aria-atomic="true">
        {liveLabel}
      </p>
      {offer ? (
    <button
      type="button"
      data-testid="pdp-dim-pick"
      onClick={() => window.dispatchEvent(new CustomEvent(PICK_SIZE_EVENT, { detail: drawn }))}
      className="mt-3 inline-flex min-h-11 items-center rounded-control border border-ink px-4 text-[15px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:bg-ink hover:text-paper"
    >
      {t.pickSizeToBuy(drawn)}
    </button>
      ) : null}
    </>
  );
}
