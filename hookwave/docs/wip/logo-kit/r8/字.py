# 「8 两行拼字＋1 吃水线」：自己画的几何粗字，上下两行，中间是水面。glyphs(z) → 上行、下行（shapely，单位＝像素，宽约 1000）
import os,sys; H=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path[:0]=[H,H+'/r2']; sys.dont_write_bytecode=True
from 字骨 import *
R=lambda x0,y0,x1,y1:bx(min(x0,x1),min(y0,y1),max(x0,x1),max(y0,y1))
def L_(p,w,j=2): return LineString(p).buffer(w/2,cap_style=2,join_style=j,mitre_limit=4)
def C_(p,w,w1=None): return Polygon(taper(spline(p,18),lambda t:(w+((w1 or w)-w)*t)/2)).buffer(0)
def rnd(g,r=7): return g.buffer(2.5,join_style=1).buffer(-2.5-r,join_style=1).buffer(r,join_style=1)
def cor(g,x,y,r): # 右下角磨成大圆角
    return g.difference(R(x-r,y-r,x+1,y+1).difference(Point(x-r,y-r).buffer(r,32)))
def cheng(w,h):
    v,t=74,46; return unary_union([L_([(w*.12,h*.085),(w*.88,h*.045)],t+4),R(w*.01,h*.215,w*.99,h*.215+t),R(w*.5-v/2,h*.06,w*.5+v/2,h*1.12),
        R(w*.235,h*.385,w*.235+56,h*.69),R(w*.03,h*.43,w*.25,h*.43+38),L_([(w*.01,h*.665),(w*.27,h*.605)],40),
        R(w*.645,h*.385,w*.645+56,h*.68),L_([(w*.74,h*.525),(w*.97,h*.43)],40),R(w*.645,h*.60,w*.985,h*.60+40),R(w*.985-46,h*.535,w*.985,h*.64),
        C_([(w*.485,h*.70),(w*.40,h*.82),(w*.24,h*.915),(w*.0,h*.99)],56,90),C_([(w*.515,h*.70),(w*.60,h*.82),(w*.76,h*.915),(w*1.0,h*.99)],56,90)])
def zhou(w,h):
    v,t=74,48; return unary_union([L_([(w*.555,-h*.03),(w*.47,h*.15)],66),R(w*.18,h*.125,w*.82,h*.125+t),R(w*.82-v,h*.125,w*.82,h*1.12),C_([(w*.18+v/2,h*.125),(w*.18+v/2,h*.52),(w*.165+v/2,h*.74),(w*.105+v/2,h*.94),(w*.0+v/2,h*1.12)],v,v),
        R(w*.0,h*.505,w*1.0,h*.505+t),L_([(w*.45,h*.318),(w*.55,h*.436)],42),L_([(w*.45,h*.70),(w*.55,h*.835)],44),Polygon([(w*.585,h*.885),(w*.82,h*.885),(w*.82,h*1.12),(w*.66,h*1.12)])])
def diao(w,h):
    v,t=74,46; return cor(unary_union([L_([(w*.285,-h*.09),(w*.035,h*.275)],60),R(w*.17,h*.125,w*.445,h*.125+t),R(w*.06,h*.36,w*.435,h*.36+t),R(w*.0,h*.565,w*.445,h*.565+t),R(w*.175,h*.36,w*.175+v,h*.9),Polygon([(w*.175,h*.85),(w*.175+v,h*.835),(w*.44,h*.755),(w*.475,h*.88),(w*.24,h*.985),(w*.175,h*.985)]),
        L_([(w*.695,-h*.11),(w*.515,h*.39)],66),R(w*.60,h*.135,w*.985,h*.135+t+4),R(w*.985-v,h*.135,w*.985,h*.985),Polygon([(w*.60,h*.862),(w*.985,h*.862),(w*.985,h*.985),(w*.645,h*.985)]),L_([(w*.63,h*.435),(w*.745,h*.655)],62)]),w*.985,h*.985,44)
def lang(w,h):
    v,t=74,42; return unary_union([L_([(w*.03,h*.01),(w*.225,h*.175)],64),L_([(w*.0,h*.315),(w*.18,h*.455)],64),L_([(w*.225,h*.555),(w*.055,h*1.0)],68),
        R(w*.565,-h*.10,w*.565+78,h*.14),R(w*.335,h*.105,w*.91,h*.105+t),R(w*.335,h*.305,w*.91,h*.305+t-4),R(w*.335,h*.50,w*.91,h*.50+t),R(w*.91-v,h*.105,w*.91,h*.56),R(w*.335,h*.105,w*.335+v,h*.9),Polygon([(w*.335,h*.86),(w*.335+v,h*.845),(w*.545,h*.79),(w*.575,h*.905),(w*.40,h*.985),(w*.335,h*.985)]),
        L_([(w*.985,h*.655),(w*.745,h*.79)],52),C_([(w*.555,h*.54),(w*.61,h*.68),(w*.74,h*.84),(w*.985,h*.985)],70,82)])
def lat(c,w,h):
    v,t=min(92,w*.40),72
    if c=='H': return unary_union([R(0,0,v,h),R(w-v,0,w,h),R(0,h*.40,w,h*.40+t)])
    if c=='O': return R(62,62,w-62,h-62).buffer(62).difference(R(v+18,t+18+6,w-v-18,h-t-18-6).buffer(18))
    if c=='K': return unary_union([R(0,0,v,h),Polygon([(v-4,h*.42),(w-v*1.12,0),(w,0),(w*.62,h*.5),(w,h),(w-v*1.16,h),(v-4,h*.60)])])
    if c=='E': return unary_union([R(0,0,v,h),R(0,0,w,t-6),R(0,h*.5-t*.44,w*.93,h*.5+t*.44),R(0,h-t+6,w,h)])
    if c=='V': return Polygon([(0,0),(v,0),(w/2,h*.60),(w-v,0),(w,0),(w/2+v*.58,h),(w/2-v*.58,h)])
    if c=='A': return unary_union([Polygon([(w/2-v*.62,0),(w/2+v*.62,0),(w,h),(w-v,h),(w/2,h*.36),(v,h),(0,h)]),Polygon([(w*.26,h*.62),(w*.74,h*.62),(w*.80,h*.62+54),(w*.20,h*.62+54)])])
    if c=='W': v=v*.92; q=w/2; return unary_union([Polygon([(0,0),(v,0),(w*.275,h*.62),(q-v*.42,h*.1),(q+v*.42,h*.1),(w*.725,h*.62),(w-v,0),(w,0),(w*.80,h),(w*.655,h),(q,h*.46),(w*.345,h),(w*.20,h)])])
def glyphs(z):
    if z=='中': w,h,g=486,384,28; A=[cheng(w,h),zhou(w,h)]; B=[diao(w,h),lang(w,h)]; top=[affinity.translate(q,i*(w+g),0) for i,q in enumerate(A)]; bot=[affinity.translate(q,i*(w+g),h+30) for i,q in enumerate(B)]; W,Hh,S0=2*w+g,2*h+30,h+15
    else:
        h,g=276,15
        def row(T,ws):
            o=[]; 
            for c,w in zip(T,ws): # 按最近距离排，不按方框排
                q=lat(c,w,h); x=(o[-1].bounds[2] if o else 0)-90
                if o:
                    q=affinity.translate(q,x,0)
                    while q.distance(o[-1])<g: q=affinity.translate(q,1,0)
                o.append(q)
            k=1000/o[-1].bounds[2]; return [affinity.scale(q,k,1,origin=(0,0)) for q in o]
        top=[affinity.scale(q,1,1.10,origin=(0,0)) for q in row('HOOK',[240,238,238,236])]; bot=[affinity.translate(affinity.scale(q,1,1.10,origin=(0,h)),0,h+30) for q in row('WAVE',[322,268,246,184])]; W,Hh,S0=1000,2*h+30,h+15
    return rnd(unary_union(top)),rnd(unary_union(bot)),W,Hh,S0
