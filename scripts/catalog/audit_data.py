#!/usr/bin/env python3
"""Consistency audit of data/catalog/catalog.json (description x parameters x name x dimensions x copy).

  python3 scripts/catalog/audit_data.py            # automatic checks (exit 1 on findings)
  python3 scripts/catalog/audit_data.py --dump     # compact text dump of every product for manual reading
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAT = json.loads((ROOT / "data" / "catalog" / "catalog.json").read_text())
REVIEWS = json.loads((ROOT / "data" / "catalog" / "reviews.json").read_text())
TAG = re.compile(r"<[^>]+>")


def txt(h):
    return TAG.sub(" ", h).replace("&amp;", "&")


def blob(p, lang):
    parts = [p["name"][lang], p["shortDescription"][lang], txt(p["description"][lang]),
             (p.get("pick") or {}).get(lang, ""), ((p.get("highlight") or {}).get("text") or {}).get(lang, "")]
    return " ".join(parts)


def dump():
    for p in CAT["products"]:
        d = p.get("dimensions") or {}
        print(f"## {p['code']} | {p['name']['cs']} | {p['defaultCategory']} | {p['pricing'].get('price')} | flags {p['flags']}")
        print("  short:", p["shortDescription"]["cs"])
        print("  desc :", txt(p["description"]["cs"]))
        print("  par  :", "; ".join(f"{x['name']['cs']}={x['value']['cs']}" for x in p["parameters"]))
        print("  mat  :", p.get("materials"), "| dims:", {k: v for k, v in d.items() if k != "fits"}, "| fits:", (d.get("fits") or {}).get("cs"))
        print("  hl   :", (p.get("highlight") or {}).get("text", {}).get("cs"), "| pick:", (p.get("pick") or {}).get("cs"))
        print("  care :", p.get("careNote", {}).get("cs"), "| fit:", p.get("fitNote", {}).get("cs") if p.get("fitNote") else None)
        rv = [r for r in REVIEWS if r.get("product") == p["code"]]
        for r in rv:
            print("  rev  :", r.get("rating"), r.get("text"))


def check():
    out = []
    for p in CAT["products"]:
        c = p["code"]
        cs, en = blob(p, "cs"), blob(p, "en")
        d = p.get("dimensions") or {}
        pars = {x["name"]["cs"]: x["value"]["cs"] for x in p["parameters"]}
        mat = pars.get("Materiál", "").lower()
        # sizes in text vs dimensions
        mentions = list(re.finditer(r"(\d+)\s*[×x]\s*(\d+)(?:\s*[×x]\s*(\d+))?\s*cm", cs))
        have = [x for x in (d.get("w"), d.get("h"), d.get("d")) if x]
        fits = (d.get("fits") or {}).get("cs", "")

        def near(n):  # exact, or within 15 % (handles, rim); the other mentions may be accessories
            return any(h * 0.85 <= n <= h for h in have)
        # flag only when no size mention in the copy matches the dimensions
        for m in mentions[:1] if not any(
                {int(g) for g in x.groups() if g} & set(have) or re.search(x.group(0)[:5], fits)
                or all(near(int(g)) for g in x.groups() if g) for x in mentions) else []:
            nums = {int(g) for g in m.groups() if g}
            if d:
                out.append((c, f"size '{m.group(0)}' in text, dims {d.get('w')}x{d.get('h')}x{d.get('d')}, fits '{fits}'"))
        # material word in text vs parameter
        for w, key in (("mosaz", "mosaz"), ("len", "len"), ("vlna", "vln"), ("kůže", "kůž"), ("bavlna", "bavl")):
            pass
        if mat and not any(mat.split()[-1][:4] in t.lower() for t in [cs]):
            out.append((c, f"material '{mat}' not mentioned in copy"))
        if re.search(r"mosaz(?!\w*\s+(spon|zapín|karabin))", cs.lower()) and "mosaz" not in mat and "karabin" not in cs.lower() and "spon" not in cs.lower():
            out.append((c, "text says brass, parameter says " + mat))
        # care text vs material / type
        care = (p.get("careNote") or {}).get("cs", "").lower()
        if "mikrovln" in care and re.search(r"sítk|\bkov|nerez", cs.lower()):
            out.append((c, "microwave care on a product with metal parts"))
        if "ručně foukan" in care and "ručně foukan" not in cs.lower().replace(care, ""):
            out.append((c, "hand-blown glass care note on ordinary glass"))
        if "nežehlíme potisk" in care and "potisk" not in cs.lower().replace(care, ""):
            out.append((c, "print care note without a print"))
        if (re.search(r"\bvlněn", cs.lower()) or re.search(r"\bvln", mat)) and "pereme na" in care and "30" not in care and "ručně" not in care:
            out.append((c, "wool washed above 30 C"))
        if "myčce" in care and any(w in mat for w in ("vlna", "len", "bavlna", "kůže", "useň", "dřev", "ořech", "dub", "plátno")):
            out.append((c, "dishwasher care on a non-dishwasher material"))
        # CS/EN number parity
        ncs = sorted(re.findall(r"\d+", cs))
        nen = sorted(re.findall(r"\d+", en))
        if ncs != nen:
            out.append((c, f"numbers differ cs {ncs} / en {nen}"))
        # sale consistency
        pr = p["pricing"]
        if bool({"custom1", "action"} & set(p["flags"])) != ("actionPrice" in pr or "commonPrice" in pr):
            out.append((c, "sale flag vs pricing mismatch"))
        # leftovers
        for t, lang in ((cs, "cs"), (en, "en")):
            t0 = t.replace(p["name"][lang], "")  # product names may repeat a word ("vesta vesta")
            if re.search(r"\b(\w{3,})\s+\1\b", t0.lower()):
                out.append((c, "repeated word: " + re.search(r"\b(\w{3,})\s+\1\b", t0.lower()).group(0)))
            if "  " in p["shortDescription"]["cs"] or "{" in t or "TODO" in t:
                out.append((c, "leftover markup"))
        if d.get("weight") and d["weight"] < 1:
            out.append((c, "tiny weight"))
    for r in REVIEWS:
        p = next((x for x in CAT["products"] if x["code"] == r.get("product")), None)
        if not p:
            out.append((r.get("product"), "review for unknown product"))
    for c, m in out:
        print(f"{c}: {m}")
    return 1 if out else 0


if __name__ == "__main__":
    if "--dump" in sys.argv:
        dump()
    else:
        sys.exit(check())
