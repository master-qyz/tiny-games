import sys,subprocess,numpy as np; sys.dont_write_bytecode=True
from 画水 import *; from PIL import ImageFont
F0='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'; F=ImageFont.truetype(F0,46); f=ImageFont.truetype(F0,28)
BG=Image.open('/home/user/tiny-games/hookwave/docs/wip/logo-kit/ref/start-screen.webp').convert('RGB')
def scr(w,h): k=max(w/BG.width,h/BG.height); b=BG.resize((round(BG.width*k),round(BG.height*k)),3); y=round((b.height-h)*.3); return np.asarray(b.crop((0,y,w,y+h))).astype('f4')
def put(im,L,v,cx,top,t=None): rgb,a=L.draw(v,t or 0.); y=round(top-L.pad*L.k); x=round(cx-L.w/2); y=max(0,y); q=im[y:y+L.h,x:x+L.w]; n=q.shape[0]; q[:]=q*(1-a[:n,:,None])+rgb[:n]*255
mode=sys.argv[1]; H_={'中':798,'英':554}
if mode=='图':
    A,P=scr(1180,820),scr(844,390); o=Image.new('RGB',(3*1000+20,2*0+2*600+350),'#f4f8fb'); d=ImageDraw.Draw(o)
    for j,z in enumerate('中英'):
        L1=Logo(z,(300 if z=='中' else 250)/H_[z]); L2=Logo(z,(158 if z=='中' else 132)/H_[z],24)
        for i,v in enumerate('甲乙丙'):
            a=A.copy(); put(a,L1,v,590,36); o.paste(Image.fromarray(a.clip(0,255).astype('u1')).crop((95,0,1085,590)),(i*1010,j*600))
            b=P.copy(); put(b,L2,v,422,12); o.paste(Image.fromarray(b.clip(0,255).astype('u1')).crop((177,0,667,300)),(i*1010+j*500,1210)); 
            if j==0: d.ellipse((i*1010+14,14,i*1010+86,86),fill='#0a3a7c'); d.text((i*1010+50,50),'ABC'[i],font=F,fill='#ffd126',anchor='mm')
    d.text((14,1525),'上：平板大小　　最下一排：手机横屏大小（左中文，右英文）',font=f,fill='#0a3a7c'); o.save(S+'8加1-三种配色.png')
else:
    N=120; bg=scr(1500,1000)[:900]; bg=np.concatenate([bg[:450],bg[:450]]); Lz=[Logo('中',360/798),Logo('英',232/554)]
    for L in Lz: L.mv=True
    ks=[]
    for n in range(N):
        im=bg.copy(); t=2*np.pi*n/N
        for i,v in enumerate('甲乙丙'): put(im,Lz[0],v,250+500*i,48,t+1e-6); put(im,Lz[1],v,250+500*i,540,t+1e-6)
        ks.append(im.clip(0,255).astype('u1'))
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','1500x900','-r','30','-i','-','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',S+'8加1-会动.mp4'],stdin=subprocess.PIPE)
    for _ in range(3): [p.stdin.write(k.tobytes()) for k in ks]
    p.stdin.close(); p.wait(); Image.fromarray(np.hstack([ks[10],ks[70]])).save(S+'m2.png')
