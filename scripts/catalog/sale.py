#!/usr/bin/env python3
"""Turn the "Vyprodej" (custom1) products into real sales in data/catalog/catalog.json.

The Headless API exposes `price.discount` only for an active action price, not for `commonPrice`. So the former
common price becomes the regular `price` and the former price becomes an `actionPrice` valid from today.
Run after build_catalog.py (which regenerates catalog.json with commonPrice). Idempotent (products already converted are skipped). Then push the prices:

  python3 scripts/catalog/sale.py [--from 2026-12-11] [--to 2027-03-31]
  python3 scripts/catalog/import.py --step prices --only <printed codes>
"""
import argparse
import json
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[2] / "data" / "catalog" / "catalog.json"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="start", default="2026-12-11")
    ap.add_argument("--to", dest="end", default="2027-03-31")
    args = ap.parse_args()
    cat = json.loads(CATALOG.read_text())
    codes = []
    for p in cat["products"]:
        pr = p["pricing"]
        if "custom1" not in p.get("flags", []) or "commonPrice" not in pr:
            continue
        old = float(pr["price"])
        pr["actionPrice"], pr["price"] = pr["price"], pr.pop("commonPrice")
        pr["validFrom"], pr["validTo"] = args.start, args.end
        codes.append(p["code"])
        print(f'{p["code"]} {p["name"]["cs"]}: {pr["price"]} -> {pr["actionPrice"]} (-{round((1 - old / float(pr["price"])) * 100)} %)')
    CATALOG.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n")
    print("--only " + ",".join(codes))


if __name__ == "__main__":
    main()
