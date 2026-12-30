"""山印、月杵、双旗、火印、蚌扇、墨涡。与 Forge.point 共用格号，4、7 两格纵向加长。"""
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[1] / 'src/client/render/models/gear'
clip = lambda t: np.clip(t, 0, 1)


def tile(sp, i):
    h = 228 if i in (4, 7) else 100
    y, x = np.mgrid[-14:h+14, -14:114] + .5
    v = 100*y/h
    d, g, b = x*0-8, x*0+.5, x*0
    # 边缘多留一点色，中心透出底下的红衣。
    a = .44 + .29*clip(((x-50)/50)**2+((v-50)/50)**2)

    def stroke(r, *points, white=False):
        nonlocal d, g, b
        for (l, m), (u, w) in zip(points, points[1:]):
            dx, dy = u-l, (w-m)*h/100
            ax, ay = x-l, y-m*h/100
            k = clip((ax*dx+ay*dy)/(dx*dx+dy*dy))
            sd = r-np.hypot(ax-k*dx, ay-k*dy)
            d = np.maximum(d, sd)
            g = np.maximum(g, .5+.34*np.exp(np.minimum(sd, 0)/3.2))
            if not white:
                b = np.maximum(b, clip(sd+1.25))

    def arc(cx, cy, rx, ry, start, end, r, white=False):
        stroke(r, *((cx+rx*np.cos(t),cy+ry*np.sin(t)) for t in np.linspace(start,end,23)), white=white)

    def curve(r, p, q, s, e, white=False):
        t = np.linspace(0,1,17)[:,None]
        u = 1-t
        stroke(r, *(u**3*p+3*u*u*t*q+3*u*t*t*s+t**3*e),white=white)

    if i == 2:  # 箍口
        stroke(3, (0,72),(100,72))
    elif i == 6 and sp == 'verdantstag':
        for r in (17,37):
            a0, a1 = 50-r, 50+r
            stroke(4,(a0,a0),(a1,a0),(a1,a1),(a0,a1),(a0,a0))
    elif i == 6:
        arc(50,50,33,33,0,2*np.pi,4)
        arc(50,50,20,20,0,2*np.pi,2,True)
    elif sp == 'verdantstag':
        if i == 0:
            for s in (-1,1):
                p = lambda u,z: (50+s*u,z)
                stroke(3,p(0,9),p(24,9),p(24,3),p(45,3),p(45,26),p(40,26),p(40,74),p(45,74),p(45,96),p(24,96),p(24,90),p(0,90))
            curve(6,(45,73),(11,53),(59,46),(49,22))
            curve(5,(49,22),(75,41),(40,49),(57,55))
            curve(5,(57,55),(63,60),(68,49),(67,44))
            curve(5,(67,44),(79,61),(56,69),(54,77))
        elif i == 1:
            stroke(2,(0,9),(100,9))
            stroke(2,(1,85),(99,85),white=True)
        elif i == 3:
            stroke(5,(0,16),(34,16),(34,29),(66,29),(66,16),(100,16))
            stroke(3,(0,90),(100,90))
        elif i == 4:
            stroke(5,(0,90),(100,90))
            stroke(3,(2,9),(98,9),white=True)
        elif i == 7:
            stroke(5.8,(73,0),(73,21),(37,30),(37,41),(68,51),(68,70),(43,80),(43,99))
        elif i == 9:
            for r in (15,31,44):
                arc(49,49,r,r*.93,-.78,4.9,3)
    elif sp == 'pearlclam':
        if i in (0, 9):
            # 由底线上同一点发散，留出钉帽外圈。
            k = .77 if i == 9 else 1
            for s in (-1,1):
                p = lambda u,z: (50+s*u*k,50+(z-50)*k)
                for j in range(3):
                    u,z = [(13,16),(32,30),(42,55)][j]
                    curve(2.7,p(0,85),p(3+j*4,58),p(u,38+j*13),p(u,z))
                    curve(2.7,p(u,z),p(u+(-3 if not j else 3),z-11),p(u-10,z-14),p(*[(0,11),(13,16),(32,30)][j]))
                curve(2.7,p(42,55),p(42,69),p(11,53),p(0,85))
        elif i == 1:
            for u in range(20,100,20):
                stroke(1.35,(u,3),(u,80),white=True)
            for z in (5,78,90):
                stroke(3 if z==5 else 1.8,(0,z),(100,z),white=z==78)
        elif i == 3:
            r = np.hypot(x-50,v-50)
            d = 32-r
            g = .5+.43*clip(1-r/47)
            b = clip(33-r)*(.35+.65*clip(np.hypot(x-44,v-38)/12))
            a = .7+clip(32-r)*.3
        elif i == 4:
            stroke(2.6,(7,1),(7,92),(50,99),(93,92),(93,1))
            for s in (-1,1):
                curve(3,(50,98),(50+s*3,84),(50+s*40,81),(50+s*24,75))
                curve(2.8,(50,98),(50+s*6,79),(50+s*17,72),(50,69))
        if i == 9:
            for t in np.arange(8)*np.pi/4:
                u,z = 50+43*np.cos(t),50+43*np.sin(t)
                stroke(5,(u,z),(u+.1,z))
    elif sp == 'inkoct':
        # 透明度通道做墨色积边，绿通道沿同一条水线晕出碧光。
        wash = clip((v-43+6*np.sin(x*.13)+3*np.cos((x+v)*.26))/48)
        a = .45+.35*wash+.054*clip((np.abs(x-50)-28)/20)
        g += .18*wash
        if i == 0:
            t = np.linspace(-1.26,7.55,60)
            r = 43-t*5.15
            stroke(4.4,*zip(50+r*np.sin(t),54-r*.87*np.cos(t)))
            curve(2.6,(10,51),(18,8),(72,6),(88,40),True)
        elif i == 1:
            curve(3,(2,89),(31,-8),(77,70),(82,12))
            curve(3,(76,82),(52,78),(47,32),(84,54))
            curve(2,(1,47),(25,-4),(76,55),(82,12),True)
        elif i == 4:
            curve(3.5,(23,20),(61,5),(96,35),(55,48))
            curve(3.5,(55,48),(7,63),(18,84),(69,94))
            curve(2.4,(49,50),(85,42),(89,66),(63,68))
            curve(1.9,(18,68),(20,74),(51,79),(92,68),True)
        elif i in (3,7):
            curve(3.4,(8,9),(23,23),(96,19),(77,44))
            curve(3.4,(77,44),(65,57),(22,51),(39,37))
            curve(3.4,(74,47),(10,58),(6,78),(79,94))
            curve(2,(15,48),(4,66),(60,78),(92,82),True)
    elif sp == 'pebblehog':
        if i in (0, 3, 7, 9):
            if i == 7:
                stroke(4.3,(5,56),(28,43),(39,48),(57,35),(95,56))
                stroke(3,(28,64),(55,53),(79,63))
            else:
                stroke(4.2,(8,64),(34,33),(46,48),(58,19),(92,64))
                stroke(2.6,(29,70),(57,47),(79,69))
            if i == 7:
                for s in (-1,1):
                    stroke(1.5,(50+38*s,6),(50+38*s,28),(50+30*s,33),white=True)
                stroke(3,(2,90),(98,90))
        elif i == 1:
            for u in (27,73):
                stroke(1.55,(u,4),(u,61),(u+6,72),white=True)
            stroke(3.5,(1,82),(99,82))
        elif i == 4:
            stroke(5.5,(0,90),(100,90))
            stroke(1.6,(0,82),(100,82),white=True)
    elif sp == 'mossbun':
        if i in (0, 9):
            arc(39,46,23,24,-2.05,2.26,4.2)
            arc(32,44,19,19,-1.43,1.89,2.4)
            stroke(4.3,(51,79),(82,27))
            for u,z in ((51,79),(82,27)):
                stroke(5.6,(u,z),(u+.5,z))
        elif i in (1, 3, 4):
            # 翻边只压短短一弯，花心不画线。
            arc(50,75,42,14,.41,2.74,1.75,True)
            g = np.maximum(g, .5+.23*clip((v-68)/26))
        elif i == 7:
            stroke(2.2,(1,6),(50,11),(99,6),white=True)
            stroke(3.4,(0,95),(100,95))
    else:
        if i in (0, 9):
            for s in (-1,1):
                p = lambda u,z: (50+u*s,z)
                stroke(3.4,p(-15,82),p(18,15))
                stroke(3.7,p(16,22),p(42,39),p(32,44),p(36,60),p(6,44))
        elif i == 1:
            stroke(4,(3,5),(12,77),(76,77),(98,31))
            stroke(1.6,(20,65),(72,65),white=True)
        elif i == 3:
            for z in (8,35,62):
                stroke(3.8,(18,z),(75,z+12),(18,z+22),(18,z))
        elif i == 4:
            stroke(3.6,(6,2),(6,95),(46,95),(46,83),(74,83),(74,90),(61,90))
            stroke(3.6,(46,95),(95,95),(95,62))
            stroke(1.7,(83,9),(83,87),white=True)
        elif i == 7:
            stroke(4,(50,21),(72,31),(50,41),(28,31),(50,21))
            stroke(3.4,(50,41),(50,95))
    if i == 5:
        stroke(1.8,(5,12),(50,18),(95,12),white=True)
        stroke(3,(1,88),(50,94),(99,88))
    return np.rint(255*clip(np.stack((.5+d/12,g,b,a),axis=-1))).astype('uint8')


for sp in ('pebblehog','mossbun','dewmoth','verdantstag','pearlclam','inkoct'):
    atlas = np.full((512,512,4), (0,128,0,191), np.uint8)
    for i in (0,1,2,3,4,5,6,7,9):
        y,x = (v*128 for v in divmod(i,4))
        if sp == 'inkoct' and i == 9:  # 笔杆和腕甲共用一格回钩
            continue
        data = tile(sp,i)
        atlas[y:y+len(data),x:x+128] = data
    Image.fromarray(atlas).save(out / (sp+'-rune.png'), optimize=True)
    small = atlas.reshape(256,2,256,2,4).mean((1,3))
    Image.fromarray(np.rint(small).astype('uint8')).save(out / (sp+'-rune-half.png'), optimize=True)
