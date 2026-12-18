#!/usr/bin/env python3
"""Upload the v4 editorial photos (H8) to Shoptet: article covers (CS and EN article) and category images.

  python3 scripts/content/upload_editorial.py --base-url https://<tunnel>/editorial-images/v4/pick [--apply]

Picked files: tmp/editorial-images/v4/pick/blog-<article key>.jpg and header-<category indexName>.jpg, served by
scripts/catalog/serve.py behind a cloudflared tunnel. Uploaded as v4-<file> (new names, so the CDN has no stale copy).
Without --apply it only prints the plan. Needs .env.local (read by scripts/rest.py).
"""
import argparse, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from rest import call  # noqa: E402

PICK = ROOT / "tmp" / "editorial-images" / "v4" / "pick"


def get(path):
    st, _, j, _ = call("GET", path)
    if st != 200:
        raise SystemExit(f"GET {path} -> {st}")
    return j["data"]


def write(apply, method, path, data):
    print(f"  {'WRITE' if apply else 'plan '} {method} {path} {json.dumps(data)[:120]}")
    if not apply:
        return {}
    st, _, j, _ = call(method, path, {"data": data})
    if st >= 300:
        raise SystemExit(f"{method} {path} -> {st}: {json.dumps(j)[:400]}")
    return j.get("data") or {}


def upload(apply, base, file):
    name = f"v4-{file}"
    r = write(apply, "POST", "/api/system/file", {"sourceUrl": f"{base}/{file}", "name": name})
    return r.get("name", name) if isinstance(r, dict) else name


def slug(url):
    return url.rstrip("/").rsplit("/", 1)[-1]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base-url", required=True)
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()
    base = a.base_url.rstrip("/")
    articles = json.loads((ROOT / "data/content/articles.json").read_text())["articles"]
    live, page = [], 1
    while True:
        d = get(f"/api/articles?page={page}")
        live += d["articles"]
        if page >= d["paginator"]["pageCount"]:
            break
        page += 1
    ids = {slug(x["url"]): x["id"] for x in live}
    print("ARTICLES")
    for art in articles:
        f = f"blog-{art['key']}.jpg"
        if not (PICK / f).exists():
            print("  missing", f)
            continue
        n = upload(a.apply, base, f)
        for lang in ("cs", "en"):
            aid = ids.get(art["indexName"][lang])
            if aid:
                write(a.apply, "PATCH", f"/api/articles/{aid}", {"sourceImageName": n, "sourceOgImageName": n})
    print("CATEGORIES")
    cats = {slug(c["url"]): c["guid"] for c in get("/api/categories?itemsPerPage=100")["categories"]}
    for p in sorted(PICK.glob("header-*.jpg")):
        ix = p.stem.removeprefix("header-")
        if ix not in cats:
            print("  unknown category", ix)
            continue
        n = upload(a.apply, base, p.name)
        write(a.apply, "PATCH", f"/api/categories/{cats[ix]}", {"sourceImageName": n})


if __name__ == "__main__":
    main()
