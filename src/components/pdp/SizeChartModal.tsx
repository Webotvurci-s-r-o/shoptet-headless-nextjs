"use client";

import { useDict } from "@/i18n/client";
import { useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import { shortColumnLabel } from "@/lib/domain/size-chart";

export interface SizeChartData {
  columns: string[];
  rows: Array<{ size: string; values: Array<number | string> }>;
  unit: string;
}

/**
 * "Tabulka velikostí" link that opens the catalog size chart in a modal.
 * Native <dialog>.showModal(): focus trap, Esc, inert page behind it and focus return come from the browser.
 */
export function SizeChartModal({ chart, productName }: { chart: SizeChartData; productName: string }) {
  const cs = useDict();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        data-testid="size-chart-open"
        className="text-sm text-accent underline underline-offset-4 max-sm:-my-3 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
      >
        {cs.pdp.sizeChart}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="size-chart-title"
        data-testid="size-chart-dialog"
        // Click on the backdrop (the dialog element itself, outside its padded box) closes.
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[min(92vw,40rem)] max-w-none rounded-panel border-0 bg-paper p-0 text-ink shadow-float backdrop:bg-ink/60 backdrop:backdrop-blur-sm"
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 id="size-chart-title" className="text-title-l">
                {cs.sizeModal.title}
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">{productName}</p>
            </div>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={cs.sizeModal.close}
              data-testid="size-chart-close"
              className="grid size-11 flex-none place-items-center rounded-full hover:bg-paper-2"
            >
              <Icon name="close" />
            </button>
          </div>
          <div className="overflow-auto px-5 py-4 sm:px-6">
            <table className="w-full text-left tabular-nums">
              <thead>
                <tr className="border-b border-ink text-sm text-ink-2">
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {cs.pdp.size}
                  </th>
                  {chart.columns.map((c) => (
                    <th key={c} scope="col" className="py-2 pr-4 font-normal">
                      {shortColumnLabel(c, { chest: cs.pdp.circChest, waist: cs.pdp.circWaist })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chart.rows.map((r) => (
                  <tr key={r.size} className="border-b border-line">
                    <th scope="row" className="py-2.5 pr-4 font-semibold">
                      {r.size}
                    </th>
                    {r.values.map((v, i) => (
                      <td key={i} className="py-2.5 pr-4">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </dialog>
    </>
  );
}
