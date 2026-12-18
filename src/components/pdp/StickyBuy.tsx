"use client";

import { Img as Image } from "@/components/ui/Img";
import { useEffect, useRef, useState, type RefObject } from "react";
import { imageUrl } from "@/lib/domain/image";

interface Props {
  label: string;
  /** Formatted price shown next to the label (typographic divider, no separator glyph). */
  price: string;
  image: { src: string; alt: string } | null;
  /** Element whose visibility hides the bar on desktop (the main CTA). */
  anchor: RefObject<HTMLElement | null>;
  name: string;
  /** Chosen variant values ("Černá, M"), empty before a pick. */
  variantLabel?: string;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Mobile: docked at the bottom while the main CTA is off screen. Desktop: slides in at the top once the
 * main CTA has scrolled out of view.
 */
export function StickyBuy({ label, price, image, anchor, name, variantLabel, disabled, onClick }: Props) {
  const [ctaOut, setCtaOut] = useState(false);
  const [ctaVisible, setCtaVisible] = useState(false);
  // The cookie bar (full width, bottom edge) covers part of the main CTA: desktop shows the top bar meanwhile.
  const [ctaCovered, setCtaCovered] = useState(false);

  const observed = useRef<HTMLElement | null>(null);
  const io = useRef<IntersectionObserver | null>(null);

  // The CTA node is replaced when the variant changes (sold-out swaps it out), so re-check the live node after every render.
  useEffect(() => {
    const el = anchor.current;
    if (el === observed.current) return;
    io.current?.disconnect();
    observed.current = el;
    if (!el) return;
    io.current ??= new IntersectionObserver(([e]) => {
      if (!e) return;
      setCtaOut(!e.isIntersecting && e.boundingClientRect.top < 0);
    });
    io.current.observe(el);
  });

  // Mobile: hide the bar only while the whole CTA sits between the fixed header and the cookie bar top (--cookie-h),
  // otherwise a CTA half hidden under the cookie bar would leave no reachable button. Re-measured on scroll, resize
  // and when the cookie bar sets/clears --cookie-h.
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const el = anchor.current;
      if (!el) {
        setCtaCovered(false);
        return setCtaVisible(false);
      }
      const r = el.getBoundingClientRect();
      const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const cookie = parseFloat(document.documentElement.style.getPropertyValue("--cookie-h")) || 0;
      // Another add-to-bag button on screen (Do páru) takes over: two black CTAs at once compete (V5-13).
      const other = [...document.querySelectorAll("[data-sticky-yield]")].some((y) => {
        const b = y.getBoundingClientRect();
        return b.height > 0 && b.top < window.innerHeight && b.bottom > header;
      });
      setCtaVisible(other || (r.top >= header && r.bottom <= window.innerHeight - cookie));
      setCtaCovered(cookie > 0 && r.bottom > window.innerHeight - cookie && r.top < window.innerHeight);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const mo = new MutationObserver(schedule);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mo.disconnect();
      ro.disconnect();
    };
  }, [anchor]);

  useEffect(
    () => () => {
      io.current?.disconnect();
      observed.current = null;
    },
    [],
  );

  return (
    <div
      className="pdp-sticky fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:top-(--spacing-header) lg:bottom-auto lg:border-t-0 lg:border-b lg:py-2 lg:transition-transform lg:duration-(--duration-base)"
      data-out={ctaOut || ctaCovered ? "true" : "false"}
      data-hidden={ctaVisible ? "true" : "false"}
      data-testid="pdp-sticky"
    >
      <div className="container-shop flex items-center gap-4">
        {image ? (
          <span className="relative hidden size-11 shrink-0 overflow-hidden rounded-photo bg-photo lg:block">
            <Image src={imageUrl(image.src, "big")} alt="" fill sizes="2.75rem" className="object-contain mix-blend-multiply" />
          </span>
        ) : null}
        <p className="hidden min-w-0 flex-1 truncate text-title-s text-ink lg:block">
          {name}
          {variantLabel ? <span className="ml-3 font-sans text-[15px] font-normal text-ink-2" data-testid="pdp-sticky-variant">{variantLabel}</span> : null}
        </p>
        <p className="hidden text-title-m text-ink tabular-nums lg:block">{price}</p>
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-control bg-ink px-6 font-semibold text-paper transition-colors duration-(--duration-fast) hover:bg-ink-2 disabled:opacity-50 lg:w-auto"
        >
          <span className="flex min-w-0 flex-col items-center leading-tight">
            <span className="min-w-0 truncate">{label}</span>
            {variantLabel ? <span className="max-w-full truncate text-[13px] font-normal opacity-80 lg:hidden">{variantLabel}</span> : null}
          </span>{" "}
          <span className="ml-3 border-l border-current/35 pl-3 font-normal lg:hidden">{price}</span>
        </button>
      </div>
    </div>
  );
}
