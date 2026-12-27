#!/usr/bin/env python3
"""把一批截图拼成一张看：python3 tools/sheet.py 输出.png 列数 图1.png 图2.png … [--w=480 每格宽]。格子左上角写文件名。"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
W = next((int(a[4:]) for a in sys.argv if a.startswith('--w=')), 480); out, cols, *fs = [a for a in sys.argv[1:] if not a.startswith('--')]; cols = int(cols)
im = [Image.open(f).convert('RGB') for f in fs]; hs = [round(i.height * W / i.width) for i in im]; H = max(hs); rows = -(-len(im) // cols); S = Image.new('RGB', (cols * W, rows * H), (12, 14, 24)); d = ImageDraw.Draw(S)
for k, (f, i, h) in enumerate(zip(fs, im, hs)):
    x, y = k % cols * W, k // cols * H; S.paste(i.resize((W, h), Image.LANCZOS), (x, y)); n = Path(f).stem; d.rectangle((x, y, x + 7 * len(n) + 6, y + 13), fill=(0, 0, 0)); d.text((x + 3, y + 1), n, fill=(255, 255, 255))
Path(out).parent.mkdir(parents=True, exist_ok=True); S.save(out); print(out, S.size)
