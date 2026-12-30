# 从各字体里取七个字的轮廓，存成 json：{字体:{字:[[('M',x,y)…]]}}（y 向下，1000 单位高）
import glob,json,os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
W='钓鱼佬穿星辰'; out={}
for fam in ['alimama-shu-hei-ti','dyh','ysbth','zcool-kuaile','zcool-qingke-huangyou','ma-shan-zheng']:
    g={}
    fs=[f for f in glob.glob(f'字/{fam}/**/*',recursive=True) if f.endswith(('.ttf','.woff2'))]
    if fam=='alimama-shu-hei-ti': fs=[f for f in fs if f.endswith('.ttf')]
    for f in fs:
        try: t=TTFont(f)
        except Exception as e: print(fam,e); continue
        c=t.getBestCmap()
        for ch in W:
            if ch in g or ord(ch) not in c: continue
            gs=t.getGlyphSet(); u=t['head'].unitsPerEm; asc=t['hhea'].ascent; r=DecomposingRecordingPen(gs); gs[c[ord(ch)]].draw(TransformPen(r,(1000/u,0,0,-1000/u,0,880))); g[ch]={'adv':gs[c[ord(ch)]].width*1000/u,'ops':r.value}
    print(fam,''.join(g)); out[fam]=g
json.dump(out,open('字形.json','w'))
