#!/usr/bin/env python3
"""Set EN translations of variant parameter values (colours) in the dev shop via REST.

Single source of truth: the COLOURS table in src/config/labels-en.ts (rawValue -> English name).
PATCH /api/products/variant-parameters/barva/{rawValue}?language=en {"data":{"paramValue":"<en>"}} (idempotent).
"""
import pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from rest import call

src = (pathlib.Path(__file__).resolve().parent.parent / 'src/config/labels-en.ts').read_text()
rows = re.findall(r'\["(vitrina-[a-z]+)", "[^"]+", "([^"]+)", "[^"]+"\]', src)
assert len(rows) >= 16, rows
for raw, en in rows:
    st, _, j, _ = call('PATCH', f'/api/products/variant-parameters/barva/{raw}?language=en', {'data': {'paramValue': en}})
    print(raw, '->', en, st)
