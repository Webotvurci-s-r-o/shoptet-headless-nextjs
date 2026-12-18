#!/usr/bin/env python3
"""Quality check of generated images (docs/design/image-spec.md) and contact sheets.

  python3 scripts/catalog/check_images.py [--group showcase] [--only TAS-03]   # prints flagged files
  python3 scripts/catalog/check_images.py --sheet tmp/shots/sheet-1.jpg --names TAS-03-2,TAS-03-3   # contact sheet
Checks: white corners (>=250), product colour vs packshot (dE < 8, back/angle/flatlay), macro fills the
frame (no whole product outline), OCR finds no text. Scenes and editorial images still need an eye (people, logos).
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "tmp" / "catalog-images"
EDIT = ROOT / "tmp" / "editorial-images"


def lab(rgb):
    c = np.asarray(rgb, dtype=float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.array([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])])


def product_colour(img):
    a = np.asarray(img.convert("RGB")).astype(int)
    d = 255 - a.min(axis=2)
    sat = a.max(axis=2) - a.min(axis=2)
    mask = (d > 60) | (sat > 40)  # skips white and the soft grey contact shadow
    if mask.mean() < 0.01:
        return None
    return lab(np.median(a[mask], axis=0))


def corners_ok(img):
    a = np.asarray(img.convert("RGB"))
    h, w = a.shape[:2]
    k = 24
    patches = [a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:]]
    return min(p.min(axis=2).mean() for p in patches) >= 250


def border_filled(img):
    a = np.asarray(img.convert("RGB")).astype(int)
    edge = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    return float((edge.min(axis=1) < 235).mean())


def ocr_words(path):
    r = subprocess.run(["tesseract", str(path), "-", "--psm", "11", "tsv"], capture_output=True, text=True)
    words = []
    for line in r.stdout.splitlines()[1:]:
        f = line.split("\t")
        if len(f) == 12 and f[11].strip() and float(f[10]) >= 80:
            t = f[11].strip()
            if sum(ch.isalpha() for ch in t) >= 4:
                words.append(t)
    return words


def check_product(code, n, role):
    path = OUT / f"{code}-{n}.jpg"
    img = Image.open(path)
    out = []
    if role != "macro" and role != "scene" and not corners_ok(img):
        out.append("corners-not-white")
    if role == "macro":
        f = border_filled(img)
        if f < 0.35:
            out.append(f"macro-shows-outline({f:.2f})")
    if role in ("back", "angle", "flatlay"):  # scale shots hold a second object: eyes only
        a, b = product_colour(Image.open(OUT / f"{code}-1.jpg")), product_colour(img)
        if a is not None and b is not None:
            de = float(np.sqrt(((a - b) ** 2).sum()))
            if de > 8:
                out.append(f"colour-dE={de:.1f}")
    words = ocr_words(path)
    if words:
        out.append("text:" + ",".join(words[:4]))
    return out


def sheet(names, dest, cols=6, cell=300):
    paths = []
    for n in names:
        p = OUT / f"{n}.jpg"
        paths.append((n, p if p.exists() else EDIT / f"{n}.jpg"))
    rows = (len(paths) + cols - 1) // cols
    canvas = Image.new("RGB", (cols * cell, rows * (cell * 3 // 4 + 18)), "white")
    d = ImageDraw.Draw(canvas)
    for i, (n, p) in enumerate(paths):
        if not p.exists():
            continue
        im = Image.open(p).convert("RGB")
        im.thumbnail((cell - 4, cell * 3 // 4))
        x, y = (i % cols) * cell, (i // cols) * (cell * 3 // 4 + 18)
        canvas.paste(im, (x + 2, y + 16))
        d.text((x + 4, y + 2), n, fill="black")
    Path(dest).parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dest, quality=80)
    print("sheet", dest, len(paths))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--sheet")
    ap.add_argument("--names")
    ap.add_argument("--cols", type=int, default=6)
    ap.add_argument("--cell", type=int, default=300)
    a = ap.parse_args()
    if a.sheet:
        sheet(a.names.split(","), a.sheet, a.cols, a.cell)
        return
    cat = json.loads((ROOT / "data/catalog/catalog.json").read_text())
    only = set(a.only.split(",")) if a.only else None
    flagged = 0
    checked = 0
    for p in cat["products"]:
        if only and p["code"] not in only:
            continue
        for im in p["images"]:
            if im["role"] in ("front", "color"):
                continue
            n = int(im["file"].split("-")[-1].split(".")[0])
            if not (OUT / im["file"]).exists():
                continue
            checked += 1
            problems = check_product(p["code"], n, im["role"])
            if problems:
                flagged += 1
                print(f"{p['code']}-{n} [{im['role']}]: {'; '.join(problems)}")
    print(f"checked {checked}, flagged {flagged}")


if __name__ == "__main__":
    main()
