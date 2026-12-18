#!/usr/bin/env python3
"""Build src/lib/search/catalog-text.json: extra searchable text per product (Czech),
keyed by product name. Local data only (data/catalog/catalog.json), no API calls.
Run after build_catalog.py / enrich_catalog.py."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
catalog = json.loads((ROOT / "data/catalog/catalog.json").read_text())
cats = {c["indexName"]: c for c in catalog["categories"]}


def chain(index_name):
    names = []
    while index_name:
        c = cats.get(index_name)
        if not c:
            break
        names.append(c["name"]["cs"])
        index_name = c["parent"]
    return names


out = {}
variants_out = {}
for p in catalog["products"]:
    parts = [p["code"], p["shortDescription"]["cs"]]
    parts += [m["name"]["cs"] for m in p.get("materials") or []]
    parts += [x["value"]["cs"] for x in p.get("parameters") or []]
    for v in p.get("variants", []):
        color = v.get("options", {}).get("color")
        if isinstance(color, dict):
            parts.append(color["cs"])
    for key in {p["defaultCategory"], *p.get("categories", [])}:
        parts += chain(key)
    variants_out[p["name"]["cs"]] = {
        "code": p["code"],
        "variants": [
            {
                "code": v["code"],
                **(
                    {"color": {"key": c["key"], "cs": c["cs"], "en": c["en"]}}
                    if isinstance(c := v.get("options", {}).get("color"), dict)
                    else {}
                ),
            }
            for v in p.get("variants", [])
        ],
    }
    out[p["name"]["cs"]] = " ".join(dict.fromkeys(parts))

target = ROOT / "src/lib/search/catalog-text.json"
target.write_text(json.dumps(out, ensure_ascii=False, indent=0, sort_keys=True) + "\n")
print(f"{len(out)} products, {target.stat().st_size} bytes")

vtarget = ROOT / "src/lib/search/catalog-variants.json"
vtarget.write_text(json.dumps(variants_out, ensure_ascii=False, indent=0, sort_keys=True) + "\n")
print(f"{len(variants_out)} products with variants, {vtarget.stat().st_size} bytes")
