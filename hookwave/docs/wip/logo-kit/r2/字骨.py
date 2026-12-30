# 自己写的四个大字：每一笔是一根骨线，粗细、收口、圆角可调。1000 见方，y 向下
import sys,os; sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from 画 import *
from shapely.geometry import Point,box as bx
def S(p,w,curve=0,w1=None,cap=2,join=2):
    """一笔。curve=1 走曲线；w1 给了就从 w 渐变到 w1"""
    q=spline(p,16) if curve else p
    if w1 is None: return LineString(q).buffer(w/2,cap_style=cap,join_style=join,mitre_limit=3)
    if not curve: q=[tuple(np.array(p[0])*(1-t)+np.array(p[-1])*t) for t in np.linspace(0,1,24)]
    return Polygon(taper(q,lambda t:(w+(w1-w)*t)/2)).buffer(0)
def bones(v,h,hook=1,ri=1,ya=1,ro=0,tip=.3):
    """v 竖粗 h 横粗。hook=0 去掉钓的勺（换成鱼钩），ri=0 去掉日的中横（换成线），ya=0 去掉牙的撇"""
    H=lambda x0,x1,y:Polygon([(x0+h*.22,y-h/2),(x1+h*.3,y-h/2),(x1-h*.3,y+h/2),(x0-h*.22,y+h/2)])
    diao=[S([(255,0),(190,130),(60,262)],v*.9,1,v*tip),H(170,452,160),H(105,440,372),H(50,455,560),S([(258,372),(258,905),(470,770)],v)]
    if hook: diao+=[S([(640,0),(585,170),(480,330)],v*.9,1,v*tip),S([(560,190),(925,190),(925,478)],(v+h)/2),S([(925,470),(925,560),(925,660),(915,810),(860,915),(720,900)],(v+h)/2,1,h*.7),S([(628,420),(770,610)],v*.86,0,v*1.0)]
    chuan=[S([(500,-10),(500,130)],v),S([(80,320),(80,152),(920,152),(920,320)],h*.5+v*.5),S([(395,215),(330,310),(165,415)],v*.8,1,v*tip),S([(605,215),(680,315),(850,410)],v*.5,1,v*.86),H(150,850,498),S([(312,498),(262,694),(935,694)],h*.5+v*.5),S([(640,498),(640,688)],v),S([(640,680),(640,760),(638,850),(590,950),(455,950)],v,1,h*.66)]
    if ya: chuan+=[S([(610,700),(430,850),(110,968)],v*.92,1,v*tip)]
    xing=[S([(225,402+h/2),(225,45),(790,45),(790,402+h/2)],h*.45+v*.55),S([(225,402),(790,402)],h)]
    if ri: xing+=[S([(225,222),(790,222)],h)]
    xing+=[S([(300,474),(272,560),(195,665),(70,752)],v*.86,1,v*tip),H(270,900,612),H(190,850,775),S([(520,482),(520,945)],v),H(50,950,945)]
    chen=[H(158,930,62),S([(158,62-h/2),(158,480),(130,760),(20,975)],v*.96,1,v*tip),H(330,850,248),H(200,950,436),S([(372,436),(372,915),(580,790)],v),S([(900,530),(800,640),(640,728)],v*.8,1,v*tip),S([(560,436),(640,690),(770,850),(965,960)],v*.8,1,v*1.02)]
    o=[]
    for G in(diao,chuan,xing,chen):
        g=unary_union(G)
        if ro: g=g.buffer(-ro,join_style=1).buffer(ro*2,join_style=1).buffer(-ro,join_style=1)
        o.append(g)
    return o
def place(g,x,y,w,h,sk=0,o=(0,0)): g=affinity.scale(g,w/1000,h/1000,origin=(0,0)); g=affinity.translate(g,x,y); return affinity.skew(g,xs=-sk,origin=(0,y+h)) if sk else g
NV='#0a3a7c'
def low(g,n=9,c=NV,dx=.35): return P(extr(g,n*dx,n,8).buffer(3),c)
def small(fam,txt,x,y,h,gap=6,sx=1,sk=0): return unary_union(word(fam,txt,x,y,h,gap=gap,sx=sx,sk=sk))
def vert(fam,txt,x,y,h,gap): # 竖排，居中于 x
    o=[]
    for i,ch in enumerate(txt):
        g=small(fam,ch,0,0,h); b=g.bounds; o.append(affinity.translate(g,x-(b[0]+b[2])/2,y+i*(h+gap)-b[1]+(h-(b[3]-b[1]))/2))
    return unary_union(o)
GR='<linearGradient id="cs" gradientUnits="userSpaceOnUse" x1="60" y1="0" x2="1560" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#ffe27a"/><stop offset="1" stop-color="#ffc21a"/></linearGradient><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#ffb52b"/></linearGradient>'
XY=[0]
def out(n,b): SH[0]='translate(%s,%s) scale(%s)'%XY[0]; shoot('r2/'+n,wrap_svg(b,GR),bg=os.environ.get('BGC',BG))
def cut(L,C,w0,w1): return L.difference(Polygon(taper(C,lambda t:w0+(w1-w0)*t)).buffer(0))
