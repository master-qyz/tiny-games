# 海霸王的插画：拿愣头青那张的身形换皮。墨蓝身子、深青鳍、鳍尖一抹熔岩橙、旧伤疤、背鳍缺一口、身板更厚
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
R='/home/user/tiny-games/hookwave/sea/art/'; im=Image.open(R+'f-plain.webp').convert('RGBA'); W,H=im.size; S=4
a=np.asarray(im).astype(float)/255; rgb,al=a[...,:3],a[...,3]; mx=rgb.max(-1); mn=rgb.min(-1); s=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0); d=np.maximum(mx-mn,1e-6)
h=np.where(mx==rgb[...,0],((rgb[...,1]-rgb[...,2])/d)%6,np.where(mx==rgb[...,1],(rgb[...,2]-rgb[...,0])/d+2,(rgb[...,0]-rgb[...,1])/d+4))*60
sm=lambda lo,hi,x: np.clip((x-lo)/(hi-lo),0,1)**2*(3-2*np.clip((x-lo)/(hi-lo),0,1))
sat=sm(.12,.5,s); red=sat*np.maximum(1-sm(18,34,h),sm(320,338,h)); yel=sat*sm(18,34,h)*(1-sm(75,95,h)); rest=1-np.clip(red+yel,0,1)
y,x=np.mgrid[0:H,0:W]; g=mx  # 原画的明暗与颗粒留着
c=lambda *k: np.array(k)/255
top,low=c(24,38,74),c(52,92,140); t=sm(.22,.62,y/H)[...,None]; body=(top*(1-t)+low*t)*(.62+.5*g[...,None])
fin=c(22,58,86)*(.55+.62*g[...,None]); edge=np.clip(np.maximum.reduce([sm(70,8,x)*1.0, sm(40,4,y)*sm(230,262,x)*sm(372,350,x), sm(168,214,y)*sm(290,306,x)*sm(420,400,x)]),0,1)[...,None]; fin=fin*(1-edge)+c(255,122,66)*(.72+.34*g[...,None])*edge
white=rgb*np.array([.86,.94,.98]); out=body*red[...,None]+fin*yel[...,None]+white*rest[...,None]
res=Image.fromarray((np.dstack([np.clip(out,0,1),al])*255).astype('uint8'),'RGBA').resize((W*S,H*S),Image.LANCZOS)
def taper(pts,w,n=60):  # 两头尖的一道
    P=np.array(pts,float)*S; T=np.linspace(0,1,n); A=np.array([(1-u)**2*P[0]+2*u*(1-u)*P[1]+u*u*P[2] for u in T]); D=np.gradient(A,axis=0); N=np.stack([-D[:,1],D[:,0]],1); N/=np.linalg.norm(N,axis=1)[:,None]; k=(np.sin(np.pi*T)**.7*w*S/2)[:,None]; return [tuple(p) for p in np.vstack([A+N*k,(A-N*k)[::-1]])]
inside=res.getchannel('A'); lay=Image.new('RGBA',res.size,(0,0,0,0)); dr=ImageDraw.Draw(lay)
for pts,w in [([(232,64),(262,84),(268,122)],6.4),([(250,60),(278,80),(284,116)],5.2),([(268,57),(292,74),(298,104)],4),([(398,58),(418,68),(422,88)],4.6),([(170,82),(190,88),(196,104)],3.6)]:
    dr.polygon(taper([(q[0]+1.4,q[1]+1.8) for q in pts],w+2.6),fill=(12,18,40,190)); dr.polygon(taper(pts,w),fill=(188,222,232,245))
lay=lay.filter(ImageFilter.GaussianBlur(.5*S)); lay.putalpha(Image.fromarray((np.asarray(lay.getchannel('A')).astype(float)*np.asarray(inside)/255).astype('uint8'))); res.alpha_composite(lay)
cut=Image.new('L',res.size,255); cd=ImageDraw.Draw(cut); cd.polygon([(q[0]*S,q[1]*S) for q in [(352,24),(326,41),(333,46),(360,52)]],fill=0); cut=cut.filter(ImageFilter.GaussianBlur(.6*S)); res.putalpha(Image.fromarray((np.asarray(res.getchannel('A')).astype(float)*np.asarray(cut)/255).astype('uint8')))
res=res.resize((W,round(H*1.13)),Image.LANCZOS); res.save(sys.argv[1]+'/f-huge.webp',quality=86,method=6,exact=False)
bg=Image.new('RGBA',res.size,(60,130,200,255)); bg.alpha_composite(res); q=Image.open(R+'f-dive.webp').convert('RGBA'); o=Image.new('RGB',(W*2,res.height*2),(60,130,200)); o.paste(bg.convert('RGB').resize((W*2,res.height*2),Image.LANCZOS)); o.save(sys.argv[1]+'/f-huge.jpg',quality=92)
