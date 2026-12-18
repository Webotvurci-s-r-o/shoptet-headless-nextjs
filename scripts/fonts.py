#!/usr/bin/env python3
"""Build the self-hosted web fonts in src/fonts/ from the Google Fonts variable sources (OFL).

Why: next/font/google ships every axis at full range and splits latin / latin-ext into two files, so a Czech page
needs both (185 kB for one display family). Here each family is one woff2, axes pinned to what the CSS uses and glyphs
cut to Latin + Latin-1 + Latin Extended-A (all of Czech/Slovak/Polish/German) + punctuation.

Usage (needs fontTools + brotli):
  python3 scripts/fonts.py <dir>   # <dir>/Newsreader.ttf = Newsreader[opsz,wght].ttf, <dir>/Newsreader-Italic.ttf = Newsreader-Italic[opsz,wght].ttf, <dir>/Archivo.ttf = Archivo[wdth,wght].ttf
Sources: https://github.com/google/fonts/tree/main/ofl/newsreader and .../ofl/archivo (design v5 "Doma")
Output goes to src/fonts/ and is committed; rerun only when the CSS starts using another weight or width.
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

# Space..~, Latin-1, Latin Extended-A, combining marks (incl. caron), spacing modifiers, punctuation,
# euro, numero, trade mark, arrows, minus, division slash, infinity, approx, check mark, replacement char.
UNICODES = (
    "U+0020-007E,U+00A0-00FF,U+0100-017F,U+0192,U+0218-021B,U+02C6-02C7,U+02D8-02DD,U+0300-030C,"
    "U+2000-206F,U+20AC,U+2116,U+2122,U+2190-2193,U+2212,U+2215,U+221E,U+2248,U+2713,U+FEFF,U+FFFD"
)
# Lean set: kerning, marks (caron/ring placement for Czech), basic ligatures, tabular/proportional figures.
KEEP_FEATURES = ["kern", "liga", "mark", "mkmk", "ccmp", "locl", "tnum", "pnum"]

FONTS = [
    # Display (H1, H2, product title, prices): opsz pinned to 72 (the display cut), wght 300-400 (300 display, 350 head; heavier requests clamp to 400).
    ("Newsreader.ttf", "newsreader-display.woff2", {"opsz": 72, "wght": (300, 400)}),
    # Italic of the same cut (quotes only, static wght 300): a real italic, never a synthesized oblique.
    ("Newsreader-Italic.ttf", "newsreader-italic.woff2", {"opsz": 72, "wght": 300}),
    # UI and wide headlines: wdth 100-125 (125 for headlines over photos), wght 300-600 (700 renders as 600).
    ("Archivo.ttf", "archivo-text.woff2", {"wdth": (100, 125), "wght": (300, 600)}),
]


def build(src: Path, out: Path, axes: dict) -> None:
    # Subset the variable font first, then pin the axes (instancing first trips fontTools' lazy gvar).
    font = TTFont(src)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = KEEP_FEATURES
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6]  # keep copyright/licence-relevant names, drop the rest
    opts.notdef_outline = True
    opts.hinting = False
    opts.desubroutinize = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=subset.parse_unicodes(UNICODES))
    sub.subset(font)
    font = instancer.instantiateVariableFont(font, axes, updateFontNames=False)
    font.flavor = "woff2"
    font.save(out)
    print(f"{out.name}: {out.stat().st_size / 1024:.1f} kB")


def main() -> None:
    src_dir = Path(sys.argv[1])
    out_dir = Path(__file__).resolve().parent.parent / "src" / "fonts"
    out_dir.mkdir(exist_ok=True)
    for src, out, axes in FONTS:
        if (src_dir / src).exists():  # allow rebuilding a single face
            build(src_dir / src, out_dir / out, axes)


if __name__ == "__main__":
    main()
