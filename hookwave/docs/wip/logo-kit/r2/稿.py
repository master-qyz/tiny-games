from 字骨 import *
def SH2(*a): XY[0]=a
S_='zcool-qingke-huangyou'; AL='alimama-shu-hei-ti'
def tp(C,f): return Polygon(taper(C,f)).buffer(0)
def drops(L): return ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r*.62}" ry="{r}" transform="rotate({a} {x} {y})" fill="#dff6ff"/>' for x,y,r,a in L)
# 1 一线穿日：绷直的线从字背后穿过去，只在「日」里露到前面，正好当中间那一横
def A():
    v,h=124,78; B=bones(v,h,ri=0,ro=3); W,Hh,g,x0,y0=320,385,28,110,330
    L=[place(b,x0+i*(W+g),y0,W,Hh) for i,b in enumerate(B)]; M=unary_union(L)
    sx=x0+2*(W+g)+.5075*W; sy=y0+.224*Hh; k=.235
    C=[(x,sy+(sx-x)*k-max(0,(x-sx-160))**2*.00016) for x in np.linspace(10,1500,150)]
    T=tp(C,lambda t:4+13*t**.9); i0=x0+2*(W+g)+W*.19; i1=x0+2*(W+g)+W*.83; fr=T.intersection(bx(i0,0,i1,900))
    b=low(T,4)+P(T,'url(#cs)')+low(M)+P(M,'url(#wt)')+P(fr.buffer(5).intersection(bx(i0-20,0,i1+20,900)),NV)+P(fr,'url(#cs)')
    x,y=C[-1]; b+=P(spark(x,y,100,.15),GOLD)+P(spark(x,y,50,.24),'#fff')+P(spark(1290,150,24),'#fff')+P(spark(1180,230,14),'#fff')+drops([(60,610,13,40),(100,640,8,60),(36,650,7,20)])
    f=Polygon(spline([(140,132),(260,112),(380,140),(530,116)],14)+[(494,186)]+spline([(532,258),(380,280),(260,250),(140,270)],14)); b+=low(f,7)+P(f,CORAL)+P(LineString([(132,92),(132,300)]).buffer(8),'#fff')+P(Point(132,86).buffer(14),GOLD)+P(small(S_,'钓鱼佬',176,146,94,16),'#fff')
    SH2(20,70,.97);out('稿1',b)
# 2 钩星：勹是鱼钩，那一点是星；名字竖写在长浮漂上
def Bb():
    v,h=140,92; B=bones(v,h,hook=0,ro=3); W,Hh,g,x0,y0=296,400,30,290,340
    L=[place(b,x0+i*(W+g),y0,W,Hh) for i,b in enumerate(B)]; f=lambda u,w:(x0+u*W/1000,y0+w*Hh/1000)
    pie=S([f(712,-90),f(625,150),f(480,360)],42,1,12)
    J=S([f(590,196),f(800,184),f(935,262),f(955,520),f(940,820),f(790,992),f(600,960),f(540,770)],40,1,22)
    x,y=f(540,770); barb=Polygon([(x-13,y+18),(x-6,y-66),(x+52,y+32),(x+9,y+16)])
    G=unary_union([pie,J,barb]).buffer(-2).buffer(4).buffer(-2); e=f(722,-138); st=star(*f(735,560),58,.3,-62,4,2)
    C=bez([e,(e[0]+30,150),(e[0]+300,20),(1200,70),(1480,215)],140); T=tp(C,lambda t:3.5+13*t**2)
    M=unary_union(L); ring=Point(e).buffer(20).difference(Point(e).buffer(10)); tr=spark(*C[-1],96,.17)
    b=low(T,3)+P(T,'url(#cs)')+low(M)+low(unary_union([G,ring]))+P(M,'url(#wt)')+P(G,'url(#gd)')+P(ring,'url(#gd)')+P(st,'#fff')+P(tr,'#fff')+P(spark(1330,90,20),'#fff')+drops([(e[0]-44,e[1]-10,12,-40),(e[0]-62,e[1]+26,8,-60)])
    cx=175; bd=Polygon(taper([(cx,236+i*5.9) for i in range(91)],lambda t:8+58*math.sin(math.pi*min(1,.0+1.0*t**.93))**.8)).buffer(2).buffer(0); g3=lambda y0,y1:bd.intersection(bx(0,y0,400,y1)); an=LineString([(cx,96),(cx,250)]).buffer(4.5); tail=LineString([(cx,755),(cx,800)]).buffer(4)
    b+=low(unary_union([bd,an,tail]),7)+P(unary_union([an,tail]),GOLD)+P(LineString([(cx,90),(cx,132)]).buffer(8),CORAL)+P(bd,'#fff')+P(g3(0,366),CORAL)+P(g3(366,376),GOLD)+P(g3(664,900),TEAL)+P(vert(S_,'钓鱼佬',cx,392,80,8),NV); SH2(30,0,.97);out('稿2',b)
# 3 船上的人：名字漆在小黄船上，人站着甩竿，线从大字头上飞过去
def Cc():
    v,h=134,84; B=bones(v,h,ro=3); L=[]; x=386
    for i,b in enumerate(B): k=[250,262,278,300][i]; L.append(place(b,x,690-k*1.4-i*20,k,k*1.4,8)); x+=k+20
    M=unary_union(L); b=''
    R=bez([(236,470),(258,380),(330,250),(452,212)],60); C=bez([(452,212),(640,150),(1060,150),(1510,60)],140)
    b+=low(tp(C,lambda t:2+14*t**1.8),4)+P(tp(C,lambda t:2+14*t**1.8),'url(#cs)')+low(M)+P(M,'url(#wt)')
    hull=Polygon([(18,600)]+spline([(18,600),(150,622),(270,612),(398,556)],14)+spline([(398,556),(372,650),(318,744)],10)+[(52,744)]).buffer(-4).buffer(4)
    sea=Polygon(spline([(4,756),(60,730),(130,756),(200,730),(270,756),(340,728),(400,748)],12)+spline([(400,756),(300,792),(200,784),(100,794),(4,764)],12))
    man=unary_union([Point(176,446).buffer(23),Polygon([(150,432),(222,436),(224,446),(150,444)]),S([(170,470),(158,560)],54,0,44),S([(152,552),(134,632)],23,0,18),S([(172,552),(200,632)],23,0,18),S([(178,484),(214,502),(240,466)],18,1,14)])
    b+=low(tp(R,lambda t:8-5.5*t),4)+P(tp(R,lambda t:8-5.5*t),GOLD)+low(unary_union([hull,man]),6)+P(man,'#fff')+P(man.intersection(bx(0,482,215,560)),CORAL)+P(hull,GOLD)+P(hull.intersection(bx(0,718,600,800)),CORAL)+P(sea,TEAL)+P(small(AL,'钓鱼佬',70,640,74,10,1.0),NV)
    b+=P(spark(1505,62,100,.16),'#fff')+P(spark(1330,58,20),'#fff'); SH2(20,60,.95);out('稿3',b)
# 4 一撇成线：「穿」的那一撇就是甩出去的线
def Dd():
    v,h=140,84; B=bones(v,h,ya=0,ro=3); W,Hh,g,x0,y0,sk=306,410,40,150,330,14
    L=[place(b,x0+i*(W+g),y0,W,Hh,sk) for i,b in enumerate(B)]; ox=x0+W+g; f=lambda u,w:(ox+u*W/1000+(1-w/1000)*Hh*math.tan(math.radians(sk)),y0+w*Hh/1000)
    C=spline([(30,850),(270,826),f(80,985),f(430,850),f(640,680),f(850,430),f(985,170),f(1090,-160),f(1185,-640)],30)
    tl=lambda q:cut(q,C,22,24); L=[L[0],tl(L[1]),tl(L[2]),L[3]]; M=unary_union(L); T=tp(C,lambda t:2+19*math.sin(math.pi*min(1,t*1.15+.0))**1.1+7*t)
    b=low(M)+P(M,'url(#wt)')+P(T,'url(#cs)')+P(spark(*C[-1],112,.15),GOLD)+P(spark(*C[-1],56,.24),'#fff')+P(spark(1240,170,26),'#fff')+P(spark(1370,250,15),'#fff')+P(spark(930,130,15),'#fff')
    tg=Polygon([(300,150),(728,150),(692,284),(266,284)]).buffer(5); n=unary_union([small('dyh',c,322+i*122,168,100,0) for i,c in enumerate('钓鱼佬')]); b+=low(tg,6)+P(tg,CORAL)+P(n,'#fff'); SH2(40,55,.93);out('稿4',b)
for q in(A,Bb,Cc,Dd): q()
