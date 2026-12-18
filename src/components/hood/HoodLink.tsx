"use client";

import { useLocale } from "@/i18n/client";
import { hoodFor } from "@/i18n/hood";
import { HOOD_QUERY_PARAM } from "@/lib/hood/types";
import { openHood } from "./open";

/** Footer link that opens "Pod kapotou". Tiny: the panel itself loads only after the click. */
export function HoodLink({ className, children, testId = "hood-open" }: { className?: string; children?: React.ReactNode; testId?: string }) {
  const locale = useLocale();
  return (
    // Works without JS (and before hydration): the launcher reads ?kapota=1 on load; JS opens it in place.
    <a
      href={`?${HOOD_QUERY_PARAM}=1`}
      rel="nofollow"
      onClick={(e) => {
        e.preventDefault();
        openHood();
      }}
      data-testid={testId}
      className={className}
    >
      {children ?? hoodFor(locale).footerLink}
    </a>
  );
}
