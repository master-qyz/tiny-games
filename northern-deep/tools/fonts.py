#!/usr/bin/env python3
"""字体子集：扫描源码里出现过的字，从 npm 的切片字体里取字、合并，写到 src/assets/fonts/。
用法：python3 tools/fonts.py        需要 pip install fonttools brotli，和 npm（用 npm pack 下载字体包）
正文 霞鹜文楷 Regular（OFL 1.1），大字 马善政毛笔楷书（OFL 1.1）。改了文案后重跑一次即可。"""
import glob, io, os, re, subprocess, sys, tarfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'node_modules', '.fonts'); OUT = os.path.join(ROOT, 'src', 'assets', 'fonts')
os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)

def fetch(pkg, tag):
    d = os.path.join(CACHE, tag)
    if not os.path.isdir(d):
        t = subprocess.run(['npm', 'pack', pkg, '--silent'], cwd=CACHE, capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
        os.makedirs(d)
        with tarfile.open(os.path.join(CACHE, t)) as f: f.extractall(d, filter='data')
    return os.path.join(d, 'package', 'files')

def source_chars(brush=False):
    cs = set(map(chr, range(32, 127))) | set('，。、；：？！…—·「」『』《》（）【】“”‘’％×÷±≥≤→←↑↓○●◎□■△▲▽▼☆★♪℃°①②③④⑤⑥⑦⑧⑨⑩')
    for p in glob.glob(os.path.join(ROOT, 'src', '**', '*'), recursive=True) + [os.path.join(ROOT, 'index.html')]:
        if p.endswith(('.ts', '.css', '.html')) and os.path.isfile(p): cs |= set(open(p, encoding='utf8').read())
    return {c for c in cs if ord(c) >= 32}

def build(files, chars, out):
    want, parts, got = {ord(c) for c in chars}, [], set()
    for f in sorted(files):
        font = TTFont(f); have = (set(font.getBestCmap()) & want) - got
        if not have: continue
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = [0, 1, 2, 13, 14]; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE', 'meta', 'gasp', 'DSIG', 'STAT', 'MATH', 'FFTM', 'feat', 'morx']
        s = subset.Subsetter(o); s.populate(unicodes=have); s.subset(font); font.flavor = None
        p = os.path.join(CACHE, f'part{len(parts)}.ttf'); font.save(p); parts.append(p); got |= have
    font = Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0])
    font.flavor = 'woff2'; font.save(out)
    for p in parts: os.remove(p)
    miss = ''.join(chr(c) for c in sorted(want - got) if c > 0x2e80)
    print(os.path.relpath(out, ROOT), f'{len(got)} 字', f'{os.path.getsize(out) // 1024} KB', ('缺：' + miss[:80]) if miss else '')

wk = fetch('lxgw-wenkai-webfont@1.7.0', 'wenkai'); ms = fetch('@fontsource/ma-shan-zheng@6.0.0', 'mashan')
src = source_chars()
build(glob.glob(os.path.join(wk, 'lxgwwenkai-regular*.woff2')), src, os.path.join(OUT, 'wenkai.woff2'))
# 毛笔字只用于标题、海域名、鱼名、招式提示、数字：从数据与界面里带 name/ch/title 的字符串取字
brush = set('0123456789+-×%·北冥有鱼')
for p in glob.glob(os.path.join(ROOT, 'src', '**', '*.ts'), recursive=True):
    t = open(p, encoding='utf8').read()
    for m in re.finditer(r"\b(?:name|ch|title|sub|epithet|brush)\s*[:=]\s*(['\"`])(.*?)\1", t): brush |= set(m.group(2))
    for m in re.finditer(r"/\*brush\*/\s*(['\"`])(.*?)\1", t): brush |= set(m.group(2))
    if p.endswith('moves.ts'): brush |= set(re.findall(r'[\u4e00-\u9fff]', t))
build([f for f in glob.glob(os.path.join(ms, '*.woff2'))], {c for c in brush if ord(c) >= 32}, os.path.join(OUT, 'mashan.woff2'))
