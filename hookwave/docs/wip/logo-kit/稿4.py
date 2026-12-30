from 画 import *
# 弯竿成月：竿弯成一轮大月牙，月牙里是夜空；名字从里头冲出来，线从竿尖甩出去钩住月外的星
cx,cy,r=560,455,372; th=lambda q:math.radians(q); M=[(cx+r*math.cos(th(q)),cy+r*math.sin(th(q))) for q in np.linspace(62,300,110)]
disc=Polygon([(cx+r*math.cos(i*math.pi/60),cy+r*math.sin(i*math.pi/60)) for i in range(120)]); sea=[(cx-r-20,cy+130+16*math.sin(i*.55)) for i in [0]]; wave=Polygon([(x,cy+168+17*math.sin(x*.022)) for x in range(int(cx-r)-20,int(cx+r)+40,10)]+[(cx+r+40,cy+r+60),(cx-r-20,cy+r+60)]).intersection(disc)
big1=unary_union(word(Y,'钓穿',330,300,250,gap=14,sx=1.06)); big2=unary_union(word(Y,'星辰',925,300,250,gap=14,sx=1.06)); W=unary_union([big1,big2]); a,b0,c,e=W.bounds
W=warp(W,lambda x,y:(x+(e-y)*.0,y-70*((x-a)/(c-a))**1.6)); sm=unary_union(word(Y,'钓鱼佬',470,160,118,gap=10,sx=1.06)); L=unary_union([W,sm])
Ln=bez([M[-1],(880,0),(1220,-10),(1490,215)],110)
b=P(affinity.translate(disc,8,20),INK,'opacity=".5"')+P(disc,'url(#nt)')+f'<g clip-path="url(#c)">{stars(9,120,(cx-r,cy-r,cx+r,cy+160),1.4,4)}</g>'+P(wave,TEAL)+P(affinity.translate(wave,0,34).intersection(disc),'#0d8fae')
b+=rod(M,19,5,.16)+P(extr(L,8,21),INK)+P(L,'url(#wt)')+ln(Ln,7,'#fff7cf'); x,y=Ln[-1]; b+=P(star(x+36,y+14,80,.47,-70,5,7),INK,'transform="translate(5,13)"')+P(star(x+36,y+14,80,.47,-70,5,7),GOLD)+lure(x-40,y-34,tan(Ln,-3),1.2)
for u,v,q in[(1240,250,18),(1330,60,13)]: b+=P(spark(u,v,q),'#fff')
SH[0]='translate(20,60) scale(.9)'; shoot('稿4',wrap_svg(b,f'<clipPath id="c"><path d="{gd(disc)}"/></clipPath>'),bg=BG)
