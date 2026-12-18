#!/usr/bin/env python3
"""Import demo content (pages + blog) into Shoptet via Premium REST.

  python3 scripts/content/import.py --dry-run                # GET only, prints the plan
  python3 scripts/content/import.py --apply [--cover-base-url URL]   # WRITES to the shop (manager only)

Idempotent: pages are matched by the last segment of their URL (= indexName), the blog section by title,
articles by URL slug. Existing entities are PATCHed, missing ones POSTed. English texts are a second
PATCH with ?language=en on the same entity. Menus (footer, information) have no REST endpoint: set them
in the admin (the plan lists them in `menu`). Needs .env.local (read by scripts/rest.py).
"""
import argparse, json, pathlib, re, sys, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from rest import call  # noqa: E402  (reads .env.local, never prints it)

SLUG = re.compile(r"^[a-zA-Z0-9\-]+$")
PRODUCT_LINK = re.compile(r'href="product:([A-Z]+-\d+)"')


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s)).strip("-")


class Importer:
    def __init__(self, apply, catalog, cover_base):
        self.apply, self.cover_base, self.problems, self.key = apply, cover_base, [], None
        self.slugs = {}  # (code, lang) -> real relative product path, e.g. /bundy-a-kabaty/vlneny-kabat/
        self.guids = {}
        state = ROOT / "data/catalog/state.json"
        if state.exists():
            self.guids = {c: v["guid"] for c, v in json.loads(state.read_text())["products"].items()}
        else:
            self.problems.append("state.json not found; product links cannot be resolved")

    # --- HTTP -------------------------------------------------------------------------------
    def get(self, path):
        st, _, j, _ = call("GET", path)
        if st != 200:
            raise SystemExit(f"GET {path} -> {st}")
        return j["data"]

    def listing(self, path, key):
        out, page = [], 1
        while True:
            d = self.get(f"{path}?page={page}")
            out += d.get(key, [])
            if page >= d.get("paginator", {}).get("pageCount", 1):
                return out
            page += 1

    def write(self, method, path, data, label):
        print(f"  {'WRITE' if self.apply else 'plan '} {method} {path}  {label}")
        if not self.apply:
            return {"id": 0}
        st, _, j, _ = call(method, path, {"data": data})
        if st >= 300:
            raise SystemExit(f"{method} {path} -> {st}: {json.dumps(j, ensure_ascii=False)[:500]}")
        d = j.get("data", {}) if isinstance(j, dict) else {}
        return next((v for v in d.values() if isinstance(v, dict) and "id" in v), d)

    # --- content helpers --------------------------------------------------------------------
    def product_path(self, code, lang):
        """Real product URL path from the shop (REST `url`), cached; relative, no host."""
        key = (code, lang)
        if key not in self.slugs:
            guid = self.guids.get(code)
            if not guid:
                self.slugs[key] = None
            else:
                q = "?language=en" if lang == "en" else ""
                url = self.get(f"/api/products/{guid}{q}")["url"]
                self.slugs[key] = "/" + url.split("//", 1)[1].split("/", 1)[1]
        return self.slugs[key]

    def resolve(self, html, lang, where):
        def rep(m):
            path = self.product_path(m.group(1), lang)
            if not path:
                self.problems.append(f"{where}: unknown product {m.group(1)}")
                return m.group(0)
            return f'href="{path}"'
        return PRODUCT_LINK.sub(rep, html)

    def check_slug(self, s, where):
        if not SLUG.match(s):
            self.problems.append(f"{where}: invalid indexName {s!r}")

    # --- pages ------------------------------------------------------------------------------
    def pages(self, doc):
        print("PAGES")
        existing = {u.rstrip("/").rsplit("/", 1)[-1]: p["id"] for p in self.listing("/api/pages", "pages") for u in [p["url"]]}
        for pg in doc["pages"]:
            if self.key and pg["key"] != self.key and pg["indexName"]["cs"] != self.key:
                continue
            cs, en = pg["indexName"]["cs"], pg["indexName"]["en"]
            self.check_slug(cs, pg["key"]); self.check_slug(en, pg["key"])
            body = lambda lang: {  # noqa: E731
                "title": pg["title"][lang], "indexName": pg["indexName"][lang],
                "description": self.resolve(pg["html"][lang], lang, pg["key"]),
                "metaTitle": pg["metaTitle"][lang], "metaDescription": pg["metaDescription"][lang], "visible": True}
            pid = existing.get(cs)
            if pid:
                self.write("PATCH", f"/api/pages/{pid}", body("cs"), f"{cs} (exists, update)")
            else:
                pid = self.write("POST", "/api/pages", body("cs"), f"{cs} (new)")["id"]
            self.write("PATCH", f"/api/pages/{pid}?language=en", body("en"), f"{en} (EN)")
            if pg.get("menu"):
                print(f"    admin-only menu: {', '.join(pg['menu'])}")

    # --- blog -------------------------------------------------------------------------------
    def cover(self, art):
        if not self.cover_base:
            return {}
        name = art.get("coverFile", f"{art['key']}.jpg")
        r = self.write("POST", "/api/system/file", {"sourceUrl": f"{self.cover_base.rstrip('/')}/{name}", "name": name}, f"cover {name}")
        n = r.get("name", name)
        return {"sourceImageName": n, "sourceOgImageName": n}

    def blog(self, doc):
        """The section is one entity with an EN translation (?language=en). Articles are NOT translatable
        (?language=en on an article overwrites nothing useful): each language is its own article entity with
        `language` set on POST, both placed in the same section."""
        print("BLOG")
        s = doc["section"]
        self.check_slug(s["indexName"]["cs"], "section"); self.check_slug(s["indexName"]["en"], "section")
        sections = {x["title"]: x["id"] for x in self.get("/api/articles/sections")["sections"]}
        sbody = lambda lang: {  # noqa: E731
            "title": s["title"][lang], "indexName": s["indexName"][lang], "description": s["description"][lang],
            "metaTitle": s["metaTitle"][lang], "metaDescription": s["metaDescription"][lang], "visible": True}
        sid = sections.get(s["title"]["cs"])
        if self.key and sid:
            print("  skip section writes (--key given, section exists)")
        elif sid:
            self.write("PATCH", f"/api/articles/sections/{sid}", sbody("cs"), "section (exists, update)")
        else:
            sid = self.write("POST", "/api/articles/sections", {**sbody("cs"), "language": "cs", "perexLimit": 600, "showOnHomepage": True}, "section (new)")["id"]
        if not self.key:
            self.write("PATCH", f"/api/articles/sections/{sid}?language=en", sbody("en"), "section (EN translation)")
        existing = {a["url"].rstrip("/").rsplit("/", 1)[-1]: a["id"] for a in self.listing("/api/articles", "articles")}
        for a in doc["articles"]:
            if self.key and a["key"] != self.key and a["indexName"]["cs"] != self.key:
                continue
            for lang in ("cs", "en"):
                slug = a["indexName"][lang]
                self.check_slug(slug, a["key"])
                body = {
                    "title": a["title"][lang], "indexName": slug,
                    "content": f'<p class="perex">{a["perex"][lang]}</p>\n' + self.resolve(a["html"][lang], lang, a["key"]),
                    "metaTitle": a["metaTitle"][lang], "metaDescription": a["metaDescription"][lang], "visible": True}
                aid = existing.get(slug)
                if aid:
                    self.write("PATCH", f"/api/articles/{aid}", {**body, **self.cover(a)}, f"{slug} {lang} (exists, update)")
                else:
                    data = {**body, "language": lang, "defaultSectionId": sid, "sectionIds": [sid],
                            "publishDate": a["publishDate"] + "T08:00:00+0100", **self.cover(a)}
                    self.write("POST", "/api/articles", data, f"{slug} {lang} (new)")
            print(f"    cover prompt: {a['coverPrompt'][:70]}...")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="only GET, print the plan and validate")
    ap.add_argument("--apply", action="store_true", help="really write to the shop")
    ap.add_argument("--catalog", default=str(ROOT / "data/catalog/catalog.json"))
    ap.add_argument("--cover-base-url", help="public URL folder with <article key>.jpg covers (max 2 MB each)")
    ap.add_argument("--only", choices=["pages", "blog"])
    ap.add_argument("--key", help="import just one page/article (key or Czech indexName)")
    a = ap.parse_args()
    if a.apply == a.dry_run:
        sys.exit("Choose exactly one of --dry-run or --apply.")
    imp = Importer(a.apply, a.catalog, a.cover_base_url)
    imp.key = a.key
    content = ROOT / "data/content"
    if a.only != "blog":
        imp.pages(json.loads((content / "pages.json").read_text()))
    if a.only != "pages":
        imp.blog(json.loads((content / "articles.json").read_text()))
    print("\nPROBLEMS" if imp.problems else "\nOK, no problems")
    for p in imp.problems:
        print("  -", p)
    sys.exit(1 if imp.problems else 0)


if __name__ == "__main__":
    main()
