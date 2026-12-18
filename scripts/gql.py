#!/usr/bin/env python3
"""Headless GraphQL client: gql.py <query-file|-> [vars-json] [--lang xx] [--cur XXX] [--raw]
Caches access token in scratchpad. Prints data/errors + cost + timing."""
import json, os, sys, time, urllib.request, urllib.error, pathlib, ssl
ssl._create_default_https_context = lambda: ssl.create_default_context(cafile='/etc/ssl/cert.pem')

ENV = pathlib.Path(__file__).resolve().parent.parent / '.env.local'
CACHE = pathlib.Path(__file__).resolve().parent.parent / '.cache' / 'access_token.json'
CACHE.parent.mkdir(exist_ok=True)
env = dict(l.split('=', 1) for l in ENV.read_text().splitlines() if '=' in l and not l.startswith('#'))
SHOP = env['SHOPTET_SHOP_URL'].rstrip('/')

def access_token(force=False):
    if not force and CACHE.exists():
        c = json.loads(CACHE.read_text())
        if c['exp'] > time.time() + 60:
            return c['tok']
    req = urllib.request.Request(SHOP + '/action/HeadlessApi/token/', method='POST',
                                 headers={'Authorization': 'Bearer ' + env['SHOPTET_HEADLESS_MERCHANT_TOKEN']})
    r = json.load(urllib.request.urlopen(req))
    CACHE.write_text(json.dumps({'tok': r['access_token'], 'exp': time.time() + r['expires_in']}))
    return r['access_token']

def run(query, variables=None, lang=None, cur=None):
    body = json.dumps({'query': query, 'variables': variables or {}}).encode()
    h = {'Authorization': 'Bearer ' + access_token(), 'Content-Type': 'application/json'}
    if lang: h['X-Language'] = lang
    if cur: h['X-Currency'] = cur
    t = time.time()
    req = urllib.request.Request(SHOP + '/api/storefront', data=body, headers=h, method='POST')
    try:
        resp = urllib.request.urlopen(req, timeout=30); status = resp.status; hdr = resp.headers; raw = resp.read()
    except urllib.error.HTTPError as e:
        status = e.code; hdr = e.headers; raw = e.read()
    dt = (time.time() - t) * 1000
    return status, dict(hdr), json.loads(raw or b'{}'), dt

if __name__ == '__main__':
    a = sys.argv[1:]
    lang = cur = None; raw = False
    if '--lang' in a: i = a.index('--lang'); lang = a[i + 1]; del a[i:i + 2]
    if '--cur' in a: i = a.index('--cur'); cur = a[i + 1]; del a[i:i + 2]
    if '--raw' in a: a.remove('--raw'); raw = True
    q = sys.stdin.read() if a[0] == '-' else pathlib.Path(a[0]).read_text() if os.path.exists(a[0]) else a[0]
    v = json.loads(a[1]) if len(a) > 1 else None
    st, h, j, dt = run(q, v, lang, cur)
    cost = (j.get('extensions') or {}).get('cost', {})
    print(f'# HTTP {st}  {dt:.0f} ms  cost={cost.get("queryCost")} remaining={cost.get("budget", {}).get("remaining")} bucket={h.get("X-RateLimit-Bucket-Filling")} cache={h.get("X-Cache") or h.get("x-cache")}')
    out = j if raw else {k: j[k] for k in ('data', 'errors') if k in j}
    print(json.dumps(out, ensure_ascii=False, indent=1))
