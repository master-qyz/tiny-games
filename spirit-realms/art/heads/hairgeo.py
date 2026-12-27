"""头发几何：
 - CapB + panel()：钝切发片（套二女）。发片=左右两条棱线之间的弧面 + 厚度壁 + 内面，发尾可斜切/外翘。
 - loft()：任意三维发束（中心线+宽+厚），套一全部发束、呆毛、长马尾、飘带共用。
 发型数据：套一来自 json 的 clumps/buns/cap；套二女的发片棱线在 styles/b-girl.json。"""
import json, os, numpy as np
from headgeo import Mesh, hexc, mixc, vnormals, sm
R=os.path.dirname(os.path.abspath(__file__))
def cr(P,n):
    """向心 CR 样条重采样为 n 点（按弧长）"""
    P=[np.asarray(p,float) for p in P]; E=[2*P[0]-P[1]]+P+[2*P[-1]-P[-2]]; out=[]; k=24
    for i in range(len(P)-1):
        p0,p1,p2,p3=E[i:i+4]; t=np.linspace(0,1,k,endpoint=False)[:,None]; d1,d2,d3=[max(np.linalg.norm((b-a)[:3]),1e-6)**.5 for a,b in ((p0,p1),(p1,p2),(p2,p3))]
        m1=d2*((p1-p0)/d1-(p2-p0)/(d1+d2)+(p2-p1)/d2); m2=d2*((p2-p1)/d2-(p3-p1)/(d2+d3)+(p3-p2)/d3)
        out.append((2*t**3-3*t*t+1)*p1+(t**3-2*t*t+t)*m1+(-2*t**3+3*t*t)*p2+(t**3-t*t)*m2)
    C=np.vstack(out+[P[-1][None]]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C[:,:3],axis=0),axis=1))]; t=np.linspace(0,L[-1],n) if np.isscalar(n) else np.asarray(n)*L[-1]
    return np.stack([np.interp(t,L,C[:,j]) for j in range(C.shape[1])],1)
class CapB:
    def __init__(s,c,p=2.0,yk=(.84,.80)):
        F,f,b=[np.array(c[k]) for k in ('front_half','front_d','back_d')]; s.g=lambda A,y:np.interp(y,A[:,1],A[:,0]); s.F,s.f,s.b=F,f,b; s.xc=-.42; s.top=F[0,1]; s.p=p; s.yk=yk
    def r(s,ps,y):
        y=np.asarray(y,float); w=np.maximum(s.g(s.F,np.minimum(y,s.yk[0])),1e-4); a=np.where(np.cos(ps)>0,s.g(s.f,y)-s.xc,s.xc-s.g(s.b,np.minimum(y,s.yk[1]))); a=np.maximum(a,1e-4)
        return (np.abs(np.sin(ps)/w)**s.p+np.abs(np.cos(ps)/a)**s.p)**(-1/s.p)
    def P(s,ps,y,rho=1.0,off=0.0): r=s.r(ps,y)*rho+off; return np.stack([r*np.sin(ps),np.broadcast_to(y,np.shape(r)),s.xc+r*np.cos(ps)],-1)
    def key(s,q):
        """棱线点：[l,y] 贴帽面(前)；[l,y,d] 绝对位置；{'ps','y','rho'} 柱坐标"""
        if isinstance(q,dict): return np.radians(q['ps']),q['y'],q.get('rho',1.0)
        if len(q)==2 or q[2] is None:
            l,y=q[:2]; w=s.g(s.F,y); a=s.g(s.f,y)-s.xc; u=min(abs(l)/w,.9999); d=a*(1-u**s.p)**(1/s.p); return np.arctan2(l,d),y,1.0
        l,y,d=q; ps=np.arctan2(l,d-s.xc); return ps,y,np.hypot(l,d-s.xc)/float(s.r(ps,y))
def loft(m,C,w,thick,tile,ns=6,col=None,O=None,axis=(0,None,-.44),nblend=.5,v=None,shade=None,nsp=None,cap_ends=True,flat=False):
    """C: n×3 中心线；w: 每点半宽；thick: 厚宽比。截面=椭圆 ns 边，外侧朝 O（默认离头轴方向）"""
    C=np.asarray(C,float); n=len(C); T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    if O is None: O=np.c_[C[:,0]-axis[0],np.zeros(n),C[:,2]-axis[2]]; O/=np.maximum(np.linalg.norm(O,axis=1),1e-6)[:,None]
    O=np.asarray(O,float); O=O-(O*T).sum(1)[:,None]*T; O/=np.maximum(np.linalg.norm(O,axis=1),1e-6)[:,None]; Bn=np.cross(T,O)
    a={4:[180,115,65,0] if flat else [180,90,0,270],5:[180,115,65,0,270],6:[180,135,90,45,0,270],7:[180,140,90,40,0,315,225],8:[180,145,110,70,35,0,315,225]}[ns]; a=np.radians(np.array(a,float)); lat=np.cos(a); out=np.sin(a); up=out>-1e-6   # flat=贴头皮那面只用一片平面封口（描边才不会裂）
    pw=.8; lat=np.sign(lat)*np.abs(lat)**pw
    tk=np.broadcast_to(thick,(n,)); V=C[:,None]+Bn[:,None]*(lat[None,:,None]*w[:,None,None])+O[:,None]*(out[None,:,None]*(w*tk)[:,None,None]); V=V.reshape(-1,3); F=[]
    for r in range(n-1):
        for i in range(ns):
            j=(i+1)%ns
            F.append((r*ns+i,(r+1)*ns+i,(r+1)*ns+j,r*ns+j))
    if cap_ends:
        F.append(tuple(range(ns))); F.append(tuple(range((n-1)*ns,n*ns))[::-1])
    N=vnormals(V,F); cen=np.repeat(C,ns,axis=0)
    if ((V-cen)*N)[np.tile(up,n)].sum()<0: F=[f[::-1] for f in F]; N=-N
    F2=[]
    for f in F:   # 去退化（尖端）
        u=[]
        for i in f:
            if not any(np.linalg.norm(V[i]-V[j])<1e-5 for j in u): u.append(i)
        if len(u)>2: F2.append(tuple(u))
    sp=V-np.array([0,.36,-.44]); sp[:,1]*=.75; sp/=np.maximum(np.linalg.norm(sp,axis=1),1e-6)[:,None]
    Nn=N*(1-nblend)+(sp if nsp is None else nsp)*nblend; Nn/=np.maximum(np.linalg.norm(Nn,axis=1),1e-6)[:,None]
    if v is None: v=np.linspace(0,1,n)
    u=(lat+1)/2; u=np.where(up,u,.5*u+.25); UV=np.c_[tile[0]+(tile[2]-tile[0])*(.02+.96*np.tile(u,n)),1-(tile[1]+(tile[3]-tile[1])*np.repeat(np.clip(v,.004,.996),ns))]
    c=np.ones((len(V),4)); 
    if col is not None: c[:,:3]=np.repeat(np.atleast_2d(col) if np.ndim(col)>1 else np.tile(col,(n,1)),ns,axis=0)
    if shade is not None: c[:,3]=np.repeat(shade,ns)
    m.add(V,F2,c,Nn,UV); return Bn,O,T
def solid(m,V,F,col,shade=1,uv=None):
    V=np.asarray(V,float); 
    for f in F:
        p=V[list(f)]; n=np.cross(p[1]-p[0],p[2]-p[0]); n/=np.linalg.norm(n); m.add(p,[tuple(range(len(f)))],np.r_[col,[shade]],np.tile(n,(len(f),1)),None if uv is None else np.tile(uv,(len(f),1)))
def box(c,ax,ay,az):
    c=np.asarray(c,float); V=[c+sx*np.asarray(ax)+sy*np.asarray(ay)+sz*np.asarray(az) for sx in(-1,1) for sy in(-1,1) for sz in(-1,1)]; F=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]; V=np.array(V)
    G=[]
    for f in F:
        p=V[list(f)]; n=np.cross(p[1]-p[0],p[2]-p[0]); G.append(f if n@(p.mean(0)-c)>0 else f[::-1])
    return V,G
def atlas(path,size,draw,ss=2):
    from PIL import Image,ImageDraw
    n=size*ss; im=Image.new('RGB',(n,n)); d=ImageDraw.Draw(im); draw(im,d,n); im.resize((size,size),Image.LANCZOS).save(path)
def tint(a,b): return tuple(float(x) for x in np.clip(hexc(b)/np.maximum(hexc(a),.02),0,1.2))
# ================= 套二女：钝切短发 + 双股长底层 =================
def b_locks(o,hd,out):
    P=dict(b='#3a4c94',s='#252d62',l='#15142f'); h3=o['hair3d']; cap=CapB(h3['cap'],2.1); m=Mesh(); TX=f'{out}/hair.png'
    def draw(im,d,n):
        d.rectangle([0,0,n,n],fill=P['b']); d.polygon([(n,0),(.66*n,0),(.74*n,.4*n),(.66*n,.7*n),(.8*n,n),(n,n)],fill=P['s']); d.polygon([(.10*n,.30*n),(.52*n,.26*n),(.56*n,.40*n),(.14*n,.44*n)],fill='#7795ea')
        for x in (.38,.60): d.line([(x*n,.1*n),((x-.04)*n,.5*n),(x*n,.9*n)],fill=P['l'],width=n//110)
    atlas(TX,512,draw); yh=lambda a:np.interp(abs(a),[0,28,45,70,84,110,125,180],[.16,.20,.33,.42,.44,.47,.70,.86]); W=np.array([[cap.P(np.radians(a),cap.top+.004+(yh(a)-cap.top)*q,1.0,-.02) for q in np.linspace(0,1,7)**1.6] for a in np.linspace(-180,180,28,endpoint=False)]).reshape(-1,3); F=[(i*7+j,((i+1)%28)*7+j,((i+1)%28)*7+j+1,i*7+j+1) for i in range(28) for j in range(6)]; g=vnormals(W,F)
    if (g*(W-np.array([0,.4,-.44]))).sum()<0: F=[f[::-1] for f in F]; g=-g
    m.add(W,F,(1,1,1),g,np.tile([.2,.05],(len(W),1)))
    for k,A in h3['locks'].items():
        C=cr(np.c_[np.array(A['spine']),A['half_width']],9); w=np.maximum(C[:,3],0); w[-1]=0; loft(m,C[:,:3],w,.45,(0,0,1,1),ns=6,nblend=.4,cap_ends=False,O=C[:,:3]-np.array([0,.38,-.44]))
    # 刘海：设定图正面的锯齿轮廓 → 每个尖一束；挑染是同一贴图乘青色顶点色
    B=np.array(h3['bangs_front']); tip=[i for i in range(1,len(B)-1) if B[i,1]>B[i-1,1] and B[i,1]>B[i+1,1]]; val=[0]+[i for i in range(1,len(B)-1) if B[i,1]<B[i-1,1] and B[i,1]<B[i+1,1]]+[len(B)-1]; A_=np.radians(np.linspace(-95,95,381)); st=np.array(h3['streak_front']); sx=st[np.argmax(st[:,1]),0]
    def on(l,y,off): q=cap.P(A_,np.full(381,max(y,cap.top+.006)),1.0,off); return q[np.argmin(np.abs(q[:,0]-l))]
    for i in tip:
        a=max(v for v in val if v<i); b=min(v for v in val if v>i); xa,xb=B[a,0],B[b,0]; L=B[i]; xm=(xa+xb)/2; hw=abs(xa-xb)/2; k=abs(L[0]-sx)<.03; off=.022 if k else .012
        Y=[cap.top+.02,.06,.16,.30,.42,L[1]]; X=[xm*.45,xm*.68,xm*.88,xm,xm*.5+L[0]*.5,L[0]]; H=np.array([.45,.75,1.0,1.02,.62,0])*max(hw,.055)
        C=cr(np.c_[np.array([on(x,y,off) for x,y in zip(X,Y)]),H],11); w=np.maximum(C[:,3],0); w[-1]=0; loft(m,C[:,:3],w,.34,(0,0,1,1),ns=6,nblend=.5,col=(.95,1.9,1.35) if k else None,O=C[:,:3]-np.array([0,.38,-.44]))
    for sg in (1,-1):   # 鬓角
        C=cr(np.array([[sg*.36,.20,-.26,.085],[sg*.385,.36,-.24,.085],[sg*.375,.47,-.235,.06],[sg*.362,.60,-.23,0]]),7); w=np.maximum(C[:,3],0); w[-1]=0; loft(m,C[:,:3],w,.30,(0,0,1,1),ns=6,nblend=.5)
    return dict(hair=dict(mesh=m,mat='hair',tex=TX,tint=tint(P['b'],P['s']),ink=P['l'],w=.0095,thr=-.10))
# ================= 套一：丸子头 / 碎发，全部发束来自设定图 json =================
class CapA:
    def __init__(s,c): s.zc,s.pw,s.top=c['zc'],c['pw'],c['top']; s.W,s.F,s.B=[np.array(c[k]) for k in 'WFB']; s.yh=c['yh']
    def S(s,ph,y,o=0.):
        a=np.radians(ph); sx,cx=np.sin(a),np.cos(a); y_=max(y,s.top); f=lambda T:np.interp(y_,T[:,0],T[:,1]); w=f(s.W); d=f(s.F) if cx>0 else f(s.B)
        return np.array([w*np.sign(sx)*abs(sx)**(2/s.pw)+o*sx,y,s.zc+(d-s.zc if cx>0 else s.zc-d)*np.sign(cx)*abs(cx)**(2/s.pw)+o*cx])
    def hair(s,ph): return np.interp(abs(ph),*s.yh)
def a_clumps(o,hd,out):
    P=o['pal']; TX=f'{out}/hair.png'; m=Mesh(); ac=Mesh(); H=lambda k:hexc(P[k])
    g6=lambda i,a=0,b=1:(i/6,a,(i+1)/6,b); T=dict(main=g6(0),plain=g6(1),dye=g6(2),dyen=g6(3),full=g6(4),bun=g6(5,0,.5),rib=g6(5,.5,.9)); SW=g6(5,.9,1); sw=['hair','hair2','hair3','white','main']
    def draw(im,d,n):
        P2=lambda q,A:[((q[0]+(q[2]-q[0])*u)*n,(q[1]+(q[3]-q[1])*v)*n) for u,v in A]; poly=lambda q,A,c:d.polygon(P2(q,A),fill=c)
        def ln(q,A,w,c):
            k=P2(q,cr(np.array(A),30))
            for i in range(29): f=np.sin(np.pi*(i+.5)/29)**.6; d.line([k[i],k[i+1]],fill=c,width=max(1,int(round(w*f*n/1024))))
        rgb=lambda c:tuple(int(round(x*255)) for x in np.clip(c,0,1)); full=[(0,0),(1,0),(1,1),(0,1)]
        def gradrect(q,f):   # 沿 v 渐变
            y0,y1=int(q[1]*n),int(q[3]*n)
            for y in range(y0,y1): d.line([(q[0]*n,y),(q[2]*n-1,y)],fill=rgb(f((y-y0)/(y1-y0))))
        shp=[(1,0),(.62,0),(.70,.15),(.60,.35),(.70,.55),(.62,.75),(.72,.9),(.80,1),(1,1)]
        def strand(q,base,sh,dk,hi,gloss,rim=True):
            poly(q,full,base); poly(q,shp,sh); 
            if rim: poly(q,[(.05,.05),(.10,.05),(.16,.30),(.17,.55),(.10,.86),(.05,.90)],rgb(hexc(base)*.55+hexc(hi)*.45))
            ln(q,[(.40,.05),(.36,.3),(.46,.62),(.42,.88)],3.4,dk); ln(q,[(.66,.10),(.60,.36),(.66,.60),(.58,.80)],3.0,dk)
            if gloss:
                U=np.linspace(.06,.94,9); up=[(u,.30-(.060 if i%2 else .026)*(1-.4*abs(2*u-1))) for i,u in enumerate(U)]; dn=[(u,.30+(.030 if i%2 else .068)*(1-.4*abs(2*u-1))) for i,u in enumerate(U)]; poly(q,up+dn[::-1],hi)
        strand(T['main'],P['hair'],P['hair2'],P['hair3'],P['hairh'],True); strand(T['plain'],P['hair'],P['hair2'],P['hair3'],P['hairh'],False); strand(T['full'],P['dye'],P['dye2'],rgb(H('dye2')*.6+H('hair3')*.4),P['dyeh'],False)
        # 染色发尾：上半段同 main，下半段渐变到染色
        from PIL import Image as I_; box=lambda q:np.array(im.crop([int(q[0]*n),0,int(q[0]*n)+int(n/6),n])).astype(float)
        for q,s0 in ((T['dye'],T['main']),(T['dyen'],T['plain'])): k=sm(.56,.80,np.linspace(0,1,n))[:,None,None]; im.paste(I_.fromarray((box(s0)*(1-k)+box(T['full'])*k).astype('uint8')),(int(q[0]*n),0))
        q=T['bun']; poly(q,full,P['hair']); vs=np.linspace(0,1,40); poly(q,[(.60+.05*np.sin(v*50),v) for v in vs]+[(1,1),(1,0)],P['hair2']); poly(q,[(0,0),(.10,0),(.10,1),(0,1)],P['hair3']); ln(q,[(.42,.20),(.36,.36),(.42,.50),(.36,.62)],2.6,P['hair2']); ln(q,[(.36,.62),(.42,.74),(.36,.90)],2.6,P['hair2'])
        for tn,a0,a1,u0,u1 in ((1,-62,-22,.20,.50),(1,-14,2,.24,.46),(2,-58,-30,.18,.46),(2,-22,-10,.22,.42),(0,-60,-10,.30,.55)): A_=[(tn+1+x/360)/4 for x in (a0,a1)]; poly(q,[(u0+.05,A_[0]),(u0,A_[1]),(u1,A_[1]-.004),(u1+.02,A_[0]+.006)],P['hairh'])
        q=T['rib']; poly(q,full,P['main']); poly(q,[(0,.30),(1,.34),(1,.52),(0,.47)],P['main2']); poly(q,[(0,.76),(1,.80),(1,.92),(0,.88)],P['main2']); poly(q,[(.70,0),(.84,0),(.84,1),(.70,1)],P['white'])
        for i,k in enumerate(sw): poly(SW,[(i/5,0),(i/5+.2,0),(i/5+.2,1),(i/5,1)],P[k])
        d.line([0,0],fill=0)
    atlas(TX,1024,draw); W=lambda k:(SW[0]+(SW[2]-SW[0])*(sw.index(k)+.5)/5,1-.95)
    cap=CapA(o['cap'])
    # 发壳（贴头皮的暗色底，保证发束缝隙不露头皮）
    nph,ny=28,6; G=np.array([[cap.S(q,cap.top+(min(cap.hair(q),.80)-.012-cap.top)*t**1.7,-.016+.017*(t<.01)) for t in np.linspace(.0,1,ny)] for q in np.linspace(-180,180,nph,endpoint=False)]); V=G.reshape(-1,3); F=[(i*ny+j,((i+1)%nph)*ny+j,((i+1)%nph)*ny+j+1,i*ny+j+1) for i in range(nph) for j in range(ny-1)]; F+=[(nph*ny,((i+1)%nph)*ny,i*ny) for i in range(nph)]; V=np.vstack([V,V[::ny].mean(0)]); N=vnormals(V,F)
    if (N*(V-np.array([0,.4,-.44]))).sum()<0: F=[f[::-1] for f in F]; N=-N
    m.add(V,F,(1,1,1),N,np.tile(W('hair'),(len(V),1)),.4); ae=np.array(o['ear']['side']); m.c[-1][:,:3]*=.80
    SEG=dict(main=(15,6),low=(9,4),dye=(6,4),gather=(9,4),rib=(12,4))
    for c in o['clumps']:
        g=c['grp']; n,ns=SEG.get(g,(9,5)); C=np.array(c['c']); k=np.array(c['k'])*c['w']; 
        if c['w']<.03: n,ns=8,4
        if g=='gather':   # 拢发不盖耳朵：耳朵范围内的发束从耳上缘开始
            z=C[:,2]; lim=np.where((z>ae[:,0].min()-.035)&(z<ae[:,0].max()+.11),ae[:,1].min()-.012,9); j=int(np.argmax(C[:,1]<=lim)); C=C[j:]; k=k[j:]
        L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; u=L/L[-1]; t=np.linspace(0,1,n); 
        if g=='main':   # 弯的地方多给点，直的地方少给
            d2=np.linalg.norm(np.gradient(np.gradient(C,u,axis=0),u,axis=0),axis=1); d2=np.convolve(np.pad(d2,3,'edge'),np.ones(7)/7,'valid'); q_=np.r_[0,np.cumsum((.9+d2[1:]/d2.mean())*np.diff(u))]; t=np.interp(t,q_/q_[-1],u)
        Q=np.stack([np.interp(t,u,C[:,j]) for j in range(3)],1); w=np.interp(t,u,k); 
        if g!='rib' and k[-1]<.02*c['w']: w[-1]=0
        yr=.135+.55*np.minimum(C[:,0]**2,.15); cr_=np.nonzero(np.diff(np.sign(C[:,1]-yr)))[0]; ur=float(u[cr_[0]]) if len(cr_) and c['gloss'] and g!='rib' else None; A=[(0,0)]
        if ur and .03<ur<.9: A.append((ur,.30))
        if c.get('dye') and (not ur or c['dye']>ur+.05): A.append((c['dye'],.60))
        A.append((1,1)); v=np.interp(t,*zip(*A)); tile=T['full'] if g=='dye' else (T['dye'] if ur else T['dyen']) if c.get('dye') else T['main'] if ur else T['plain']
        if g=='rib':
            w=np.maximum(w,.013); Tn=(C[-1]-C[-3])/np.linalg.norm(C[-1]-C[-3]); Q=np.vstack([Q,Q[-1]+Tn*.003,Q[-1]+Tn*.052]); w=np.r_[w[:-1],w[-2]*.95,w[-2]*1.6,0]; v=np.r_[t,1,1]; loft(ac,Q,w,.16,T['rib'],ns=4,nblend=.2,v=v); continue
        sh=None
        if g=='main': th_=c['thick']*(.30+.70*sm(.12,.50,t))
        elif g=='gather':   # 尾端收成圆角并往里压，露出错落的弧形边
            T0=(Q[0]-Q[1])/np.linalg.norm(Q[0]-Q[1]); ci=np.array([Q[0][0],0,Q[0][2]+.44]); ci/=np.linalg.norm(ci); e,k0,sk_=(.030,.42,.007) if Q[0][1]>.5 else (.022,.80,.014); Q=np.vstack([Q[0]+T0*e-ci*sk_,Q[0]+T0*e*.62-ci*sk_*.4,Q]); w=np.r_[w[0]*k0,w[0]*max(.86,k0),w]; v=np.r_[v[0],v[0],v]; th_=.24
        else: th_=c['thick']
        if g=='low': ci=np.c_[Q[:,0],0*Q[:,0],Q[:,2]+.44]; Q=Q-ci/np.linalg.norm(ci,axis=1)[:,None]*(.026*(1-sm(.52,.72,Q[:,1])))[:,None]; sh=np.clip(.5+(Q[:,1]-.588)*2,0,1)   # 上层压在下层上的影子
        tn=c['tone'] or 0; col=(1-tn)+tn*H('hair2')/H('hair'); 
        loft(m,Q,w,th_,tile,ns=ns,nblend=.1 if g=='dye' else .5,v=v,col=col,cap_ends=False,flat=g in('gather','low'),shade=sh)
    # 头顶：从中缝向两侧丸子拢过去的发束（原来是一块光板）
    def on(q,o):   # 从头心射线打到帽面
        c0=np.array([0,.36,-.44]); d=np.asarray(q,float)-c0; d/=np.linalg.norm(d); lo,hi=0.,1.2
        for _ in range(30):
            k=(lo+hi)/2; x,y,z=c0+d*k; z-=cap.zc; ins=y>cap.top and (abs(x)/np.interp(y,cap.W[:,0],cap.W[:,1]))**cap.pw+(abs(z)/abs(np.interp(y,*(cap.F if z>0 else cap.B).T)-cap.zc))**cap.pw<1; lo,hi=(k,hi) if ins else (lo,k)
        return c0+d*(lo+o)
    for sg in ((1,-1) if o['buns'] else ()):   # 刘海根与丸子之间
        u=np.linspace(0,1,7)[:,None]; C=(1-u)**2*np.array([sg*.03,-.06,-.36])+2*u*(1-u)*np.array([sg*.20,-.05,-.27])+u*u*np.array([sg*.365,.10,-.33]); C=np.array([on(q,-.012) for q in C]); loft(m,C,np.interp(u[:,0],[0,.3,.7,1],[.03,.062,.066,.045]),.14,T['plain'],ns=4,nblend=.6,cap_ends=False,flat=True,O=C-np.array([0,.36,-.44]))
    for i,(y0,z0) in enumerate(((-.05,-.30),(-.07,-.44),(-.06,-.60),(-.02,-.74),(.07,-.86),(.20,-.93)) if o['buns'] else ()):
        for sg in (1,-1):
            a0=np.array([-sg*.022,y0,z0]); a1=np.array([sg*.275,.0,-.44-.022*i]); u=np.linspace(0,1,7); mid=(a0+a1)/2+np.array([sg*.01,-.05+.02*i,-.03*i*.6]); C=(1-u)[:,None]**2*a0+2*(u*(1-u))[:,None]*mid+u[:,None]**2*a1; C=np.array([on(q,-.004+.018*np.sin(np.pi*min(1,k*1.1))) for q,k in zip(C,u)]); w=np.interp(u,[0,.25,.6,1],[.040,.082,.078,.045]); loft(m,C,w,.20,T['main'] if i in (4,5) else T['plain'],ns=4,nblend=.55,v=np.interp(u,[0,.45,1],[.06,.30,.8]),cap_ends=False,flat=True,O=C-np.array([0,.36,-.44]))
    # 丸子：一条发束从中心一圈圈盘到底，铺满整个球面；贴图 v 沿螺旋方向
    PT=60.; seg=20; pe=2*np.pi*(180/PT+1); n=int(seg*(180/PT+1)); p=np.linspace(0,pe,n+1); X=np.array([0,.24,.70,1.]); RR=np.array([.945,1.0,.995,.945])
    def bun(b):
        c=np.array(b['c'])*[np.sign(b['c'][0]),1,1]; r=b['r']; ax=np.array([.62,-.42,.52]); ax/=np.linalg.norm(ax); e1=np.array([0,-1.,0])+ax*ax[1]*1.; e1/=np.linalg.norm(e1); e2=np.cross(ax,e1)
        ai=PT*(p/(2*np.pi)-1); A=np.radians(np.clip(ai[:,None]+PT*X[None],0,180)); D=np.cos(A)[...,None]*ax+np.sin(A)[...,None]*(np.cos(p)[:,None,None]*e1+np.sin(p)[:,None,None]*e2); V=(c+D*(r*RR)[None,:,None]).reshape(-1,3); F=[(i*4+j,i*4+j+1,i*4+j+5,i*4+j+4) for i in range(n) for j in range(3)]; G_=[]
        for f in F:
            u=[]; [u.append(k) for k in f if not any(np.linalg.norm(V[k]-V[q])<1e-6 for q in u)]
            if len(u)>2: G_.append(tuple(u))
        N=vnormals(V,G_); Dn=D.reshape(-1,3)
        if (N*Dn).sum()<0: G_=[f[::-1] for f in G_]; N=-N
        N=N*.25+Dn*.75; N/=np.linalg.norm(N,axis=1)[:,None]; q=T['bun']; return V,G_,N,np.c_[q[0]+(q[2]-q[0])*(.02+.96*np.tile(X,n+1)),1-(q[1]+(q[3]-q[1])*np.repeat(np.clip(p/pe,.004,.996),4))],c,r
    for b in o['buns']:
        sg=np.sign(b['c'][0]); V,F,N,UV,c,r=bun(b); mr=np.array([sg,1,1]); F=F if sg>0 else [f[::-1] for f in F]; m.add(V*mr,F,(1,1,1),N*mr,UV)
        # 发圈：闭合圆环
        d=np.array([.215,.075,-.47])-c; d/=np.linalg.norm(d); q1=np.cross(d,[0,0,1.]); q1/=np.linalg.norm(q1); q2=np.cross(d,q1); a_=np.linspace(0,2*np.pi,16,endpoint=False); b_=np.radians([90,30,-30,-90,180]); rd=np.cos(a_)[:,None]*q1+np.sin(a_)[:,None]*q2; V=(c+d*r*.62)+rd[:,None]*(r*.80+.017*np.cos(b_)[None,:,None])+d*(.024*np.sin(b_)[None,:,None]); V=V.reshape(-1,3); F=[(i*5+j,((i+1)%16)*5+j,((i+1)%16)*5+(j+1)%5,i*5+(j+1)%5) for i in range(16) for j in range(5)]; N=vnormals(V,F)
        if (N*np.repeat(rd,5,0)).sum()<0: F=[f[::-1] for f in F]; N=-N
        F=F if sg>0 else [f[::-1] for f in F]; ac.add(V*mr,F,(1,1,1),(N*.6+np.repeat(rd,5,0)*.4)*mr,np.tile(W('main'),(len(V),1)))
    return dict(hair=dict(mesh=m,mat='hair',tex=TX,tint=tint(P['hair'],P['hair2']),ink=P['ink'],w=.0080,thr=-.06),acc=dict(mesh=ac,mat='acc',tex=TX,tint=tint(P['main'],P['main2']),ink=P['ink'],w=.0070,thr=-.10))
def build(o,hd,out):
    if o['set']=='a': return a_clumps(o,hd,out)
    if os.path.exists(f"{R}/styles/{o['id']}.json"): import bob; return bob.b_bob(o,hd,out)
    return b_locks(o,hd,out)
