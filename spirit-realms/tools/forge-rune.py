"""雷麒与剑冢灵。格内 0..100，4、7 跨两行，距离仍按像素算。"""
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[1] / 'src/client/render/models/gear'
clip = lambda x: np.clip(x, 0, 1)


def tile(i, thunder):
    h = 228 if i in (4, 7) else 100
    y, x = np.mgrid[-14:h+14, -14:114] + .5
    v = y * 100 / h
    d, g, b = x*0-10., x*0+.5, x*0
    a = .76-.24*np.exp(-((x-50)/34)**2-((v-51)/43)**2)

    def stroke(r, *pts, gold=0):
        nonlocal d, g, b
        for (u, z), (j, k) in zip(pts, pts[1:]):
            dx, dy = j-u, (k-z)*h/100
            ax, ay = x-u, y-z*h/100
            t = clip((ax*dx+ay*dy)/(dx*dx+dy*dy))
            sd = r-np.hypot(ax-t*dx, ay-t*dy)
            d = np.maximum(d, sd)
            g = np.maximum(g, .5+.34*np.exp(np.minimum(sd, 0)/3.5))
            b = np.maximum(b, gold*clip(sd+1.15))

    def gem(c, z, w, l, r=3):
        stroke(r, (c,z-l), (c+w,z), (c,z+l), (c-w,z), (c,z-l), gold=1)

    if thunder:
        if i in (0, 6):  # 雷芯、轮毂
            stroke(5, (59,21),(35,51),(63,46),(42,78), gold=1)
            for s in (-1,1):
                stroke(1.7, *[(50+s*u,50+s*t) for u,t in [(3,-35),(21,-28),(33,-12),(34,2)]])
                gem(50+41*s, 50, 4, 6, 1.6)
        elif i in (1, 9):  # 云钩从肩根走到肩峰
            stroke(4, (4,73),(38,73),(38,29),(79,29),(79,70),(55,70),(55,48),(63,48), gold=1)
            stroke(2, (18,61),(18,15),(87,15),(93,26))
            stroke(2.6, (40,89),(97,89), gold=1)
        elif i == 3:
            stroke(5, (76,9),(25,44),(69,45),(21,89), gold=1)
            stroke(2, (13,15),(48,15),(14,37))
        elif i == 4:
            stroke(2, (13,3),(13,72),(30,77))
            stroke(3.6, (3,86),(34,80),(44,69),(62,65),(79,70),(74,77),(58,77),(57,73), gold=1)
            stroke(3, (46,69),(29,66),(19,70),(26,74), gold=1)
            stroke(2, (6,95),(80,83),(94,72))
        elif i == 7:
            stroke(3.5, (13,12),(40,21),(67,15),(67,29),(39,36),(39,28), gold=1)
            stroke(2, (81,22),(81,73),(60,84))
        elif i == 5:
            stroke(2.2,(4,16),(47,29),(95,16))
            stroke(3,(7,75),(50,88),(94,75),gold=1)
        elif i == 2:
            stroke(3,(3,70),(73,70),(94,36),gold=1)
            stroke(1.6,(25,50),(65,50),(89,15))
    else:
        if i in (0, 9):
            gem(50,49,34,43,4)
            gem(50,49,12,19,5)
        elif i == 1:
            gem(50,22,34,15,4)
            stroke(2.3,(50,38),(50,84),gold=1)
        elif i in (4, 7):
            for s in (-1,1):
                stroke(1.7,(50+30*s,4),(50+30*s,52),(50+14*s,60))
            gem(50, 65, 33, 11, 4)
            stroke(3,(50,9),(50,49),gold=1)
            stroke(2.3,(50,78),(50,89),gold=1)
        elif i == 5:
            for s in (-1,1):
                stroke(2.6,(50+s*7,28),(50+s*40,8),(50+s*35,30),(50+s*12,52),gold=1)
                stroke(1.5,(50+s*42,36),(50+s*39,61),(50+s*14,77))
        elif i == 3:
            gem(50,28,25,19)
            stroke(2.6,(50,48),(50,85),gold=1)
        elif i == 2:
            stroke(3,(6,25),(50,62),(94,25),gold=1)
        elif i == 6:
            gem(50,38,24,19,5)
            stroke(3,(50,59),(50,85),gold=1)
    g -= .45*np.exp(-((x-98)/6)**2-((v-37)/5)**2)
    return np.rint(clip(np.stack((.5+d/12,g,b,a),axis=-1))*255).astype('uint8')


for sp in ('skyqilin','swordspirit'):
    atlas = np.full((512,512,4), (0,128,0,191), np.uint8)
    for index in [0,1,2,3,4,5,6,7,9]:
        r,c = divmod(index,4)
        data = tile(index, sp == 'skyqilin')
        atlas[r*128:r*128+len(data),c*128:c*128+128] = data
    Image.fromarray(atlas).save(out / (sp+'-rune.png'), optimize=True)
    small = atlas.reshape(256,2,256,2,4).mean((1,3))
    Image.fromarray(np.rint(small).astype('uint8')).save(out / (sp+'-rune-half.png'), optimize=True)
