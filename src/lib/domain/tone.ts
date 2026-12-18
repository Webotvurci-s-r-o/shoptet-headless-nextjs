/** Colour tone of a thing (design v5 "Doma"): panels take the colour of the product, not of the department. */
export const TONES = ["ochre", "cobalt", "brick", "wine", "moss"] as const;
export type Tone = (typeof TONES)[number];

export function isTone(value: unknown): value is Tone {
  return typeof value === "string" && (TONES as readonly string[]).includes(value);
}

/**
 * Tailwind classes (background + text on it) per tone, written out so the class scanner sees them.
 * Colours live in globals.css (`--c-tone-*`, `--c-on-*`); the tones are the same in light and dark mode.
 */
export const TONE_CLASSES: Record<Tone | "neutral", string> = {
  ochre: "bg-tone-ochre text-on-ochre",
  cobalt: "bg-tone-cobalt text-on-cobalt",
  brick: "bg-tone-brick text-on-brick",
  wine: "bg-tone-wine text-on-wine",
  moss: "bg-tone-moss text-on-moss",
  neutral: "bg-lime text-ink",
};

/** CSS variables (background, text) behind each tone's classes; the contrast test reads them from globals.css. */
export const TONE_VARS: Record<Tone | "neutral", { bg: string; fg: string }> = {
  ochre: { bg: "--c-tone-ochre", fg: "--c-on-ochre" },
  cobalt: { bg: "--c-tone-cobalt", fg: "--c-on-cobalt" },
  brick: { bg: "--c-tone-brick", fg: "--c-on-brick" },
  wine: { bg: "--c-tone-wine", fg: "--c-on-wine" },
  moss: { bg: "--c-tone-moss", fg: "--c-on-moss" },
  neutral: { bg: "--c-lime", fg: "--c-ink" },
};

export function toneClasses(tone: Tone | null | undefined): string {
  return TONE_CLASSES[tone ?? "neutral"];
}
