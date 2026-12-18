"use client";
import { useDict } from "@/i18n/client";


export interface ChipChoice {
  id: string;
  label: string;
  available: boolean;
}

/** Swatches for known colour variants (by label); other variants are plain text chips. */
const SWATCH: Readonly<Record<string, string>> = {
  Okrová: "#c9962b",
  "Kouřově modrá": "#6f8396",
  Režná: "#d9cfb8",
  Terakota: "#b5573b",
  Mechová: "#6d7b4d",
};

/** Radio chips for choosing a variant (corners on the homepage, "Finish the display" on the PDP). */
export function VariantChips({
  choices,
  value,
  onChange,
  invalid,
  label,
  groupRef,
}: {
  choices: ChipChoice[];
  value: string;
  onChange: (id: string) => void;
  invalid: boolean;
  label: string;
  groupRef?: (el: HTMLElement | null) => void;
}) {
  const cs = useDict();
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      aria-invalid={invalid || undefined}
      data-testid="corner-variant"
      className="flex flex-wrap gap-1.5 rounded-control p-0.5 aria-invalid:outline-2 aria-invalid:outline-sale"
    >
      {choices.map((c) => {
        const swatch = SWATCH[c.label];
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={value === c.id}
            disabled={!c.available}
            onClick={() => onChange(c.id)}
            data-testid="corner-chip"
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-control max-sm:min-h-11 max-sm:min-w-11 border border-line bg-paper px-3 text-sm text-ink aria-checked:border-ink aria-checked:bg-ink aria-checked:text-paper disabled:cursor-not-allowed disabled:opacity-45 disabled:line-through"
          >
            {swatch ? <span aria-hidden="true" className="size-3.5 rounded-full border border-black/15" style={{ background: swatch }} /> : null}
            {c.label}
            {c.available ? null : <span className="sr-only"> ({cs.home.cornerSoldOut})</span>}
          </button>
        );
      })}
    </div>
  );
}
