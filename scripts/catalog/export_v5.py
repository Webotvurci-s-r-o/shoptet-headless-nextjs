#!/usr/bin/env python3
"""Exports v5 photos from tmp/editorial-images/v5/ (picked, all candidates accepted) to public/editorial/v5/ (webp + avif,
two widths) and copies the source JPGs to public/editorial/shoptet-src/v5/. Wide scenes also get a 4:5 mobile crop.
Idempotent."""
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "tmp" / "editorial-images" / "v5"
OUT = ROOT / "public" / "editorial" / "v5"
SRC_OUT = ROOT / "public" / "editorial" / "shoptet-src" / "v5"
CROP_X = {"corner-desk-wide": 0.58, "corner-table-wide": 0.40, "corner-reading-wide": 0.55, "about": 0.35,
          "scene-odchod": 0.55, "scene-satnik": 0.50}  # horizontal centre of the 4:5 crop (share of the width)


def save(img, name, widths):
    for w in widths:
        im = img if w >= img.width else img.resize((w, round(img.height * w / img.width)), Image.LANCZOS)
        suffix = "" if w == widths[0] else f"-{w}"
        im.save(OUT / f"{name}{suffix}.webp", "WEBP", quality=80, method=6)
        im.save(OUT / f"{name}{suffix}.avif", "AVIF", quality=55)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    SRC_OUT.mkdir(parents=True, exist_ok=True)
    for src in sorted(SRC.glob("*.jpg")):
        name = src.stem
        shutil.copy(src, SRC_OUT / src.name)
        img = Image.open(src).convert("RGB")
        if name in CROP_X:
            save(img, name, [2560, 1280])
            w = img.height * 4 // 5
            x = min(max(round(img.width * CROP_X[name] - w / 2), 0), img.width - w)
            save(img.crop((x, 0, x + w, img.height)), name.replace("-wide", "") + "-tall", [1280, 640])
        elif name.startswith("header-"):
            save(img, name, [2048, 1024])
        else:
            save(img, name, [1152, 576])
        print(name, img.size)


if __name__ == "__main__":
    main()
