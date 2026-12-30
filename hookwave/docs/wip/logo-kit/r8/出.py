# B 版正式文件：logo-zh.svg / logo-en.svg（会动，系统「减弱动态效果」时自动停）、静态 svg。python3 r8/出.py 输出目录
import sys,os; sys.dont_write_bytecode=True; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from 字 import *
YE,WH_,CO_,TQ_,NV_='#ffd60a','#ffffff','#ff5c4e','#26d0d4','#0a2c68'; SD=10
def pth(g): # 收点、取整，体积小
    s=''
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        if q.area<30: continue
        q=q.simplify(.35)
        for r in [q.exterior,*q.interiors]: s+='M'+' '.join('%g,%g'%(round(x,1),round(y,1)) for x,y in list(r.coords)[:-1])+'Z'
    return s
def sweep(g): return unary_union([affinity.translate(g,i,i) for i in range(0,SD+1)]).buffer(.4)
def make(z,out,anim=True):
    t,b,W,H,S=glyphs(z); lam=W/3; f=lambda x:11*math.sin(2*math.pi*x/lam+.5)+3*math.sin(4*math.pi*x/lam)
    X=list(np.arange(-120,W+121,6)); hg=7
    up=Polygon([(-120,-200)]+[(W+120,-200)]+[(x,S+f(x)-hg) for x in X[::-1]]); dn=Polygon([(x,S+f(x)+hg) for x in X]+[(W+120,H+200),(-120,H+200)])
    b=rnd(b.intersection(dn),5); upS=affinity.translate(up,SD,SD); ts=t if anim else rnd(t.intersection(up),5)
    wl=S+(H-S)*(.745 if z=='中' else .675); u=lambda x:9*math.sin(2*math.pi*x/lam)+2.5*math.sin(4*math.pi*x/lam+1); XX=list(np.arange(-lam-60,W+61,7)); th=22
    lo=lambda x:th+3*math.sin(2*math.pi*x/lam-1.1)
    band=lambda off,g2:Polygon([(x,wl+off(x)) for x in XX]+[(XX[-1],H+80),(XX[0],H+80)])
    tq=band(u,0); co=band(lambda x:u(x)+lo(x),0); i=z=='中' and 'z' or 'e'; P0=22; vb=f'{-P0} {-P0-6} {round(W+2*P0+SD)} {round(H+2*P0+SD+(10 if z=="中" else 0))}'
    css=f'<style>.{i}r{{transform-origin:{W/2:.0f}px {S:.0f}px;animation:{i}r 4s ease-in-out infinite}}.{i}w{{animation:{i}w 4s linear infinite}}.{i}b{{animation:{i}b 4s ease-in-out infinite}}@keyframes {i}r{{0%,to{{transform:translateY(-3px) rotate(-1deg)}}50%{{transform:translateY(3px) rotate(1deg)}}}}@keyframes {i}w{{to{{transform:translateX({lam:.1f}px)}}}}@keyframes {i}b{{0%,to{{transform:translateY(5px)}}50%{{transform:translateY(-6px)}}}}@media(prefers-reduced-motion:reduce){{.{i}r,.{i}w,.{i}b{{animation:none}}}}</style>' if anim else ''
    c=lambda n:f' class="{i}{n}"' if anim else ''
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img" aria-label="{"乘舟钓浪" if z=="中" else "HOOKWAVE"}">{css}<defs><path id="{i}t" d="{pth(ts)}"/><clipPath id="{i}l"><path d="{pth(b)}"/></clipPath>'
    if anim: s+=f'<clipPath id="{i}u"><path d="{pth(up)}"/></clipPath><clipPath id="{i}s"><path d="{pth(upS)}"/></clipPath>'
    a1,a2=(f' clip-path="url(#{i}s)"',f' clip-path="url(#{i}u)"') if anim else ('','')
    s+=f'</defs><path d="{pth(sweep(b))}" fill="{NV_}"/><g{a1}><path{c("r")} d="{pth(sweep(ts))}" fill="{NV_}"/></g><g{a2}><use href="#{i}t"{c("r")} fill="{YE}"/></g><path d="{pth(b)}" fill="{WH_}"/><g clip-path="url(#{i}l)"><g{c("b")}><g{c("w")}><path d="{pth(tq)}" fill="{TQ_}"/><path d="{pth(co)}" fill="{CO_}"/></g></g></g></svg>'
    n=f'{out}/logo-{"zh" if z=="中" else "en"}{"" if anim else "-still"}.svg'; open(n,'w').write(s); print(n,len(s),vb)
if __name__=='__main__':
    for z in '中英':
        for a in(True,False): make(z,sys.argv[1],a)
