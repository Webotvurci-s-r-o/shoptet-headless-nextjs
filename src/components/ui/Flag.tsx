export type FlagKind = "sale" | "new" | "tip";

const KIND: Record<FlagKind, string> = {
  sale: "bg-tape text-on-tape",
  new: "bg-paper-2 text-ink",
  tip: "bg-paper text-ink",
};

/** Tape flag on a case corner (Výprodej ink, Novinka plate, Tip white). */
export function Flag({ kind, children, className = "" }: { kind: FlagKind; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`absolute left-3 top-3 z-5 rounded-photo px-2 py-0.5 text-[.8125rem] leading-[1.3] font-semibold shadow-[0_1px_0_rgb(0_0_0/.08)] ${KIND[kind]} ${className}`}
    >
      {children}
    </span>
  );
}

/** Small inline badge (counts, labels) without absolute positioning. */
export function Badge({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-paper-2 px-2 py-0.5 text-[.8125rem] font-medium text-ink-2 ${className}`}>
      {children}
    </span>
  );
}
