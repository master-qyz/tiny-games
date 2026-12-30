import os,sys,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from 库 import *
from shapely.geometry import Polygon,MultiPolygon,LineString
from shapely.ops import unary_union
from shapely import affinity
import numpy as np
INK='#0b3f7d'; NIGHT='#2a2a8c'; GOLD='#ffd126'; CORAL='#f2564f'; TEAL='#18c3c6'
A='alimama-shu-hei-ti'; S='dyh'; Y='ysbth'
def bez(P,n=80):
    P=[np.array(p,float) for p in P]; o=[]
    for t in np.linspace(0,1,n):
        Q=P[:]
        while len(Q)>1: Q=[Q[i]*(1-t)+Q[i+1]*t for i in range(len(Q)-1)]
        o.append(tuple(Q[0]))
    return o
def spline(P,n=26):
    P=[np.array(p,float) for p in P]; P=[2*P[0]-P[1]]+P+[2*P[-1]-P[-2]]; o=[]
    for i in range(1,len(P)-2):
        a,b,c,e=P[i-1:i+3]
        for t in np.linspace(0,1,n,endpoint=i==len(P)-3): o.append(tuple(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-e)*t*t+(-a+3*b-3*c+e)*t**3)))
    return o
def taper(C,w):
    """沿曲线画一条粗细会变的带子。w(t) 半宽"""
    n=len(C); L=[];R=[]
    for i,(x,y) in enumerate(C):
        a=C[max(0,i-1)];b=C[min(n-1,i+1)]; dx,dy=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dy) or 1; k=w(i/(n-1)); L.append((x-dy/l*k,y+dx/l*k)); R.append((x+dy/l*k,y-dx/l*k))
    return L+R[::-1]
def star(x,y,r,k=.42,rot=-90,n=5,rd=0):
    p=[(x+(r if i%2==0 else r*k)*math.cos(math.radians(rot+i*180/n)),y+(r if i%2==0 else r*k)*math.sin(math.radians(rot+i*180/n))) for i in range(2*n)]; g=Polygon(p)
    return g.buffer(-rd).buffer(2*rd).buffer(-rd) if rd else g
def spark(x,y,r,k=.16): return star(x,y,r,k,-90,4)
def geo(P):
    """轮廓（带洞）→ shapely，非零/奇偶都按面积包含算"""
    R=[Polygon(c).buffer(0) for c in P if len(c)>3]; R=[r for r in R if r.area>1]; R.sort(key=lambda r:-r.area); out=None
    ori=[]
    for c in P:
        if len(c)>3: a=sum(c[i-1][0]*c[i][1]-c[i][0]*c[i-1][1] for i in range(len(c))); ori.append((abs(a),a>0,Polygon(c).buffer(0)))
    ori.sort(key=lambda q:-q[0]); s=ori[0][1]; g=unary_union([q[2] for q in ori if q[1]==s]); h=[q[2] for q in ori if q[1]!=s]; return g.difference(unary_union(h)) if h else g
def gd(g):
    if g.is_empty: return ''
    G=g.geoms if hasattr(g,'geoms') else [g]; s=''
    for q in G:
        if q.geom_type!='Polygon': continue
        for r in [q.exterior,*q.interiors]: s+='M'+'L'.join('%.1f %.1f'%p[:2] for p in r.coords)+'Z'
    return s
def warp(g,f):
    G=g.geoms if hasattr(g,'geoms') else [g]; o=[]
    for q in G:
        if q.geom_type!='Polygon': continue
        q=q.segmentize(8); o.append(Polygon([f(*p) for p in q.exterior.coords],[[f(*p) for p in r.coords] for r in q.interiors]).buffer(0))
    return unary_union(o)
def word(fam,txt,x,y,h,gap=0,sx=1,sk=0,each=None):
    out=[]
    for i,ch in enumerate(txt):
        P,adv=glyph(fam,ch); a,b,c,e=box(P); k=h/ (900 if fam!=Y else 760); g=geo(P); g=affinity.translate(g,-a,-b); g=affinity.scale(g,k*sx,k,origin=(0,0)); 
        if sk: g=affinity.skew(g,xs=-sk,origin=(0,h))
        dy=0 if not each else each(i); g=affinity.translate(g,x-g.bounds[0],y+dy+ (h-(e-b)*k)*.5); out.append(g); x=g.bounds[2]+gap
    return out
def P(g,fill,extra=''): return f'<path d="{gd(g)}" fill="{fill}" fill-rule="evenodd" {extra}/>'
def extr(g,dx,dy,n=14): return unary_union([affinity.translate(g,dx*i/n,dy*i/n) for i in range(n+1)])
def stars(seed,n,box,lo=1.2,hi=3.4):
    r=random.Random(seed); return ''.join(f'<circle cx="{r.uniform(box[0],box[2]):.0f}" cy="{r.uniform(box[1],box[3]):.0f}" r="{r.uniform(lo,hi):.1f}" fill="#fff" opacity="{r.uniform(.5,1):.2f}"/>' for _ in range(n))
def lure(x,y,ang,k=1):
    """红白鱼漂饵，尖朝飞的方向"""
    return f'<g transform="translate({x:.0f},{y:.0f}) rotate({ang:.0f}) scale({k})"><path d="M-34 0C-30 -17 8 -20 34 0C8 20 -30 17 -34 0Z" fill="#fff"/><path d="M-2 -15.5C12 -14 24 -8 34 0C24 8 12 14 -2 15.5Z" fill="{CORAL}"/><circle cx="16" cy="-4" r="3.4" fill="{INK}"/><path d="M-34 0L-52 -9L-47 0L-52 9Z" fill="{GOLD}"/></g>'
def wrap_svg(body,defs='',w=1600,h=900): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs><linearGradient id="nt" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3b52d9"/><stop offset=".5" stop-color="#3a2a9e"/><stop offset="1" stop-color="#1c1660"/></linearGradient><linearGradient id="ln" gradientUnits="userSpaceOnUse" x1="100" y1="800" x2="1500" y2="100"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#ffe98a"/><stop offset="1" stop-color="{GOLD}"/></linearGradient><linearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9f1ff"/></linearGradient>{defs}</defs><g transform="{SH[0]}">{body}</g></svg>'
SH=['']
BG='linear-gradient(#59b9e8,#2a86c8 45%,#1f67b4)'
def tan(C,i): a=C[max(0,i-2)];b=C[min(len(C)-1,i+2)]; return math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]))
def rod(C,w0=15,w1=3.2,grip=.2):
    """一根竿：软木握把、一圈圈红线扎的过线环，越往前越细"""
    n=len(C); s=P(affinity.translate(Polygon(taper(C,lambda t:w0+(w1-w0)*t**.8)).buffer(0),7,15),INK,'opacity=".6"'); s+=P(Polygon(taper(C,lambda t:w0*.62+(w1-w0*.62)*t**.8)).buffer(1),GOLD)
    k=int(n*grip); s+=P(Polygon(taper(C[:k],lambda t:w0*(1.12-.12*math.cos(t*9)))).buffer(3),'#ffb765')+P(Polygon(taper(C[k-2:k+4],lambda t:w0*.95)).buffer(2),CORAL)+P(Polygon(taper(C[:5],lambda t:w0*1.1)).buffer(3),CORAL)
    for q in(.36,.5,.63,.75,.86,.95): i=int(q*n); s+=P(Polygon(taper(C[i-2:i+3],lambda t:(w0*.62+(w1-w0*.62)*q**.8)+2)).buffer(1.5),CORAL)
    i=int(n*(grip+.05)); x,y=C[i]; a=tan(C,i); s+=f'<g transform="translate({x:.0f},{y:.0f}) rotate({a:.0f})"><path d="M-16 0h32l-6 26h-20z" fill="{INK}"/><circle cy="42" r="35" fill="{INK}" transform="translate(5,10)"/><circle cy="42" r="35" fill="#fff"/><circle cy="42" r="27" fill="{TEAL}"/><circle cy="42" r="17" fill="{GOLD}"/><circle cy="42" r="6" fill="{INK}"/><path d="M0 42L38 66" stroke="{INK}" stroke-width="7" stroke-linecap="round"/><circle cx="40" cy="67" r="9" fill="{CORAL}"/></g>'
    return s
def ln(C,w,c,o=''): return f'<path d="M{"L".join("%.1f %.1f"%p for p in C)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {o}/>'
