#!/usr/bin/env python3
"""Adds storytelling fields and the image plan to data/catalog/catalog.json (idempotent).

Run after build_catalog.py (which regenerates the base file):  python3 scripts/catalog/enrich_catalog.py
Adds per product: images[] (role, file, caption, alt, prompt inputs), highlight, materials, care, careNote,
dimensions or sizeChart + fitNote, world, shots. Texts come from story_data.py.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from story_data import DIMS, HL  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PATH = ROOT / "data" / "catalog" / "catalog.json"

WORLD = {"odevy": "wear", "doplnky": "acc", "domov": "home", "stul-a-kuchyne": "table", "psaci-stul": "desk"}
HUE = {"wear": "lilac", "acc": "sky blue", "home": "sage green", "table": "apricot", "desk": "pink"}
# subcategory -> (props for the scene, reference object for scale)
PROPS = {
    "tasky-a-batohy": ("a stack of books, a folded scarf", "an A4 sheet of paper and a 15-inch laptop"),
    "satky-a-cepice": ("a small bowl, a smooth stone", "a plain pencil (19 cm)"),
    "sperky-a-hodinky": ("a small bowl, a smooth stone", "a plain pencil (19 cm)"),
    "bytovy-textil": ("a wicker basket, a stoneware jug", "a standard 50 x 50 cm cushion"),
    "svicny-a-vune": ("dried grass, a closed book", "a plain 0.3 l mug"),
    "keramika-a-vazy": ("dried grass, a closed book", "a plain 0.3 l mug"),
    "nadobi": ("a linen tea towel, a wooden board", "a 26 cm dinner plate"),
    "kuchynske-pomucky": ("a linen tea towel, a wooden board", "a plain 0.3 l mug"),
    "zapisniky-a-papir": ("a desk lamp, a plain mug", "an A4 sheet of paper and a pencil"),
    "psaci-potreby": ("a desk lamp, a plain mug", "an A4 sheet of paper and a pencil"),
}
GARMENT_PROPS = "a clothes hanger on a stand, a folded knit sweater"
BAGS = {"tasky-a-batohy"}
SUB_TO_DEPT = {}
# size chart per subcategory: (columns cs/en, base row for XS, step per size, fit note)
TOPS = ([("Hrudník", "Chest"), ("Délka", "Length"), ("Rukáv", "Sleeve")], (88, 64, 58), (4, 1.5, 1))
BOTTOMS = ([("Pas", "Waist"), ("Boky", "Hip"), ("Délka", "Length")], (66, 90, 98), (4, 4, 1))
COATS = ([("Hrudník", "Chest"), ("Délka", "Length"), ("Rukáv", "Sleeve")], (92, 70, 60), (5, 2, 1))
CHART = {"trika-a-kosile": TOPS, "svetry-a-mikiny": TOPS, "kalhoty-a-sukne": BOTTOMS, "bundy-a-kabaty": COATS}
SIZES = ["XS", "S", "M", "L", "XL", "XXL"]


def care_icons(p):
    m = re.search(r"Péče: ([^<]*)", p["description"]["cs"])
    if not m or not re.search(r"Pereme|Čistíme", m.group(0)):
        return [], (m.group(1) if m else None)
    t, mat = m.group(1), " ".join(x["value"]["cs"] for x in p["parameters"] if x["name"]["cs"] == "Materiál")
    out = []
    if "ručně" in t or "vlnu" in t:
        out.append("hand")
    if re.search(r"bez aviváže|nepoužíváme aviváž", t) or "vlna" in mat or "kašmír" in mat:
        out.append("nobleach")
    if re.search(r"nežehlíme", t):
        out.append("noiron")
    elif re.search(r"len|bavlna|bavlněn|froté|denim", mat):
        out.append("ironlow")
    if re.search(r"rozloženém|vleže", t) or "vlna" in mat:
        out.append("nodry")
    return out, t


def care_note(p):
    m = re.search(r"Péče: ([^<]*)", p["description"]["cs"])
    me = re.search(r"Care: ([^<]*)", p["description"]["en"])
    return {"cs": m.group(1), "en": me.group(1)} if m and me else None


def material(p):
    par = next((x for x in p["parameters"] if x["name"]["cs"] == "Materiál"), None)
    if not par:
        return None
    if p["code"] == "TEX-05":
        return [{"name": {"cs": "Juta", "en": "Jute"}, "pct": 70}, {"name": {"cs": "Bavlna", "en": "Cotton"}, "pct": 30}]
    if " a " in par["value"]["cs"]:
        return None
    cap = lambda s: s[:1].upper() + s[1:]
    return [{"name": {"cs": cap(par["value"]["cs"]), "en": cap(par["value"]["en"])}, "pct": 100}]


def size_chart(p, spec):
    cols, base, step = spec
    sizes = [v["options"]["size"] for v in p["variants"] if "size" in v["options"]]
    rows = []
    for s in sizes:
        i = SIZES.index(s)
        rows.append([s] + [round(b + i * st) for b, st in zip(base, step)])
    return {"columns": [{"cs": c, "en": e} for c, e in cols], "rows": rows, "unit": "cm"}


def images(p, dept):
    hl = HL[p["code"]]
    garment = dept == "odevy"
    back = garment or p["defaultCategory"] in BAGS
    props, ref = (GARMENT_PROPS, "") if garment else PROPS[p["defaultCategory"]]
    name = p["name"]
    out = [
        {"role": "front", "file": f"{p['code']}-1.jpg", "caption": {"cs": "Zepředu", "en": "Front"}},
        {"role": "back" if back else "angle", "file": f"{p['code']}-2.jpg",
         "caption": {"cs": "Zezadu", "en": "Back"} if back else {"cs": "Z boku", "en": "Side"}},
        {"role": "macro", "file": f"{p['code']}-3.jpg", "caption": {"cs": hl[1], "en": hl[2]}},
        {"role": "scene", "file": f"{p['code']}-4.jpg", "caption": {"cs": "Ve výloze", "en": "In the window"},
         "props": props},
        {"role": "flatlay" if garment else "scale", "file": f"{p['code']}-5.jpg",
         "caption": {"cs": "Rozložené", "en": "Laid flat"} if garment else {"cs": "V měřítku", "en": "To scale"},
         **({} if garment else {"reference": ref})},
    ]
    if p["colorImages"]:
        for ip in p["imagePrompts"]:
            if ip["role"] == "color":
                key = ip["color"]
                col = next(v["options"]["color"] for v in p["variants"] if v["options"].get("color", {}).get("key") == key)
                out.append({"role": "color", "file": f"{p['code']}-c-{key}.jpg", "color": key, "hex": col["hex"],
                            "caption": {"cs": col["cs"], "en": col["en"]}})
    for im in out:
        im["alt"] = {l: f"{name[l]} – {im['caption'][l]}" for l in ("cs", "en")}
    return out


def main():
    cat = json.loads(PATH.read_text())
    dept_of = {c["indexName"]: c["parent"] for c in cat["categories"] if c["parent"]}
    for p in cat["products"]:
        dept = dept_of[p["defaultCategory"]]
        world = WORLD[dept]
        p["world"] = world
        p["images"] = images(p, dept)
        p["shots"] = [i["role"] for i in p["images"]]
        hl = HL[p["code"]]
        p["highlight"] = {
            "title": {"cs": hl[1], "en": hl[2]}, "text": {"cs": hl[3], "en": hl[4]},
            "label": {"cs": hl[1], "en": hl[2]}, "focus": [0.5, 0.5], "zoom": 2,
            "focusPrompt": hl[0],
        }
        mats = material(p)
        p["materials"] = mats
        icons, _ = care_icons(p)
        p["care"] = icons
        p["careNote"] = care_note(p)
        if p["defaultCategory"] in CHART:
            p["sizeChart"] = size_chart(p, CHART[p["defaultCategory"]])
            p["fitNote"] = {"cs": "Rozměry jsou míry hotového oděvu v centimetrech. Mezi dvěma velikostmi doporučujeme větší.",
                            "en": "Measurements are finished garment sizes in centimetres. Between two sizes, take the larger."}
            p.pop("dimensions", None)
        else:
            w, h, d, wt, vol, fc, fe = DIMS[p["code"]]
            p["dimensions"] = {"w": w, "h": h, "d": d, "weight": wt, "volume": vol,
                               "fits": {"cs": fc, "en": fe} if fc else None}
            p.pop("sizeChart", None)
    PATH.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n")
    print("enriched", len(cat["products"]), "products")


if __name__ == "__main__":
    main()
