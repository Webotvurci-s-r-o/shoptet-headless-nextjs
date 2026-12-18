"use client";

import type { ImageProps } from "next/image";
import { startTransition, useEffect, useRef, useState } from "react";
import { Img } from "./Img";

const HOVER_INTENT_MS = 120;

/**
 * Card material close-up (H2) that downloads only when it can be seen (PERF-7): on the first mouse hover (after a short intent) or keyboard
 * focus of its card. Before, `loading="lazy"` fetched the macro of every card near the viewport on load (28 extra
 * images on a category). It fades in once decoded (`data-loaded`, see `.product-macro` in globals.css), so a slow
 * photo never pops in half-drawn. Touch screens never show it (CSS) and never load it.
 */
export function HoverMacro(props: Omit<ImageProps, "loader" | "loading">) {
  const wrap = useRef<HTMLSpanElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const card = wrap.current?.closest<HTMLElement>("[data-product-card]");
    if (!card || on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => startTransition(() => setOn(true)); // a transition: never ahead of a click (INP)
    const cancel = () => clearTimeout(timer);
    // Hover intent: a pointer sweeping across the grid loads nothing, and the mount + decode never lands in the
    // frame of a click on "+" right after entering the card (INP); a press restarts the wait.
    const intent = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      cancel();
      timer = setTimeout(show, HOVER_INTENT_MS);
    };
    const focus = (e: FocusEvent) => {
      // Only keyboard focus shows the macro (CSS :focus-visible); a tap or click on "+" focuses the card too.
      if (e.target instanceof Element && e.target.matches(":focus-visible")) show();
    };
    card.addEventListener("pointerenter", intent);
    card.addEventListener("pointerdown", intent);
    card.addEventListener("pointerleave", cancel);
    card.addEventListener("focusin", focus);
    return () => {
      cancel();
      card.removeEventListener("pointerenter", intent);
      card.removeEventListener("pointerdown", intent);
      card.removeEventListener("pointerleave", cancel);
      card.removeEventListener("focusin", focus);
    };
  }, [on]);

  useEffect(() => {
    const img = on ? wrap.current?.querySelector("img") : null;
    if (!img) return;
    const loaded = () => img.setAttribute("data-loaded", "");
    if (img.complete && img.naturalWidth > 0) return loaded();
    img.addEventListener("load", loaded, { once: true });
    return () => img.removeEventListener("load", loaded);
  }, [on]);

  return (
    <span ref={wrap} data-macro="" className="contents">
      {on ? <Img {...props} loading="eager" /> : null}
    </span>
  );
}
