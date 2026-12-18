"use client";

import { HOOD_OPEN_EVENT, HOOD_STORAGE_KEY } from "@/lib/hood/types";

// Open state of the "Pod kapotou" panel; tiny, lives in the launcher chunk (the panel itself is lazy).

let open = false;
const listeners = new Set<() => void>();

export function isHoodOpen(): boolean {
  return open;
}

export function subscribeHood(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setHoodOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  try {
    if (next) sessionStorage.setItem(HOOD_STORAGE_KEY, "1");
    else sessionStorage.removeItem(HOOD_STORAGE_KEY);
  } catch {
    // storage blocked: the panel still opens for this page
  }
  listeners.forEach((l) => l());
}

/**
 * Opens the panel (footer "Pod kapotou" button, K1). Works without importing this module too:
 * `dispatchEvent(new Event("hood:open"))`.
 */
export function openHood(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(HOOD_OPEN_EVENT));
}
