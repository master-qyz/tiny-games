#!/usr/bin/env python3
"""字体子集：从 npm 的 fontsource 可变字体取字，收窄字重轴，切成小块写到 src/assets/fonts/，并生成 fonts.css。
用法：python3 tools/fonts.py          需要 pip install fonttools brotli，和 npm（用 npm pack 下载，缓存在 node_modules/.fonts）
字标 Unbounded、标题 Sofia Sans Extra Condensed、正文 Onest，都是 OFL 1.1、没有保留字体名。
字符集是固定的（拉丁、拉丁扩展 A、西里尔、常用符号），不随文案变；译文多出新符号时 tests/text.test.ts 会报，再加到 SYM 里重跑。
中日韩不内嵌，走系统字体。引号、省略号、破折号单独成块：中日韩要用系统字体的全角写法，所以它们的字体栈里不放这一块。"""
import json, os, re, subprocess, tarfile
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'node_modules', '.fonts'); OUT = os.path.join(ROOT, 'src', 'assets', 'fonts'); LIMIT = 220 * 1024
R = lambda a, b: set(range(a, b + 1)); S = lambda s: {ord(c) for c in s}
PUNCT = S('–—‘’‚“”„…‹›•')
SYM = S('×÷±°·−←↑→↓≈≠≤≥∞€£¥™©®✓')
LATIN = R(0x20, 0x7E) | R(0xA0, 0xFF) - {0xAD} | S('ıŒœ') | SYM
EXT = R(0x100, 0x17F) - LATIN | S('ȘșȚțẞ')
CYR = R(0x400, 0x45F) | S('Ґґ№')
# 角色: (npm 包, 字重范围, css 家族名)
FACES = {
    'logo': ('unbounded', (800, 900), 'HW Logo'),
    'head': ('sofia-sans-extra-condensed', (700, 900), 'HW Head'),
    'body': ('onest', (400, 700), 'HW Body'),
}
# 块: (要哪些字, 依次从 fontsource 的哪几片里取)；箭头和数学符号不在主片里，另成小文件
BLOCKS = {'latin': (LATIN, ('latin', 'symbols', 'math', 'extra')), 'punct': (PUNCT, ('latin',)), 'ext': (EXT, ('latin-ext',)), 'cyr': (CYR, ('cyrillic',))}
VER = '6.0.0'

def fetch(name):
    d = os.path.join(CACHE, f'{name}-{VER}')
    if not os.path.isdir(d):
        os.makedirs(CACHE, exist_ok=True)
        t = subprocess.run(['npm', 'pack', f'@fontsource-variable/{name}@{VER}', '--silent'], cwd=CACHE, capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
        os.makedirs(d)
        with tarfile.open(os.path.join(CACHE, t)) as f: f.extractall(d, filter='data')
        os.remove(os.path.join(CACHE, t))
    return os.path.join(d, 'package')

def ranges(cs):
    out, a, p = [], None, None
    for c in sorted(cs) + [None]:
        if p is not None and c == p + 1: p = c; continue
        if a is not None: out.append(f'U+{a:X}' if a == p else f'U+{a:X}-{p:X}')
        a = p = c
    return ', '.join(out)

def cut(path, want, wght, out):
    font = TTFont(path); have = set(font.getBestCmap()) & want
    if not have: return set()
    o = subset.Options(); o.layout_features = ['kern', 'tnum']; o.hinting = False; o.notdef_outline = True; o.name_IDs = [0, 1, 2, 13, 14]; o.drop_tables += ['STAT', 'MATH', 'gasp', 'meta', 'DSIG']
    s = subset.Subsetter(o); s.populate(unicodes=have); s.subset(font)
    font = instancer.instantiateVariableFont(font, {'wght': wght}); font.flavor = 'woff2'; font.save(out); return have

def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.woff2'): os.remove(os.path.join(OUT, f))
    css, cover, total, lic = [], {}, 0, []
    for role, (pkg, wght, fam) in FACES.items():
        d = fetch(pkg); files = os.path.join(d, 'files'); got_all = set()
        lic.append(open(os.path.join(d, 'LICENSE'), encoding='utf8').read())
        for block, (want, parts) in BLOCKS.items():
            left, n = set(want), 0
            for part in parts:
                p = os.path.join(files, f'{pkg}-{part}-wght-normal.woff2')
                if not left or not os.path.exists(p): continue
                name = f'{role}-{block}{n + 1 if n else ""}.woff2'; out = os.path.join(OUT, name); got = cut(p, left, wght, out)
                if not got: continue
                left -= got; got_all |= got; n += 1; size = os.path.getsize(out); total += size
                print(f'{name:24}{len(got):4} 字 {size / 1024:6.1f} KB')
                css.append(f'@font-face {{ font-family: "{fam}{" P" if block == "punct" else ""}"; src: url("./{name}") format("woff2"); font-weight: {wght[0]} {wght[1]}; font-display: swap; unicode-range: {ranges(got)}; }}')
            if left: print(f'  {role}/{block} 字体里没有：' + ''.join(map(chr, sorted(left))))
        cover[role] = ranges(got_all)
    head = open(os.path.join(OUT, 'stacks.css'), encoding='utf8').read()
    open(os.path.join(OUT, 'fonts.css'), 'w', encoding='utf8').write('/* 由 tools/fonts.py 生成，不要手改；字体栈与行高写在 stacks.css */\n' + '\n'.join(css) + '\n' + head)
    json.dump(cover, open(os.path.join(OUT, 'cover.json'), 'w'), indent=1)
    names = [re.match(r'Copyright.*', t).group(0) for t in lic]
    open(os.path.join(OUT, 'OFL.txt'), 'w', encoding='utf8').write('\n'.join(names) + '\n' + lic[0].split('\n', 1)[1])
    print(f'合计 {total / 1024:.1f} KB / {LIMIT // 1024} KB')
    if total > LIMIT: raise SystemExit('超出预算')
main()
