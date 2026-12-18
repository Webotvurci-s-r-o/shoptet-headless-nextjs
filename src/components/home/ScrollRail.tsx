"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

/**
 * Horizontal rail (scroll-snap): 2.3 cards on a phone, 4.5 on a desktop. The list is a focusable region, the arrow
 * keys move it by one card, and on a pointer device two square buttons do the same. The cards are server-rendered
 * children (`li`).
 */
export function ScrollRail({ label, prev, next, children }: { label: string; prev: string; next: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const step = (dir: 1 | -1) => {
    const el = ref.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * first.getBoundingClientRect().width, behavior: smooth ? "smooth" : "auto" });
  };
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    }
  };
  return (
    <div className="news-rail">
      <ul ref={ref} role="list" tabIndex={0} aria-label={label} onKeyDown={onKey} className="news-rail__list">
        {children}
      </ul>
      <button type="button" className="news-rail__btn news-rail__btn--prev" aria-label={prev} onClick={() => step(-1)}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <button type="button" className="news-rail__btn news-rail__btn--next" aria-label={next} onClick={() => step(1)}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  );
}
