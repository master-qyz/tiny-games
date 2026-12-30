#!/usr/bin/env python3
"""「一片海」样片的字体：从得意黑（Smiley Sans 2.0.4，SIL OFL 1.1）取界面用得到的字，改名 HW Shout，写到 sea/shout.woff2。
用法：改了 sea/ 里 hud.ts、guide.ts、hud.css、spec.ts 的文案就跑一次 python3 tools/sea-font.py。需要 pip install fonttools brotli，和 npm（头一回用 npm pack 下载，缓存在 node_modules/.fonts）。
原字体放在别处时：SMILEY=/路径/SmileySans-Oblique.ttf python3 tools/sea-font.py"""
import os, re, subprocess, tarfile
from fontTools import subset
from fontTools.ttLib import TTFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SEA = os.path.join(ROOT, 'sea'); OUT = os.path.join(SEA, 'shout.woff2')
CACHE = os.path.join(ROOT, 'node_modules', '.fonts'); PKG, VER = 'smiley-sans', '2.0.4'

def source():
    if os.environ.get('SMILEY'): return os.environ['SMILEY']
    d = os.path.join(CACHE, f'{PKG}-{VER}')
    if not os.path.isdir(d):
        os.makedirs(CACHE, exist_ok=True); t = subprocess.run(['npm', 'pack', f'@fontpkg/{PKG}@{VER}', '--silent'], cwd=CACHE, capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
        os.makedirs(d)
        with tarfile.open(os.path.join(CACHE, t)) as f: f.extractall(d, filter='data')
        os.remove(os.path.join(CACHE, t))
    return os.path.join(d, 'package', 'SmileySans-Oblique.ttf')

def words():
    """界面源码里出现过的汉字（注释不算），再加一批常用的：往后小改文案不至于漏字"""
    read = lambda f: open(os.path.join(SEA, f), encoding='utf8').read(); t = ''.join(re.sub(r'/\*.*?\*/', '', re.sub(r'(?m)(^|\s)//.*$', '', read(f)), flags=re.S) for f in ('hud.ts', 'haul-hud.ts', 'look.ts', 'guide.ts', 'hud.css', 'spec.ts'))
    more = '甩满飞起来天接住抢了翻掀船撞断线嘭闪过冲虎口夺食吐钩新纪录最大高长重米厘公斤条连环分得稳漂亮好棒完美按住松手拉压左右往开进圈里近远前头后头底下钻从它的浪尾流借超过跳顶到就快躲慢急沙丁鱼鲯鳅鲸鲨旗飞蝠鲼鲨章河豚海出点击任意键屏幕设置静音镜头声音震动暂停继续重再试一二三四五六七八九十次回局吃咬钩饵影看着见别放丢跑累没劲晕打水漂转弯靠岸礁石危险小心注意加速油门漂移甩尾落水弹溅太准差点可惜赢输第名场时间秒速度每正在放水准备吧啦呀哦嘿'
    return set(re.findall(r'[\u4e00-\u9fff]', t + more)) | {chr(c) for c in range(0x20, 0x7F)} | set('！？。，、：；…—·（）“”《》×÷←→')

def main():
    f = TTFont(source()); want = words(); have = set(map(chr, f.getBestCmap())); lack = ''.join(sorted(want - have))
    if lack: print('字体里没有：' + lack)
    o = subset.Options(); o.layout_features = ['kern', 'tnum']; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 13, 14]; o.drop_tables += ['DSIG', 'STAT', 'gasp']
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in want]); s.subset(f)
    for n in f['name'].names:
        new = {1: 'HW Shout', 3: 'HW Shout subset', 4: 'HW Shout', 6: 'HWShout-Regular'}.get(n.nameID)
        if new: n.string = new
    f['name'].names = [n for n in f['name'].names if n.nameID not in (16, 17)]; f.flavor = 'woff2'; f.save(OUT); print(f'{len(want & have)} 字 {os.path.getsize(OUT) / 1024:.1f} KB → {os.path.relpath(OUT, ROOT)}')
main()
