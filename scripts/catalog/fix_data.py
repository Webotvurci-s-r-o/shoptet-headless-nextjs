#!/usr/bin/env python3
"""Idempotent data fixes for catalog.json and reviews.json (task N1, UX audit findings).

  python3 scripts/catalog/fix_data.py [--dry-run]

Run after build_catalog.py / enrich_catalog.py (regeneration overwrites manual edits). Each fix replaces a text
across all customer-facing strings of one product (CS and EN together); already applied fixes are skipped.
Push to the shop afterwards (see docs/reports/data-fixes.md):
  import.py --step products --only <codes>, import.py --step prices --only <codes>, reviews.py
"""
import argparse
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data" / "catalog"
SKIP_KEYS = {"images", "imagePrompts", "shots", "code", "categories", "defaultCategory", "world"}

# code -> list of (old, new); the same pair is applied to every string of the product
TXT = {
    "PSA-05": [
        ("LED, teplá bílá. Na stůl, do tašky i jako menší dárek.", "vestavěná LED 8 W, teplá bílá 2 700 K. Na pracovní stůl nebo noční stolek, napájení kabelem 1,5 m."),
        ("Rameno nastavitelné ve dvou kloubech, LED, teplá bílá.", "Rameno nastavitelné ve dvou kloubech, vestavěná LED 8 W, teplá bílá 2 700 K."),
        ("<li>Materiál: lakovaný kov</li>", "<li>Materiál: lakovaný kov</li><li>Světelný zdroj: vestavěná LED 8 W, 2 700 K</li>"),
        ("warm white LED. For the desk, the bag, or as a small gift.", "built-in 8 W LED, warm white 2,700 K. For the desk or bedside, powered by a 1.5 m cable."),
        ("A two-joint adjustable arm, warm white LED.", "A two-joint adjustable arm, built-in 8 W LED, warm white 2,700 K."),
        ("<li>Material: coated metal</li>", "<li>Material: coated metal</li><li>Light source: built-in 8 W LED, 2,700 K</li>"),
    ],
    "PSA-03": [("Na stůl, do tašky i jako menší dárek.", "Na pracovní stůl."), ("For the desk, the bag, or as a small gift.", "For the desk.")],
    "PSA-04": [("Na stůl, do tašky i jako menší dárek.", "Na pracovní stůl."), ("For the desk, the bag, or as a small gift.", "For the desk.")],
    "PSA-06": [("Na stůl, do tašky i jako menší dárek.", "Na pracovní stůl."), ("For the desk, the bag, or as a small gift.", "For the desk.")],
    "PSA-07": [("Na stůl, do tašky i jako menší dárek.", "Na stůl i jako menší dárek."), ("For the desk, the bag, or as a small gift.", "For the desk or as a small gift.")],
    "ZAP-04": [("Na stůl, do tašky i jako menší dárek.", "Na stůl nebo do tašky."), ("For the desk, the bag, or as a small gift.", "For the desk or the bag.")],
    "ZAP-06": [("Na stůl, do tašky i jako menší dárek.", "Na zeď nebo na stůl."), ("For the desk, the bag, or as a small gift.", "For the wall or the desk.")],
    "TEX-01": [
        ("50 × 50 cm", "45 × 45 cm"),
        ("Len je s každým praním měkčí a povlak se nemusí žehlit.", "Len je s každým praním měkčí; po vyprání ho lehce přežehlete."),
        ("Linen gets softer with every wash and needs no ironing.", "Linen gets softer with every wash; a light iron after washing keeps it smooth."),
        ("the linen weave and the envelope closure", "the linen weave and the hidden zip"),
    ],
    "SVI-01": [("Péče:", "Jako dárek: svíčku pošleme v papírové krabičce bez cenovky, vzkaz napište do poznámky k objednávce a my ho přiložíme.</p><p>Péče:"),
                ("Care:", "Gift: we ship the candle in a paper box without a price tag; add your message to the order note and we will enclose it.</p><p>Care:")],
    "SVI-07": [("Péče:", "Jako dárek: svíčky pošleme v papírové krabičce bez cenovky, vzkaz napište do poznámky k objednávce a my ho přiložíme.</p><p>Péče:"),
                ("Care:", "Gift: we ship the candles in a paper box without a price tag; add your message to the order note and we will enclose it.</p><p>Care:")],
    "TEX-04": [("pratelná na 60 °C", "pratelná na 40 °C"), ("washable at 60 °C", "washable at 40 °C")],
    "ZAP-01": [("Papír 90 g neprosvítá", "Papír 100 g neprosvítá"), ("90 gsm paper", "100 gsm paper")],
    "ZAP-05": [
        ("Tři sešity v barvách světa vydrží celý rok poznámek.", "Tři sešity v různých barvách snadno rozlišíte podle tématu."),
        ("Three notebooks to last a year of notes.", "Three notebooks in different colours are easy to tell apart by topic."),
    ],
    "PSA-01": [
        ("Ocelové pero píše plynule a dá se plnit z lahvičky.", "Ocelové pero píše plynule a bombičky se snadno vyměňují."),
        ("A steel nib writes smoothly and fills from a bottle.", "A steel nib writes smoothly and the cartridges swap easily."),
    ],
    "PSA-02": [
        ("s měkkou tuhou, která", "se střední tuhou HB, která"),
        ("with a soft lead that", "with a medium HB lead that"),
        ("Myjeme ručně a hned utřeme.", "Chraňte před vlhkem."),
        ("Hand wash and dry immediately.", "Keep away from moisture."),
    ],
    "TRK-01": [("nežehlíme potisk.", "žehlíme na nízkou teplotu."), ("do not iron the print.", "iron on low heat.")],
    "TRK-07": [("nežehlíme potisk.", "žehlíme na nízkou teplotu."), ("do not iron the print.", "iron on low heat.")],
    "BUN-01": [
        ("Pereme ručně nebo v programu na vlnu při 30 °C.", "Čistíme chemicky nebo šetrně vykartáčujeme."),
        ("Hand wash or use the wool cycle at 30 °C.", "Dry clean or brush gently."),
    ],
    "TAS-05": [("Pereme na 30 °C.", "Otíráme vlhkým hadříkem, voskované plátno neperem."), ("Wash at 30 °C.", "Wipe with a damp cloth; do not wash waxed canvas.")],
    "KER-01": [
        ("Lze mýt v myčce i používat v mikrovlnné troubě.", "Lze mýt v myčce."), ("Dishwasher and microwave safe.", "Dishwasher safe."),
        ("Glazura teče po povrchu a dělá z každé vázy originál.", "Glazura vytváří na každém kusu jiný odstín, takže každá váza je originál."),
        ("The glaze flows over the surface, so every vase is one of a kind.", "The glaze gives every vase its own shade, so each one is one of a kind."),
    ],
    "KUC-07": [
        ("Lze mýt v myčce i používat v mikrovlnné troubě.", "Lze mýt v myčce, sítko vyjměte."),
        ("Dishwasher and microwave safe.", "Dishwasher safe; remove the infuser."),
    ],
    "NAD-07": [("Lze mýt v myčce i používat v mikrovlnné troubě.", "Lze mýt v myčce."), ("Dishwasher and microwave safe.", "Dishwasher safe.")],
    "KER-04": [("Lze mýt v myčce i používat v mikrovlnné troubě.", "Lze mýt v myčce."), ("Dishwasher and microwave safe.", "Dishwasher safe.")],
    "KER-03": [("Lze mýt v myčce.", "Otíráme vlhkým hadříkem."), ("Dishwasher safe.", "Wipe with a damp cloth.")],
    "KER-02": [("Lze mýt v myčce, u ručně foukaného skla doporučujeme mytí ručně.", "Lze mýt v myčce."), ("Dishwasher safe; hand wash hand-blown glass.", "Dishwasher safe.")],
    "NAD-05": [("Lze mýt v myčce, u ručně foukaného skla doporučujeme mytí ručně.", "Lze mýt v myčce."), ("Dishwasher safe; hand wash hand-blown glass.", "Dishwasher safe.")],
    "NAD-06": [("Lze mýt v myčce, u ručně foukaného skla doporučujeme mytí ručně.", "Lze mýt v myčce."), ("Dishwasher safe; hand wash hand-blown glass.", "Dishwasher safe.")],
    "SVI-03": [
        ("Lze mýt v myčce, u ručně foukaného skla doporučujeme mytí ručně.", "Po vyprázdnění lahvičku vypláchněte a umyjte ručně."),
        ("Dishwasher safe; hand wash hand-blown glass.", "Once empty, rinse and hand wash the bottle."),
    ],
    "TAS-03": [("se hodí na pas, klíče", "se hodí na cestovní pas, klíče")],
    "TAS-04": [("od pasu po přes rameno", "od pasu až přes rameno")],
    "KAL-02": [("Šikmé kapsy ze zvláštní podšívky", "Šikmé kapsy se zpevněnou podšívkou")],
    "TEX-02": [("tkaná na tkalcovském stavu", "tkaná v malé tkalcovně"), ("woven on a loom", "woven in a small weaving mill")],
    "SPE-04": [
        ("velikost 52 až 60 na objednávku", "velikost 54"),
        ("sizes 52 to 60 made to order", "size 54"),
    ],
}

# code -> {path: value}; path inside the product dict, dotted
SET = {
    "PSA-05": {"dimensions.fits": None},
    "TEX-01": {"dimensions.w": 45, "dimensions.h": 45, "dimensions.fits": {"cs": "polštář 45 × 45 cm", "en": "45 × 45 cm cushion"}},
    "SAT-03": {"dimensions.w": 180, "dimensions.h": 40},
    "TEX-05": {"dimensions.w": 70, "dimensions.h": 200},
    "KUC-01": {"dimensions.w": 38, "dimensions.h": 24, "dimensions.d": 2.2},
    "TRK-01": {"care": ["nobleach", "ironlow", "nodry"]},
    "TRK-07": {"care": ["nobleach", "ironlow", "nodry"]},
    "BUN-01": {"care": []},
    "TAS-05": {"care": []},
}

REVIEWS = [
    ("TEX-01", "s knoflíky vzadu, barva moss odpovídá fotce", "se skrytým zipem vzadu, mechová barva odpovídá fotce"),
    ("TAS-02", "Mám cherry, barva", "Mám třešňovou, barva"),
    ("SAT-01", "tangerine je opravdu oranžová", "mandarinková je opravdu oranžová"),
    ("TEX-06", "Barva smoky se nepřebarvila", "Kouřově modrá barva se nepřebarvila"),
]
SALE_FROM = "2026-12-11"


def walk(o, old, new, skip=()):
    """Return (new object, hits) with old replaced by new in every string."""
    if isinstance(o, str):
        return (o.replace(old, new), 1) if old in o else (o, 0)
    if isinstance(o, list):
        r = [walk(x, old, new) for x in o]
        return [x for x, _ in r], sum(h for _, h in r)
    if isinstance(o, dict):
        out, hits = {}, 0
        for k, v in o.items():
            if k in skip:
                out[k] = v
                continue
            out[k], h = walk(v, old, new)
            hits += h
        return out, hits
    return o, 0


def set_path(p, path, value):
    keys = path.split(".")
    for k in keys[:-1]:
        p = p[k]
    if p.get(keys[-1]) == value:
        return False
    p[keys[-1]] = value
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    cat = json.loads((DATA / "catalog.json").read_text())
    byc = {p["code"]: i for i, p in enumerate(cat["products"])}
    changed = set()
    for code, pairs in TXT.items():
        p = cat["products"][byc[code]]
        for old, new in pairs:
            if old in new and new in json.dumps(p, ensure_ascii=False):
                continue  # already applied (new text contains old)
            q, hits = walk(p, old, new, SKIP_KEYS)
            if hits:
                cat["products"][byc[code]] = p = q
                changed.add(code)
            elif new not in json.dumps(p, ensure_ascii=False):
                print(f"WARN {code}: neither old nor new found: {old[:50]}")
    for code, sets in SET.items():
        for path, value in sets.items():
            if set_path(cat["products"][byc[code]], path, value):
                changed.add(code)
    for p in cat["products"]:
        pr = p["pricing"]
        if "action" in p["flags"] and pr.get("validFrom") != SALE_FROM:
            pr["validFrom"] = SALE_FROM
            changed.add(p["code"])
    cat["validity"]["from"] = SALE_FROM
    rev = json.loads((DATA / "reviews.json").read_text())
    for code, old, new in REVIEWS:
        for r in rev:
            if r["product"] == code and old in r["text"]:
                r["text"] = r["text"].replace(old, new)
                changed.add("reviews:" + code)
    print("changed:", " ".join(sorted(changed)) or "nothing")
    if not args.dry_run and changed:
        (DATA / "catalog.json").write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n")
        (DATA / "reviews.json").write_text(json.dumps(rev, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
