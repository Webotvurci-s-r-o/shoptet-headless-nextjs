#!/usr/bin/env python3
"""Bounding box of the product in every catalog packshot -> data/catalog/silhouettes.json.

Packshots are 4:3 on a near-white background. A pixel counts as product when it is darker than
THRESH in any channel; rows/columns with fewer than MIN_HITS such pixels are ignored (JPEG noise,
faint floor shadow). Boxes are normalised 0..1: [left, top, right, bottom].

Usage: python3 scripts/catalog/silhouettes.py [images_dir]   (default: tmp/catalog-images, falls back to the main checkout)
"""
import json
import os
import sys

from PIL import Image

THRESH = 232
MIN_HITS = 3
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "tmp", "catalog-images")
OUT = os.path.join(ROOT, "data", "catalog", "silhouettes.json")


def box(path):
    im = Image.open(path).convert("RGB")
    im.thumbnail((400, 300))
    w, h = im.size
    px = im.load()
    cols = [0] * w
    rows = [0] * h
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if min(r, g, b) < THRESH:
                cols[x] += 1
                rows[y] += 1
    xs = [x for x, c in enumerate(cols) if c >= MIN_HITS]
    ys = [y for y, c in enumerate(rows) if c >= MIN_HITS]
    if not xs or not ys:
        return None
    return [round(xs[0] / w, 3), round(ys[0] / h, 3), round((xs[-1] + 1) / w, 3), round((ys[-1] + 1) / h, 3)]


out = {}
for name in sorted(os.listdir(SRC)):
    if name.lower().endswith(".jpg"):
        b = box(os.path.join(SRC, name))
        if b:
            out[name] = b
with open(OUT, "w") as f:
    json.dump(out, f, indent=0, separators=(",", ":"))
    f.write("\n")
print(f"{len(out)} boxes -> {OUT}")
