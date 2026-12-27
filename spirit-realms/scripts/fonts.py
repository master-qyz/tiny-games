"""python3 scripts/fonts.py [样稿字体目录]。需 fonttools、brotli。"""
import math
import shutil
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

root = Path(__file__).resolve().parents[1]
src = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parents[2] / 'v3/ui/fonts'
dest = root / 'src/client/assets/fonts'
dest.mkdir(exist_ok=True, parents=True)
chars = set(range(32, 127))
for path in (root / 'src').rglob('*'):
    if path.suffix in ('.ts', '.tsx', '.css', '.json'):
        chars.update(map(ord, path.read_text(encoding='utf-8')))


def generate(path, name, family, slant=False):
    font = TTFont(src / path, recalcTimestamp=False)
    opt = subset.Options()
    opt.hinting = False
    sub = subset.Subsetter(opt)
    sub.populate(unicodes=chars)
    sub.subset(font)
    if slant:
        glyphs, result = font.getGlyphSet(), {}
        skew = math.tan(math.radians(9))
        for key in font.getGlyphOrder():
            pen = TTGlyphPen(glyphs)
            glyphs[key].draw(TransformPen(pen, (.9, 0, skew, 1, -skew * 300, 0)))
            result[key] = pen.glyph()
        for key, g in result.items():
            font['glyf'][key] = g
            g.recalcBounds(font['glyf'])
            width, _ = font['hmtx'][key]
            font['hmtx'][key] = round(width * .9 * .965), getattr(g, 'xMin', 0)
    for record in font['name'].names:
        if record.nameID in (1, 3, 4, 6, 16, 21):
            value = family.replace(' ', '') if record.nameID in (3, 6) else family
            record.string = value.encode(record.getEncoding())
    font.flavor = 'woff2'
    font.save(dest / name)
    print(name, len(font.getBestCmap()))


generate('dl/smiley-src.ttf', 'smiley.woff2', 'LingHuan Label')
generate('noto900.ttf', 'lhblack.woff2', 'LingHuan Black Oblique', True)
for path in [src / 'LICENSES.txt', *src.glob('barlow-*.woff2')]:
    shutil.copyfile(path, dest / path.name)
