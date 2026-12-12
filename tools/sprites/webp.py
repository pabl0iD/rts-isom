#!/usr/bin/env python3
"""Arkusze sprite'ów PNG → bezstratny WebP (o ok. 35% lżejsze). Budowanie strony bierze WebP, gdy jest.
Użycie: npm run sprites:webp  (potrzebny Python z Pillow)."""
import pathlib
from PIL import Image

d = pathlib.Path(__file__).resolve().parents[2] / 'assets' / 'sprites'
for png in sorted(d.glob('*.png')):
    out = png.with_suffix('.webp')
    Image.open(png).save(out, 'WEBP', lossless=True, method=4, quality=100, exact=True)
    print(f'{png.name}: {png.stat().st_size // 1024} KB → {out.name}: {out.stat().st_size // 1024} KB')
