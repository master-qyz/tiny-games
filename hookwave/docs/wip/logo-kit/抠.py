# 品红底 → 透明。用法：抠.py 进.png 出.png
import numpy as np,sys
from PIL import Image
def key(p):
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); bg=np.array([np.median(np.r_[a[:10,:,i].ravel(),a[-10:,:,i].ravel()]) for i in range(3)]); d=np.sqrt(((a-bg)**2).sum(-1)); al=np.clip((d-46)/95,0,1); m=al[...,None]; c=np.clip(np.where(m>.02,(a-bg*(1-m))/np.maximum(m,.02),0),0,255); k=np.minimum(c[...,0],c[...,2])-c[...,1]; k=np.where((al<.97)&(k>0),k,0); c[...,0]-=k*.85; c[...,2]-=k*.85
    im=Image.fromarray(np.dstack([c,al*255]).astype('uint8'),'RGBA'); bb=im.getchannel('A').point(lambda v:255 if v>30 else 0).getbbox(); return im.crop((max(0,bb[0]-6),max(0,bb[1]-6),bb[2]+6,bb[3]+6))
if __name__=='__main__': im=key(sys.argv[1]); im.save(sys.argv[2]); print(im.size)
