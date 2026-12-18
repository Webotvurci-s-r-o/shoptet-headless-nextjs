"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { HOOD_OPEN_EVENT, HOOD_QUERY_PARAM, HOOD_STORAGE_KEY } from "@/lib/hood/types";
import { isHoodOpen, setHoodOpen, subscribeHood } from "./open";

// The panel chunk loads only after the panel is opened: customers never download it.
const HoodPanel = dynamic(() => import("./HoodPanel"), { ssr: false });

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/** Opens "Pod kapotou": key K (outside inputs), `?kapota=1`, `hood:open` event, or the open state of this tab. */
export function HoodLauncher({ agencyHref }: { agencyHref: string }) {
  const open = useSyncExternalStore(subscribeHood, isHoodOpen, () => false);

  // Restored from the tab state (not asked for on this page): the panel starts collapsed so it never covers the page.
  const [restored, setRestored] = useState(false);
  // Bumped by every explicit open request; the panel expands (and the cookie bar steps aside) on it.
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const param = new URLSearchParams(location.search).get(HOOD_QUERY_PARAM);
    let stored = false;
    try {
      stored = sessionStorage.getItem(HOOD_STORAGE_KEY) === "1";
    } catch {
      // storage blocked
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL and tab state after mount
    if (param !== "1" && param !== "0" && stored) setRestored(true);
    if (param === "1") setNonce((n) => n + 1);
    if (param === "1" || (param !== "0" && stored)) setHoodOpen(true);
    else if (param === "0") setHoodOpen(false);

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "k" && e.key !== "K") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return;
      setRestored(false);
      if (!isHoodOpen()) setNonce((n) => n + 1);
      setHoodOpen(!isHoodOpen());
    };
    const onOpen = () => {
      setRestored(false);
      setNonce((n) => n + 1);
      setHoodOpen(true);
    };
    addEventListener("keydown", onKey);
    addEventListener(HOOD_OPEN_EVENT, onOpen);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener(HOOD_OPEN_EVENT, onOpen);
    };
  }, []);

  return open ? <HoodPanel startCollapsed={restored} expandNonce={nonce} onClose={() => setHoodOpen(false)} agencyHref={agencyHref} /> : null;
}
