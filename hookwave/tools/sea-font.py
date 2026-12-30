#!/usr/bin/env python3
"""样片界面的字体：从思源黑体（Noto Sans SC 可变字体，SIL OFL 1.1）取界面用得到的字，定成最粗的 900，横向收到 88%，改名 HW Shout，写到 sea/shout.woff2。
用法：改了 sea/ 里 hud.ts、haul-hud.ts、panel.ts、guide.ts、hud.css、spec.ts 等的文案就跑一次 python3 tools/sea-font.py。需要 pip install fonttools brotli（头一回从 google/fonts 下载，缓存在 node_modules/.fonts）。
原字体放在别处时：NOTO=/路径/NotoSansSC[wght].ttf python3 tools/sea-font.py"""
import os, re, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SEA = os.path.join(ROOT, 'sea'); OUT = os.path.join(SEA, 'shout.woff2')
CACHE = os.path.join(ROOT, 'node_modules', '.fonts'); URL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf'; WIDE = 0.88

def source():
    if os.environ.get('NOTO'): return os.environ['NOTO']
    f = os.path.join(CACHE, 'NotoSansSC-wght.ttf')
    if not os.path.isfile(f): os.makedirs(CACHE, exist_ok=True); urllib.request.urlretrieve(URL, f + '.part'); os.replace(f + '.part', f)
    return f

def squeeze(f, k):
    """字身横向收窄：轮廓、部件的位移、字距一起乘"""
    g = f['glyf']
    for n in g.keys():
        c = g[n]
        if c.isComposite():
            for q in c.components: q.x = round(q.x * k)
        elif c.numberOfContours > 0: c.coordinates.scale((k, 1)); c.coordinates.toInt()
    for n in g.keys(): g[n].recalcBounds(g)
    m = f['hmtx'].metrics
    for n, (w, l) in list(m.items()): m[n] = (round(w * k), getattr(g[n], 'xMin', 0) if n in g.keys() else round(l * k))

def words():
    """界面源码里出现过的汉字（注释不算），再加一批常用的：往后小改文案不至于漏字"""
    read = lambda f: open(os.path.join(SEA, f), encoding='utf8').read(); t = ''.join(re.sub(r'/\*.*?\*/', '', re.sub(r'(?m)(^|\s)//.*$', '', read(f)), flags=re.S) for f in ('hud.ts', 'haul-hud.ts', 'panel.ts', 'reel.ts', 'art.ts', 'look.ts', 'guide.ts', 'hud.css', 'spec.ts'))
    more = '甩满飞起来天接住抢了翻掀船撞断线嘭闪过冲虎口夺食吐钩新纪录最大高长重米厘公斤条连环分得稳漂亮好棒完美按住松手拉压左右往开进圈里近远前头后头底下钻从它的浪尾流借超过跳顶到就快躲慢急沙丁鱼鲯鳅鲸鲨旗飞蝠鲼鲨章河豚海出点击任意键屏幕设置静音镜头声音震动暂停继续重再试一二三四五六七八九十次回局吃咬钩饵影看着见别放丢跑累没劲晕打水漂转弯靠岸礁石危险小心注意加速油门漂移甩尾落水弹溅太准差点可惜赢输第名场时间秒速度每正在放水准备吧啦呀哦嘿'
    return set(re.findall(r'[\u4e00-\u9fff]', t + more)) | {chr(c) for c in range(0x20, 0x7F)} | set('！？。，、：；…—·（）“”《》×÷←→')

def main():
    f = TTFont(source()); want = words(); have = set(map(chr, f.getBestCmap())); lack = ''.join(sorted(want - have))
    if lack: print('字体里没有：' + lack)
    o = subset.Options(); o.layout_features = ['tnum']; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 13, 14]; o.drop_tables += ['DSIG', 'gasp', 'GPOS', 'vhea', 'vmtx', 'VORG', 'BASE']
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in want]); s.subset(f); f = instancer.instantiateVariableFont(f, {'wght': 900}); squeeze(f, WIDE)
    for n in f['name'].names:
        new = {1: 'HW Shout', 3: 'HW Shout subset', 4: 'HW Shout', 6: 'HWShout-Regular'}.get(n.nameID)
        if new: n.string = new
    f['name'].names = [n for n in f['name'].names if n.nameID not in (16, 17, 25)]; f.flavor = 'woff2'; f.save(OUT); print(f'{len(want & have)} 字 {os.path.getsize(OUT) / 1024:.1f} KB → {os.path.relpath(OUT, ROOT)}')
main()
