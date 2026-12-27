"""钝切短发（套二女）：发片 = 两条棱线之间的弧面 + 内面 + 厚度壁，全部在发旋收成一点（头顶无洞）。
棱线沿头皮弧长插值并平滑，不会折角；每片发片单独烘一格贴图（高光是绕头一圈的弧形碎块，暗面、发丝线、棱线都按真实尺寸画）。
数据：styles/<id>.json 的 seams / panels / clips / earring / apex；帽形来自设定图 json。"""
import json, os, numpy as np
from scipy.interpolate import PchipInterpolator as PI
from scipy.ndimage import map_coordinates, gaussian_filter1d
from headgeo import Mesh, hexc, vnormals, sm
from hairgeo import cr, loft, solid, tint, CapB
R=os.path.dirname(os.path.abspath(__file__)); CW,CH=256,1024   # 贴图 8×2 格
class Cap(CapB):
    def __init__(s,c,p,apex):
        super().__init__(c,p); s.apex=np.array(apex,float); Y=s.top+(1.0-s.top)*np.linspace(0,1,1500)**2; a=np.radians(np.arange(0,360,15)); r=np.mean([s.r(x,Y+1e-5) for x in a],0); s.L0=r[0]; s.Y=Y; s.U=s.L0+np.r_[0,np.cumsum(np.hypot(np.diff(r),np.diff(Y)))]
    def u(s,y): return np.interp(y,s.Y,s.U)
    def yu(s,u): return np.interp(u,s.U,s.Y),np.minimum(np.asarray(u)/s.L0,1)
    def Q(s,ps,u,rho,off,y=None):
        """按弧长 u 取点；发旋附近整体平移到 apex"""
        y0,k=s.yu(u); y=y0 if y is None else y; q=s.P(ps,y,rho*k,off*np.minimum(k,1)); w=1-sm(0,.40,u); q[...,0]+=s.apex[0]*w; q[...,2]+=(s.apex[1]-s.xc)*w; return q
def seam(cap,keys,ref=None):
    K=np.array([cap.key(q) for q in keys]); K[:,0]=np.unwrap(K[:,0])
    if ref is not None: K[:,0]+=2*np.pi*np.round((ref-K[0,0])/(2*np.pi))
    u=cap.u(np.maximum(K[:,1],cap.top+1e-4)); 
    if u[0]>.02: u=np.r_[0,u]; K=np.vstack([[K[0,0],cap.top,1],K])
    n=300; t=np.linspace(0,u[-1],n); o=[]
    for j in (0,2):
        f=PI(u,K[:,j])(t); m=40; e=np.r_[2*f[0]-f[m:0:-1],f,2*f[-1]-f[-2:-m-2:-1]]; o.append(gaussian_filter1d(e,19)[m:-m])
    return (lambda v:np.interp(v,t,o[0])),(lambda v:np.interp(v,t,o[1])),u[-1]
class Panel:
    def __init__(s,cap,L,R_,p,nr=17,nc=7):
        s.cap=cap; s.p=p; ref=cap.key(L[-1])[0]; s.a=seam(cap,L,ref); s.b=seam(cap,R_,ref); s.hem=p.get('hem'); s.puff=p.get('puff',.018); s.th=p.get('th',.030); at=s.hem['at'] if s.hem else .5; h=(nc+1)//2
        s.S=np.r_[np.linspace(0,at,h),np.linspace(at,1,h)[1:]]; s.T=np.linspace(0,1,nr) if nr<15 else np.r_[np.linspace(0,.76,nr-5),.82,.875,.92,.96,1]
    def par(s,T,S):
        """(T,S) → ps, u, rho, y"""
        a,b=s.a,s.b; u=T*(a[2]*(1-S)+b[2]*S); ps=a[0](a[2]*T)*(1-S)+b[0](b[2]*T)*S; ro=a[1](a[2]*T)*(1-S)+b[1](b[2]*T)*S; y=s.cap.yu(u)[0]; h=s.hem
        if h:
            ye=s.cap.yu(a[2]*(1-S)+b[2]*S)[0]; t=(y-s.cap.top)/(ye-s.cap.top); st=h.get('start',.78); k=sm(st,1,t); at=h['at']; pk=np.where(S<at,S/at,(1-S)/(1-at)); pk=np.sqrt(np.maximum(1-(1-pk)**2,0)) if h.get('round') else pk**h.get('sharp',.85); bs=h.get('base',.35)
            y=y+h['tip']*pk*sm(st-.1,1,t); ro=ro+h['flare']*(bs+(1-bs)*pk)*k**1.4; ps=ps+np.radians(h.get('lean',0))*pk*k
        return ps,u,ro,y
    def surf(s,T,S,dr=0.):
        ps,u,ro,y=s.par(T,S); return s.cap.Q(ps,u,ro,s.puff*(1-np.abs(2*S-1)**2.2)*sm(0,.25,T)-.006+dr,y)
    def build(s,m,cell,pal,nblend=.55):
        cap=s.cap; nc=len(s.S); nr=len(s.T); TT,SS=np.meshgrid(s.T,s.S,indexing='ij'); Vo=s.surf(TT,SS); V=Vo.reshape(-1,3); Fo=[(r*nc+c,(r+1)*nc+c,(r+1)*nc+c+1,r*nc+c+1) if r else (c,nc+c,nc+c+1) for r in range(nr-1) for c in range(nc-1)]; N=vnormals(V,Fo); sp=V-np.array([0,.36,-.44]); sp[:,1]*=.75; sp/=np.linalg.norm(sp,axis=1)[:,None]
        flip=(N*sp).sum()<0; fl=(lambda F:[f[::-1] for f in F]) if flip else (lambda F:F); N=-N if flip else N; N[:nc]=sp[:nc]; Nn=N*(1-nblend)+sp*nblend; Nn/=np.linalg.norm(Nn,axis=1)[:,None]
        oL,oR=[v if v is not None else .84 for v in (s.p.get('oL'),s.p.get('oR'))]; hw=np.ones((nr,nc)); hw[:,0]=.70+.30*sm(oL-.01,oL+.085,Vo[:,0,1]); hw[:,-1]=.70+.30*sm(oR-.01,oR+.085,Vo[:,-1,1]); W1=lambda n,a=1.:np.c_[np.ones((n,3)),np.full(n,a)]
        m.add(V,fl(Fo),W1(len(V)),Nn,np.c_[(cell[0]+.02+.96*SS.ravel())/8,1-(cell[1]+.002+.996*TT.ravel())/2],hw.ravel())
        # 内面
        sp_=(nc-1)//2 if nc<9 else 2; Si=s.S[::sp_]; ni_=len(Si); T2,S2=np.meshgrid(s.T,Si,indexing='ij'); Vi=s.surf(T2,S2,-s.th*(.25+.75*sm(0,.6,T2))); r0=max(1,int(np.searchsorted(Vo[:,nc//2,1],min(oL,oR)-.16))-1); A=Vi.reshape(-1,3); q=lambda r,c:r*ni_+c; F=[(q(r,c),q(r,c+1),q(r+1,c+1),q(r+1,c)) for r in range(r0,nr-1) for c in range(ni_-1)]; ni=np.array([0,.36,-.44])-A; ni/=np.linalg.norm(ni,axis=1)[:,None]; m.add(A,fl(F),W1(len(A),0),ni,np.tile(pal(2),(len(A),1)))
        # 侧壁、尾壁
        for c,ci,o_ in ((0,0,oL),(nc-1,ni_-1,oR)):
            W=np.vstack([Vo[:,c],Vi[:,ci]]); F=[(r,nr+r,nr+r+1,r+1) for r in range(1,nr-1) if Vo[r+1,c,1]>o_]; F=F if c==0 else [f[::-1] for f in F]; m.add(W,fl(F),W1(len(W)),np.vstack([Nn.reshape(nr,nc,3)[:,c]]*2),np.tile(pal(1),(len(W),1)),np.r_[hw[:,c],hw[:,c]])
        W=np.vstack([Vo[-1],Vi[-1]]); F=[f for j in range(ni_-1) for f in [(c,nc+j,c+1) for c in range(j*sp_,(j+1)*sp_)]+[((j+1)*sp_,nc+j,nc+j+1)]]; m.add(W,fl(F),W1(len(W),0),np.vstack([Nn.reshape(nr,nc,3)[-1],Nn.reshape(nr,nc,3)[-1][::sp_]]),np.tile(pal(1),(len(W),1)))
    def bake(s,col,gloss,ss=2):
        """一格贴图：真实尺寸（H）里画高光/暗面/线"""
        w,h=CW*ss,CH*ss; g=(65,33); T0,S0=np.meshgrid(np.linspace(0,1,g[0]),np.linspace(0,1,g[1]),indexing='ij'); ps,u,ro,y=s.par(T0,S0); P=s.surf(T0,S0); wd=np.linalg.norm(np.diff(P,axis=1),axis=2).sum(1); ye=P[-1,:,1]
        S=np.clip(((np.arange(w)+.5)/w-.02)/.96,0,1); T=np.clip(((np.arange(h)+.5)/h-.002)/.996,0,1); ix=np.array(np.meshgrid(T*(g[0]-1),S*(g[1]-1),indexing='ij')); up=lambda A:map_coordinates(A,ix,order=1); PS=np.degrees(up(ps)); Y=up(P[...,1]); WD=np.interp(T,T0[:,0],wd)[:,None]; YE=np.interp(S,S0[0],ye)[None]; S=S[None]; T=T[:,None]
        I=np.tile(hexc(col['b']),(h,w,1)); hx={k:hexc(col[k]) for k in ('s','h','l')}; kd=s.p.get('kind','long')
        # 暗面
        if kd=='bang':
            z=s.p.get('sh',.42); e=1-z*sm(.38,1.0,T)-.03*np.sin(T*14)*sm(.5,.7,T); M=S>e
        else: M=(YE-Y)<s.p.get('hemsh',.030)+s.p.get('hemk',.075)*np.abs(2*S-1)**1.5
        I[M&(T>.3)]=hx['s']
        # 高光：绕头一圈的弧带，切成斜头碎块
        yc=gloss['y']-gloss['amp']*np.cos(np.radians(4*PS))+s.p.get('gy',0); v=(Y-yc)/gloss['half']; q=(PS+v*gloss['slant']+360)%360; M=np.zeros(Y.shape,bool)
        for a,b,k in gloss['blocks']:
            c,hf=(a+b)/2,(b-a)/2; d=np.abs((q-c+180)%360-180); M|=(d<hf)&(np.abs(v)<k*(1-.25*d/hf))
        I[M]=hx['h']
        # 发丝线：中间粗两头尖
        for s0,s1,t0,t1 in s.p.get('lines',[]):
            t=(T-t0)/(t1-t0); c=s0+(s1-s0)*t+.05*np.sin(np.pi*np.clip(t,0,1)); I[(np.abs(S-c)*WD<.0021*np.sin(np.pi*np.clip(t,0,1))**.7)&(t>0)&(t<1)]=hx['l']
        lw=np.minimum(.0040,.07*WD)*(.35+.65*sm(.08,.45,T)); I[(S*WD<lw)|((1-S)*WD<lw)]=hx['l']
        return I.reshape(CH,ss,CW,ss,3).mean((1,3))
def clip(ac,cap,ps,y,col,half=8.5,dy=.016,b=.0175,lo=.004,hi=.019,n=6):
    """贴着头发弯的一字夹"""
    t=np.linspace(-1,1,n); Q=lambda w,o:np.array([cap.P(np.radians(ps+half*x),y-dy*x+w*b,1.0,o) for x in t]); A=[Q(-1,lo),Q(-1,hi),Q(1,hi),Q(1,lo)]; V=np.vstack(A); c=V.mean(0); F=[]
    for k in range(4): F+=[(k*n+i,((k+1)%4)*n+i,((k+1)%4)*n+i+1,k*n+i+1) for i in range(n-1)]
    F+=[(0,n,2*n,3*n),(n-1,4*n-1,3*n-1,2*n-1)]; g=vnormals(V,F[n-1:n]); f=F[n-1]; nn=np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]]); F=F if nn@np.array([np.sin(np.radians(ps)),0,np.cos(np.radians(ps))])>0 else [f[::-1] for f in F]; solid(ac,V,F,col)
def b_bob(o,hd,out):
    from PIL import Image,ImageDraw
    st=json.load(open(f"{R}/styles/{o['id']}.json")); h3=o['hair3d']; c=st['col']; cap=Cap(h3['cap'],st.get('p',2.0),st['apex']); m=Mesh(); TX=f'{out}/hair.png'; tw=tint(c['b'],c['s'])
    pal=lambda i:np.array([(7+(i+.5)/4)/8,.25]); G=lambda e:[tuple(q) if isinstance(q,list) else q for q in (st['seams'][e] if isinstance(e,str) else sum([st['seams'][x] if isinstance(x,str) else [x] for x in e],[]))]
    A=np.zeros((2*CH,8*CW,3)); inner=np.clip(hexc(st['under']['col'])/np.array(tw),0,1)
    for i,p in enumerate(st['panels']):
        q=Panel(cap,G(p['L']),G(p['R']),p,*((16,7) if p.get('kind')=='bang' else (17,p.get('nc',7)))); cell=(i%7,i//7); q.build(m,cell,pal); A[cell[1]*CH:(cell[1]+1)*CH,cell[0]*CW:(cell[0]+1)*CW]=q.bake(c,st['gloss'])
    for i,k in enumerate((hexc(c['b']),hexc(c['s']),inner,hexc(c['l']))): A[CH:,7*CW+i*CW//4:7*CW+(i+1)*CW//4]=k
    im=Image.new('RGB',(2*CW,2*CH),c['b2']); d=ImageDraw.Draw(im); z=lambda P:[(a*2*CW,b*2*CH) for a,b in P]   # 珊瑚长发一格
    d.polygon(z([(0,0),(.30,.0),(.34,.2),(.40,.42),(.28,.62),(.36,.84),(.5,1),(0,1)]),fill=c['s2']); d.polygon(z([(.62,.34),(.74,.42),(.78,.52),(.68,.66),(.60,.54)]),fill=c['h2'])
    for P in ([(.62,.05),(.56,.25),(.68,.5),(.58,.8)],[(.46,.10),(.46,.3),(.52,.55),(.46,.9)]):
        k=z(cr(np.array(P),30)); [d.line([k[i],k[i+1]],fill=c['l2'],width=max(1,int(7*np.sin(np.pi*(i+.5)/29)**.6))) for i in range(29)]
    A[:CH,7*CW:]=np.asarray(im.resize((CW,CH),Image.LANCZOS))/255.; Image.fromarray((np.clip(A,0,1)*255+.5).astype('uint8')).save(TX,optimize=True); TC=(7/8,.0,1,.5)
    # 帽内深色底（发片缝里透出来的是深色细线）
    ns,nu=24,7; yh=lambda a:np.interp(abs(a),[0,30,55,85,115,180],[.185,.185,.30,.36,.46,.60]); W=np.array([[cap.Q(np.radians(a),cap.u(yh(a))*t,1.0,-.024) for t in np.linspace(0,1,nu)] for a in np.linspace(-180,180,ns,endpoint=False)]).reshape(-1,3); F=[(i*nu+j,((i+1)%ns)*nu+j,((i+1)%ns)*nu+j+1,i*nu+j+1) if j else (i*nu,((i+1)%ns)*nu+1,i*nu+1) for i in range(ns) for j in range(nu-1)]; g=vnormals(W,F)
    if (g*(W-np.array([0,.4,-.44]))).sum()<0: F=[f[::-1] for f in F]; g=-g
    m.add(W,F,(1,1,1),g,np.tile(pal(3),(len(W),1)),.0)
    # 后发内衬：从耳后到另一侧鬓发，挡住长发根部；正面看到的“头发里侧”
    u=st['under']; nn=13; ps=np.radians(np.linspace(*u['ps'],nn)); ys=np.linspace(*u['y'],4); W=np.array([[cap.P(a,y,.972+(u['rho'][0]+(u['rho'][1]-u['rho'][0])*(y-ys[0])/(ys[-1]-ys[0])-.972)*np.sin(np.pi*i/(nn-1))**.5) for i,a in enumerate(ps)] for y in ys]).reshape(-1,3); F=[(r*nn+i,r*nn+i+1,(r+1)*nn+i+1,(r+1)*nn+i) for r in range(3) for i in range(nn-1)]; ni=np.array([0,.5,-.42])-W; ni/=np.linalg.norm(ni,axis=1)[:,None]; F=F if (vnormals(W,F)*ni).sum()>0 else [f[::-1] for f in F]; m.add(W,F,np.c_[np.ones((len(W),3)),np.zeros(len(W))],ni,np.tile(pal(2),(len(W),1)),.0)
    af=len(m.f); L=h3['locks']; K=L['呆毛']; k=np.array(K['spine']); C=cr(np.c_[k,K['half_width']],13); w=np.maximum(C[:,3],0); w[-1]=0; b0=pal(0); s0=pal(1); loft(m,C[:,:3],w,.75,(b0[0]-.01,.6,b0[0]+.01,.7),ns=6,nblend=.25,O=np.tile([0,-1.,.25],(13,1)))
    lg=Mesh(); ac=Mesh(); inkc=hexc('#2b3052'); cy=hexc('#5af2e2')
    for name,sg in (('长发-角色左',1),('长发-角色右',-1)):
        K=L[name]; k=np.array(K['spine']); k[0]=[sg*.215,.845,-.885]; hw=np.array(K['half_width'],float); hw[0]=.060; C=cr(np.c_[k,hw],17); w=np.maximum(C[:,3],0); w[-1]=0; O=np.tile([sg*.35,-.25,-.9],(17,1)); loft(lg,C[:,:3],w,.55,TC,ns=8,O=O,nblend=.15)
        i0=10; T=C[i0:,:3]+np.linspace(0,1,7)[:,None]*np.array([-sg*.17,-.16,-.02])+np.array([-sg*.035,0,.01]); loft(lg,T,w[i0]*np.array([.62,.60,.56,.48,.36,.2,0]),.6,(TC[0],.2,TC[2],.4),ns=6,O=O[:7],nblend=.15)   # 分叉尾
        Q=cr(C[:,:4],[.265,.275,.34,.350]); loft(ac,Q[:,:3],Q[:,3]*1.20,.62,(0,0,1,1),ns=8,O=O[:4],nblend=.1,col=inkc); Q=cr(C[:,:4],[.285,.330]); loft(ac,Q[:,:3],Q[:,3]*1.235,.64,(0,0,1,1),ns=8,O=O[:2],nblend=.1,col=cy)   # 发圈
    for q in st['clips']: clip(ac,cap,*q,hexc('#17b3a6'))
    e=st['earring']; V=np.array([(e[0],e[1],e[2]),(e[0]+.022,e[1]+.038,e[2]),(e[0],e[1]+.038,e[2]+.022),(e[0]-.022,e[1]+.038,e[2]),(e[0],e[1]+.038,e[2]-.022),(e[0],e[1]+.094,e[2])]); F=[(0,1,2),(0,2,3),(0,3,4),(0,4,1),(5,2,1),(5,3,2),(5,4,3),(5,1,4)]; cc=V.mean(0); solid(ac,V,[f if np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]])@(V[list(f)].mean(0)-cc)>0 else f[::-1] for f in F],cy)
    return dict(hair=dict(mesh=m,mat='hair',tex=TX,tint=tw,ink=c['l'],w=.0095,ahoge_from=af,thr=-.14),hair_long=dict(mesh=lg,mat='hair_long',tex=TX,tint=tint(c['b2'],c['s2']),ink=c['l2'],w=.0095,thr=-.15),acc=dict(mesh=ac,mat='acc',tint=(.72,.72,.86),ink='#22203a',w=.0080,thr=-.05))
