from 画 import *
# 钩住星：第二个「钓」的右半边就是一枚大鱼钩（勹＝钩身，丶＝被钩住的星）；钩眼拴着线，线一路甩上天
h=360; q=word(A,'钓穿星辰',300,360,h,gap=26,sx=.84); W0=q[0]; a,b0,c,e=W0.bounds; mid=a+(c-a)*.43
left=W0.intersection(Polygon([(0,0),(mid,0),(mid,900),(0,900)])); K=[g for g in left.geoms if g.area>200] if hasattr(left,'geoms') else [left]; left=unary_union(K)
L=unary_union([left,*q[1:]]); L=affinity.translate(L,0,0); sm=unary_union(word(A,'钓鱼佬',760,176,140,gap=12,sx=.9))
hx=mid+20; w=25; H=spline([(hx+46,214),(hx+34,300),(hx+4,436)],16) # 撇
top=[(hx+30,404),(c-20,404),(c-2,430),(c-4,600)]; J=spline([(hx+34,412),(c-60,410),(c-14,452),(c-12,560),(c-22,664),(c-82,716),(c-150,684),(c-160,622)],30)
pie=Polygon(taper(spline([(hx+58,330),(hx+40,410),(hx-6,500)],20),lambda t:23-5*t)).buffer(3); hook=unary_union([Polygon(taper(J,lambda t:24-6*t)).buffer(3)]); barb=Polygon([(c-160-26,640),(c-168,560),(c-118,634),(c-146,628)]).buffer(3)
G=unary_union([pie,hook,barb]); ey=(hx+66,302)
C=bez([ey,(hx+90,70),(hx+420,-70),(1180,20),(1640,170)],140); T=Polygon(taper(C[60:],lambda t:1+26*t**2.2)).buffer(0)
b=P(extr(unary_union([L,sm]),8,20),INK)+P(extr(unary_union([G,star((c+hx)/2-14,566,58,.47,-90,5,6)]),8,20),INK)+P(unary_union([L,sm]),'url(#wt)')+P(G,'url(#gd)')+P(star((c+hx)/2-14,566,58,.47,-90,5,6),'#fff')+f'<circle cx="{ey[0]}" cy="{ey[1]}" r="17" fill="none" stroke="{GOLD}" stroke-width="11"/>'
b+=P(T,'url(#cm)')+ln(C,7,'#fff7cf'); 
for u,v,r in[(1330,200,20),(1180,100,13),(330,250,18),(240,420,12)]: b+=P(spark(u,v,r),'#fff')
x,y=C[-1]; b+=P(star(x+20,y+12,84,.47,-74,5,8),INK,'transform="translate(5,13)"')+P(star(x+20,y+12,84,.47,-74,5,8),GOLD)+''.join(ln([(x+20+math.cos(q)*104,y+12+math.sin(q)*104),(x+20+math.cos(q)*(134 if i%2 else 156),y+12+math.sin(q)*(134 if i%2 else 156))],10,'#fff') for i,q in enumerate([-2.1,-1.6,-1.1,-.6,-.1,.4,.9]))
SH[0]='translate(-190,120) scale(.93)'; shoot('稿3',wrap_svg(b,'<linearGradient id="cm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#18c3c6" stop-opacity="0"/><stop offset=".5" stop-color="#18c3c6"/><stop offset="1" stop-color="#f2564f"/></linearGradient><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#ffb52b"/></linearGradient>'),bg=BG)
