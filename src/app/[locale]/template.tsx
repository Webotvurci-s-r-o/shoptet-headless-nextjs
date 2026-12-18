import type { ReactNode } from "react";
import { PageTransition } from "@/components/layout/PageTransition";

/** Remounts on every page change (not on search params): carries the page crossfade. */
export default function Template({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
