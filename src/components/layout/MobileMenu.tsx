"use client";

import { BLOG_INDEX } from "@/config/content";
import { useDict, useLocale, useLocalePath } from "@/i18n/client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Department } from "@/lib/domain/layout";
import { Icon } from "@/components/ui/Icon";
import { ICON_BUTTON } from "@/components/ui/IconButton";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeToggle } from "./ThemeToggle";
import { SEARCH_OPEN_EVENT } from "./SearchOverlay";

/**
 * Hamburger + left drawer on a native modal <dialog>: focus trap, Esc and an inert page come for free,
 * scroll lock via `html:has(dialog[open])` in globals.css.
 * Content: search, departments as an accordion (name links to the department, chevron opens its
 * subcategories), language.
 */
export interface ShopLinks {
  contact: string | null;
  shipping: string | null;
  extra?: { href: string; label: string }[];
}

export function MobileMenu({ departments, shopLinks }: { departments: Department[]; shopLinks: ShopLinks }) {
  const cs = useDict();
  const lp = useLocalePath();
  const locale = useLocale();
  const ref = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const close = () => ref.current?.close();
  const openSearch = () => {
    close();
    dispatchEvent(new Event(SEARCH_OPEN_EVENT));
  };
  return (
    <>
      <button
        type="button"
        aria-label={cs.layout.menu}
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
        className={`${ICON_BUTTON} -ml-2 min-[64rem]:hidden`}
      >
        <Icon name="menu" />
      </button>
      <dialog
        ref={ref}
        aria-label={cs.layout.menu}
        className="sheet sheet--left"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className="flex h-full flex-col overflow-y-auto overscroll-contain px-gutter pb-8">
          <div className="flex h-header flex-none items-center justify-between">
            <span className="font-display text-[1.9rem]">{cs.layout.brand}</span>
            <button type="button" aria-label={cs.layout.closeMenu} onClick={close} className={ICON_BUTTON}>
              <Icon name="close" />
            </button>
          </div>
          <button
            type="button"
            onClick={openSearch}
            aria-haspopup="dialog"
            className="mb-4 flex min-h-13 w-full items-center gap-3 border-b border-ink-3 text-left text-ink-3"
          >
            {cs.layout.searchPlaceholder}
          </button>
          <nav aria-label={cs.layout.departments}>
            <ul>
              {departments.map((d) => {
                const isOpen = expanded === d.slug;
                const panel = `drawer-${d.slug}`;
                return (
                  <li key={d.slug} data-world={d.world} className="border-b border-line">
                    <div className="flex items-center">
                      <Link href={d.href} onClick={close} className="flex min-h-15 flex-1 items-center gap-3 no-underline">
                        <span className="text-title-l">{d.title}</span>
                      </Link>
                      {d.children.length > 0 ? (
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={panel}
                          aria-label={cs.layout.subcategories(d.title)}
                          onClick={() => setExpanded(isOpen ? null : d.slug)}
                          className={ICON_BUTTON}
                        >
                          <Icon
                            name="plus"
                            className={`size-5 transition-transform duration-(--duration-fast) ${isOpen ? "rotate-45" : ""}`}
                          />
                        </button>
                      ) : null}
                    </div>
                    {d.children.length > 0 ? (
                      <ul id={panel} hidden={!isOpen} className="pb-3 pl-2">
                        {d.children.map((c) => (
                          <li key={c.slug}>
                            <Link
                              href={c.href}
                              onClick={close}
                              className="flex min-h-tap items-center justify-between gap-3 text-ink-2 no-underline hover:text-ink"
                            >
                              {c.title}
                              {c.count !== null ? <span className="text-sm text-ink-3">{c.count}</span> : null}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </nav>
          <nav aria-label={cs.layout.drawerMore} className="mt-6">
            <ul className="grid gap-1">
              {[
                { href: lp("/#akce"), label: cs.layout.drawerSale },
                { href: lp(`/${BLOG_INDEX[locale]}/`), label: cs.layout.drawerJournal },
                { href: lp("/oblibene/"), label: cs.layout.drawerFavorites },
                ...(shopLinks.shipping ? [{ href: shopLinks.shipping, label: cs.layout.drawerShipping }] : []),
                ...(shopLinks.contact ? [{ href: shopLinks.contact, label: cs.layout.footerContact }] : []),
                ...(shopLinks.extra ?? []),
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} onClick={close} prefetch={false} className="flex min-h-13 items-center text-lg font-medium no-underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <LanguageSwitch className="mt-6 pb-2" />
          <ThemeToggle className="pb-2" />
        </div>
      </dialog>
    </>
  );
}
