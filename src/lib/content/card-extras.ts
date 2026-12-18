import "server-only";
import type { Image } from "@/lib/domain/image";
import { toneOfCode } from "@/config/tones";
import type { Tone } from "@/lib/domain/tone";
import type { Silhouette } from "@/lib/domain/silhouette";
import { cdnFileName, getProductStoryByName, silhouetteOf, slug, type Lang, type ProductStory } from "./product-story";

const NBSP = " ";

/** "Merino vlna 100 %" / "Vlna 80 %, Polyamid 20 %"; null without any material. At most three parts. */
export function materialLine(materials: ProductStory["materials"]): string | null {
  const parts = materials.slice(0, 3).map((m) => (m.pct ? `${m.name} ${m.pct}${NBSP}%` : m.name));
  return parts.length ? parts.join(", ") : null;
}

/**
 * Macro photo of a product from its main CDN image: the gallery names files "<id>[-<n>]_<name>---<caption>.jpg",
 * where n is the position of the shot. The card query selects only the main image, so the macro is derived
 * (the cache-busting query of the main image is reused). Null when the product has no macro shot.
 */
export function macroImage(main: Image | null, shots: ReadonlyArray<{ role: string; caption: string | null }>, name: string): Image | null {
  if (!main) return null;
  const index = shots.findIndex((s) => s.role === "macro");
  const caption = index > 0 ? shots[index]?.caption : null;
  if (!caption) return null;
  const [path = "", query] = main.src.split("?");
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  const file = cdnFileName(main.src);
  const at = file.indexOf("_");
  const stem = at === -1 ? "" : file.slice(0, at).replace(/-\d+$/, "");
  const nameCore = file.slice(at + 1).split("---")[0] ?? "";
  if (!stem || !nameCore || !file.includes("---")) return null;
  const src = `${dir}${stem}-${index}_${nameCore}---${slug(caption)}.jpg${query ? `?${query}` : ""}`;
  return { src, alt: `${name} – ${caption}`, width: main.width, height: main.height };
}

/**
 * How a 4:3 packshot sits in the 4:5 card: `cover` fills the height and crops the sides (the product fills ~75 % of the
 * width) as long as the product stays inside the visible middle 60 %; wider or off-centre products (bag with straps,
 * lamp) are `contain`ed whole.
 */
export function photoFit(box: Silhouette | null): "cover" | "contain" {
  if (!box) return "cover";
  const [l, , r] = box;
  return l >= 0.2 && r <= 0.8 ? "cover" : "contain";
}

export interface CardExtras {
  materialLine: string | null;
  macro: Image | null;
  fit: "cover" | "contain";
  tone?: Tone;
}

/** Material line (in `lang`) and macro photo for a listing card, from the demo catalog; empty for other products. */
export function cardExtras(name: string, main: Image | null, lang: Lang): CardExtras {
  const story = getProductStoryByName(name, lang);
  if (!story) return { materialLine: null, macro: null, fit: "cover" };
  const cs = lang === "cs" ? story : getProductStoryByName(name, "cs");
  const front = story.shots.find((s) => s.role === "front") ?? story.shots[0];
  const tone = toneOfCode(story.code);
  return {
    materialLine: materialLine(story.materials),
    macro: macroImage(main, cs?.shots ?? [], name),
    fit: photoFit(front ? silhouetteOf(front.file) : null),
    ...(tone ? { tone } : {}),
  };
}
