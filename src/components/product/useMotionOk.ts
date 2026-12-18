"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(cb: () => void): () => void {
  const mq = matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/**
 * False when the visitor asked for reduced motion. The server (and hydration) assume motion is fine; the
 * value only feeds view-transition names, which never reach the DOM markup, so there is no mismatch.
 */
export function useMotionOk(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !matchMedia(QUERY).matches,
    () => true,
  );
}
