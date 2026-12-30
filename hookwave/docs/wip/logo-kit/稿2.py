from 画 import *
big=word(S,'钓穿星辰',0,0,400,gap=6); W=unary_union(big); a,b0,c,e=W.bounds
def f(x,y): t=(x-a)/(c-a); k=.60+.34*t**1.1; X=225+(t*.84+.16*t*t)*990; base=690-96*t-150*t**2.2; return (X+(e-y)*.08*k, base-(e-y)*k)
sm=unary_union(word(S,'钓鱼佬',0,0,142,gap=6)); s0=sm.bounds; sm=warp(sm,lambda x,y:(196+x-s0[0]+(s0[3]-y)*.05,352-34*((x-s0[0])/(s0[2]-s0[0]))-(s0[3]-y))); L=unary_union([warp(W,f),sm])
C=spline([(96,560),(130,690),(270,800),(520,826),(800,790),(1060,700),(1300,540),(1440,330),(1470,170)],40); n=len(C); k=int(n*.52); Rr=C[:k+1]; Ln=C[k:]
b=P(extr(L,7,21),INK)+P(Polygon(taper(Ln[-95:],lambda t:1+34*t**2)).buffer(0),'url(#cm)')+P(L,'url(#wt)')+rod(Rr,17,4)+ln(Ln,6,'#fff7cf')
x,y=C[-1]; b+=''.join(ln([(x+math.cos(q)*102,y-30+math.sin(q)*102),(x+math.cos(q)*(136 if i%2 else 160),y-30+math.sin(q)*(136 if i%2 else 160))],10,'#fff') for i,q in enumerate([-2.9,-2.4,-1.9,-1.4,-.9,-.4,.1]))+P(star(x,y-30,92,.47,-82,5,8),INK,'transform="translate(5,13)"')+P(star(x,y-30,92,.47,-82,5,8),GOLD)+lure(x-4,y+38,tan(C,-1),1.3)
for u,v,r in[(1230,150,22),(1080,110,13),(1520,470,16),(930,200,15)]: b+=P(spark(u,v,r),'#fff')
SH[0]='translate(40,96) scale(.9)'; shoot('稿2',wrap_svg(b,f'<linearGradient id="cm" gradientUnits="userSpaceOnUse" x1="1150" y1="640" x2="1470" y2="200"><stop offset="0" stop-color="{TEAL}" stop-opacity="0"/><stop offset=".45" stop-color="{TEAL}"/><stop offset=".75" stop-color="{GOLD}"/><stop offset="1" stop-color="{CORAL}"/></linearGradient>'),bg=BG)
