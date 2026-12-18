"use client";

import { useDict, useLocale } from "@/i18n/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { armMorph, morphName } from "@/components/product/morph";
import type { Department } from "@/lib/domain/layout";
import { Price } from "@/components/ui/Price";
import { ProductImage } from "@/components/ui/ProductImage";

const OPEN_DELAY = 120;
const CLOSE_DELAY = 250;

/**
 * Department links + megamenu panels (V5-3: text columns left, two tiles right, no chevrons; a visually hidden toggle
 * button keeps the keyboard path). Closed panels are `inert` (out of the tab order),
 * hover opens after 120 ms (mouse only), leaving closes after 250 ms (bridges the gap to the panel), Esc closes and
 * returns focus to the department link. Each department is a real link; the hidden toggle button
 * (aria-expanded) and ArrowDown open the panel from the keyboard, a first tap on touch opens it too. Panels are rendered for every department so links stay crawlable.
 */
export function MegaMenu({ departments }: { departments: Department[] }) {
  const cs = useDict();
  const locale = useLocale();
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  if (open && !seen.has(open)) setSeen(new Set(seen).add(open));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLAnchorElement>())
  const chevrons = useRef(new Map<string, HTMLButtonElement>());
  // Which trigger opened the panel by keyboard, so Esc returns focus to that one.
  const kbTrigger = useRef<"link" | "chevron">("link");
  const lastPointer = useRef<string>("mouse")
  // After a click the pointer still rests on the item; do not let it reopen the panel until it leaves the nav.
  const hushed = useRef(false);
  // Slug of the panel pinned by a mouse click on its trigger; closes by 2nd click, Esc, outside click or selection.
  const pinned = useRef<string | null>(null);

  const schedule = useCallback((next: string | null, delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // A pinned panel (opened by hover, then clicked) ignores the leave timer; hovering another department switches.
      if (next === null && pinned.current) return;
      setOpen(next);
    }, delay);
  }, []);

  // Pinning only holds for the panel it was set on; any other open state (closed, switched) releases it.
  useEffect(() => {
    if (open !== pinned.current) pinned.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      (kbTrigger.current === "chevron" ? chevrons.current.get(open) : buttons.current.get(open))?.focus();
      setOpen(null);
    };
    const onDown = (e: PointerEvent) => {
      if (root.current && e.target instanceof Node && !root.current.contains(e.target)) setOpen(null);
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // Product photo flight (S1): the panel stays open until the navigation commits, so the clicked photo is
  // still on screen for the old snapshot; the name comes off in the same commit, before the new snapshot.
  const pathname = usePathname();
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(null);
  }
  const disarm = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    disarm.current?.();
    disarm.current = null;
  }, [pathname]);
  const fly = (link: HTMLElement, path: string) => {
    disarm.current?.();
    if (path === pathname) return setOpen(null);
    // A card of the same product on the page already pairs with the detail through React; a second name aborts.
    if (document.querySelector(`[data-morph-path="${CSS.escape(path)}"]`)) return;
    disarm.current = armMorph(link, morphName(path));
  };

  return (
    <div
      ref={root}
      className="contents"
      onPointerLeave={(e) => e.pointerType === "mouse" && schedule(null, CLOSE_DELAY)}
    >
      <nav
        aria-label={cs.layout.departments}
        className="-ml-2.5 hidden min-[64rem]:flex min-[80rem]:-ml-3.5"
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          hushed.current = false;
          schedule(null, CLOSE_DELAY);
        }}
      >
        {departments.map((d) => (
          <div
            key={d.slug}
            data-world={d.world}
            data-open={open === d.slug}
            className="flex items-center"
            onPointerEnter={(e) => e.pointerType === "mouse" && !hushed.current && schedule(d.slug, open ? 0 : OPEN_DELAY)}
          >
            <Link
              href={d.href}
              // PERF-7: on every page the five department links were prefetched on load (10 RSC requests, ~55 kB);
              // now the route loads with the panel's first opening (hover, tap, ArrowDown), like its photos.
              prefetch={seen.has(d.slug) ? null : false}
              ref={(el) => {
                if (el) buttons.current.set(d.slug, el);
              }}
              onPointerDown={(e) => {
                lastPointer.current = e.pointerType;
              }}
              onClick={(e) => {
                clearTimeout(timer.current);
                hushed.current = true;
                // Touch: the first tap opens the megamenu (it has "all in department" on top), the second navigates.
                if (lastPointer.current !== "mouse" && open !== d.slug) {
                  e.preventDefault();
                  setOpen(d.slug);
                  return;
                }
                setOpen(null);
              }}
              onKeyDown={(e) => {
                if (e.key !== "ArrowDown") return;
                kbTrigger.current = "link";
                e.preventDefault();
                clearTimeout(timer.current);
                setOpen(d.slug);
                setTimeout(() => document.querySelector<HTMLElement>(`#mega-${d.slug} a`)?.focus(), 60);
              }}
              aria-current={pathname === d.href || pathname.startsWith(d.href) ? "page" : undefined}
              className="nav-btn inline-flex min-h-tap items-center rounded-control px-2.5 text-[.875rem] font-medium whitespace-nowrap no-underline min-[80rem]:px-3.5"
            >
              <span className="nav-label">{d.title}</span>
            </Link>
            <button
              type="button"
              ref={(el) => {
                if (el) chevrons.current.set(d.slug, el);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") kbTrigger.current = "chevron";
                // Tab from an open trigger leads into its panel, not on to the next department.
                if (e.key !== "Tab" || e.shiftKey || open !== d.slug) return;
                const first = document.querySelector<HTMLElement>(`#mega-${d.slug} a`);
                if (!first) return;
                e.preventDefault();
                first.focus();
              }}
              aria-expanded={open === d.slug}
              aria-controls={`mega-${d.slug}`}
              aria-label={cs.layout.openMega(d.title)}
              onPointerDown={(e) => {
                lastPointer.current = e.pointerType;
              }}
              onClick={(e) => {
                clearTimeout(timer.current);
                // Real mouse click (detail > 0; keyboard Enter/Space has 0): hover-opened panel gets pinned, not closed.
                const mouse = e.detail > 0 && lastPointer.current === "mouse";
                if (mouse && open !== d.slug) {
                  pinned.current = d.slug;
                  setOpen(d.slug);
                } else if (mouse && pinned.current !== d.slug) {
                  pinned.current = d.slug;
                } else {
                  pinned.current = null;
                  setOpen((cur) => (cur === d.slug ? null : d.slug));
                }
              }}
              className="nav-toggle sr-only"
            />
          </div>
        ))}
      </nav>
      {departments.map((d) => {
        const isOpen = open === d.slug;
        // Photos and prefetch start with the first opening: a closed megamenu costs no bytes.
        const warm = seen.has(d.slug);
        const prefetch = warm ? null : false;
        return (
          <div
            key={d.slug}
            id={`mega-${d.slug}`}
            data-world={d.world}
            data-open={isOpen}
            inert={!isOpen}
            onPointerEnter={(e) => e.pointerType === "mouse" && clearTimeout(timer.current)}
            onPointerLeave={(e) => e.pointerType === "mouse" && schedule(null, CLOSE_DELAY)}
            onKeyDown={(e) => {
              // Shift+Tab from the first link goes back to the trigger instead of the previous department.
              if (e.key !== "Tab" || !e.shiftKey) return;
              const first = e.currentTarget.querySelector("a");
              if (e.target === first) {
                e.preventDefault();
                chevrons.current.get(d.slug)?.focus();
              }
            }}
            className="mega absolute inset-x-0 top-full hidden border-b border-line bg-paper min-[64rem]:block"
          >
            <div className="container-shop grid grid-cols-[minmax(0,1fr)_minmax(0,22rem)] gap-10 pt-8 pb-10 min-[80rem]:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] min-[80rem]:gap-16">
              <div>
                <h2 className="mb-2 text-title-l">
                  <Link href={d.href} prefetch={prefetch} onClick={() => setOpen(null)} className="no-underline hover:underline">
                    {d.title}
                  </Link>
                </h2>
                <Link
                  href={d.href}
                  prefetch={prefetch}
                  onClick={() => setOpen(null)}
                  className="mb-4 inline-flex min-h-tap items-center gap-2 text-meta font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-current"
                >
                  {cs.layout.allIn(d.title)}
                  {d.count !== null ? <span className="ml-2 font-normal text-ink-3">{cs.layout.products(d.count)}</span> : null}
                </Link>
                <ul className="grid grid-cols-2 gap-x-10 min-[80rem]:grid-cols-3">
                  {d.children.map((c) => (
                    <li key={c.slug}>
                      <Link
                        href={c.href}
                        prefetch={prefetch}
                        onClick={() => setOpen(null)}
                        className="flex min-h-tap items-baseline justify-between gap-3 border-b border-line py-2.5 font-medium no-underline hover:underline"
                      >
                        <span>{c.title}</span>
                        {c.count !== null ? <span className="font-normal text-ink-3 tabular-nums">{c.count}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid grid-cols-2 content-start gap-4">
                <Link
                  href={d.href}
                  prefetch={prefetch}
                  onClick={() => setOpen(null)}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="group grid content-start gap-2 no-underline"
                >
                  <span className="relative block aspect-4/5 overflow-hidden bg-plate">
                    {warm ? (
                      <picture>
                        <source type="image/avif" srcSet={`/editorial/v5/header-${d.slug}-1024.avif`} />
                        <img
                          src={`/editorial/v5/header-${d.slug}-1024.webp`}
                          alt=""
                          width={1024}
                          height={1280}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </picture>
                    ) : null}
                  </span>
                  <span className="text-sm font-medium group-hover:underline">{d.title}</span>
                </Link>
                {d.featured ? (
                  <Link
                    href={d.featured.path}
                    prefetch={prefetch}
                    onClick={(e) => d.featured && fly(e.currentTarget, d.featured.path)}
                    data-featured=""
                    className="group grid content-start gap-2 no-underline"
                  >
                    <span className="block aspect-4/5 overflow-hidden bg-plate">
                      {warm ? <ProductImage image={d.featured.image} sizes="17rem" ratio="4 / 5" /> : null}
                    </span>
                    <span className="grid text-sm">
                      <span className="line-clamp-1 font-medium group-hover:underline">{d.featured.name}</span>
                      <Price price={d.featured.price} lang={locale} className="text-ink-3" />
                    </span>
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
