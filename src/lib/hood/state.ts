import { HOOD_STATE_EVENT, type HoodPayload } from "./types";

// Client-side state of the panel data after a server action re-rendered part of a page (listing filters).
// Kept here so a panel opened later (it loads lazily) still describes the current listing, not the first render.

let last: { path: string; payload: HoodPayload } | null = null;

/** `null` = back on the server-rendered state of the page. */
export function setHoodState(payload: HoodPayload | null): void {
  last = payload ? { path: window.location.pathname, payload } : null;
  window.dispatchEvent(new CustomEvent<HoodPayload | null>(HOOD_STATE_EVENT, { detail: payload }));
}

export function currentHoodState(): HoodPayload | null {
  return last && last.path === window.location.pathname ? last.payload : null;
}
