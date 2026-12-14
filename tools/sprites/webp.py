#!/usr/bin/env python3
"""Arkusze sprite'ów PNG → WebP (barwy stratnie q92, maski bezstratnie; ok. 2–3 razy lżejsze). Budowanie strony bierze WebP, gdy jest.
Użycie: npm run sprites:webp  (potrzebny Python z Pillow)."""
import pathlib
from PIL import Image

d = pathlib.Path(__file__).resolve().parents[2] / 'assets' / 'sprites'
for png in sorted(d.glob('*.png')):
    out = png.with_suffix('.webp')
    if 'color-' in png.name:
        # arkusze barw: stratnie (jakość 85 od 0.57; wcześniej 92, przezroczystość bez strat): dwa razy mniejsze, różnica niewidoczna w grze;
        # maski barw drużyn zostają bezstratne
        Image.open(png).save(out, 'WEBP', lossless=False, quality=85, alpha_quality=100, method=6, exact=True)
    else:
        Image.open(png).save(out, 'WEBP', lossless=True, method=4, quality=100, exact=True)
    print(f'{png.name}: {png.stat().st_size // 1024} KB → {out.name}: {out.stat().st_size // 1024} KB')
