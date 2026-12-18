#!/usr/bin/env python3
"""Idempotent import of data/catalog/reviews.json into the dev shop (POST /api/reviews/products).

  python3 scripts/catalog/reviews.py [--dry-run]

A review is identified by (product guid, author name, text); existing ones are skipped. Product guids come from
data/catalog/state.json. Reviews are created authorized and visible. Writes go to the dev shop only.
"""
import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import rest  # noqa: E402

DATA = ROOT / "data" / "catalog"


def call(method, path, body=None, ok=(200, 201)):
    for attempt in range(20):
        st, h, j, _ms = rest.call(method, path, body)
        if st in ok:
            if int((h.get("X-RateLimit-Bucket-Filling") or "0/200").split("/")[0]) > 150:
                time.sleep(3)
            return j
        if st in (423, 429, 500, 502, 503, 504):
            time.sleep(int(h.get("Retry-After") or 2 * (attempt + 1)))
            continue
        raise RuntimeError(f"{method} {path} -> {st} {json.dumps(j, ensure_ascii=False)[:500]}")
    raise RuntimeError(f"{method} {path} failed after retries")


def existing(by_author=None):
    """Set of (product guid, author, text); optionally fills by_author[(guid, author)] = (review guid, text)."""
    seen, page = set(), 1
    while True:
        d = call("GET", f"/api/reviews/products?itemsPerPage=100&page={page}")["data"]
        for r in d["reviews"]:
            seen.add((r["productGuid"], r["fullName"], r["description"]))
            if by_author is not None:
                by_author[(r["productGuid"], r["fullName"])] = (r["id"], r["description"])
        if page >= d["paginator"]["pageCount"]:
            return seen
        page += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    guids = {c: p["guid"] for c, p in json.loads((DATA / "state.json").read_text())["products"].items()}
    reviews = json.loads((DATA / "reviews.json").read_text())
    by_author = {}
    seen = existing(by_author)
    created = skipped = updated = 0
    for r in reviews:
        guid = guids[r["product"]]
        if (guid, r["name"], r["text"]) in seen:
            skipped += 1
            continue
        old = by_author.get((guid, r["name"]))
        if old and old[1] != r["text"]:  # same author, edited text: PATCH the existing review
            if args.dry_run:
                print("[dry] would update", r["product"], r["name"])
            else:
                call("PATCH", f"/api/reviews/products/{old[0]}", {"data": {"description": r["text"]}})
            updated += 1
            continue
        body = {"data": {"productGuid": guid, "date": r["date"], "fullName": r["name"], "description": r["text"],
                         "rating": r["rating"], "authorized": True, "visible": True}}
        if args.dry_run:
            print("[dry] would create", r["product"], r["name"], r["rating"])
        else:
            call("POST", "/api/reviews/products", body)
        created += 1
    print(f"created {created}, updated {updated}, skipped {skipped}")


if __name__ == "__main__":
    main()
