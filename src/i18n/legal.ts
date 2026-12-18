/** Static legal pages of the demo (F07). Czech only, honest about being a demo. */

export interface LegalSection {
  title: string;
  paragraphs: readonly string[];
}

export interface LegalPage {
  path: string;
  title: string;
  lead: string;
  updated: string;
  sections: readonly LegalSection[];
  /** Heading and short note shown above the Czech text on `/en/`. The legal text itself is not translated. */
  en: { title: string; lead: string };
}

/** Note shown on `/en/` legal pages: the Czech text is the binding one. */
export const LEGAL_EN_NOTE = "The binding version of this text is the Czech one below. We do not machine-translate legal text.";

export const LEGAL_UPDATED = "11. prosince 2026";

export const accessibility: LegalPage = {
  path: "/prohlaseni-o-pristupnosti/",
  title: "Prohlášení o přístupnosti",
  en: { title: "Accessibility statement", lead: "How we make the shop usable for everyone, including people with visual, hearing or motor impairments." },
  lead: "Chceme, aby se v obchodu vitrína vyznal každý, kdo si v něm chce vybrat, včetně lidí s postižením zraku, sluchu nebo pohybu.",
  updated: LEGAL_UPDATED,
  sections: [
    {
      title: "Stav souladu",
      paragraphs: [
        "Web se řídí zásadami WCAG 2.2 úrovně AA. Soulad jsme ověřovali vlastním testováním a automatickými kontrolami, nikoli nezávislým auditem, proto ho označujeme jako částečný.",
        "Tento web je technologické demo. Nákup se dokončuje v pokladně Shoptetu, na kterou se nás prohlášení netýká.",
      ],
    },
    {
      title: "Co děláme pro přístupnost",
      paragraphs: [
        "Stránky mají sémantickou strukturu (nadpisy, seznamy, navigační oblasti) a odkaz „Přeskočit na obsah“ na začátku každé stránky.",
        "Ovládací prvky jdou použít klávesnicí a mají viditelný stav zaměření. Barevný kontrast textu odpovídá úrovni AA ve světlém i tmavém režimu.",
        "Animace respektují nastavení systému „omezit pohyb“. Fotografie produktů mají textový popis.",
      ],
    },
    {
      title: "Známé nedostatky",
      paragraphs: [
        "Pokladna a platební brána patří Shoptetu a jejich přístupnost neovlivňujeme.",
        "Některé obrázky z redakčního obsahu mohou mít stručný popis. Průběžně je doplňujeme.",
      ],
    },
    {
      title: "Zpětná vazba a kontakt",
      paragraphs: [
        "Narazíte-li na překážku, napište nám nebo zavolejte na kontakty uvedené v patičce webu. Popište stránku, zařízení a problém, ozveme se co nejdřív a nabídneme jiný způsob, jak informaci získat.",
        "Nejste-li spokojeni s naší odpovědí, můžete se obrátit na Českou obchodní inspekci (coi.gov.cz).",
      ],
    },
  ],
};

export const reviewRules: LegalPage = {
  path: "/pravidla-zverejnovani-recenzi/",
  title: "Pravidla zveřejňování recenzí",
  en: { title: "Review publishing rules", lead: "Who can review a product, what we publish and how ratings are counted." },
  lead: "Hodnocení u produktů pomáhají vybírat. Aby jim šlo věřit, platí pro ně jednoduchá pravidla.",
  updated: LEGAL_UPDATED,
  sections: [
    {
      title: "Kdo může hodnotit",
      paragraphs: [
        "Hodnocení má psát ten, kdo produkt koupil nebo používal. Hodnocení od konkurence nebo od lidí s vazbou na výrobce nezveřejňujeme.",
        "Za hodnocení nikomu neplatíme a neslibujeme slevu výměnou za kladný text.",
      ],
    },
    {
      title: "Co zveřejňujeme",
      paragraphs: [
        "Zveřejňujeme kladná i záporná hodnocení, pokud se týkají produktu a jsou slušná. Hodnocení neupravujeme, nanejvýš z nich vyřadíme osobní údaje.",
        "Nezveřejníme texty s urážkami, reklamou, odkazy na jiné e-shopy nebo s údaji třetích osob. Hodnocení také nezveřejníme, pokud popisuje jiný produkt.",
      ],
    },
    {
      title: "Jak recenze řadíme a počítáme",
      paragraphs: [
        "Průměrné hodnocení je prostý průměr všech zveřejněných hodnocení produktu. Nejnovější recenze řadíme nahoru.",
        "Hodnocení nemažeme jen proto, že je nepříznivé. Chybné údaje (například jiná velikost) může zákazník po domluvě opravit.",
      ],
    },
    {
      title: "Kontakt",
      paragraphs: ["S dotazem k recenzi nebo se žádostí o její odstranění se na nás obraťte na kontaktech uvedených v patičce webu."],
    },
  ],
};
