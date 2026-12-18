/**
 * Product storytelling from our demo catalog (data/catalog/catalog.json), keyed by product code.
 * Pure functions over the raw catalog; `product-story.ts` binds them to the JSON file on the server.
 * Every field is optional: a missing block hides its section, it never falls back to placeholder text.
 */
import "server-only";
import catalogJson from "../../../data/catalog/catalog.json";
import stateJson from "../../../data/catalog/state.json";
import silhouetteJson from "../../../data/catalog/silhouettes.json";
import type { Silhouette } from "@/lib/domain/silhouette";
import type { World } from "@/config/catalog";
import { pickPartners, type PairSource } from "@/lib/domain/complements";
import type { Image } from "@/lib/domain/image";
import { orderShotsByRole } from "./gallery-order";

export type Lang = "cs" | "en";
type Localized = { cs?: string; en?: string } | string;

export type ShotRole = "front" | "back" | "angle" | "macro" | "scene" | "scale" | "flatlay" | "color" | "onmodel";
export type CareSymbol = "hand" | "wash30" | "wash40" | "dry" | "nobleach" | "noiron" | "ironlow" | "nodry";

const WORLDS: readonly World[] = ["wear", "acc", "home", "table", "desk"];
const ROLES: readonly ShotRole[] = ["front", "back", "angle", "macro", "scene", "scale", "flatlay", "color", "onmodel"];

// ---------- raw catalog shape (only what we read; everything optional) ----------
export interface RawStoryImage {
  role?: string;
  file?: string;
  caption?: Localized;
  alt?: Localized;
  color?: string;
  /** Who wears the garment in an on-model shot. */
  model?: { heightCm?: number; size?: string };
  /** Backdrop of an on-model photo, sampled from its side edges (top and bottom of the scene). */
  bg?: { top?: string; bottom?: string };
}
export interface RawCatalogProduct {
  code: string;
  name?: Localized;
  defaultCategory?: string;
  world?: string;
  pick?: Localized;
  highlight?: { title?: Localized; text?: Localized; label?: Localized; focus?: number[]; zoom?: number } | null;
  materials?: Array<{ name?: Localized; pct?: number } | [Localized, number]> | null;
  matNote?: Localized | null;
  careNote?: Localized | null;
  care?: string[] | null;
  dimensions?: { w?: number; h?: number; d?: number; volume?: number; weight?: number; fits?: Localized | Localized[] } | null;
  sizeChart?: { columns?: Localized[]; rows?: Array<Array<string | number>>; unit?: string } | null;
  fitNote?: Localized | null;
  pairings?: Array<{ code?: string; reason?: Localized }> | null;
  images?: RawStoryImage[] | null;
  variants?: Array<{ code?: string }> | null;
}
export interface RawCatalog {
  products?: RawCatalogProduct[];
}

// ---------- domain ----------
export interface StoryShot {
  role: ShotRole;
  /** File name in the catalog, e.g. "TAS-03-3.jpg". */
  file: string;
  caption: string | null;
  alt: string | null;
  /** Captions in every language: image names and API alts may be in any of them. */
  captionKeys?: string[];
  /** On-model shots: height of the person and the size she wears. */
  model?: ModelInfo;
  /** On-model shots: backdrop of the photo, so the frame blends into the scene. */
  bg?: Backdrop;
}

export interface Backdrop {
  top: string;
  bottom: string;
}

export interface ModelInfo {
  heightCm: number;
  size: string;
}

export interface ProductStory {
  code: string;
  world: World | null;
  defaultCategory: string | null;
  pick: string | null;
  highlight: { title: string; text: string; label: string | null; focus: [number, number]; zoom: number } | null;
  materials: Array<{ name: string; pct: number | null }>;
  materialNote: string | null;
  care: CareSymbol[];
  careNote: string | null;
  dimensions: {
    w: number | null;
    h: number | null;
    d: number | null;
    volume: number | null;
    weight: number | null;
    fits: string[];
  } | null;
  sizeChart: { columns: string[]; rows: Array<{ size: string; values: Array<number | string> }>; unit: string } | null;
  fitNote: string | null;
  pairings: Array<{ code: string; reason: string | null }>;
  shots: StoryShot[];
}

/** A gallery image with its role and caption resolved. */
export interface Shot {
  image: Image;
  role: ShotRole | null;
  caption: string | null;
  /** Set on on-model shots: height of the person and the size she wears. */
  model?: ModelInfo;
  /** Set on on-model shots: backdrop of the photo. */
  bg?: Backdrop;
  /** Product bounding box in the packshot (scripts/catalog/silhouettes.py), for fitting it into the display case. */
  box?: Silhouette;
  /** Set when the shot was taken in another colour than the selected one. */
  note?: string;
}

function text(v: Localized | null | undefined, lang: Lang): string | null {
  if (v == null) return null;
  const s = typeof v === "string" ? v : (v[lang] ?? v.cs ?? "");
  const t = s.trim();
  return t ? t : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function mapMaterials(raw: RawCatalogProduct["materials"], lang: Lang): ProductStory["materials"] {
  return (raw ?? []).flatMap((m) => {
    const [n, pct] = Array.isArray(m) ? [m[0], m[1]] : [m.name, m.pct];
    const name = text(n, lang);
    return name ? [{ name, pct: num(pct) }] : [];
  });
}

function mapDimensions(raw: RawCatalogProduct["dimensions"], lang: Lang): ProductStory["dimensions"] {
  if (!raw) return null;
  const fitsRaw = raw.fits;
  const fits = (Array.isArray(fitsRaw) ? fitsRaw : fitsRaw ? [fitsRaw] : [])
    .flatMap((f) => (text(f, lang) ?? "").split(","))
    .map((s) => s.trim())
    .filter(Boolean);
  const d = { w: num(raw.w), h: num(raw.h), d: num(raw.d), volume: num(raw.volume), weight: num(raw.weight), fits };
  return d.w || d.h || d.d || d.volume || d.weight || fits.length ? d : null;
}

function mapSizeChart(raw: RawCatalogProduct["sizeChart"], lang: Lang): ProductStory["sizeChart"] {
  const columns = (raw?.columns ?? []).map((c) => text(c, lang) ?? "");
  const rows = (raw?.rows ?? []).flatMap((r) =>
    r.length > 1 && r[0] != null ? [{ size: String(r[0]), values: r.slice(1) }] : [],
  );
  if (!raw || !rows.length || columns.some((c) => !c)) return null;
  return { columns, rows, unit: raw.unit ?? "cm" };
}

function mapHighlight(raw: RawCatalogProduct["highlight"], lang: Lang): ProductStory["highlight"] {
  const title = text(raw?.title, lang);
  const body = text(raw?.text, lang);
  if (!raw || !title || !body) return null;
  const [x, y] = raw.focus ?? [];
  const clamp = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 1 ? v : 0.5);
  return { title, text: body, label: text(raw.label, lang), focus: [clamp(x), clamp(y)], zoom: num(raw.zoom) ?? 1 };
}

export function mapStory(p: RawCatalogProduct, lang: Lang): ProductStory {
  const world = WORLDS.find((w) => w === p.world) ?? null;
  return {
    code: p.code,
    world,
    defaultCategory: p.defaultCategory ?? null,
    pick: text(p.pick, lang),
    highlight: mapHighlight(p.highlight, lang),
    materials: mapMaterials(p.materials, lang),
    materialNote: text(p.matNote, lang),
    care: (p.care ?? []).filter((c): c is CareSymbol =>
      ["hand", "wash30", "wash40", "dry", "nobleach", "noiron", "ironlow", "nodry"].includes(c),
    ),
    careNote: text(p.careNote, lang),
    dimensions: mapDimensions(p.dimensions, lang),
    sizeChart: mapSizeChart(p.sizeChart, lang),
    fitNote: text(p.fitNote, lang),
    pairings: (p.pairings ?? []).flatMap((x) => (x.code ? [{ code: x.code, reason: text(x.reason, lang) }] : [])),
    shots: (p.images ?? []).flatMap((i) => {
      const role = ROLES.find((r) => r === i.role);
      if (!role || !i.file) return [];
      const keys = (["cs", "en"] as const).flatMap((l) => text(i.caption, l) ?? []);
      const h = num(i.model?.heightCm);
      const model = h && i.model?.size ? { model: { heightCm: h, size: i.model.size } } : {};
      const hex = (c: string | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : null);
      const top = hex(i.bg?.top);
      const bottom = hex(i.bg?.bottom);
      const bg = role === "onmodel" && top && bottom ? { bg: { top, bottom } } : {};
      return [{ role, file: i.file, caption: text(i.caption, lang), alt: text(i.alt, lang), captionKeys: [...new Set(keys)], ...model, ...bg }];
    }),
  };
}

export interface StoryIndex {
  /** Product by its own code or by any of its variant codes. */
  find(codes: ReadonlyArray<string | null | undefined>): RawCatalogProduct | null;
  products: readonly RawCatalogProduct[];
}

export function createStoryIndex(raw: RawCatalog): StoryIndex {
  const products = raw.products ?? [];
  const byCode = new Map<string, RawCatalogProduct>();
  for (const p of products) {
    byCode.set(p.code.toUpperCase(), p);
    for (const v of p.variants ?? []) if (v.code) byCode.set(v.code.toUpperCase(), p);
  }
  return {
    products,
    find(codes) {
      for (const c of codes) {
        const hit = c ? byCode.get(c.toUpperCase()) : undefined;
        if (hit) return hit;
      }
      return null;
    },
  };
}

/** File name of a Shoptet CDN image without query: ".../detail/4590-1_tas-03-2.jpg?x" → "4590-1_tas-03-2.jpg". */
export function cdnFileName(src: string): string {
  return (src.split("?")[0] ?? "").split("/").pop() ?? "";
}

/** Shoptet keeps the uploaded name after the first underscore: "4590-1_tas-03-2.jpg" → "tas-03-2.jpg". */
function uploadedName(src: string): string {
  const file = cdnFileName(src).toLowerCase();
  const at = file.indexOf("_");
  return at === -1 ? file : file.slice(at + 1);
}

/** Internal image name before the underscore: "4590-1_tas-03-2.jpg" → "4590-1". */
export function imageStem(src: string): string {
  const file = cdnFileName(src);
  return (file.split("_")[0] ?? file).replace(/\.[a-z0-9]+$/i, "");
}

/** "Skrytá kapsa" → "skryta-kapsa" (the form Shoptet uses in uploaded file names). */
export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Pairs gallery images with catalog shots: by uploaded file name ("tas-03-2.jpg"), else by caption,
 * either in the image description ("Městský batoh – Skrytá kapsa") or in the file name
 * ("4590-2_mestsky-batoh---skryta-kapsa.jpg"). Unknown images keep no role.
 */
export function resolveShots(images: readonly Image[], story: ProductStory | null, productName: string): Shot[] {
  const shots = story?.shots ?? [];
  const byFile = new Map(shots.map((s) => [s.file.toLowerCase(), s]));
  const byCaption = (image: Image): StoryShot | undefined => {
    const described = slug(image.alt.split(/\s[–-]\s/).pop() ?? "");
    const file = uploadedName(image.src).replace(/\.[a-z0-9]+$/, "");
    return shots.find((s) => {
      return (s.captionKeys ?? (s.caption ? [s.caption] : []))
        .map(slug)
        .some((c) => c !== "" && (c === described || file.endsWith(`-${c}`)));
    });
  };
  // The "scene" shots ("In the window") are the old generated staging with a purple backdrop and plinth: not shown.
  return orderShotsByRole(images.map((image) => {
    const s = byFile.get(uploadedName(image.src)) ?? byCaption(image);
    return {
      image: { ...image, alt: s?.alt ?? productName },
      role: s?.role ?? null,
      caption: s?.caption ?? null,
      ...(s?.model ? { model: s.model } : {}),
      ...(s?.bg ? { bg: s.bg } : {}),
      ...(s && SILHOUETTES[s.file] ? { box: SILHOUETTES[s.file] } : {}),
    };
  }).filter((shot) => shot.role !== "scene"));
}

const SILHOUETTES = silhouetteJson as unknown as Record<string, Silhouette>;

/** Bounding box of the product in the packshot of a catalog file ("TRK-07-1.jpg"), when measured. */
export function silhouetteOf(file: string): Silhouette | null {
  return SILHOUETTES[file] ?? null;
}

/** Index of the shot a variant image points to (variants reference gallery images by stem), or -1. */
export function variantShotIndex(variantImage: Image | null, shots: readonly Shot[]): number {
  if (!variantImage) return -1;
  const stem = imageStem(variantImage.src);
  return shots.findIndex((s) => imageStem(s.image.src) === stem);
}

/**
 * Up to `limit` product codes to complete the look, always from the same department or a sensible
 * complementing one (see `pickPartners`). `source` tells the page how honest its lead can be.
 */
export function pairingCodes(
  story: ProductStory,
  index: StoryIndex,
  limit = 3,
  corners: ReadonlyArray<readonly string[]> = [],
): Array<{ code: string; reason: string | null; source: PairSource }> {
  const reasons = new Map(story.pairings.map((p) => [p.code, p.reason]));
  const seed = { code: story.code, world: story.world, defaultCategory: story.defaultCategory };
  const pool = index.products.map((p) => ({ code: p.code, world: p.world ?? null, defaultCategory: p.defaultCategory ?? null }));
  return pickPartners(seed, pool, { curated: story.pairings.map((p) => p.code), corners, limit }).map((p) => ({
    code: p.code,
    reason: reasons.get(p.code) ?? null,
    source: p.source,
  }));
}

// ---------- binding to the committed catalog (server only: the JSON stays out of client bundles) ----------
let defaultIndex: StoryIndex | null = null;

export function catalogStoryIndex(): StoryIndex {
  defaultIndex ??= createStoryIndex(catalogJson as unknown as RawCatalog);
  return defaultIndex;
}

/** Story of a product found by its code or any variant code; null for products outside the demo catalog. */
export function getProductStory(codes: ReadonlyArray<string | null | undefined>, lang: Lang = "cs"): ProductStory | null {
  const raw = catalogStoryIndex().find(codes);
  return raw ? mapStory(raw, lang) : null;
}

/** Story of a product found by its Czech or English name; listing cards carry no code. */
export function getProductStoryByName(name: string, lang: Lang = "cs"): ProductStory | null {
  const raw = catalogStoryIndex().products.find((p) => text(p.name, "cs") === name || text(p.name, "en") === name);
  return raw ? mapStory(raw, lang) : null;
}

/** Shoptet product GUID of a catalog code (written by scripts/catalog/import.py). */
export function catalogGuid(code: string): string | null {
  const products = (stateJson as unknown as { products?: Record<string, { guid?: string }> }).products ?? {};
  return products[code]?.guid ?? null;
}
