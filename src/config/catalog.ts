/**
 * Root categories (indexName) shown in the demo; their subcategories are included.
 * The shop is full of test data, everything outside this list answers 404.
 * Single source of truth: nothing else may hardcode category names.
 */
export const CATALOG_WHITELIST: readonly string[] = ["odevy", "doplnky", "domov", "stul-a-kuchyne", "psaci-stul"];

/** Visual world of a department (docs/design/direction.md §3); drives `data-world` colours. */
export type World = "wear" | "acc" | "home" | "table" | "desk";

/** indexName of a whitelisted root category → its world. Same order as the whitelist. */
export const DEPARTMENT_WORLDS: Readonly<Record<string, World>> = {
  odevy: "wear",
  doplnky: "acc",
  domov: "home",
  "stul-a-kuchyne": "table",
  "psaci-stul": "desk",
};

export function worldOf(indexName: string | null | undefined): World | undefined {
  return indexName ? DEPARTMENT_WORLDS[indexName] : undefined;
}

/**
 * Scene inserted into the category grid (2x2 on desktop) per department world: editorial photo (`public/editorial/v5`),
 * the journal article it links to (Czech indexName) and the intrinsic photo size.
 */
export const CATEGORY_SCENES: Readonly<Record<World, { image: string; article: string; width: number; height: number }>> = {
  wear: { image: "scene-odchod", article: "jak-vybrat-merino", width: 2560, height: 1600 },
  acc: { image: "scene-satnik", article: "darky-do-1000-kc", width: 2560, height: 1600 },
  home: { image: "corner-reading-wide", article: "pece-o-len", width: 2560, height: 1600 },
  table: { image: "corner-table-wide", article: "rucni-nebo-lita-keramika", width: 2560, height: 1600 },
  desk: { image: "corner-desk-wide", article: "pracovni-kout-doma", width: 2560, height: 1600 },
};
