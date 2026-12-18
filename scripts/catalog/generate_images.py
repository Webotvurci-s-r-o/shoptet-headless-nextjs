#!/usr/bin/env python3
"""Generates catalog and editorial images with the OpenAI Images API (spec: docs/design/image-spec.md).

Product shots 2-5 are image edits of the packshot <code>-1.jpg (so the product stays identical); editorial images
are multi-reference edits. Output: tmp/catalog-images/<code>-<n>.jpg and tmp/editorial-images/<name>.jpg.
Existing files are skipped, so reruns are idempotent. Cost per call is appended to tmp/gen-cost.jsonl.
The API key is read from .env.local and never printed.

  python3 scripts/catalog/generate_images.py --dry-run
  python3 scripts/catalog/generate_images.py --group showcase --limit 4
  python3 scripts/catalog/generate_images.py --only TAS-03-3,hero-odevy-wide
  python3 scripts/catalog/generate_images.py --legacy-only TRK-01   # old text-to-image packshots
Groups: onmodel (4 garments x 2 candidates, people allowed), showcase (20 shop-window products x shots 2-5), hero, corners, blog, deptheaders, subheaders, misc, products (rest).
"""
import argparse
import base64
import json
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "catalog"
OUT = ROOT / "tmp" / "catalog-images"
EDIT_OUT = ROOT / "tmp" / "editorial-images"
LEDGER = ROOT / "tmp" / "gen-cost.jsonl"
URL_GEN = "https://api.openai.com/v1/images/generations"
URL_EDIT = "https://api.openai.com/v1/images/edits"
PRICE_IN, PRICE_OUT = 5.0 / 1e6, 30.0 / 1e6  # USD per token (text input, image output)
CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem")
LOCK = threading.Lock()
TOTAL = {"in": 0, "out": 0, "images": 0, "fail": 0}

KEEP = ("Use the product in the reference image exactly as it is: same shape, colour, material, stitching and hardware. "
        "Do not redesign it. ")
END = ("Pure seamless white background (#ffffff), soft diffuse studio light, soft natural contact shadow, sharp focus, "
       "neutral true-to-life colours, 4:3 landscape frame, no text, no logos, no people, no hands.")
HUE = {"wear": "lilac", "acc": "sky blue", "home": "sage green", "table": "apricot", "desk": "pink"}
STYLE = ("Editorial still life photograph for a premium shop window, objects on simple matte pastel pedestals, single soft "
         "spotlight from above with visible light falloff, gentle long shadows, crisp focus, photorealistic, 35mm. "
         "No people, no hands, no text, no logos, no brand marks. ")
SAME = "Every product must look exactly like its reference image (same shape, colour, material), fully visible and unobstructed. "

DEPTS = {"odevy": "clothing", "doplnky": "accessories", "domov": "home textiles, scents and ceramics",
         "stul-a-kuchyne": "tableware and kitchen tools", "psaci-stul": "stationery and desk accessories"}
DEPT_WORLD = {"odevy": "wear", "doplnky": "acc", "domov": "home", "stul-a-kuchyne": "table", "psaci-stul": "desk"}
KEYS = {  # key products per department (first 3 = hero and header references)
    "odevy": ["SVE-01", "BUN-01", "KAL-01", "TRK-02"], "doplnky": ["TAS-01", "TAS-03", "SAT-03", "SPE-07"],
    "domov": ["TEX-02", "TEX-01", "KER-01", "SVI-01"], "stul-a-kuchyne": ["NAD-02", "NAD-01", "KUC-01", "NAD-06"],
    "psaci-stul": ["PSA-05", "PSA-04", "PSA-06", "ZAP-02"]}
SHOWCASE = [c for v in KEYS.values() for c in v]
CORNERS = {
    "desk": (["PSA-05", "PSA-04", "PSA-06", "ZAP-02", "PSA-07"],
             "A calm desk corner at dusk with the five objects from the references (desk lamp, leather desk mat, oak organiser, "
             "cloth-bound notebook, brass paperweight), pastel pink wall, one warm lamp light."),
    "table": (["NAD-02", "NAD-01", "KUC-01", "NAD-06"],
              "A set Sunday table with the four objects from the references (stoneware mug, porcelain plate, walnut board, "
              "glass carafe), linen tablecloth, morning window light, pastel apricot wall."),
    "reading": (["TEX-02", "TEX-01", "KER-01", "SVI-01"],
                "A cosy reading corner with the four objects from the references (wool throw, linen cushion, stoneware vase, "
                "soy candle), the edge of an armchair, evening light, pastel sage-green wall.")}
BLOG = {  # article key -> (reference products, prompt from the article)
    "merino": (["SVE-01", "SAT-01"], "a folded knit jumper and a woollen hat on one matte pedestal, pastel dusty-blue backdrop"),
    "ceramics": (["KER-01", "KER-04"], "a stoneware vase and a bowl side by side on one matte pedestal, pastel terracotta backdrop"),
    "homeoffice": (["PSA-05", "ZAP-02", "PSA-03"], "a desk lamp, a notebook and a pen stand on one matte pedestal, pastel sage-green backdrop"),
    "linen": (["TRK-02", "TEX-04", "TEX-01"], "a folded linen shirt, linen bedding and a linen cushion on one matte pedestal, pastel warm-sand backdrop"),
    "gifts": (["SVI-01", "ZAP-01", "KER-05"], "a candle in glass, a small notebook and a ceramic key dish on one matte pedestal, pastel blush-pink backdrop"),
    "brand": (["KER-01", "NAD-02", "KER-04"], "olive-glazed stoneware pieces on one matte pedestal, pastel olive-green backdrop"),
}


def read_key():
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("OPENAI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("OPENAI_API_KEY missing in .env.local")


def pack(code):
    return OUT / f"{code}-1.jpg"

ONMODEL = {  # code -> (garment as worn, fit/styling); on-model shots are edits of the packshot, saved as <code>-6<a|b>.jpg
    "BUN-01": ("the wool coat buttoned up, hem and sleeve ends clearly visible", "worn open-collar over simple dark trousers"),
    "SVE-01": ("the merino crew-neck sweater, hem and sleeve ends clearly visible", "worn with simple dark trousers"),
    "TRK-02": ("the linen shirt buttoned, sleeves and hem clearly visible", "worn untucked with simple dark trousers"),
    "TRK-05": ("the ruffle blouse, ruffles clearly visible", "worn tucked into simple dark trousers"),
}
ONMODEL_END = ("Full-length standing photograph of a woman (about 172 cm tall, relaxed natural pose, arms along the body) "
               "wearing {garment}, {style}. Whole figure from head to shoes in frame, centred, filling about 80% of the frame "
               "height. Her face may be cropped or turned away, no strong expression. Realistic human proportions, natural hands. "
               "Seamless light warm-grey studio backdrop, soft diffuse light, soft contact shadow, sharp focus, neutral true-to-life "
               "colours, 3:4 portrait frame, no text, no logos, no brand marks, no props.")


def onmodel_jobs(catalog):
    for code, (garment, style) in ONMODEL.items():
        for k in ("a", "b"):
            yield {"name": f"{code}-6{k}", "path": OUT / f"{code}-6{k}.jpg", "refs": [pack(code)], "size": "1152x1536",
                   "prompt": KEEP + ONMODEL_END.format(garment=garment, style=style), "group": "onmodel"}


def product_jobs(catalog):
    """Yield dicts: name, path, prompt, refs, size, group."""
    for p in catalog["products"]:
        code, nm = p["code"], p["name"]["en"].lower()
        mat = next((x["value"]["en"] for x in p["parameters"] if x["name"]["en"] == "Material"), "the material")
        by = {i["role"]: i for i in p["images"]}
        hl = p["highlight"]
        hue = HUE[p["world"]]
        group = "showcase" if code in SHOWCASE else "products"
        prompts = {
            "back": f"Show the same {nm} from the back, centred, filling about 55% of the frame width, the same lighting as the reference. " + END,
            "angle": f"Show the same {nm} from a three-quarter side angle, centred, filling about 55% of the frame width, the same lighting as the reference. " + END,
            "macro": (f"Extreme close-up macro of the {hl['focusPrompt']} of this {nm}. The detail fills the whole frame, shallow depth of "
                      f"field, the material texture ({mat}) is clearly visible, raking soft light from the upper left. Only the product, "
                      f"no background visible except a sliver of white. " + END),
            "scene": (f"Place this exact {nm} on a simple matte {hue} pastel pedestal in a calm still life, a soft single spotlight from "
                      f"above with gentle falloff, pastel {hue} wall, {by['scene']['props']}, long soft shadow. Premium shop-window mood, "
                      f"photorealistic, 35mm, 4:3 landscape, the product clearly the hero, no text, no logos, no people, no hands."),
            "scale": (f"Show this {nm} next to {by.get('scale', {}).get('reference', '')} for scale, both standing on a white surface, front "
                      f"view, both fully in frame, the reference object plain and unbranded. " + END),
            "flatlay": (f"Top-down flat lay of this {nm}, laid perfectly flat and symmetrical, sleeves straight, centred, filling about 70% "
                        f"of the frame. " + END),
        }
        for role, n in (("back", 2), ("angle", 2), ("macro", 3), ("scene", 4), ("scale", 5), ("flatlay", 5)):
            if role not in by:
                continue
            yield {"name": f"{code}-{n}", "path": OUT / f"{code}-{n}.jpg", "refs": [pack(code)], "size": "1536x1152",
                   "prompt": KEEP + prompts[role], "group": group, "role": role}


def editorial_jobs(catalog):
    cats = {c["indexName"]: c for c in catalog["categories"]}
    subs_of = {}
    for c in catalog["categories"]:
        if c["parent"]:
            subs_of.setdefault(c["parent"], []).append(c["indexName"])
    prod_by_sub = {}
    for p in catalog["products"]:
        prod_by_sub.setdefault(p["defaultCategory"], []).append(p["code"])

    def job(name, group, refs, prompt, size):
        return {"name": name, "path": EDIT_OUT / f"{name}.jpg", "refs": [pack(c) for c in refs], "size": size,
                "prompt": prompt, "group": group}

    for d, label in DEPTS.items():
        hue = HUE[DEPT_WORLD[d]]
        base = (STYLE + f"A night shop window, deep night-blue backdrop (#16173a), three {label} products from the references on "
                f"matte pedestals of three different heights, each lit by a soft cone of {hue} light from above, faint reflection streak "
                f"on the glass. " + SAME)
        yield job(f"hero-{d}-wide", "hero", KEYS[d][:3], base + "Wide 21:9 panorama. Leave the left 40% of the frame calm and dark for the headline.", "2048x880")
        yield job(f"hero-{d}-tall", "hero", KEYS[d][:3], base + "Portrait 4:5 frame. Leave the top 45% of the frame calm and dark for the headline.", "1280x1600")
    for k, (refs, text) in CORNERS.items():
        base = STYLE + text + " Every object whole and not overlapping, so each can be marked with a hotspot. " + SAME
        yield job(f"corner-{k}-wide", "corners", refs, base + "Landscape 3:2 frame.", "2048x1360")
        yield job(f"corner-{k}-tall", "corners", refs, base + "Portrait 4:5 frame.", "1280x1600")
    for key, (refs, text) in BLOG.items():
        yield job(f"blog-{key}", "blog", refs, STYLE + f"{text[0].upper()}{text[1:]}, 3:2 landscape. " + SAME, "1536x1024")
    for d, label in DEPTS.items():
        wash = HUE[DEPT_WORLD[d]]
        yield job(f"header-{d}", "deptheaders", KEYS[d][:3],
                  STYLE + f"The three {label} products from the references arranged as a small window display, pastel {wash} backdrop, "
                  f"light from the upper right, 3:2 landscape, calm empty space on the left. " + SAME, "1536x1024")
    for d, subs in subs_of.items():
        wash = HUE[DEPT_WORLD[d]]
        for s in subs:
            codes = prod_by_sub[s][:3]
            yield job(f"header-{s}", "subheaders", codes,
                      STYLE + f"The products from the references arranged as a small window display, pastel {wash} backdrop, light from "
                      f"the upper right, 3:2 landscape, calm empty space on the left. " + SAME, "1536x1024")
    yield {"name": "404", "path": EDIT_OUT / "404.jpg", "refs": [], "size": "1536x1024", "group": "misc",
           "prompt": STYLE + "An empty matte pedestal under a single spotlight in a dark night-blue window, nothing on it. 3:2 landscape."}
    yield {"name": "about", "path": EDIT_OUT / "about.jpg", "refs": [], "size": "1536x1024", "group": "misc",
           "prompt": STYLE + "A small shop window at night seen from the street, warm interior glow, abstract, no readable signs, no text. 3:2 landscape."}


# --- v4 "Zblízka" editorial (image-spec.md, section "v4 redakční"): daylight, real surfaces, close crops -------------
V4_OUT = EDIT_OUT / "v4"
V4_STYLE = (
    "Candid editorial photograph by a professional still-life photographer for a small independent homeware shop, "
    "shot on a full-frame camera with an {lens} lens at f/2.8, focus on {focus}, the rest falling off into soft natural blur. "
    "Soft overcast daylight from a window on the left, true neutral white balance, slightly cool, gentle contrast, "
    "muted low-saturation colours, no colour grading. Real surfaces with visible texture: {surface}. "
    "Relaxed, asymmetric composition, as if the photographer set the things down by hand a moment ago; objects cropped "
    "by the frame edges where natural, nothing lined up or centred. Natural uneven shadows, fine film grain, "
    "small real-life imperfections (a crease, a few crumbs or threads, faint wear on the wood). "
    "Strictly no pedestals, plinths, display blocks, shelves of props, spotlights, glow, light beams, seamless studio "
    "backdrop or pastel wall, no symmetrical arrangement, no plastic or CGI look. No people, no faces, no hands, "
    "no text, no letters, no logos, no labels. ")
V4_SAME = "The products from the reference images keep their exact shape, colour and material. "
OAK, LINEN, STONE, PAPER = ("a worn pale oak table top", "rumpled undyed linen", "a pale limestone ledge", "plain off-white paper")
V4_PAGES = {  # id -> (refs, subject, focus, surface); 3:2 page headers and the about-page body scenes
    "about": (["TEX-02", "KER-01", "ZAP-02"], "the corner of a shop's work table in the morning: a folded wool throw, a stoneware vase "
              "and a cloth-bound notebook next to a roll of kraft paper and cotton string", "the folded wool throw", f"{OAK} and {PAPER}"),
    "corner-desk-wide": (["PSA-05", "PSA-04", "PSA-06", "ZAP-02", "PSA-07"], "a home desk seen from slightly above: the leather desk mat, "
                         "the closed cloth-bound notebook, the brass paperweight, the oak organiser holding a few pencils, the desk lamp "
                         "switched off and partly cut by the top edge", "the notebook and the brass paperweight", OAK),
    "corner-table-wide": (["NAD-02", "NAD-01", "KUC-01", "NAD-06"], "a weekday breakfast table: the stoneware mug with black coffee, "
                          "the porcelain plate with a few crumbs, the walnut board with half a loaf of sourdough, the glass carafe of water "
                          "catching the daylight", "the mug and the plate", f"{LINEN} tablecloth over oak"),
    "corner-reading-wide": (["TEX-02", "TEX-01", "KER-01", "SVI-01"], "a sofa corner by the window: the wool throw casually draped, "
                            "the linen cushion, on a small side table the stoneware vase with a few dry grasses and the unlit soy candle",
                            "the wool throw and the cushion weave", f"{LINEN} sofa upholstery and {OAK}"),
}
V4_BLOG = {  # article key -> (refs, subject, focus, surface)
    "merino": (["SVE-01", "SAT-01"], "the folded knit jumper with the woollen hat tossed beside it", "the knit stitches of the jumper", f"{LINEN} on an unmade bed"),
    "ceramics": (["KER-01", "KER-04"], "the stoneware vase and the bowl, seen close", "the glaze and the throwing rings of the vase", STONE),
    "homeoffice": (["PSA-05", "ZAP-02", "PSA-03"], "the corner of a home desk: the closed notebook, the pen stand with two pens, the lamp base cut by the frame",
                   "the notebook", f"{OAK} with a sheet of {PAPER}"),
    "linen": (["TRK-02", "TEX-04", "TEX-01"], "the folded linen shirt lying on linen bedding, the linen cushion half in frame", "the slubby linen weave of the shirt", f"{LINEN} bedding"),
    "gifts": (["SVI-01", "ZAP-01", "KER-05"], "gifts being wrapped: the candle in glass, the small notebook and the ceramic key dish on a sheet of brown kraft paper, "
              "a loose length of cotton string", "the candle", f"{OAK} and brown kraft paper"),
    "brand": (["KER-01", "NAD-02", "KER-04"], "olive-glazed stoneware fresh out of the kiln on a potter's work bench dusted with clay", "the glazed mug", "a clay-dusted wooden workbench"),
}
V4_DEPT_SURFACE = {"odevy": f"{LINEN} on a bed", "doplnky": OAK, "domov": f"{STONE} and {LINEN}", "stul-a-kuchyne": f"{LINEN} tablecloth over oak",
                   "psaci-stul": f"{OAK} with {PAPER}"}


def v4_jobs(catalog):
    """Two candidates (-a, -b) per editorial image; the reviewer keeps one."""
    def jobs(name, refs, subject, focus, surface, size, lens="50mm"):
        prompt = V4_STYLE.format(lens=lens, focus=focus, surface=surface) + f"Subject: {subject}. " + V4_SAME + (
            "Landscape 3:2 frame." if size != "1024x1024" else "Square frame, close crop, the product fills most of the frame.")
        for k in "ab":
            yield {"name": f"v4-{name}-{k}", "path": V4_OUT / f"{name}-{k}.jpg", "refs": [pack(c) for c in refs], "size": size,
                   "prompt": prompt, "group": "v4"}
    for i, (refs, subj, focus, surf) in V4_PAGES.items():
        yield from jobs(i, refs, subj, focus, surf, "2048x1360", "35mm")
    for k, (refs, subj, focus, surf) in V4_BLOG.items():
        yield from jobs(f"blog-{k}", refs, subj, focus, surf, "1536x1024")
    first = {}
    for p in catalog["products"]:
        first.setdefault(p["defaultCategory"], p["code"])
    for c in catalog["categories"]:
        d = c["parent"] or c["indexName"]
        code = first.get(c["indexName"]) or KEYS[c["indexName"]][0]
        yield from jobs(f"header-{c['indexName']}", [code], "a close-up of the single product from the reference resting on the surface",
                        "the material and the finest detail of the product", V4_DEPT_SURFACE[d], "1024x1024", "90mm macro")


# --- v5 "Doma": larger scenes, top department headers, two new scenes, more on-model shots ----------------------------
V5_OUT = EDIT_OUT / "v5"
SRC_SCENES = ROOT / "public" / "editorial" / "shoptet-src"
V5_REDO = ("Recreate the first reference image (the scene) at higher resolution with the same composition, camera angle, objects, "
           "their positions and the same light. The other reference images are packshots of the products in it; keep their exact "
           "shape, colour and material. Photographic detail, natural film grain, no CGI look. No text, no logos, no people. ")
V5_SCENES = {  # name -> (scene source, packshot codes)
    "corner-desk-wide": ("corner-desk-wide", ["PSA-05", "PSA-04", "PSA-06", "ZAP-02", "PSA-07"]),
    "corner-table-wide": ("corner-table-wide", ["NAD-02", "NAD-01", "KUC-01", "NAD-06"]),
    "corner-reading-wide": ("corner-reading-wide", ["TEX-02", "TEX-01", "KER-01", "SVI-01"]),
    "about": ("about", ["TEX-02", "KER-01", "ZAP-02"]),
}
V5_HEADERS = {  # department -> (refs, subject, surface)
    "odevy": (["SVE-01", "TRK-02", "KAL-01"], "a loose stack of the folded merino jumper, the linen shirt and the linen trousers", f"{LINEN} on a bed"),
    "doplnky": (["TAS-01", "SAT-03", "SAT-01"], "the leather handbag with the cashmere scarf draped over it and the woollen beanie beside it", OAK),
    "domov": (["TEX-02", "KER-01", "SVI-01"], "the folded wool throw, the stoneware vase and the soy candle in glass", f"{STONE} and {LINEN}"),
    "stul-a-kuchyne": (["NAD-02", "NAD-01", "KUC-01"], "the stoneware mug, the porcelain plate and the walnut board", f"{LINEN} tablecloth over oak"),
    "psaci-stul": (["PSA-05", "ZAP-02", "PSA-06"], "the desk lamp base, the cloth-bound notebook and the oak organiser seen from slightly above", f"{OAK} with {PAPER}"),
}
V5_NEW = {  # name -> (refs, subject, focus, surface)
    "scene-odchod": (["BUN-01", "SAT-03", "TAS-01", "SAT-01"], "a hallway by the front door in the morning: the wool coat hangs on a simple wall hook, "
                     "the cashmere scarf is draped over a wooden bench, the leather handbag stands on the bench, the woollen beanie lies beside it; "
                     "a hint of the door and a pair of shoes on the floor", "the coat and the scarf", f"{OAK} bench and a whitewashed wall"),
    "scene-satnik": (["TRK-02", "TRK-04", "KAL-01", "KAL-02"], "an open wardrobe corner: the linen shirt and the oxford shirt hang on a plain wooden rail, "
                     "the linen trousers and the chino trousers lie folded on an oak shelf below", "the linen shirt", f"{OAK} shelf and a whitewashed wall"),
}
V5_ONMODEL = {  # code -> (who, garment as worn, styling); size 3:4, edits of the packshot, saved as <code>-6.jpg
    "SVE-02": ("a man", "the heavyweight hooded sweatshirt with the hood down", "worn with plain dark jeans"),
    "SVE-03": ("a woman", "the knitted cardigan worn open over a plain white tee", "with simple dark trousers"),
    "SVE-04": ("a woman", "the fine wool turtleneck, fold of the neck clearly visible", "worn with simple dark trousers"),
    "SVE-06": ("a man", "the Nordic pattern sweater, the pattern clearly visible", "worn with plain dark jeans"),
    "TRK-01": ("a woman", "the organic cotton T-shirt", "worn with plain light jeans"),
    "TRK-03": ("a man", "the striped long-sleeve tee, stripes clearly visible", "worn with plain dark trousers"),
    "TRK-04": ("a man", "the oxford shirt buttoned with the collar open", "worn with plain dark trousers"),
    "KAL-01": ("a woman", "the linen trousers, full length and hem clearly visible", "with a plain white tee and simple shoes"),
    "KAL-02": ("a man", "the chino trousers, full length and hem clearly visible", "with a plain white tee and simple shoes"),
    "KAL-03": ("a woman", "the straight-leg jeans, full length and hem clearly visible", "with a plain white tee and simple shoes"),
}
V5_ONMODEL_END = ("Full-length standing photograph of {who} (relaxed natural pose, arms along the body) wearing {garment}, {style}. Whole figure "
                  "from head to shoes in frame, centred, about 80% of the frame height. The face is cropped out by a tight neutral framing "
                  "or turned away, no strong expression. Realistic human proportions, natural hands with five fingers. Seamless light "
                  "warm-grey studio backdrop, soft diffuse daylight, soft contact shadow, sharp focus, neutral true-to-life colours, "
                  "3:4 portrait frame, no text, no logos, no brand marks, no props.")


def v5_jobs(catalog):
    for name, (scene, codes) in V5_SCENES.items():
        yield {"name": f"v5-{name}", "path": V5_OUT / f"{name}.jpg", "refs": [SRC_SCENES / f"{scene}.jpg"] + [pack(c) for c in codes],
               "size": "2560x1600", "prompt": V5_REDO, "group": "v5"}
    for d, (refs, subject, surface) in V5_HEADERS.items():
        prompt = V4_STYLE.format(lens="50mm", focus="the main object", surface=surface) + f"Subject: {subject}. " + V4_SAME + "Square frame."
        yield {"name": f"v5-header-{d}", "path": V5_OUT / f"header-{d}.jpg", "refs": [pack(c) for c in refs], "size": "2048x2048",
               "prompt": prompt, "group": "v5"}
    for name, (refs, subject, focus, surface) in V5_NEW.items():
        prompt = V4_STYLE.format(lens="35mm", focus=focus, surface=surface) + f"Subject: {subject}. " + V4_SAME + "Landscape 16:10 frame."
        yield {"name": f"v5-{name}", "path": V5_OUT / f"{name}.jpg", "refs": [pack(c) for c in refs], "size": "2560x1600",
               "prompt": prompt, "group": "v5"}
    for code, (who, garment, style) in V5_ONMODEL.items():
        yield {"name": f"v5-{code}-6", "path": V5_OUT / f"{code}-6.jpg", "refs": [pack(code)], "size": "1152x1536",
               "prompt": KEEP + V5_ONMODEL_END.format(who=who, garment=garment, style=style), "group": "v5"}


def multipart(fields, files):
    b = uuid.uuid4().hex
    out = bytearray()
    for k, v in fields.items():
        out += f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    for k, name, data in files:
        out += (f'--{b}\r\nContent-Disposition: form-data; name="{k}"; filename="{name}"\r\n'
                f"Content-Type: image/jpeg\r\n\r\n").encode() + data + b"\r\n"
    out += f"--{b}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={b}"


def generate(key, args, style, job):
    path, refs = job["path"], job["refs"]
    model, quality = args.model or style["model"], args.quality or style["quality"]
    fields = {"model": model, "prompt": job["prompt"], "size": job["size"], "quality": quality, "n": 1,
              "output_format": style["output_format"], "output_compression": style["output_compression"]}
    if refs:
        body, ctype = multipart(fields, [("image[]", r.name, r.read_bytes()) for r in refs])
        url = URL_EDIT
    else:
        body, ctype, url = json.dumps(fields).encode(), "application/json", URL_GEN
    for attempt in range(4):
        req = urllib.request.Request(url, body, {"Authorization": f"Bearer {key}", "Content-Type": ctype})
        try:
            with urllib.request.urlopen(req, context=CTX, timeout=600) as r:
                data = json.load(r)
            break
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            if e.code in (429, 500, 502, 503) and attempt < 3:
                time.sleep(10 * (attempt + 1))
                continue
            print(f"FAIL {job['name']}: HTTP {e.code} {msg}", flush=True)
            TOTAL["fail"] += 1
            return
        except Exception as e:  # network errors: retry, then report
            if attempt < 3:
                time.sleep(5)
                continue
            print(f"FAIL {job['name']}: {e}", flush=True)
            TOTAL["fail"] += 1
            return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(base64.b64decode(data["data"][0]["b64_json"]))
    u = data.get("usage") or {}
    tin, tout = u.get("input_tokens", 0), u.get("output_tokens", 0)
    cost = tin * PRICE_IN + tout * PRICE_OUT
    with LOCK:
        TOTAL["in"] += tin
        TOTAL["out"] += tout
        TOTAL["images"] += 1
        with LEDGER.open("a") as f:
            f.write(json.dumps({"name": job["name"], "in": tin, "out": tout, "cost": round(cost, 5)}) + "\n")
    print(f"OK {job['name']}: in={tin} out={tout} cost=${cost:.4f} size={path.stat().st_size // 1024} kB", flush=True)


def legacy_jobs(catalog, style):
    """Text-to-image packshots (-1) and old category images."""
    for c in catalog["categories"]:
        yield {"name": f"category-{c['indexName']}", "path": OUT / f"category-{c['indexName']}.jpg", "refs": [],
               "size": style["size"], "prompt": f"{c['imagePrompt']}. {style['categorySuffix']}", "group": "legacy"}
    for p in catalog["products"]:
        yield {"name": f"{p['code']}-1", "path": pack(p["code"]), "refs": [], "size": style["size"],
               "prompt": f"{p['imagePrompts'][0]['text']}. {style['suffix']}", "group": "legacy"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="comma separated job names (TAS-03-3, hero-odevy-wide) or product codes")
    ap.add_argument("--group", help="v5|v4|showcase|hero|corners|blog|deptheaders|subheaders|misc|products|editorial (comma separated)")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--legacy-only", help="generate text-to-image packshots for these codes")
    ap.add_argument("--redo", help="comma separated job names to regenerate even if the file exists")
    ap.add_argument("--model")
    ap.add_argument("--quality")
    ap.add_argument("--workers", type=int, default=3)
    args = ap.parse_args()

    catalog = json.loads((DATA / "catalog.json").read_text())
    style = json.loads((DATA / "style.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    EDIT_OUT.mkdir(parents=True, exist_ok=True)
    redo = set(args.redo.split(",")) if args.redo else set()
    if args.legacy_only:
        codes = set(args.legacy_only.split(","))
        jobs = [j for j in legacy_jobs(catalog, style) if j["name"].rsplit("-1", 1)[0] in codes or j["name"] in codes]
    else:
        jobs = list(product_jobs(catalog)) + list(editorial_jobs(catalog)) + list(onmodel_jobs(catalog)) + list(v4_jobs(catalog)) + list(v5_jobs(catalog))
    only = set(args.only.split(",")) if args.only else None
    groups = set(args.group.split(",")) if args.group else None
    if groups and "editorial" in groups:
        groups |= {"hero", "corners", "blog", "deptheaders", "subheaders", "misc"}
    order = ["showcase", "hero", "corners", "blog", "deptheaders", "misc", "subheaders", "products", "legacy", "onmodel", "v4", "v5"]
    todo = []
    for j in sorted(jobs, key=lambda j: order.index(j["group"])):
        code = j["name"].rsplit("-", 1)[0]
        if only and j["name"] not in only and code not in only:
            continue
        if groups and j["group"] not in groups:
            continue
        if j["path"].exists() and j["name"] not in redo:
            continue
        if any(not r.exists() for r in j["refs"]):
            print(f"skip {j['name']}: missing reference")
            continue
        todo.append(j)
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(todo)} images to generate")
    if args.dry_run:
        for j in todo[:12]:
            print(f"- {j['name']} [{j['group']}] {j['size']} refs={len(j['refs'])}: {j['prompt'][:140]}...")
        return
    key = read_key()
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        for j in todo:
            ex.submit(generate, key, args, style, j)
    n = TOTAL["images"]
    cost = TOTAL["in"] * PRICE_IN + TOTAL["out"] * PRICE_OUT
    print(f"done: {n} images, {TOTAL['fail']} failed, total=${cost:.4f} avg=${cost / max(n, 1):.4f}")


if __name__ == "__main__":
    main()
