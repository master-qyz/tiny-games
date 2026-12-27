"""纯 numpy 几何：裸头、耳、五官、眼片、眼贴图。坐标 (l 横向, y 向下, d 纵深)，单位 H。"""
import json, numpy as np
sm=lambda a,b,x:(lambda u:u*u*(3-2*u))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
def hexc(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
def mixc(a,b,t): return hexc(a)*(1-t)+hexc(b)*t if isinstance(a,str) else a*(1-t)+b*t
class Mesh:
    """顶点/面/颜色(sRGB+强制阴影a)/法线/UV 容器"""
    def __init__(s): s.v=[];s.f=[];s.c=[];s.n=[];s.uv=[];s.h=[]
    def add(s,v,f,c,n=None,uv=None,hw=None):
        k=sum(len(a) for a in s.v); v=np.asarray(v,float); s.v.append(v); s.f+= [tuple(int(i)+k for i in q) for q in f]
        c=np.asarray(c,float); c=np.broadcast_to(c,(len(v),c.shape[-1])); 
        if c.shape[1]==3: c=np.c_[c,np.ones(len(v))]
        s.h.append(np.ones(len(v)) if hw is None else np.broadcast_to(hw,(len(v),)).astype(float)); s.c.append(c); s.n.append(np.zeros_like(v) if n is None else np.asarray(n,float)); s.uv.append(np.zeros((len(v),2)) if uv is None else np.asarray(uv,float))
    def arr(s): return np.vstack(s.v),s.f,np.vstack(s.c),np.vstack(s.n),np.vstack(s.uv)
    def tris(s): return sum(len(f)-2 for f in s.f)
def vnormals(V,F):
    N=np.zeros_like(V)
    for f in F:
        p=V[list(f)]; n=np.zeros(3)
        for i in range(1,len(f)-1): n+=np.cross(p[i]-p[0],p[i+1]-p[0])
        for i in f: N[i]+=n
    return N/np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
class Head:
    S=[0,.03,.065,.105,.15,.21,.285,.365,.45,.535,.62,.705,.785,.855,.915,.965,1.0]
    ROWS=[0,.006,.020,.045,.080,.125,.180,.245,.305,.36,.41,.45,.485,.515,.545,.575,.605,.633,.658,.679,.694,.704,.714,.724,.736,.752,.772,.790,.804,.818,.828,.836,.844,.855,.868,.884,.900,.916,.934,.952,.968,.982,.992,.998,1.0]
    def __init__(s,o):
        s.o=o; h=o['head']; ys=np.unique(np.r_[.5-.5*np.cos(np.linspace(0,np.pi,1201)),np.linspace(0,1,801)]); s.ys=ys
        g=lambda P,a,b:(lambda P:np.interp(ys,P[:,b],P[:,a]))(np.array(sorted(P,key=lambda q:q[b])))
        s.F=g(h['front'],0,1); s.F[-1]=0; s.F[0]=0; s.f=g(h['prof'],0,1); base=g(h['base'],1,0); s.b=g(h['back'],0,1); s.xj=g(h['jaw'],0,1); s.p=g(h['pexp'],1,0); s.p=s.p-.30*sm(.68,.82,ys)*(1-sm(.90,.98,ys))
        k=sm(.47,.54,ys)*(1-sm(.895,.94,ys)); s.f0=s.f*(1-k)+base*k
        yg=h['gon'][1]; s.yg=yg; xg=np.interp(yg,ys,s.xj); s.dc=np.where(ys<yg-.06,-.42,np.where(ys>yg,s.xj,-.42+(xg+.42)*((ys-yg+.06)/.06)))
        s.nf=np.array(h['neckf']); s.nb=np.array(h['neckb']); s.nw=np.array(h['neckw'])
        s.pl=np.array(o['eye']['plane']); s.ec=o['eye']['centre']
    def at(s,A,y): return np.interp(y,s.ys,A)
    def D(s,l,y,feat=True):
        l=np.abs(np.asarray(l,float)); y=np.asarray(y,float); F=np.maximum(s.at(s.F,y),1e-6); p=s.at(s.p,y); dc=s.at(s.dc,y)
        c=np.maximum(1-np.minimum(l/F,1)**p,0)**(1/p); f0=s.at(s.f0,y); d=dc+(f0-dc)*c
        if not feat: return d
        b=s.at(s.f,y)-f0
        wn=1.30*np.interp(y,[.47,.53,.58,.63,.67,.705,.725,.745,.77],[.07,.040,.031,.030,.034,.040,.042,.052,.09]); wl=np.interp(y,[.74,.78,.80,.84,.87,.92],[.075,.095,.100,.100,.090,.11])
        gn=np.maximum(1-(l/wn)**2,0)**2; gl=np.maximum(1-(l/wl)**2,0)**1.6; t=sm(.742,.770,y); d=d+b*(gn*(1-t)+gl*t)
        # 眼窝：把皮肤压到眼平面
        u=(l-s.ec[0])/.158; v=(y-s.ec[1]-.004)/.132; m=1-sm(.80,1.30,np.sqrt(u*u+v*v)); e=np.interp(l,s.pl[:,0],s.pl[:,1]); d=d+m*np.minimum(e-d,0)
        # 眼袋下的苹果肌一点点
        return d+.006*np.exp(-((l-.235)/.07)**2-((y-.715)/.05)**2)
    def N(s,l,y,feat=True):
        l=np.asarray(l,float); h=3e-3; a=(s.D(l+h,y,feat)-s.D(l-h,y,feat))/(2*h); b=(s.D(l,np.asarray(y)+h,feat)-s.D(l,np.asarray(y)-h,feat))/(2*h)
        n=np.stack([-a,-b,np.ones_like(a)],-1); return n/np.linalg.norm(n,axis=-1)[...,None]
    def P(s,l,y,z=0,feat=True):
        """皮肤上 (l,y) 处外移 z 的点"""
        l=np.asarray(l,float); y=np.asarray(y,float); q=np.stack([l,y,s.D(l,y,feat)],-1); return q+s.N(l,y,feat)*z
    def neck(s,y,b):
        a=np.interp(y,s.nf[:,1],s.nf[:,0]); q=np.interp(y,s.nb[:,1],s.nb[:,0]); w=np.interp(y,s.nw[:,0],s.nw[:,1]); return np.array([w*np.sin(b),y,(a+q)/2+(a-q)/2*np.cos(b)])
    def build(s,nb=9,neck_y=1.28):
        S=np.array(s.S); nf=len(S)-1; R=np.array(s.ROWS); K=len(R); yt=.58; Fg=s.at(s.F,s.yg); Ft=s.at(s.F,yt)
        lowy=s.ys[s.ys>=s.yg]; lowF=s.at(s.F,lowy); lend=Fg*S; yJ=np.interp(lend,lowF[::-1],lowy[::-1]); yJ[0]=1; yJ[-1]=s.yg
        th=np.pi/2; yb_end=.888; f=lambda y,yj:np.where(y<=yt,y,yt+(y-yt)*(yj-yt)/(1-yt))
        jf=lambda y:np.interp(y,s.ys,s.xj)-np.interp(y,s.nf[:,1],s.nf[:,0]); yy=np.linspace(.90,.99,200); yj0=float(yy[np.argmin(np.abs(jf(yy)))])
        def ytop(b): return yj0-.004+(.925-yj0+.004)*np.sin(min(b,np.pi/2)) if b<=np.pi/2 else .925
        ysh=lambda b:1.025+.085*np.cos(b)+.012*np.cos(2*b)
        def column(i,feat):
            pts=[];sh=[]
            if i<=nf:
                yk=f(R,yJ[i]); fr=np.clip((yk-yt)/(yJ[i]-yt),0,1)
                l=np.where(yk<=yt,s.at(s.F,yk)*S[i],Ft*S[i]+(lend[i]-Ft*S[i])*fr)
                if i==nf: l=s.at(s.F,yk)
                l=np.minimum(l,s.at(s.F,yk)); d=s.D(l,yk,feat); 
                if i==nf: d=s.at(s.dc,yk)
                d[-1]=s.at(s.dc,yk[-1]); pts=list(np.c_[l,yk,d]); b=th*i/nf; E=pts[-1]
            else:
                j=i-nf; g=th*j/nb; yk=f(R,s.yg+(yb_end-s.yg)*min(1,j/3)); b=th+g; F=s.at(s.F,yk); dc=s.at(s.dc,yk)
                H=np.c_[F*np.cos(g)**(2/2.25) if j<nb else F*0,yk,dc-(dc-s.at(s.b,yk))*np.sin(g)**(2/2.25)]
                NK=np.array([s.neck(y,b) for y in yk]); k=(sm(.76,.90,yk)*sm(0,.42,g))[:,None]; pts=list(H*(1-k)+NK*k); E=pts[-1]
            NT=s.neck(ytop(b),b)
            for t in (.07,.36,.70): 
                q=E+(NT-E)*t; q=q-np.array([0,.012*np.sin(np.pi*t)*max(np.cos(b),0),0]); pts.append(q)
            pts.append(NT); y1=ysh(b)
            for y in (y1,y1+.004,*(y1+(neck_y-y1)*np.array([.2,.42,.62,.81,1.0]))): pts.append(s.neck(y,b))
            sh=[1]*K+[0]*4+[0]+[1]*6
            return np.array(pts),sh
        nc=nf+nb; M=len(R)+4+7
        def grid(feat):
            V=[[0,0,-.42]]; idx=np.zeros((M,2*nc),int); 
            for i in range(nc+1):
                p,_=column(i,feat)
                if i in (0,nc): p[:,0]=0
                for sg in ((1,) if i in (0,nc) else (1,-1)):
                    c=i if sg>0 else 2*nc-i
                    for r in range(1,M): idx[r,c]=len(V); V.append(p[r]*[sg,1,1])
            return np.array(V),idx
        V,idx=grid(True); V0,_=grid(False); F=[]
        for c in range(2*nc):
            e=(c+1)%(2*nc); F.append((0,idx[1,c],idx[1,e]))
            for r in range(1,M-1): F.append((idx[r,c],idx[r+1,c],idx[r+1,e],idx[r,e]))
        N=vnormals(V0,F)
        if (N[idx[10,0]]@np.array([0,0,1]))<0: F=[q[::-1] for q in F]; N=-N
        # 干净的卡通法线：无五官基准面法线 与 球面法线 混合（脸前区球面占比高）
        sp=V0-np.array([0,.50,-.44]); sp[:,1]*=.80; sp/=np.maximum(np.linalg.norm(sp,axis=1),1e-9)[:,None]
        k=(.72+.20*sm(-.46,-.28,V0[:,2]))*(1-sm(.93,1.04,V0[:,1])); k=k[:,None]; N=N*(1-k)+sp*k; N/=np.linalg.norm(N,axis=1)[:,None]
        shade=np.ones(len(V)); 
        for r in range(1,M): shade[idx[r]]=column(3,True)[1][r]
        yl=lambda d:np.interp(d,[-.80,-.70,-.60,-.49,-.45],[.878,.836,.790,.735,.700])
        for c in list(range(nf+1,2*nc-nf)):
            for r in range(1,K): v=V[idx[r,c]]; shade[idx[r,c]]=np.clip(.5+7*(yl(v[2])-v[1]),0,1)
        for c in (nf,2*nc-nf):
            for r in range(1,K): shade[idx[r,c]]=1 if V[idx[r,c]][1]<.735 else .56
        s.V,s.Fc,s.Nn,s.sh,s.idx,s.K,s.nf_,s.nc,s.yj0=V,F,N,shade,idx,K,nf,nc,yj0
        return V,F,N,shade
    def nearN(s,Q,k=6):
        from scipy.spatial import cKDTree
        if not hasattr(s,'kd'): s.kd=cKDTree(s.V)
        d,i=s.kd.query(Q,k); w=1/np.maximum(d,1e-4)**2; n=(s.Nn[i]*w[...,None]).sum(1); return n/np.linalg.norm(n,axis=1)[:,None]
    def ear(s,sg,n=24):
        o=s.o['ear']; P=np.array(o['side']); P=np.vstack([P,P[:1]]); L=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; t=np.linspace(0,L[-1],n,endpoint=False); P=np.c_[np.interp(t,L,P[:,0]),np.interp(t,L,P[:,1])]
        c=np.array([P[:,0].mean()+.004,P[:,1].mean()-.022]); da=P[:,0].max(); col=s.o['col']
        X=lambda q:o['x0']+np.clip(da-q[:,0],0,1)*o['k']-np.clip(q[:,1]-o['ybend'],0,1)*o['kb']
        V=[];C=[];sk,s2,s3=[hexc(col[k]) for k in ('skin','skin2','skin3')]
        for sc,dx,cc in ((.90,-.040,sk),(1.0,-.010,sk),(.985,.004,sk),(.86,.006,sk),(.76,-.004,s2),(.46,-.012,s2),(.30,-.012,s2)):
            q=c+(P-c)*sc; V.append(np.c_[(X(q)+dx)*sg,q[:,1],q[:,0]]); C+= [cc]*n
        q=c[None]; V.append(np.c_[(X(q)-.013)*sg,q[:,1],q[:,0]]); C.append(s3*.5+s2*.5); V=np.vstack(V); F=[]
        R=7
        for r in range(R-1):
            for i in range(n): j=(i+1)%n; F.append((r*n+i,(r+1)*n+i,(r+1)*n+j,r*n+j))
        F+=[((R-1)*n+i,R*n,(R-1)*n+(i+1)%n) for i in range(n)]; N=vnormals(V,F)
        if N[R*n][0]*sg<0: F=[f[::-1] for f in F]; N=-N
        out=np.array([sg*.75,-.15,.45]); out/=np.linalg.norm(out); N=N*.45+out*.55; N/=np.linalg.norm(N,axis=1)[:,None]
        return V,F,np.array(C),N
def blink(h,P,kind):
    """闭眼形变：kind=film 眼片压到下睑线；lash 上睫毛下移成一道弯；crease 双眼皮线略下移"""
    e=h.o['eye']; P=np.array(P,float); up=np.array(e['up']); lo=np.array(e['lo']); l=np.abs(P[:,0]); L=np.interp(l,lo[:,0],lo[:,1]); U=np.interp(l,up[:,0],up[:,1]); x0,x1=lo[:,0].min(),lo[:,0].max()
    u=(l-(x0+x1)/2)/((x1-x0)/2); c=lo[:,1].max()-.018-.040*np.minimum(np.abs(u),1)**2.2-.03*np.maximum(np.abs(u)-1,0)   # 闭眼是一道向下弯的弧
    P[:,1]={'film':c-.002+(P[:,1]-L)*.02,'lash':c-.004+(P[:,1]-U)*.55,'crease':P[:,1]+.045,'low':c+.002+(P[:,1]-L)*.25}[kind]; return P
def band_mesh(h,a,b,z,sg=1,alt=None):
    a=np.array(a);b=np.array(b); n=len(a); W=max(1,int(np.ceil(np.abs(np.hypot(*(a-b).T)).max()/.03))) if n<12 else 1
    V=[];F=[]
    for k in range(W+1): q=a+(b-a)*k/W; V.append(h.P(q[:,0],q[:,1],z))
    V=np.vstack(V)*[sg,1,1]
    if alt: a2,b2=blink(h,a,alt),blink(h,b,alt); V2=np.vstack([h.P(q[:,0],q[:,1],z) for q in (a2+(b2-a2)*k/W for k in range(W+1))])*[sg,1,1]
    for k in range(W):
        for i in range(n-1): F.append((k*n+i,(k+1)*n+i,(k+1)*n+i+1,k*n+i+1))
    p=V[list(F[len(F)//2])]; nn=np.cross(p[1]-p[0],p[2]-p[0])
    if nn[2]<0: F=[f[::-1] for f in F]
    # 去退化
    G=[]
    for f in F:
        u=[];
        for i in f:
            if not any(np.linalg.norm(V[i]-V[j])<1e-5 for j in u): u.append(i)
        if len(u)>2: G.append(tuple(u))
    if alt: return V,G,V2
    return V,G
def features(h):
    """五官网格片（不受光，颜色即最终色）"""
    o=h.o; col=dict(o['col'],white='#ffffff'); m=Mesh(); key=[]; c=lambda b:mixc(col['skin'],col.get(b['col'],b['col']),b.get('alpha',1))
    ln=lines3d(h).arr(); m.add(ln[0],ln[1],ln[2])
    for b in o['eye']['bands']:
        k={'lash':'lash','ink':'lash','crease':'crease','line':'crease'}[b['col']]; my=np.mean(np.array(b['a'])[:,1]); k='low' if my>h.ec[1]+.03 else ('crease' if my<np.array(o['eye']['up'])[:,1].min()-.005 and k!='lash' else k)
        for sg in (1,-1): V,F,V2=band_mesh(h,b['a'],b['b'],b['z'],sg,k); key.append((sum(len(q) for q in m.v),V2)); m.add(V,F,c(b))
    for b in o['face']:
        for sg in ((1,-1) if b.get('mirror') else (1,)): V,F=band_mesh(h,b['a'],b['b'],b['z'],sg); m.add(V,F,c(b))
    m.blink=np.vstack(m.v).copy()
    for k,V in key: m.blink[k:k+len(V)]=V
    return m
def lines3d(h):
    """耳廓内线、下颌线：三维折线 → 细墨片"""
    o=h.o; m=Mesh(); lc=hexc(o['col']['line']); e=o['ear']; da=max(q[0] for q in e['side'])
    def strip(P,w,out,sg,ta,tb):
        P=np.array(P,float); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; n=14; t=np.linspace(0,s[-1],n); P=np.stack([np.interp(t,s,P[:,k]) for k in range(3)],1); P[1:-1]=.25*P[:-2]+.5*P[1:-1]+.25*P[2:]; u=t/s[-1]; T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
        S=np.cross(T,out); S/=np.linalg.norm(S,axis=1)[:,None]; hw=(w/2*np.minimum(1,np.minimum(.12+u/ta,.12+(1-u)/tb)))[:,None]; V=np.vstack([P-S*hw,P+S*hw])*[sg,1,1]; F=[(i,i+1,n+i+1,n+i) for i in range(n-1)]; q=V[list(F[6])]
        if np.cross(q[1]-q[0],q[2]-q[0])@(np.array(out)*[sg,1,1])<0: F=[f[::-1] for f in F]
        m.add(V,F,lc)
    X=lambda d,y:e['x0']+max(da-d,0)*e['k']-max(y-e['ybend'],0)*e['kb']+.012
    for sg in (1,-1):
        for P in e.get('lines',[]): strip([(X(d,y),y,d) for d,y in P],.0062,(.9,0,.3),sg,.35,.4)
        J=np.array(o['head']['jaw']); J=J[J[:,0]<-.345][::3]; strip([(float(h.at(h.F,y))+.0035,y+.001,d) for d,y in J],.0085,(.85,.45,0),sg,.30,.45)
    return m
def blush(h):
    """腮红：贴脸顶点色圆片 + 三道斜线（与皮肤同材质）"""
    o=h.o; b=o['blush']; col=o['col']; sk=hexc(col['skin']); bl=hexc(col['blush']); A=col['blushA']; m=Mesh(); n=18 if b['soft'] else 24
    for sg in (1,-1):
        t=np.linspace(0,2*np.pi,n,endpoint=False); L=[(b['c'][0],b['c'][1])]; C=[sk*(1-A)+bl*A]; F=[]
        rs=((.42,.80),(.72,.35),(1.0,0)) if b['soft'] else ((.55,1),(1,1))
        for r,w in rs: L+=[(b['c'][0]+b['r'][0]*r*np.cos(a),b['c'][1]+b['r'][1]*r*np.sin(a)) for a in t]; C+=[sk*(1-A*w)+bl*A*w]*n
        for k in range(len(rs)):
            for i in range(n):
                j=(i+1)%n; p=1+k*n; F.append((0,p+j,p+i) if k==0 else (p-n+i,p-n+j,p+j,p+i))
        L=np.array(L); lo=np.array(o['eye']['lo']); L[:,1]=np.maximum(L[:,1],np.interp(L[:,0],lo[:,0],lo[:,1],left=0,right=0)+.004)   # 腮红不盖眼睛：压到下睑线以下
        V=h.P(L[:,0],L[:,1],.0034)*[sg,1,1]
        q=V[list(F[0])]; 
        if np.cross(q[1]-q[0],q[2]-q[0])[2]<0: F=[f[::-1] for f in F]
        m.add(V,F,C,h.nearN(V))
        for x in b['lines']:
            u=np.linspace(-1,1,5); w=.0024*(1-.7*u*u); cx=b['c'][0]+x-u*b['slant']*sg; cy=b['c'][1]+u*b['hl']
            V,F=band_mesh(h,np.c_[cx-w,cy],np.c_[cx+w,cy],.0056,1); V=V*[sg,1,1]
            if sg<0: F=[f[::-1] for f in F]
            m.add(V,F,mixc(col['skin'],col[b['ink']],.80),h.nearN(V))
    return m
TW,TH=.32,.32   # 每只眼贴图覆盖范围（H）
def eye_film(h):
    e=h.o['eye']; up=np.array(e['up']); lo=np.array(e['lo']); O=np.vstack([up,lo[::-1]]); m=Mesh(); y0,y1=O[:,1].min(),O[:,1].max(); nr,nc=13,7
    def xr(y):
        X=[]
        for i in range(len(O)):
            a,b=O[i],O[(i+1)%len(O)]
            if (a[1]-y)*(b[1]-y)<=0 and abs(a[1]-b[1])>1e-9: X.append(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))
        return min(X),max(X)
    Y=y0+(y1-y0)*(.5-.5*np.cos(np.linspace(.09,np.pi-.09,nr)))
    BK=[]
    for sg in (1,-1):
        L=[];
        for y in Y: a,b=xr(y); L+=[(x,y) for x in np.linspace(a,b,nc)]
        L=np.array(L); V=h.P(L[:,0],L[:,1],.0025)*[sg,1,1]; F=[]; L2=blink(h,L,'film'); BK.append(h.P(L2[:,0],L2[:,1],.0025)*[sg,1,1])
        for r in range(nr-1):
            for i in range(nc-1): q=(r*nc+i,(r+1)*nc+i,(r+1)*nc+i+1,r*nc+i+1); F.append(q if sg>0 else q[::-1])
        u=(L[:,0]-e['centre'][0])/TW+.5; v=(L[:,1]-e['centre'][1])/TH+.5; m.add(V,F,(1,1,1),h.nearN(V),np.c_[u*.5+(0 if sg>0 else .5),1-v])
    m.blink=np.vstack(BK); return m
def eye_texture(o,path,px=512,ss=3):
    """左半=角色左眼，右半=角色右眼（已镜像到局部坐标，高光都在画面左上）"""
    from PIL import Image,ImageDraw
    e=o['eye']; ex,ey=e['centre']; n=px*ss; I=np.zeros((n,2*n,3)); up=np.array(e['up']); ic=e['iris']; ct=e['iriscol']
    X,Y=np.meshgrid((np.arange(n)+.5)/n*TW-TW/2+ex,(np.arange(n)+.5)/n*TH-TH/2+ey); el=lambda cx,cy,a,b:((X-cx)/a)**2+((Y-cy)/b)**2<1
    uy=np.interp(X,up[:,0],up[:,1]); cx,cy,a,b=ic
    def lay(T,M,c,al=1): T[M]=T[M]*(1-al)+(hexc(c) if isinstance(c,str) else (c[M] if c.ndim==3 else c))*al
    def grad(st):
        t=(Y-(cy-b))/(2*b); return np.stack([np.interp(t,[q[0] for q in st],[q[1][k] for q in st]) for k in range(3)],-1)
    for k,sg in enumerate((1,-1)):
        T=np.ones((n,n,3)); hx=sg
        if o['set']=='b':
            ew,eh=.216,.177 if o['who']=='girl' else .156; iris=el(cx,cy,a,b); G=grad([(0,hexc(ct['c0'])),(.42,hexc(ct['c1'])),(.72,hexc(ct['c2'])),(1,hexc(ct['c3']))]); lid=Y<uy+.20*eh
            lay(T,lid,ct['lidw']); lay(T,iris,ct['rim']); inn=el(cx,cy+.01*eh,a*.86,b*.89); lay(T,inn,G)
            cres=el(cx,cy+b*.34,a*.66,b*.50)&~el(cx,cy+b*.10,a*.70,b*.52)&inn; lay(T,cres,ct['c4']); lay(T,el(cx,cy+.02*eh,a*.40,b*.46),ct['pupil']); lay(T,lid&iris,ct['c0'],.55)
            lay(T,el(cx-hx*a*.36,cy-b*.36,a*.34,b*.30),'#ffffff'); lay(T,el(cx+hx*a*.42,cy+b*.44,a*.15,b*.13),'#ffffff')
        else:
            i0,i1,i2,i3=[ct['iris%d'%q] for q in range(4)]; lid=Y<uy+.026; lay(T,lid,'#c9d0ea'); iris=el(cx,cy,a,b)
            lay(T,iris,grad([(0,hexc(i0)),(.32,mixc(i0,i1,.55)),(.62,hexc(i1)),(.88,hexc(i2)),(1,hexc(i2))]))
            im=Image.new('L',(n,n)); dr=ImageDraw.Draw(im); tp=lambda x,y:((x-ex+TW/2)/TW*n,(y-ey+TH/2)/TH*n)
            for q in np.linspace(12,168,11):
                t=np.radians(q); r1=.86-.10*(int(q)%3==0); dr.polygon([tp(cx+a*.52*np.cos(t),cy+b*.52*np.sin(t)),tp(cx+a*r1*np.cos(t-.09),cy+b*r1*np.sin(t-.09)),tp(cx+a*r1*np.cos(t+.09),cy+b*r1*np.sin(t+.09))],fill=255)
            lay(T,np.array(im)>0,i3,.45); lay(T,el(cx,cy+b*.56,a*.60,b*.26),i3,.38); lay(T,el(cx,cy+b*.02,a*.40,b*.46),i0,.55); lay(T,el(cx,cy-b*.02,a*.30,b*.37),mixc(i0,'#0d0a1c',.72)); lay(T,el(cx,cy-b*.70,a*1.02,b*.52)&iris,i0,.62)
            lay(T,iris&~el(cx,cy,a-.0085,b-.0085),i0); lay(T,Y<uy+.012,i0,.35)
            for dx,dy,ra,rb in ((-.38,-.42,.30,.27),(.40,.44,.15,.12),(.12,.66,.08,.06)): lay(T,el(cx+hx*a*dx,cy+b*dy,a*ra,b*rb),'#ffffff')
        I[:,k*n:(k+1)*n]=T
    J=I.reshape(px,ss,2*px,ss,3).mean((1,3)); Image.fromarray((J*255+.5).astype('uint8')).save(path)
