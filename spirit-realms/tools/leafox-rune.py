"""青叶狐灵纹。坐标以每块 0..100 计，笔画半宽、距离场以原图像素计。"""
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[1] / 'src/client/render/models/gear'
atlas = np.zeros((512, 512, 4), np.uint8)
atlas[:] = (0, 128, 0, 191)
clip = lambda k: np.clip(k, 0, 1)


def draw(i):
    h = 228 if i in (4, 7) else 100
    y, x = np.mgrid[-14:h+14, -14:114] + .5
    v = y * 100 / h
    d = np.full_like(x, -10.)
    g, b, a = x*0 + .5, x*0, x*0 + .75

    def stroke(r, *points, gold=0, glow=.32):
        nonlocal d, g, b
        for (u, t), (w, z) in zip(points, points[1:]):
            dx, dy = w-u, (z-t)*h/100
            ax, ay = x-u, y-t*h/100
            k = clip((ax*dx + ay*dy)/(dx*dx + dy*dy))
            sd = r - np.hypot(ax-k*dx, ay-k*dy)
            d = np.maximum(d, sd)
            g = np.maximum(g, .5 + glow * np.exp(np.minimum(sd, 0)/4))
            b = np.maximum(b, gold * clip(sd+1.15))

    def spot(u, t, rx, ry):
        return np.exp(-((x-u)/rx)**2 - ((v-t)/ry)**2)

    if i == 0:  # 留出原有的回纹，斜线挑到两侧尖角
        stroke(2.2, (0, 29), (47, 13), (69, 10))
        stroke(1.9, (72, 16), (90, 44), (84, 61), (52, 73))
        stroke(1.6, (52, 73), (0, 93))
        g += .35*spot(73, 1, 14, 10) - .6*spot(99, 40, 9, 5)
        a -= .16*spot(38, 51, 43, 48)
    elif i == 1:
        stroke(2.1, (0, 19), (61, 6), (73, 8), (87, 24))
        stroke(1.75, (88, 37), (71, 61), (48, 66), (11, 85))
        g -= .6*spot(97, 25, 12, 4)
        a -= .25*spot(37, 40, 54, 40)
    elif i == 2:
        stroke(1.8, (0, 85), (65, 53), (77, 41))
        g -= .58*spot(50, 76, 8, 10)
    elif i == 3:
        stroke(2.1, (19, 59), (52, 78), (73, 81), (93, 74))
        stroke(1.4, (26, 22), (62, 33), (78, 30))
        stroke(3.4, (51, 14), (72, 16), (89, 10), (95, 0), gold=1)
        g += .32*spot(95, 71, 12, 28)
    elif i == 4:  # 背片回纹收在金钩上方
        stroke(1.55, (44, 38), (42, 57), (35, 76), (32, 88))
        stroke(1.25, (72, 11), (78, 40), (85, 41), (84, 23))
        stroke(1.8, (7, 44), (7, 52), (23, 58), (23, 49), (14, 46), (14, 50), (17, 51), gold=1)
        stroke(1.32, (28, 54), (33, 56), (32, 63), (24, 60), gold=1)
        stroke(2.6, (1, 55), (19, 66), (27, 82), (30, 97), (36, 76), gold=1)
        g += .29*spot(22, 68, 8, 6) - .58*spot(44, 59, 6, 3)
        a -= .25*spot(32, 40, 54, 33)
    elif i == 5:
        stroke(1.7, (63, 31), (47, 45), (15, 79), (19, 49))
        stroke(1.55, (71, 29), (52, 30), (40, 41), gold=.95)
        g -= .56*spot(0, 43, 7, 5)
    elif i == 6:
        stroke(1.05, (16, 37), (28, 59), (46, 61), (55, 28))
        stroke(1.05, (60, 14), (67, 46), (80, 51), (89, 38))
        stroke(1.12, (14, 84), (86, 84), gold=.82)
    elif i == 7:  # 双弧顺着刃身收向金尖。齿光只在月牙内侧，给中间开孔留白。
        stroke(3.05, (36, 3), (24, 15), (21, 28), (25, 42), (31, 54), (48, 64))
        stroke(2.35, (53, 10), (64, 23), (71, 38), (68, 51), (48, 64))
        stroke(1.75, (37, 31), (37, 42), (59, 42), (58, 33), (46, 33), (46, 38), (51, 38), gold=1)
        stroke(3.3, (0, 57), (47, 64), (99, 57), gold=1)
        stroke(3.65, (14, 62), (19, 76), (20, 93), (45, 100))
        for j in (69, 75, 81):
            stroke(1.7, (100, j), (84, j+2.2), gold=.65)
        g += .27*spot(40, 61, 50, 5)
        a += .23*clip(v/64) - .18
    elif i == 9:
        for k in (-1, 1):
            stroke(1.65, (50+34*k, 28), (50+16*k, 69), (50+6*k, 78))
            stroke(2.25, (50, 32), (50+21*k, 27), (50+36*k, 19))
            g -= .58*spot(50+k*38, 39, 12, 4)
    elif i == 10:
        stroke(2.25, (19, 64), (49, 87), (81, 63), (90, 31))
    elif i == 12:
        stroke(1.3, (12, 16), (31, 38), (63, 83), (72, 64))
        b += clip((v-78)/14)
    elif i == 13:
        stroke(1.55, (20, 75), (54, 63), (82, 29))
    elif i == 14:
        g += .34*spot(98, 52, 21, 53) - .64*spot(56, 66, 8, 33)
        b += .78*clip((x-80)/18)

    r, c = divmod(i, 4)
    data = np.stack((.5 + d/12, g, b, a), axis=-1)
    atlas[r*128:r*128+h+28, c*128:c*128+128] = np.rint(clip(data)*255)


for index in range(16):
    if index not in (8, 11):
        draw(index)

Image.fromarray(atlas).save(out / 'leafox-rune.png', optimize=True)
# 四路都是独立数据，不能用会预乘透明度的缩图
small = atlas.reshape(256, 2, 256, 2, 4).mean((1, 3))
Image.fromarray(np.rint(small).astype('uint8')).save(out / 'leafox-rune-half.png', optimize=True)
