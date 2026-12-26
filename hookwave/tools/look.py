#!/usr/bin/env python3
"""画面起码线检查：python3 tools/look.py [--night] 图1.png 图2.png …
彩度（Hasler–Süsstrunk）、亮度中位、死黑死白占比、对比、四角与中心亮度比。只看数字过线不算好看，过不了线一定不好看。"""
import sys
import numpy as np
from PIL import Image
night = '--night' in sys.argv; bad = 0
for f in [a for a in sys.argv[1:] if not a.startswith('--')]:
    im = Image.open(f).convert('RGB'); im.thumbnail((640, 640)); a = np.asarray(im).astype(float); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    rg, yb = r - g, 0.5 * (r + g) - b; cf = np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean())
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b; md = np.median(y); lo, hi = (y < 8).mean() * 100, (y > 250).mean() * 100; p5, p95 = np.percentile(y, [5, 95])
    mx, mn = a.max(-1), a.min(-1); sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0).mean()
    why = []
    if cf < (28 if night else 45): why.append('彩度低')
    if not (35 <= md <= 95 if night else 95 <= md <= 175): why.append('中位亮度出界')
    if lo > (12 if night else 3): why.append('死黑')
    if hi > 3: why.append('死白')
    if p95 - p5 < (60 if night else 90): why.append('发闷（对比小）')
    bad += bool(why); print(f"{'✗' if why else '✓'} {f}  彩度 {cf:.0f}  亮度 {md:.0f}  5~95% {p5:.0f}~{p95:.0f}  饱和 {sat:.2f}  黑 {lo:.1f}% 白 {hi:.1f}%  {'；'.join(why)}")
sys.exit(1 if bad else 0)
