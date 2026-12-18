"use client";

import { ViewTransition, type ReactNode } from "react";
import { useMotionOk } from "@/components/product/useMotionOk";

/**
 * Page change (Z5): the old page steps back and fades (160 ms), the new one rises 12 px into place (320 ms),
 * under the flying product photo and the anchored header. Lives in the [locale] template, which remounts per
 * page but not per search param, so filters and sorting never trigger it. Reduced motion: no animation.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const motion = useMotionOk();
  return (
    <ViewTransition enter={motion ? "page-in" : "none"} exit={motion ? "page-out" : "none"} default="none">
      {children}
    </ViewTransition>
  );
}
