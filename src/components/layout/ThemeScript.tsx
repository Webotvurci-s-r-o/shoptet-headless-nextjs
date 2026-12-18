"use client";

import { useLayoutEffect } from "react";

/**
 * Sets .dark/.light on <html> before first paint (localStorage `vt-theme`, else system).
 * Also arms the homepage arrival ("the shop window lights up", S1): on the first homepage load in a session
 * (sessionStorage `vt-arrived`) and without reduced motion it sets `data-arrive` on <html> for the CSS
 * keyframes and drops it after they finish, so client navigations back home do not replay it.
 * A plain inline <script> in the root layout <head> (server-rendered, blocks first paint). <html> has
 * suppressHydrationWarning because the script changes its class/attributes before hydration.
 */
const SCRIPT = `(function(){var h=document.documentElement;try{var t=localStorage.getItem("vt-theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;h.classList.add(d?"dark":"light");h.classList.remove(d?"light":"dark")}catch(e){}try{if(location.pathname==="/"&&!sessionStorage.getItem("vt-arrived")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){sessionStorage.setItem("vt-arrived","1");h.setAttribute("data-arrive","");setTimeout(function(){h.removeAttribute("data-arrive")},2600)}}catch(e){}})()`;

/** Client fallback: when the shell was rendered on the client (dev 404, error shell) the inline script never ran. */
function applyTheme() {
  const h = document.documentElement;
  if (h.classList.contains("dark") || h.classList.contains("light")) return;
  let t: string | null = null;
  try {
    t = localStorage.getItem("vt-theme");
  } catch {
    /* private mode */
  }
  const dark = t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  h.classList.add(dark ? "dark" : "light");
}

export function ThemeScript() {
  // Layout effect: the re-applied class lands before paint, so colours never transition from the light palette.
  useLayoutEffect(applyTheme, []);
  // Server-only on purpose: React warns whenever a client render creates a <script> (dev 404 renders the layout
  // on the client). React 19 hydration tolerates the extra server node in <head>, and the script already ran.
  if (typeof window !== "undefined") return null;
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
