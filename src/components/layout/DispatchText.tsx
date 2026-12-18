"use client";

import { useEffect, useState } from "react";
import { useDict } from "@/i18n/client";
import { dispatchPromise } from "@/lib/domain/delivery";
import { dispatchLine } from "@/lib/domain/dispatch-text";

/**
 * Dispatch sentence for "now". The pages are static, so the time-dependent text is computed after mount;
 * until then (and on the server) the neutral `fallback` renders, which keeps hydration identical.
 */
export function useDispatchLine(fallback: string): string {
  const cs = useDict();
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setLine(dispatchLine(dispatchPromise(new Date()), cs.dispatch, cs.pdp.weekdayIn)));
    return () => cancelAnimationFrame(frame);
  }, [cs]);
  return line ?? fallback;
}

export function DispatchText({ fallback }: { fallback: string }) {
  return <span data-testid="dispatch-text">{useDispatchLine(fallback)}</span>;
}
