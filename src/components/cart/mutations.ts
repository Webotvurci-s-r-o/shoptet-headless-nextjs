"use client";

import { useSyncExternalStore } from "react";

/**
 * Page-wide count of cart mutations in flight (drawer queue, /kosik/ queue). The corner bundle waits for
 * this to reach zero before it reads quantities, so a swap never works from a stale snapshot.
 */
let active = 0;
let idleWaiters: (() => void)[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/** Marks one mutation as started; call the returned function when it has finished (also on failure). */
export function beginCartMutation(): () => void {
  active += 1;
  emit();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    active -= 1;
    if (active === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const w of waiters) w();
    }
    emit();
  };
}

/** Resolves once no cart mutation is in flight (including ones started while waiting). */
export function whenCartIdle(): Promise<void> {
  if (active === 0) return Promise.resolve();
  return new Promise((resolve) => idleWaiters.push(resolve));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** True while any cart mutation is pending anywhere on the page. */
export function useCartMutating(): boolean {
  return useSyncExternalStore(subscribe, () => active > 0, () => false);
}
