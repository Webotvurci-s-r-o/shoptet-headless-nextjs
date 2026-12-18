/**
 * English labels for shop data the Headless API returns untranslated on `/en/` (measured 12. 12. 2026 with
 * `--lang en`): availability labels, flag names, parameter groups and values. The shop catalogue is ours,
 * so every value in use is listed; unknown ones fall back to the original text.
 * Keyed by stable codes or ids; the Czech original is in the trailing comment.
 */
import type { AvailabilityType } from "@/lib/domain/product";

/** Availability by type (the label is a shop setting, the type is stable). CUSTOM keeps its own label. */
export const AVAILABILITY_EN: Readonly<Partial<Record<AvailabilityType, string>>> = {
  IN_STOCK: "In stock", // Skladem
  SOLD_OUT: "Sold out", // Vyprodáno
  UNAVAILABLE: "Currently unavailable", // Momentálně nedostupné
  ORDERED: "Ordered", // Objednáno
  ON_REQUEST: "On request", // Na dotaz
};

/** Product flags by code (card flags use the code as id). */
export const FLAG_EN: Readonly<Record<string, string>> = {
  action: "Sale", // Akce
  new: "New", // Novinka
  tip: "Tip", // Tip
  custom1: "Clearance", // Výprodej
};

/** Flag filter values by filter value id (1 = action, 2 = new, 3 = tip, 8 = custom1). */
export const FLAG_FILTER_EN: Readonly<Record<string, string>> = {
  "1": FLAG_EN.action!,
  "2": FLAG_EN.new!,
  "3": FLAG_EN.tip!,
  "8": FLAG_EN.custom1!,
};

/** Colours: variant `rawValue` (REST), filter value id (Headless) and the English name. */
const COLOURS: ReadonlyArray<readonly [raw: string, filterId: string, en: string, cs: string]> = [
  ["vitrina-cobalt", "4:126", "Cobalt", "Kobaltová"],
  ["vitrina-cherry", "4:129", "Cherry", "Třešňová"],
  ["vitrina-ecru", "4:132", "Ecru", "Režná"],
  ["vitrina-black", "4:135", "Black", "Černá"],
  ["vitrina-tangerine", "4:138", "Tangerine", "Mandarinková"],
  ["vitrina-grey", "4:141", "Grey", "Šedá"],
  ["vitrina-silver", "4:144", "Silver", "Stříbrná"],
  ["vitrina-terracotta", "4:147", "Terracotta", "Terakota"],
  ["vitrina-moss", "4:150", "Moss", "Mechová"],
  ["vitrina-smoky", "4:153", "Smoky blue", "Kouřově modrá"],
  ["vitrina-ochre", "4:156", "Ochre", "Okrová"],
  ["vitrina-enamel", "4:159", "Enamel blue", "Smaltová modrá"],
  ["vitrina-tomato", "4:162", "Tomato", "Rajčatová"],
  ["vitrina-pistachio", "4:165", "Pistachio", "Pistáciová"],
  ["vitrina-signal", "4:168", "Signal yellow", "Signální žlutá"],
  ["vitrina-coral", "4:171", "Coral", "Korálová"],
];

/** Czech colour name -> English, for variant names the API builds as "<product> <colour>". */
export const COLOUR_NAME_EN: Readonly<Record<string, string>> = Object.fromEntries(COLOURS.map(([, , en, cs]) => [cs, en]));

/** Variant parameter names by `paramIndex` (REST). Sizes (XS…XXL) need no translation. */
export const VARIANT_PARAM_NAME_EN: Readonly<Record<string, string>> = {
  barva: "Colour", // Barva
  velikost: "Size", // Velikost
};

/** Variant parameter values by `paramIndex`, then `rawValue` (REST). */
export const VARIANT_VALUE_EN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  barva: Object.fromEntries(COLOURS.map(([raw, , en]) => [raw, en])),
};

/** Filter group labels by parametric code. Some groups already arrive in English ("Color"); we use British spelling. */
export const FILTER_GROUP_EN: Readonly<Record<string, string>> = {
  "4": "Colour", // Barva
  "5": "Size", // Velikost
  "48": "Material", // Materiál
  "51": "Style", // Styl
  "54": "Fit", // Střih
  "57": "Use", // Použití
  "60": "Room", // Místnost
};

/** Filter values by value id (`<group code>:<value id>`). Sizes need no translation. */
export const FILTER_VALUE_EN: Readonly<Record<string, string>> = {
  ...Object.fromEntries(COLOURS.map(([, id, en]) => [id, en])),
  // 48 Materiál
  "48:282": "Cotton", // bavlna
  "48:285": "Cotton canvas", // bavlněné plátno
  "48:288": "Beech wood", // bukové dřevo
  "48:291": "Denim", // denim
  "48:294": "Oak wood", // dubové dřevo
  "48:297": "Cotton terry", // froté z bavlny
  "48:300": "Glazed ceramic", // glazovaná keramika
  "48:303": "Cowhide leather", // hovězí useň
  "48:306": "Jute and cotton", // juta a bavlna
  "48:309": "Stoneware", // kamenina
  "48:312": "Cashmere", // kašmír
  "48:315": "Cork", // korek
  "48:318": "Lacquered metal", // lakovaný kov
  "48:321": "Linen", // len
  "48:324": "Corduroy", // manšestr
  "48:327": "Merino wool", // merino vlna
  "48:330": "Brass", // mosaz
  "48:333": "Stainless steel", // nerezová ocel
  "48:336": "Walnut wood", // ořechové dřevo
  "48:339": "Organic cotton", // organická bavlna
  "48:342": "Paper with linen binding", // papír a lněná vazba
  "48:345": "Porcelain", // porcelán
  "48:348": "Recycled fleece", // recyklovaný fleece
  "48:351": "Recycled nylon", // recyklovaný nylon
  "48:354": "Recycled paper", // recyklovaný papír
  "48:357": "Glass", // sklo
  "48:360": "Freshwater pearl and silver", // sladkovodní perla a stříbro
  "48:363": "Soy wax", // sójový vosk
  "48:366": "Sterling silver 925", // stříbro 925
  "48:369": "Wool", // vlna
  // 51 Styl
  "51:372": "Classic", // klasický
  "51:375": "Minimalist", // minimalistický
  "51:378": "Modern", // moderní
  "51:381": "Retro", // retro
  "51:384": "Scandinavian", // skandinávský
  "51:387": "Rustic", // venkovský
  // 54 Střih
  "54:390": "Classic", // klasický
  "54:393": "Slim", // přiléhavý
  "54:396": "Relaxed", // volný
  // 57 Použití
  "57:399": "Gift", // dárek
  "57:402": "City", // do města
  "57:405": "Home desk", // domácí stůl
  "57:408": "Office", // kancelář
  "57:411": "Every day", // každý den
  "57:414": "Travel", // na cesty
  "57:417": "Serving", // servírování
  "57:420": "Special occasions", // slavnostní
  "57:423": "Festive table", // slavnostní tabule
  // 60 Místnost
  "60:426": "Whole home", // celý byt
  "60:429": "Bathroom", // koupelna
  "60:432": "Bedroom", // ložnice
  "60:435": "Living room", // obývací pokoj
};
