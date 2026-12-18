#!/usr/bin/env python3
"""checkout-branding.py [upload|show|remove] – vitrína reskin of the Shoptet checkout via REST template-include.

upload: minified CSS + head JS into `common-header`, body JS into `common-footer` (replaces both snippets).
remove: empty snippets (restores the original Shoptet look). Source: shoptet/checkout/.
Site URL for "back to cart" links: env NEXT_PUBLIC_SITE_URL, default https://headless.webotvurci.com (the public demo; never upload a localhost URL).
"""
import json, os, pathlib, re, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from rest import call  # noqa: E402

SRC = pathlib.Path(__file__).resolve().parent.parent / "shoptet" / "checkout"
LIMIT = 8192
SITE = os.environ.get("NEXT_PUBLIC_SITE_URL", "https://headless.webotvurci.com").rstrip("/")


def minify_css(css: str) -> str:
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{};,>])\s*", r"\1", css)
    css = re.sub(r":\s+", ":", css)  # only after a colon: a space before it is a descendant combinator
    css = re.sub(r"\s+!important", "!important", css)
    css = re.sub(r"\s/\s", "/", css).replace(";}", "}")  # rgb(1 2 3 / .5), last declaration of a rule
    return css.strip()


def minify_js(js: str) -> str:
    # Only whole-line // comments and indentation go (newlines stay, so ASI and regex literals are safe).
    lines = (ln.strip() for ln in js.splitlines())
    return "\n".join(tighten(ln) for ln in lines if ln and not ln.startswith("//"))


STR = re.compile(r"""("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')""")
OPS = re.compile(r"\s*(===|!==|==|!=|&&|\|\||=|\+|\?|:|<|>|\{|\}|\(|\)|,|;)\s*")


def tighten(line: str) -> str:
    # Spaces around operators and brackets go, string literals (odd parts of the split) stay untouched.
    parts = STR.split(line)
    return "".join(p if i % 2 else OPS.sub(r"\1", p) for i, p in enumerate(parts))


def snippets():
    # Shoptet caps one snippet at 8 192 chars: CSS after the "footer snippet" marker goes to common-footer.
    main, _, late = (SRC / "checkout.css").read_text().partition("/* --- footer snippet")
    late = late.split("*/", 1)[1] if late else ""
    head = minify_js((SRC / "checkout.head.js").read_text())
    body = minify_js((SRC / "checkout.js").read_text()).replace("__SITE_URL__", SITE)
    out = [
        {"location": "common-header", "html": f"<script>{head}</script><style>{minify_css(main)}</style>"},
        {"location": "common-footer", "html": f"<style>{minify_css(late)}</style><script>{body}</script>"},
    ]
    for s in out:
        if len(s["html"]) > LIMIT:
            sys.exit(f"{s['location']} is {len(s['html'])} chars, Shoptet limit is {LIMIT}")
    return out


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "show"
    if cmd == "upload":
        st, _, j, dt = call("POST", "/api/template-include", {"data": {"snippets": snippets()}})
    elif cmd == "remove":
        empty = [{"location": s["location"], "html": ""} for s in snippets()]
        st, _, j, dt = call("POST", "/api/template-include", {"data": {"snippets": empty}})
    else:
        st, _, j, dt = call("GET", "/api/template-include")
    print(f"# {cmd}: HTTP {st} {dt:.0f}ms site={SITE}")
    if isinstance(j, dict):
        for s in (j.get("data") or {}).get("snippets", []):
            print(f"  {s.get('location')}: {len(s.get('html') or '')} chars")
        if j.get("errors"):
            print(json.dumps(j["errors"], ensure_ascii=False))
