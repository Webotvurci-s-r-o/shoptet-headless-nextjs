#!/usr/bin/env python3
"""rest.py METHOD /api/path [json-body]  – Shoptet Premium REST (private token)"""
import json, sys, time, urllib.request, urllib.error, pathlib, ssl
ssl._create_default_https_context = lambda: ssl.create_default_context(cafile='/etc/ssl/cert.pem')
env = dict(l.split('=', 1) for l in (pathlib.Path(__file__).resolve().parent.parent / '.env.local').read_text().splitlines() if '=' in l and not l.startswith('#'))
def call(method, path, body=None):
    req = urllib.request.Request('https://api.myshoptet.com' + path, method=method,
        data=json.dumps(body).encode() if body else None,
        headers={'Shoptet-Private-API-Token': env['SHOPTET_PRIVATE_API_TOKEN'], 'Content-Type': 'application/vnd.shoptet.v1.0'})
    t = time.time()
    try: r = urllib.request.urlopen(req, timeout=60); st, h, raw = r.status, r.headers, r.read()
    except urllib.error.HTTPError as e: st, h, raw = e.code, e.headers, e.read()
    return st, h, (json.loads(raw) if raw.strip().startswith(b'{') else raw), (time.time() - t) * 1000
if __name__ == '__main__':
    st, h, j, dt = call(sys.argv[1], sys.argv[2], json.loads(sys.argv[3]) if len(sys.argv) > 3 else None)
    print(f'# HTTP {st} {dt:.0f}ms bucket={h.get("X-RateLimit-Bucket-Filling")}')
    print(json.dumps(j, ensure_ascii=False, indent=1) if isinstance(j, dict) else j[:500])
