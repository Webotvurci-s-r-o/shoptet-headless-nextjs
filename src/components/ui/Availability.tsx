import type { AvailabilityType } from "@/lib/domain/product";

const TONE: Record<AvailabilityType, string> = {
  IN_STOCK: "text-ok",
  ORDERED: "text-warn",
  ON_REQUEST: "text-warn",
  CUSTOM: "text-warn",
  SOLD_OUT: "text-ink-3",
  UNAVAILABLE: "text-ink-3",
};

/** Availability line with a coloured dot; the label comes from the API (already translated). */
export function Availability({ type, label, className = "" }: { type: AvailabilityType; label: string; className?: string }) {
  return (
    <span className={`text-sm font-medium ${TONE[type]} ${className}`}>
      <span aria-hidden="true" className="mr-1.5 inline-block size-[.55rem] rounded-full bg-current align-[.05em]" />
      {label}
    </span>
  );
}
