import os,sys,importlib,numpy as np,cv2; sys.dont_write_bytecode=True
sys.path.insert(0,'/home/user/tiny-games/hookwave/docs/wip/logo-kit/r8'); m=importlib.import_module('字'); from PIL import Image,ImageDraw
S=os.environ.get('OUT','/tmp')+'/'
WH,YE,CO,TQ,NV=[np.array(c,'f4')/255 for c in((255,255,255),(255,214,10),(255,92,78),(38,208,212),(10,44,104))]
def ras(g,W,H,k,pad,ss=4):
    im=Image.new('L',(round((W+2*pad)*k*ss),round((H+2*pad)*k*ss))); d=ImageDraw.Draw(im)
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        d.polygon([((x+pad)*k*ss,(y+pad)*k*ss) for x,y in q.exterior.coords],fill=255)
        for r in q.interiors: d.polygon([((x+pad)*k*ss,(y+pad)*k*ss) for x,y in r.coords],fill=0)
    return np.asarray(im.resize((round((W+2*pad)*k),round((H+2*pad)*k)),Image.BOX)).astype('f4')/255
class Logo:
    def __init__(s,z,k,pad=40):
        t,b,s.W,s.H,s.S=m.glyphs(z); s.k,s.pad,s.z=k,pad,z; s.mv=False; s.t=ras(t,s.W,s.H,k,pad); s.b=ras(b,s.W,s.H,k,pad); s.h,s.w=s.t.shape; Y,X=np.mgrid[0:s.h,0:s.w].astype('f4'); s.X=X/k-pad; s.Y=Y/k-pad
    def draw(s,v,t=0.):
        """返回 rgb,alpha。t 0..2π 一圈"""
        X,Y,k=s.X,s.Y,s.k; ed=lambda d:np.clip(d*k+.5,0,1); sn=np.sin; rgb=np.zeros((s.h,s.w,3),'f4'); al=np.zeros((s.h,s.w),'f4')
        def put(c,a): nonlocal al; rgb[:]=rgb*(1-a[...,None])+c*a[...,None]; al=al*(1-a)+a
        lam=s.W/3; wv=lambda ph:9*sn(2*np.pi*X/lam-ph)+3.5*sn(2*np.pi*X/(lam*.5)+ph)
        T,B=s.t,s.b
        if t is not None and s.mv: M=cv2.getRotationMatrix2D((s.w/2,(s.S+s.pad)*k),1.1*float(np.sin(t+.7)),1); M[1,2]+=5*k*float(np.sin(t)); T=cv2.warpAffine(T,M,(s.w,s.h),flags=cv2.INTER_LINEAR)
        if v in '甲丙':
            y1=s.S-15+wv(2*t); y2=s.S+16+wv(2*t+.5); ym=(y1+y2)/2; e0,e1=2.,s.W-2.; hw=(y2-y1)/2; ox=np.maximum(np.maximum(e0-X,X-e1),0); band=ed(hw-np.sqrt(ox**2+(Y-ym)**2)); T=T*ed(y1-Y+2); B=B*ed(Y-y2+2); sil=np.maximum(np.maximum(T,B),band)
        else:
            y1=s.S-7+wv(0); y2=s.S+7+wv(0); T=T*ed(y1-Y); B=B*ed(Y-y2); sil=np.maximum(T,B)
        n=max(1,round(9*k)); sh=sil.copy()
        for i in range(1,n+1): M=np.zeros_like(sil); M[i:,i:]=sil[:-i,:-i]; sh=np.maximum(sh,M)
        put(NV,sh); put(YE if v in '乙丙' else WH,T)
        if v=='乙':
            y=s.S+(s.H-s.S)*.66+wv(2*t)*.8; put(WH,B); put(TQ,B*ed(Y-y)); put(CO,B*ed(Y-y-17-3*sn(2*np.pi*X/lam-2*t+1)))
        else: put(CO,B); put(TQ,band)
        return rgb,al
if __name__=='__main__':
    f=[]
    for z in '中英':
        L=Logo(z,.93)
        r=[]
        for v in '甲乙': rgb,a=L.draw(v); r.append(((rgb*1)+np.array([42,120,189],'f4')/255*(1-a[...,None])).clip(0,1)*255)
        f.append(np.hstack(r).astype('u1'))
    w=max(x.shape[1] for x in f); Image.fromarray(np.vstack([np.pad(x,((0,0),(0,w-x.shape[1]),(0,0))) for x in f])).save(S+'m1.png')
