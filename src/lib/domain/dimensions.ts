import type { Silhouette } from "./silhouette";

/** Packshots are 4:3; drawings use this coordinate space. */
export const SHOT_W = 400;
export const SHOT_H = 300;

export interface ObjectDims {
  w: number | null;
  h: number | null;
  d: number | null;
}

export interface FrontMeasures {
  /** Horizontal dimension visible in the front packshot: width, or depth when the shot shows the side (mug handle). */
  across: { key: "w" | "d"; cm: number } | null;
  /** Vertical dimension. */
  up: number | null;
}

/**
 * Picks which catalog dimensions the front packshot shows: the one whose ratio to the height
 * best matches the silhouette's aspect ratio. A mug photographed with its handle reads as depth.
 */
export function frontMeasures(box: Silhouette, dims: ObjectDims): FrontMeasures {
  const up = dims.h != null && dims.h > 0 ? dims.h : null;
  const candidates = (["w", "d"] as const).flatMap((key) => {
    const cm = dims[key];
    return cm != null && cm > 0 ? [{ key, cm }] : [];
  });
  if (candidates.length === 0) return { across: null, up };
  if (candidates.length === 1 || up == null) return { across: candidates[0] ?? null, up };
  const [l, t, r, b] = box;
  const aspect = ((r - l) * SHOT_W) / ((b - t) * SHOT_H);
  const score = (c: { cm: number }) => Math.abs(Math.log(c.cm / up / aspect));
  const across = candidates.reduce((best, c) => (score(c) < score(best) - 1e-9 ? c : best));
  return { across, up };
}

export type GarmentKind = "chest" | "waist" | "length" | "sleeve";

const GARMENT_COLUMNS: Array<[GarmentKind, RegExp]> = [
  ["chest", /hrudn|chest|bust|prsa/i],
  ["waist", /\bpas\b|waist/i],
  ["sleeve", /ruk[aá]v|sleeve/i],
  ["length", /d[eé]lka|length/i],
];

export interface GarmentMeasures {
  /** Column index of the horizontal measure (chest, or waist for bottoms). */
  across: number | null;
  /** Column index of the vertical measure (length). */
  up: number | null;
}

/** Finds which size-chart columns can be drawn on a garment silhouette. */
export function garmentColumns(columns: readonly string[]): GarmentMeasures {
  const kinds = columns.map((c) => GARMENT_COLUMNS.find(([, re]) => re.test(c))?.[0] ?? null);
  const find = (k: GarmentKind) => {
    const i = kinds.indexOf(k);
    return i < 0 ? null : i;
  };
  return { across: find("chest") ?? find("waist"), up: find("length") };
}

/** "102" or 102 → 102; anything that is not a plain positive number → null. */
export function chartNumber(v: number | string | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== "string") return null;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*$/i.exec(v);
  return m?.[1] ? Number(m[1].replace(",", ".")) : null;
}

/**
 * The part of the 4:3 shot to show: the product with air for the dimension lines below and to the
 * right, kept at 4:3 so the panel never changes shape (no layout shift).
 */
export function drawingFrame(box: Silhouette): { x: number; y: number; w: number; h: number } {
  const [l, t, r, b] = box;
  const L = l * SHOT_W;
  const T = t * SHOT_H;
  const R = r * SHOT_W;
  const B = b * SHOT_H;
  // Room: 22 % of the product height above/below for the bottom line, 45 % of its width on the right for the label.
  const needW = (R - L) * 1.9;
  const needH = (B - T) * 1.55;
  // May exceed the shot: the part outside the photo is plain wall, so ticks keep clearance from the stage edge.
  const h = Math.max(needH, (needW * 3) / 4);
  const w = (h * 4) / 3;
  const cx = (L + R) / 2 + (R - L) * 0.16;
  // Centred on the product plus the bottom line (a few % below it), so the stage has no empty band at the bottom.
  const cy = (T + B) / 2 + (B - T) * 0.04;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/**
 * Accessible description of a drawing for the displayed row: "XL: Hrudník 112 cm, Délka 78 cm".
 * One value per size for garments (`index` picks the row), a single value for objects.
 */
export function drawingMeasures(
  parts: ReadonlyArray<{ name: string; values: readonly string[] } | null>,
  index: number,
  size?: string,
): string {
  const text = parts
    .flatMap((d) => (d ? [`${d.name} ${d.values[index] ?? d.values[0] ?? ""}`.trim()] : []))
    .join(", ");
  return size ? `${size}: ${text}` : text;
}
