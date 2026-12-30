# 放到真开始页上看：python3 r2/上图.py 出图 1.png 2.png …（品红底）。平板 1180×820、手机横屏 844×390
import sys,os; H=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,H)
from 抠 import key
from PIL import Image,ImageDraw,ImageFont
BG=Image.open(H+'/ref/start-screen.webp').convert('RGB'); F=ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',34)
def on(L,w,h,top):
    k=max(w/BG.width,h/BG.height); b=BG.resize((round(BG.width*k),round(BG.height*k)),3); y=round((b.height-h)*.3); b=b.crop((0,y,w,y+h)); s=min(w*.52/L.width,h*.38/L.height); l=L.resize((round(L.width*s),round(L.height*s)),1); b.paste(l,((w-l.width)//2,top),l); return b
if __name__=='__main__':
    out,*fs=sys.argv[1:]; W=1180+20+844; o=Image.new('RGB',(W,840*len(fs)),'#f4f8fb'); d=ImageDraw.Draw(o)
    for i,f in enumerate(fs):
        L=key(f); y=840*i; n=os.path.splitext(os.path.basename(f))[0]; o.paste(on(L,1180,820,40),(0,y)); o.paste(on(L,844,390,14),(1200,y)); z=L.resize((844,round(844*L.height/L.width)),1); z.thumbnail((844,410)); o.paste('#2a78bd',(1200,y+400,2044,y+820)); o.paste(z,(1200+(844-z.width)//2,y+400+(420-z.height)//2),z); d.text((16,y+12),n,font=F,fill='#fff',stroke_width=3,stroke_fill='#0a3a7c')
    o.save(out)
