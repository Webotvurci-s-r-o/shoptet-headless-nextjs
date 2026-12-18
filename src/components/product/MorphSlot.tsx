"use client";

import { ViewTransition, type ReactNode } from "react";
import { morphName } from "./morph";
import { useMotionOk } from "./useMotionOk";

/**
 * Names a card photo for the card ⇄ detail morph. Only one card of a product on the page may carry the name
 * (duplicate names abort the whole view transition); the caller decides which (`named`, see `claimMorph` for
 * server-rendered cards). The rest render an anonymous, inert boundary, so the tree shape is the same.
 *
 * The name is a pure function of props: it must be there in the very render that commits a page, which is
 * what the Back flight pairs with. Client-side bookkeeping (who owns a name) broke that: Next pre-renders the
 * page Back returns to, React discards and redoes those renders, and a claim from a discarded render left the
 * committed card without its name.
 */
export function MorphSlot({ path, named = true, children }: { path: string; named?: boolean; children: ReactNode }) {
  const motion = useMotionOk();
  return (
    <ViewTransition name={named && motion ? morphName(path) : undefined} default="none" share="morph">
      {children}
    </ViewTransition>
  );
}
