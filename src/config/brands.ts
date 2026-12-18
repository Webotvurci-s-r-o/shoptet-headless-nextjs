/**
 * GPSR (General Product Safety Regulation) data per brand: manufacturer identity, contact and safety notes.
 * The brands and their addresses are fictional demo data; this is the one place to edit them.
 * Keys are brand names as the API returns them (data/catalog/catalog.json `brands`).
 */
export interface BrandInfo {
  /** Legal name of the manufacturer. */
  company: string;
  address: string;
  email: string;
  /** Short, brand-specific safety and care note. */
  safety: string;
}

const GENERIC_SAFETY_EN = "Use the product for its intended purpose and follow the care instructions on the label. Keep out of reach of small children.";

/** English safety notes by brand (same keys as BRAND_INFO). */
const SAFETY_EN: Record<string, string> = {
  Havran: "The fabric contains no substances above the REACH limits. We recommend washing before first wear.",
  Soukenka: "Do not machine wash knitwear above 30 °C and do not dry on a radiator. If you are allergic to wool, choose another material.",
  Nordal: "The leather is dyed without chromium VI. Protect from prolonged moisture and direct heat.",
  "Pomněnka": "The jewellery contains no nickel above the skin-contact limit. Small parts, not suitable for children under 3.",
  "Studio Mlha": "Home textiles may shrink slightly in the first wash. Follow the wash temperature on the label.",
  "Oliva Works": "The glaze is food-safe. Avoid sudden temperature changes, glass and ceramics may crack.",
  Bukova: "The wood is treated with a food-safe oil. Do not wash in a dishwasher and do not soak.",
  "Linka & Tuš": "The inks are non-toxic. Writing instruments are not toys, keep out of reach of small children.",
  "Kámen & Len": "Never leave burning candles unattended, keep away from children and pets. Do not place a burning candle in a draught.",
};

const GENERIC_SAFETY = "Používejte výrobek k určenému účelu a řiďte se pokyny k péči na štítku. Uchovávejte mimo dosah malých dětí.";

export const BRAND_INFO: Record<string, BrandInfo> = {
  Havran: { company: "Havran textil s.r.o.", address: "Soukenická 12, 110 00 Praha 1", email: "gpsr@havran.example", safety: "Textilie neobsahuje látky nad limity nařízení REACH. Před prvním nošením doporučujeme vyprat." },
  Soukenka: { company: "Soukenka pletárna s.r.o.", address: "Tkalcovská 8, 602 00 Brno", email: "gpsr@soukenka.example", safety: "Pleteniny neperte v pračce nad 30 °C, nesušte na radiátoru. Při alergii na vlnu zvolte jiný materiál." },
  Nordal: { company: "Nordal kožedělná dílna s.r.o.", address: "Koželužská 5, 500 03 Hradec Králové", email: "gpsr@nordal.example", safety: "Kůže je barvena bez chromu VI. Chraňte před dlouhodobou vlhkostí a přímým teplem." },
  "Pomněnka": { company: "Pomněnka šperky s.r.o.", address: "Zlatnická 3, 110 00 Praha 1", email: "gpsr@pomnenka.example", safety: "Šperky neobsahují nikl nad limit pro kontakt s kůží. Drobné části, nevhodné pro děti do 3 let." },
  "Studio Mlha": { company: "Studio Mlha home s.r.o.", address: "Mlýnská 21, 702 00 Ostrava", email: "gpsr@studiomlha.example", safety: "Bytový textil se může při prvním praní mírně srazit. Dodržujte teplotu praní uvedenou na štítku." },
  "Oliva Works": { company: "Oliva Works keramika s.r.o.", address: "Hrnčířská 7, 301 00 Plzeň", email: "gpsr@olivaworks.example", safety: "Glazura je určena pro styk s potravinami. Zabraňte prudkým změnám teploty, sklo a keramika mohou prasknout." },
  Bukova: { company: "Bukova dřevovýroba s.r.o.", address: "Truhlářská 14, 370 01 České Budějovice", email: "gpsr@bukova.example", safety: "Dřevo ošetřeno olejem vhodným pro styk s potravinami. Neumývejte v myčce, nenamáčejte." },
  "Linka & Tuš": { company: "Linka a Tuš papírna s.r.o.", address: "Papírenská 2, 160 00 Praha 6", email: "gpsr@linkaatus.example", safety: "Inkousty jsou netoxické. Psací potřeby nejsou hračka, uchovávejte mimo dosah malých dětí." },
  "Kámen & Len": { company: "Kámen a Len s.r.o.", address: "Svíčkařská 9, 779 00 Olomouc", email: "gpsr@kamenalen.example", safety: "Svíčky nenechávejte hořet bez dozoru, mimo dosah dětí a zvířat. Hořící svíčku neumisťujte do průvanu." },
};

/** Falls back to a generic notice for brands without own data; null without a brand name. */
export function brandInfo(name: string | null, locale?: string): (BrandInfo & { brand: string }) | null {
  if (!name) return null;
  const info = BRAND_INFO[name];
  return {
    brand: name,
    company: info?.company ?? name,
    address: info?.address ?? "",
    email: info?.email ?? "info@shop.example",
    safety:
      locale === "en" ? (SAFETY_EN[name] ?? GENERIC_SAFETY_EN) : (info?.safety ?? GENERIC_SAFETY),
  };
}
