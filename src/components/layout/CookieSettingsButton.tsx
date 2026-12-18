"use client";

import { useDict } from "@/i18n/client";
import { reopenCookieSettings } from "./CookieBar";

/** Reopens the consent bar. Looks like a link in the footer, a button elsewhere via className. */
export function CookieSettingsButton({ className = "" }: { className?: string }) {
  const cs = useDict();
  return (
    <button type="button" onClick={reopenCookieSettings} data-testid="cookie-settings" className={className}>
      {cs.layout.cookieSettings}
    </button>
  );
}
