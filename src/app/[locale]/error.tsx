"use client";

import { useEffect } from "react";
import { SearchPill } from "@/components/content/SearchPill";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { useDict, useLocalePath } from "@/i18n/client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const cs = useDict();
  const href = useLocalePath();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="flex-1">
      <Container className="grid max-w-4xl gap-8 py-14 md:py-24">
        <header className="grid gap-4">
          <h1 className="text-display-l text-balance">{cs.error.title}</h1>
          <p className="max-w-[56ch] text-lead text-ink-2 text-pretty">{cs.error.lead}</p>
        </header>
        <div className="flex flex-wrap gap-3">
          <Button variant="lamp" onClick={reset}>
            {cs.error.retry}
          </Button>
          <ButtonLink href={href("/")} variant="ghost">
            {cs.error.home}
          </ButtonLink>
        </div>
        <SearchPill />
      </Container>
    </main>
  );
}
