#!/usr/bin/env python3
"""Add the curated `pick` sentence ({cs, en}) to every product in data/catalog/catalog.json.

Texts live in pick_texts.py (written by hand). Idempotent: overwrites existing `pick`.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pick_texts import PICKS  # noqa: E402

PATH = Path(__file__).resolve().parents[2] / "data" / "catalog" / "catalog.json"


def main() -> int:
    data = json.loads(PATH.read_text(encoding="utf-8"))
    codes = [p["code"] for p in data["products"]]
    missing = [c for c in codes if c not in PICKS]
    extra = [c for c in PICKS if c not in codes]
    if missing or extra:
        print(f"missing: {missing} extra: {extra}")
        return 1
    bad = []
    for code, (cs, en) in PICKS.items():
        for lang, text in (("cs", cs), ("en", en)):
            n = len(text.split())
            if not 8 <= n <= 18:
                bad.append(f"{code} {lang}: {n} words")
    if bad:
        print("\n".join(bad))
        return 1
    for p in data["products"]:
        cs, en = PICKS[p["code"]]
        p["pick"] = {"cs": cs, "en": en}
    PATH.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"pick added to {len(codes)} products")
    return 0


if __name__ == "__main__":
    sys.exit(main())
