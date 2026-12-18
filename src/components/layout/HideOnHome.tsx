"use client";

import { usePathname } from "next/navigation";
import { splitLocalePath } from "@/i18n/locale";

/** Renders children everywhere except the home page (which has its own block of the same content). */
export function HideOnHome({ children }: { children: React.ReactNode }) {
  return splitLocalePath(usePathname()).path === "/" ? null : children;
}
