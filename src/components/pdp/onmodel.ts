import type { CSSProperties } from "react";
import type { Shot } from "@/lib/content/product-story";

/** Fallback backdrop when the catalog has no sampled colours for an on-model shot. */
const FALLBACK = { top: "#d2cdc9", bottom: "#d9d4d0" };

/**
 * Portrait studio photos sit in a wider frame. The frame takes the photo's own backdrop (top and bottom colour sampled
 * from its side edges, stored with the shot in the catalog), so the photo reads as the whole scene, not a pasted picture.
 */
export function onModelBackdrop(shot: Shot): CSSProperties | undefined {
  if (shot.role !== "onmodel") return undefined;
  const { top, bottom } = shot.bg ?? FALLBACK;
  return { backgroundColor: top, backgroundImage: `linear-gradient(to bottom, ${top}, ${bottom})` };
}

function fade(from: number, to: number): CSSProperties {
  const g = `linear-gradient(to right, transparent ${from}%, #000 ${to}%, #000 ${100 - to}%, transparent ${100 - from}%)`;
  return { maskImage: g, WebkitMaskImage: g };
}

/**
 * Fades the left and right rim of the photo into the backdrop, so there is no hard vertical edge.
 * Gallery and thumbnails draw the 3:4 photo contained in a 4:3 box (it covers 22%-78% of the width).
 */
export const ON_MODEL_FADE: CSSProperties = fade(22, 34);

/** Same fade for the lightbox, where the image element is exactly the photo. */
export const ON_MODEL_FADE_FULL: CSSProperties = fade(0, 14);

/** Caption text of an on-model shot ("Model is 172 cm and wears M"), or null for other shots. */
export function modelCaptionOf(shot: Shot | undefined, caption: (heightCm: number, size: string) => string): string | null {
  return shot && shot.role === "onmodel" && shot.model ? caption(shot.model.heightCm, shot.model.size) : null;
}

/** True when any shot of the gallery carries a model caption (then the caption row is reserved for all shots). */
export function hasModelCaption(shots: readonly Shot[]): boolean {
  return shots.some((s) => s.role === "onmodel" && s.model);
}
