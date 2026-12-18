/** Product bounding box inside a 4:3 packshot, normalised: [left, top, right, bottom]. */
export type Silhouette = readonly [number, number, number, number];

export interface CaseFit {
  /** Packshot width relative to the display case (CSS length). */
  imgWidth: string;
  /** Empty band under the product as a fraction of the packshot height (puts the foot on the plinth). */
  baseline: number;
}

/** Plinth top as a share of the case height, and the free air kept above the product. */
const FOOT = 0.18;
const HEADROOM = 0.07;
/** The product may take at most this share of the case width. */
const MAX_WIDTH = 0.82;

/**
 * Scales a front packshot so the product's own silhouette fits the case: its top keeps a small
 * margin below the frame edge (no cropped backpack top or coat collar) and it never fills the width.
 * The packshot and the case are both 4:3, so a width of k·case is also a height of k·case.
 */
export function fitToCase(box: Silhouette, fallback = 1.18): CaseFit {
  const [l, t, r, b] = box;
  const h = b - t;
  const w = r - l;
  if (!(h > 0.05) || !(w > 0.05) || b > 1 || t < 0) return { imgWidth: `${Math.round(fallback * 100)}%`, baseline: 0.15 };
  const k = Math.min((1 - FOOT - HEADROOM) / h, MAX_WIDTH / w);
  const clamped = Math.max(0.7, Math.min(1.5, k));
  return { imgWidth: `${(clamped * 100).toFixed(1)}%`, baseline: Math.max(0, Math.min(0.3, 1 - b)) };
}
