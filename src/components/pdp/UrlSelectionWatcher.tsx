"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";

function Inner({ onChange }: { onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [search, onChange]);
  return null;
}

/** Reports every change of the query string (client navigation on the same route included).
 *  Isolated in its own Suspense so the static hero HTML is not pushed to client-only rendering. */
export function UrlSelectionWatcher({ onChange }: { onChange: (search: string) => void }) {
  return (
    <Suspense fallback={null}>
      <Inner onChange={onChange} />
    </Suspense>
  );
}
