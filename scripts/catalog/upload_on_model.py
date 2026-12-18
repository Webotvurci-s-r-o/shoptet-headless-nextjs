#!/usr/bin/env python3
"""IMG-6: uploads the v5 on-model photos (public/editorial/shoptet-src/v5/<code>-6.jpg, served by the live site) as the
last image of 10 products, and registers them as `onmodel` shots in data/catalog/catalog.json (the PDP pairs gallery
images with catalog shots by the description "<name> – Na postavě"). All products are single-colour (size axis only),
so no variant images are touched. Idempotent: a product that already has an image described "… – Na postavě" is skipped.

  python3 scripts/catalog/upload_on_model.py            # dry-run (default)
  python3 scripts/catalog/upload_on_model.py --apply    # POST to the dev shop 656562 + update catalog.json and state.json
"""
import argparse
import json
import sys
import time
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import rest  # noqa: E402

CATALOG = ROOT / "data" / "catalog" / "catalog.json"
STATE = ROOT / "data" / "catalog" / "state.json"
SRC = ROOT / "public" / "editorial" / "shoptet-src" / "v5"
CODES = ["SVE-02", "SVE-03", "SVE-04", "SVE-06", "TRK-01", "TRK-03", "TRK-04", "KAL-01", "KAL-02", "KAL-03"]
MEN = {"SVE-02", "SVE-06", "TRK-03", "TRK-04", "KAL-02"}  # who wears it (see V5_ONMODEL in generate_images.py)
SUFFIX = {"cs": "Na postavě", "en": "On model"}


def call(method, path, body=None, ok=(200, 201, 202)):
    for attempt in range(10):
        st, h, j, _ = rest.call(method, path, body)
        if st in ok:
            return j
        if st in (423, 429, 500, 502, 503, 504):
            time.sleep(int(h.get("Retry-After") or 2 * (attempt + 1)))
            continue
        raise RuntimeError(f"{method} {path} -> {st} {json.dumps(j, ensure_ascii=False)[:400]}")
    raise RuntimeError(f"{method} {path} failed after retries")


def backdrop(path):
    """Top and bottom colour of the photo's backdrop, sampled from the side edges (as for the older on-model shots)."""
    im = Image.open(path).convert("RGB")
    w, h = im.size

    def avg(y0, y1):
        px = [im.getpixel((x, y)) for y in range(y0, y1, 4) for x in list(range(0, 8)) + list(range(w - 8, w))]
        return "#" + "".join(f"{round(sum(p[i] for p in px) / len(px)):02x}" for i in range(3))

    return {"top": avg(int(h * 0.02), int(h * 0.12)), "bottom": avg(int(h * 0.88), int(h * 0.98))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="write to Shoptet and the local catalog (default is dry-run)")
    ap.add_argument("--base-url", default="https://headless.webotvurci.com/editorial/shoptet-src/v5")
    ap.add_argument("--only", nargs="*", default=[])
    args = ap.parse_args()
    cat = json.loads(CATALOG.read_text())
    state = json.loads(STATE.read_text())
    done = []
    for code in CODES:
        if args.only and code not in args.only:
            continue
        p = next(x for x in cat["products"] if x["code"] == code)
        guid = state["products"][code]["guid"]
        desc = f"{p['name']['cs']} – {SUFFIX['cs']}"
        src = SRC / f"{code}-6.jpg"
        cur = call("GET", f"/api/products/{guid}?include=images")["data"].get("images") or []
        if any((i.get("description") or "").strip() == desc for i in cur):
            print(f"{code}: already uploaded ({len(cur)} images), skip")
            done.append(code)
            continue
        prio = max([i["priority"] for i in cur] or [0]) + 1
        body = {"data": {"images": [{"sourceUrl": f"{args.base_url}/{code}-6.jpg", "description": desc, "priority": prio}]}}
        print(f"{code}: {len(cur)} images -> POST priority {prio}, '{desc}'")
        if not args.apply:
            continue
        call("POST", f"/api/products/{guid}/images/shop", body)
        got = len(cur)
        for _ in range(40):
            time.sleep(3)
            got = len(call("GET", f"/api/products/{guid}?include=images")["data"].get("images") or [])
            if got > len(cur):
                break
        if got <= len(cur):
            print(f"  FAIL {code}: image did not appear")
            continue
        done.append(code)
    if not args.apply:
        print("dry-run: nothing written (use --apply)")
        return
    # catalog shot, so the PDP recognises the photo (role, caption, backdrop, model caption)
    for code in done:
        p = next(x for x in cat["products"] if x["code"] == code)
        if any(i["file"] == f"{code}-6.jpg" for i in p["images"]):
            continue
        p["images"].append({
            "role": "onmodel", "file": f"{code}-6.jpg", "bg": backdrop(SRC / f"{code}-6.jpg"),
            "caption": dict(SUFFIX),
            "alt": {l: f"{p['name'][l]} – {SUFFIX[l]}" for l in ("cs", "en")},
            "model": {"heightCm": 182 if code in MEN else 172, "size": "M"},
        })
    CATALOG.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n")
    state.setdefault("onModel", {}).update({c: f"{c}-6.jpg" for c in done})
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
    print("done:", ", ".join(done))


if __name__ == "__main__":
    main()
