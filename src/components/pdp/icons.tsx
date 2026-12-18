import type { CareSymbol } from "@/lib/content/product-story";

const P = {
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  zoom: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5M10.5 8v5M8 10.5h5" /></>,
  truck: <><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  back: <><path d="M9 7 4 12l5 5" /><path d="M4 12h10a6 6 0 0 1 0 12" transform="translate(0 -6)" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  star: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z" />,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
} as const;

export type PdpIconName = keyof typeof P;

export function PdpIcon({ name, className = "size-5" }: { name: PdpIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {P[name]}
    </svg>
  );
}

/** Simplified ISO 3758 care symbols, drawn on a 32 px grid. */
const CARE: Record<CareSymbol, React.ReactNode> = {
  hand: <><path d="M4 11h24l-3 14H7z" /><path d="M12 11V6.5a1.5 1.5 0 0 1 3 0V11M15 10V5a1.5 1.5 0 0 1 3 0v6M18 10V6.5a1.5 1.5 0 0 1 3 0V12" /></>,
  wash30: <><path d="M4 9h24l-3 16H7z" /><path d="M4 13c3 2 5-2 8 0s5-2 8 0 5-2 8 0" /><text x="16" y="22" fontSize="7" textAnchor="middle" stroke="none" fill="currentColor">30</text></>,
  wash40: <><path d="M4 9h24l-3 16H7z" /><path d="M4 13c3 2 5-2 8 0s5-2 8 0 5-2 8 0" /><text x="16" y="22" fontSize="7" textAnchor="middle" stroke="none" fill="currentColor">40</text></>,
  dry: <><circle cx="16" cy="16" r="10" /><text x="16" y="19.5" fontSize="10" textAnchor="middle" stroke="none" fill="currentColor">P</text></>,
  nobleach: <><path d="M16 5 28 26H4z" /><path d="m7 8 18 18M25 8 7 26" /></>,
  noiron: <><path d="M6 23h21l-2-9a5 5 0 0 0-5-4H11" /><path d="M6 23c0-5 3-9 8-9h12" /><path d="m6 6 22 20M28 6 6 26" /></>,
  ironlow: <><path d="M6 23h21l-2-9a5 5 0 0 0-5-4H11" /><path d="M6 23c0-5 3-9 8-9h12" /><circle cx="17" cy="19" r="1.2" fill="currentColor" /></>,
  nodry: <><rect x="5" y="5" width="22" height="22" rx="2" /><circle cx="16" cy="16" r="7.5" /><path d="m6 6 20 20M26 6 6 26" /></>,
};

export function CareIcon({ symbol, className = "size-9" }: { symbol: CareSymbol; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {CARE[symbol]}
    </svg>
  );
}
