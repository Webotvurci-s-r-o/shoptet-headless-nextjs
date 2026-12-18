"use client";

import { useDict, useLocalePath } from "@/i18n/client";
import { splitLocalePath } from "@/i18n/locale";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";

type CookieNotice = { ttlDays: number; showReject: boolean };

const KEY = "vt-cookies";

interface Stored {
  choice: "all" | "necessary" | "custom";
  analytics: boolean;
  marketing: boolean;
  until: number;
}

const EVENT = "vt-cookies-settings";
const subscribe = (cb: () => void) => {
  addEventListener(EVENT, cb);
  addEventListener("storage", cb);
  return () => {
    removeEventListener(EVENT, cb);
    removeEventListener("storage", cb);
  };
};

/** Opens the category panel (footer and Cookies page link to this). */
export function reopenCookieSettings(): void {
  dispatchEvent(new Event(EVENT));
}

function stored(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Stored) : null;
    return v && v.until > Date.now() ? v : null;
  } catch {
    return null;
  }
}

/**
 * Consent bar docked to the bottom edge (full width, dark panel with a lamp-lit top edge) and the category
 * dialog. Publishes its height as --cookie-h so fixed bottom elements (PDP buy bar, hood pill) and the page
 * end sit above it. Reject and Accept all are the same size; Customise opens the dialog.
 */
export function CookieBar({ notice }: { notice: CookieNotice }) {
  const cs = useDict();
  const lp = useLocalePath();
  const pathname = usePathname();
  // Server and first client render: hidden (no layout shift, the bar is fixed anyway).
  const undecided = useSyncExternalStore(subscribe, () => stored() === null, () => false);
  const [dismissed, setDismissed] = useState(false);
  const [panel, setPanel] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  // The Cookies page explains everything itself and has the settings button, so the bar must not cover it.
  const onCookiesPage = splitLocalePath(pathname).path.startsWith("/cookies");
  const visible = undecided && !dismissed && !onCookiesPage;

  const openPanel = () => {
    const s = stored();
    setAnalytics(s?.analytics ?? false);
    setMarketing(s?.marketing ?? false);
    setPanel(true);
  };

  useEffect(() => {
    addEventListener(EVENT, openPanel);
    return () => removeEventListener(EVENT, openPanel);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (panel && !d.open) d.showModal();
    if (!panel && d.open) d.close();
  }, [panel]);

  // Publish the bar height (layout size, not the sliding transform) for everything docked to the bottom edge.
  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!visible || !el) {
      root.style.removeProperty("--cookie-h");
      return;
    }
    const sync = () => root.style.setProperty("--cookie-h", `${el.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--cookie-h");
    };
  }, [visible]);

  const decide = (choice: Stored["choice"], a: boolean, m: boolean) => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ choice, analytics: a, marketing: m, until: Date.now() + notice.ttlDays * 864e5 }));
    } catch {
      /* private mode: hide for this page view */
    }
    setDismissed(true);
    setPanel(false);
    // Tell the external store (undecided) that the stored value changed.
    dispatchEvent(new Event("storage"));
  };

  const save = () => decide(analytics && marketing ? "all" : !analytics && !marketing ? "necessary" : "custom", analytics, marketing);
  const reject = () => decide("necessary", false, false);
  const accept = () => decide("all", true, true);

  return (
    <>
      {visible ? (
        <section ref={ref} aria-label={cs.layout.cookieTitle} className="cookie-bar">
          <div className="cookie-bar__inner">
            <div className="cookie-bar__copy">
              <h2 className="cookie-bar__title">{cs.layout.cookieHeading}</h2>
              <p className="cookie-bar__text">
                <span className="cookie-bar__long">{cs.layout.cookieLead} </span>
                <span className="cookie-bar__short">{cs.layout.cookieLeadShort} </span>
                <Link href={lp("/cookies/")} prefetch={false} className="cookie-bar__link">
                  {cs.layout.cookiePolicy}
                </Link>
              </p>
            </div>
            <button type="button" className="cookie-btn cookie-btn--quiet cookie-bar__set" onClick={openPanel} data-testid="cookie-customize">
              {cs.layout.cookieCustomize}
            </button>
            <div className="cookie-bar__actions">
              {notice.showReject ? (
                <button type="button" className="cookie-btn cookie-btn--line" onClick={reject} data-testid="cookie-reject">
                  {cs.layout.cookieReject}
                </button>
              ) : null}
              <button type="button" className="cookie-btn cookie-btn--lamp" onClick={accept} data-testid="cookie-accept">
                {cs.layout.cookieAccept}
              </button>
            </div>
          </div>
        </section>
      ) : null}
      <dialog
        ref={dialog}
        aria-labelledby="cookie-panel-title"
        aria-describedby="cookie-panel-lead"
        data-testid="cookie-panel"
        onClose={() => setPanel(false)}
        onClick={(e) => e.target === e.currentTarget && setPanel(false)}
        onKeyDown={trapTab}
        className="cookie-panel"
      >
        <div className="cookie-panel__body">
          <div className="flex items-start justify-between gap-4">
            <h2 id="cookie-panel-title" className="text-title-l">
              {cs.layout.cookiePanelTitle}
            </h2>
            <button type="button" className="cookie-panel__close" onClick={() => setPanel(false)} aria-label={cs.catalog.close}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <p id="cookie-panel-lead" className="-mt-2 text-[0.9375rem] text-on-panel-2">
            {cs.layout.cookiePanelLead}{" "}
            <Link href={lp("/cookies/")} prefetch={false} className="cookie-bar__link" onClick={() => setPanel(false)}>
              {cs.layout.cookiePolicy}
            </Link>
          </p>
          <ul className="cookie-panel__list">
            <Category title={cs.layout.cookieNecessary} text={cs.layout.cookieNecessaryText} checked disabled note={cs.layout.cookieAlwaysOn} />
            <Category title={cs.layout.cookieAnalytics} text={cs.layout.cookieAnalyticsText} checked={analytics} onChange={setAnalytics} />
            <Category title={cs.layout.cookieMarketing} text={cs.layout.cookieMarketingText} checked={marketing} onChange={setMarketing} />
          </ul>
          <div className="cookie-panel__actions">
            <button type="button" className="cookie-btn cookie-btn--line" onClick={reject}>
              {cs.layout.cookieRejectAll}
            </button>
            <button type="button" className="cookie-btn cookie-btn--lamp" onClick={save} data-testid="cookie-save">
              {cs.layout.cookieSave}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Keeps Tab inside the modal: a native modal dialog lets focus leave to the browser chrome after the last control. */
function trapTab(e: KeyboardEvent<HTMLDialogElement>) {
  if (e.key !== "Tab") return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled)")];
  const first = items[0];
  const last = items.at(-1);
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function Category({ title, text, checked, disabled = false, note, onChange }: { title: string; text: string; checked: boolean; disabled?: boolean; note?: string; onChange?: (v: boolean) => void }) {
  return (
    <li>
      <label className="cookie-cat">
        <span className="min-w-0">
          <span className="block font-semibold">
            {title}
            {note ? <span className="cookie-cat__note">{note}</span> : null}
          </span>
          <span className="mt-0.5 block text-sm text-on-panel-2">{text}</span>
        </span>
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} className="cookie-switch" />
      </label>
    </li>
  );
}
