"use client";

import { useDict } from "@/i18n/client";
import { toggleTheme } from "./theme";

/**
 * Theme switch for the footer: a text button, the label follows the class on <html> (so it is right before hydration too).
 * The change is immediate, without a reveal animation.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const cs = useDict();
  return (
    <button
      type="button"
      onClick={() => toggleTheme()}
      className={`inline-flex min-h-tap items-center rounded-control underline decoration-line underline-offset-4 hover:decoration-current min-[56rem]:min-h-8 ${className}`}
    >
      <span className="dark:hidden">{cs.layout.lightsOff}</span>
      <span className="hidden dark:inline">{cs.layout.lightsOn}</span>
    </button>
  );
}
