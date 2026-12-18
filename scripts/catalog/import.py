#!/usr/bin/env python3
"""Idempotent import of data/catalog/catalog.json into the dev shop through the Premium REST API.

Steps (run in this order, each skips what already exists; state in data/catalog/state.json):
  brands, params, filters, categories, products, prices, images, variant-images, check-jobs

  python3 scripts/catalog/import.py --step products --only TRK-01,TAS-02 [--dry-run]
  python3 scripts/catalog/import.py --step images --base-url https://xyz.trycloudflare.com

Requests are sequential (well below the 3 connection limit); 429/423/5xx are retried, Retry-After is honoured
and the leaky bucket is throttled. Writes go to the dev shop only. Tokens are read by scripts/rest.py, never printed.
"""
import argparse
import json
import re
import sys
import time
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import rest  # noqa: E402

DATA = ROOT / "data" / "catalog"
STATE_FILE = DATA / "state.json"
IMG_DIR = ROOT / "tmp" / "catalog-images"
ARGS = None


def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def api(method, path, body=None, ok=(200, 201, 202)):
    """One REST call with retries. Returns parsed JSON (dict) or raises."""
    if ARGS.dry_run and method != "GET":
        print(f"  [dry] {method} {path} {json.dumps(body, ensure_ascii=False)[:160] if body else ''}")
        return {"data": {}}
    for attempt in range(30):
        st, h, j, ms = rest.call(method, path, body)
        fill = h.get("X-RateLimit-Bucket-Filling") or "0/200"
        used = int(fill.split("/")[0])
        if st in ok:
            if used > 150:
                time.sleep(3)
            return j
        if st in (423, 429, 500, 502, 503, 504):
            wait = int(h.get("Retry-After") or 2 * (attempt + 1))
            print(f"  retry {st} {method} {path} in {wait}s")
            time.sleep(wait)
            continue
        if st == 403 and "too-many-enqueued-jobs" in json.dumps(j):
            print("  too many jobs, waiting 15s")
            time.sleep(15)
            continue
        raise RuntimeError(f"{method} {path} -> {st} {json.dumps(j, ensure_ascii=False)[:600]}")
    raise RuntimeError(f"{method} {path} failed after retries")


def load_state():
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text())
    return {"brands": {}, "categories": {}, "products": {}, "jobs": {}, "variantImages": {}}


def save_state(state):
    if not ARGS.dry_run:
        STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=1, sort_keys=True) + "\n")


def keep(code):
    return not ARGS.only or code in ARGS.only


# --- steps --------------------------------------------------------------------------------------
def step_brands(cat, state):
    existing = {b["indexName"]: b["guid"] for b in api("GET", "/api/brands")["data"]["brands"]}
    for b in cat["brands"]:
        if b["id"] in existing:
            state["brands"][b["id"]] = existing[b["id"]]
            continue
        r = api("POST", "/api/brands", {"data": {"name": b["name"], "indexName": b["id"],
                                                   "description": f"<p>{b['description']['cs']}</p>"}})
        state["brands"][b["id"]] = r["data"].get("brand", r["data"]).get("guid")
        print("brand", b["id"])


def variant_values(cat):
    sizes, colors = {}, {}
    for p in cat["products"]:
        for v in p["variants"]:
            o = v["options"]
            if "size" in o:
                sizes[o["size"]] = None
            else:
                c = o["color"]
                colors[c["key"]] = c
    return list(sizes), colors


def step_params(cat, state):
    sizes, colors = variant_values(cat)
    order = ["XS", "S", "M", "L", "XL", "XXL"]
    for index, wanted in (("velikost", [(s, s.lower(), None) for s in sorted(sizes, key=order.index)]),
                          ("barva", [(c["cs"].capitalize(), "vitrina-" + c["key"], c["hex"]) for c in colors.values()])):
        have = api("GET", f"/api/products/variant-parameters/{index}")["data"]["values"]
        have_names = {v["paramValue"].lower() for v in have}
        have_raw = {v["rawValue"] for v in have}
        missing = [{"paramValue": n, "rawValue": raw, "color": col} for n, raw, col in wanted
                   if n.lower() not in have_names and raw not in have_raw]
        if missing:
            api("POST", f"/api/products/variant-parameters/{index}", {"data": {"paramValues": missing}})
            print(index, "added", [m["paramValue"] for m in missing])


def filter_defs(cat):
    defs = {}
    for p in cat["products"]:
        dept = next(c for c in cat["categories"] if c["indexName"] == p["defaultCategory"])["parent"]
        for par in p["parameters"]:
            key = par["name"]["cs"]
            code = slug(key)
            d = defs.setdefault(code, {"name": key, "values": {}})
            d["values"][code + "-" + slug(par["value"]["cs"])] = par["value"]["cs"]
    return defs


def step_filters(cat, state):
    have = {f["code"]: f for f in api("GET", "/api/products/filtering-parameters")["data"]["filteringParameters"]}
    for code, d in filter_defs(cat).items():
        if code in have:
            existing = {v["valueIndex"] for v in have[code]["values"]}
            if set(d["values"]) - existing:
                print(f"WARN filter {code} lacks values {set(d['values']) - existing} (add manually)")
            continue
        api("POST", "/api/products/filtering-parameters", {"data": {
            "name": d["name"], "code": code,
            "values": [{"name": n, "valueIndex": i} for i, n in sorted(d["values"].items())]}})
        print("filter", code)


def step_categories(cat, state):
    have = {c["indexName"]: c["guid"] for c in api("GET", "/api/categories?itemsPerPage=100")["data"]["categories"]}
    for c in sorted(cat["categories"], key=lambda c: c["parent"] is not None):
        ix = c["indexName"]
        parent = state["categories"].get(c["parent"]) if c["parent"] else None
        if ix in have:
            state["categories"][ix] = have[ix]
            continue
        r = api("POST", "/api/categories", {"data": {
            "name": c["name"]["cs"], "parentGuid": parent, "visible": True, "indexName": ix,
            "description": f"<p>{c['description']['cs']}</p>"}})
        state["categories"][ix] = r["data"].get("category", r["data"]).get("guid")
        print("category", ix)
        save_state(state)
    for c in cat["categories"]:  # EN
        g = state["categories"].get(c["indexName"])
        if g and state.setdefault("categoriesEn", {}).get(c["indexName"]) != c["name"]["en"]:
            api("PATCH", f"/api/categories/{g}?language=en", {"data": {
                "name": c["name"]["en"], "description": f"<p>{c['description']['en']}</p>"}})
            state["categoriesEn"][c["indexName"]] = c["name"]["en"]


def product_body(p, lang, state):
    key = lang
    body = {"name": p["name"][key], "description": p["description"][key],
            "shortDescription": p["shortDescription"][key]}
    return body


def variant_param(v):
    o = v["options"]
    if "size" in o:
        return [{"nameIndex": "velikost", "valueIndex": o["size"].lower()}]
    return [{"nameIndex": "barva", "valueIndex": "vitrina-" + o["color"]["key"]}]


def flags_of(p):
    out = []
    for f in p["flags"]:
        item = {"code": f}
        if f == "action":
            item["dateFrom"], item["dateTo"] = p["pricing"]["validFrom"], p["pricing"]["validTo"]
        out.append(item)
    return out


def step_products(cat, state):
    for p in cat["products"]:
        if not keep(p["code"]):
            continue
        guid = state["products"].get(p["code"], {}).get("guid")
        if not guid:
            try:
                first = p["variants"][0]["code"] if p["variants"] else p["code"]
                guid = api("GET", f"/api/products/code/{first}")["data"]["guid"]
            except RuntimeError:
                guid = None
        fil = {}
        for par in p["parameters"]:
            fil.setdefault(slug(par["name"]["cs"]), []).append(slug(par["name"]["cs"]) + "-" + slug(par["value"]["cs"]))
        common = {
            "name": p["name"]["cs"], "description": p["description"]["cs"],
            "shortDescription": p["shortDescription"]["cs"],
            "defaultCategoryGuid": state["categories"][p["defaultCategory"]],
            "categoryGuids": [state["categories"][c] for c in [p["defaultCategory"]] + p["categories"]],
            "brandCode": p["brand"],
            "filteringParameters": [{"code": c, "values": v} for c, v in fil.items()],
            "flags": flags_of(p),
        }
        for k in ("flags", "filteringParameters"):
            if not common[k]:
                del common[k]
        if guid:  # update product-level fields only
            api("PATCH", f"/api/products/{guid}", {"data": common})
            en = guid
            print("updated", p["code"])
        else:
            variants = []
            for v in (p["variants"] or [{"code": p["code"], "stock": p["stock"], "options": None}]):
                variants.append({
                    "code": v["code"], "price": p["pricing"]["price"],
                    "stocksLocations": [{"stockId": 1, "amount": "%d.000" % v["stock"]}],
                    "availabilityId": -1, "availabilityWhenSoldOutId": -2,
                    "parameters": variant_param(v) if v["options"] else []})
            r = api("POST", "/api/products?include=images",
                    {"data": dict(common, variants=variants)})
            guid = (r["data"].get("guid") or api("GET", f"/api/products/code/{variants[0]['code']}")["data"]["guid"]) if not ARGS.dry_run else "dry"
            print("created", p["code"])
        state["products"][p["code"]] = {"guid": guid}
        api("PATCH", f"/api/products/{guid}?language=en", {"data": {
            "name": p["name"]["en"], "description": p["description"]["en"],
            "shortDescription": p["shortDescription"]["en"]}})
        save_state(state)


def step_prices(cat, state):
    rows = []
    for p in cat["products"]:
        if not keep(p["code"]):
            continue
        pr = p["pricing"]
        price = {"price": pr["price"]}
        if "commonPrice" in pr:
            price["commonPrice"] = pr["commonPrice"]
        if "actionPrice" in pr:
            price["actionPrice"] = {"price": pr["actionPrice"], "fromDate": pr["validFrom"], "toDate": pr["validTo"]}
        for code in [v["code"] for v in p["variants"]] or [p["code"]]:
            rows.append({"code": code, "vatRate": "21.00", "includingVat": True, "priceWithVat": price})
    for i in range(0, len(rows), 40):
        api("PATCH", "/api/price-lists/1/prices", {"data": rows[i:i + 40]})
        print("prices", i + len(rows[i:i + 40]), "/", len(rows))


def image_plan(p):
    """[(file, role, colorKey, description)] in gallery order (catalog.json `images`; description = Czech alt)."""
    return [(im["file"], im["role"], im.get("color"), im["alt"]["cs"]) for im in p["images"]]


def step_images(cat, state):
    """Sequential: one product at a time, wait until its images appear (a throttled tunnel makes Shoptet's fetch fail)."""
    base = ARGS.base_url.rstrip("/")
    for p in cat["products"]:
        if not keep(p["code"]):
            continue
        st = state["products"].get(p["code"])
        if not st:
            continue
        plan = [x for x in image_plan(p) if (IMG_DIR / x[0]).exists()]
        files = [x[0] for x in plan]
        if not files:
            print("no images yet", p["code"])
            continue
        cur = api("GET", f"/api/products/{st['guid']}?include=images")["data"].get("images") or []
        if len(cur) == len(files) and st.get("images") == files:
            continue
        for img in cur:  # partial or stale upload: start clean
            api("DELETE", f"/api/products/{st['guid']}/images/shop/{img['name']}?removeReference=true")
        r = api("POST", f"/api/products/{st['guid']}/images/shop", {"data": {
            "images": [{"sourceUrl": f"{base}/{fn}", "description": desc, "priority": i}
                       for i, (fn, _, _, desc) in enumerate(plan, 1)]}})
        print("images", p["code"], len(files), r["data"].get("jobId"))
        got = 0
        for _ in range(40):
            time.sleep(3)
            got = len(api("GET", f"/api/products/{st['guid']}?include=images")["data"].get("images") or [])
            if got >= len(files):
                break
        if got < len(files):
            print("  FAIL", p["code"], got, "/", len(files))
            continue
        st["images"] = files
        save_state(state)


def step_check_jobs(cat, state):
    jobs = list(state["jobs"].items())[: ARGS.max_jobs]
    for fn, job in jobs:
        r = api("GET", f"/api/system/jobs/{job}")
        print(fn, json.dumps(r["data"], ensure_ascii=False)[:200])


def step_variant_images(cat, state):
    """Assign colour images (hero = first colour) to colour variants by the order of uploaded images."""
    for p in cat["products"]:
        if not keep(p["code"]) or not p.get("colorImages"):
            continue
        st = state["products"].get(p["code"])
        if not st or not st.get("images"):
            continue
        r = api("GET", f"/api/products/{st['guid']}?include=images")
        imgs = sorted(r["data"].get("images") or [], key=lambda i: i["priority"])
        plan = [x for x in image_plan(p) if (IMG_DIR / x[0]).exists()]
        if len(imgs) != len(plan):
            print("WARN image count mismatch", p["code"], len(imgs), len(plan))
            continue
        by_color = {}
        first = p["variants"][0]["options"]["color"]["key"]
        for img, (fn, role, color, _d) in zip(imgs, plan):
            if role == "front":
                by_color[first] = img["name"]
            elif role == "color":
                by_color[color] = img["name"]
        variants = [{"code": v["code"], "image": by_color[v["options"]["color"]["key"]]}
                    for v in p["variants"] if v["options"]["color"]["key"] in by_color]
        api("PATCH", f"/api/products/{st['guid']}", {"data": {"variants": variants}})
        print("variant images", p["code"], len(variants))


def step_category_images(cat, state):
    """Upload header-<indexName>.jpg (tmp/editorial-images, served at --editorial-url) as the category image."""
    base = ARGS.editorial_url.rstrip("/")
    for c in cat["categories"]:
        ix = c["indexName"]
        g = state["categories"].get(ix)
        name = f"header-{ix}.jpg"
        if not g or not (ROOT / "tmp" / "editorial-images" / name).exists():
            continue
        if state.setdefault("categoryImages", {}).get(ix) == name:
            continue
        r = api("POST", "/api/system/file", {"data": {"sourceUrl": f"{base}/{name}", "name": name}})
        n = r["data"].get("name", name)
        api("PATCH", f"/api/categories/{g}", {"data": {"sourceImageName": n}})
        state["categoryImages"][ix] = name
        print("category image", ix, n)
        save_state(state)


STEPS = {"brands": step_brands, "params": step_params, "filters": step_filters, "categories": step_categories,
         "products": step_products, "prices": step_prices, "images": step_images, "variant-images": step_variant_images, "category-images": step_category_images, "check-jobs": step_check_jobs}


def main():
    global ARGS
    ap = argparse.ArgumentParser()
    ap.add_argument("--step", default="all", help="|".join(STEPS) + "|all (all = without images)")
    ap.add_argument("--only", help="comma separated product codes")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--base-url", help="public URL serving tmp/catalog-images")
    ap.add_argument("--editorial-url", help="public URL serving tmp/editorial-images (step category-images)")
    ap.add_argument("--max-jobs", type=int, default=10)
    ARGS = ap.parse_args()
    ARGS.only = set(ARGS.only.split(",")) if ARGS.only else None
    cat = json.loads((DATA / "catalog.json").read_text())
    state = load_state()
    names = [s for s in STEPS if s not in ("images", "variant-images", "category-images", "check-jobs")] if ARGS.step == "all" else [ARGS.step]
    for n in names:
        print(f"== {n}")
        STEPS[n](cat, state)
        save_state(state)


if __name__ == "__main__":
    main()
