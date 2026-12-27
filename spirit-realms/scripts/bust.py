"""头部资产转换：Blender 导出的 head.glb（顶点色 + 贴图 + blink 形变）→ 游戏用的单个紧凑文件 src/client/assets/bust/<id>.bin。
用法：python3 -I scripts/bust.py <head.glb 所在目录的上级，如 out/> b-girl a-girl ...      依赖 numpy、Pillow

GLB 约定：脸朝 +Z，Y=0 下巴底、Y=1 头顶，X+ 角色左侧；COLOR_0.rgb 线性、a<0.5 = 强制进暗部；法线是手工修过的，照搬不重算；
节点名决定部件：head_eyes / head_face / head_skin / hair* / acc。材质 extras：shadowTint(sRGB) outline(色) outlineWidthH(宽)。
文件布局：'SRB1' + u32 头长 + JSON 头 + raw-deflate(各属性字节平面，差分过) + webp 图集。运行时解码见 render/models/human/bust-load.ts，两边要一起改。
全部部件并成一组顶点：索引前段 = 眼、五官、腮红（无描边），后段 = 皮肤、发、饰（描边外壳共用这一段）。描边外扩方向 aOut 在此按位置合并顶点后算好。"""
import io, json, struct, sys, zlib, os
import numpy as np
from PIL import Image
EYE, INK, SKIN, HAIR, LONG, ACC, BROW, BLUSH = range(8)   # 部件号，与 bust.ts 的 PART 一致
W, HH, HE = 1024, 1024, 256                                # 图集：上 1024×1024 发，下 512×256 眼，右下一块纯白给没有贴图的部件
Q = 1.7                                                    # 位置量化范围 ±Q 头高
# 发贴图的四档本色（线/暗/底/高光），换发色时按明度重映射；accent=1 表示偏红的发梢不跟着换。thr=N·L 阈值
CFG = {
    'b-girl': dict(ramp=['#7a3320', '#f29a45', '#ffcf6b', '#ffeeb0'], accent=0, thr=dict(skin=-.15, hair=-.14, hair_long=-.15, acc=-.05)),
    'a-girl': dict(ramp=['#1b1833', '#2a2547', '#3f3a63', '#8f8fd6'], accent=1, thr=dict(skin=-.15, hair=-.06, hair_long=-.15, acc=-.10)),
}
lin = lambda c: np.where(np.asarray(c, float) <= .04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
hexc = lambda s: [int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)]

def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; bv = j['bufferViews']
    raw = lambda v, off, t, k: np.frombuffer(B, t, k, bv[v].get('byteOffset', 0) + off)
    def acc(i):
        a = j['accessors'][i]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        if 'sparse' in a:
            s = a['sparse']; x = np.zeros((a['count'], k)); ix = raw(s['indices']['bufferView'], s['indices'].get('byteOffset', 0), {5123: '<u2', 5125: '<u4', 5121: 'u1'}[s['indices']['componentType']], s['count']); x[ix] = raw(s['values']['bufferView'], s['values'].get('byteOffset', 0), t, s['count'] * k).reshape(-1, k); return x
        assert not bv[a['bufferView']].get('byteStride'); x = raw(a['bufferView'], a.get('byteOffset', 0), t, a['count'] * k); x = x.reshape(-1, k) if k > 1 else x
        return x / 65535. if t == '<u2' and a.get('normalized') else x
    out = {}
    for nd in j['nodes']:
        if 'mesh' not in nd: continue
        p = j['meshes'][nd['mesh']]['primitives'][0]; A = p['attributes']; m = j['materials'][p['material']]
        out[nd['name']] = dict(P=acc(A['POSITION']).astype(float), N=acc(A['NORMAL']).astype(float), UV=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else None, C=acc(A['COLOR_0']), I=acc(p['indices']).astype(int).reshape(-1, 3), B=acc(p['targets'][0]['POSITION']) if p.get('targets') else None, tex='emissiveTexture' in m, x=m.get('extras', {}))
    return out

def comps(I, n):
    """连通块编号"""
    r = np.arange(n)
    while True:
        m = r[I].min(1); q = r.copy(); np.minimum.at(q, I.ravel(), np.repeat(m, 3)); q = q[q]
        if (q == r).all(): return r
        r = q

def smooth_out(P, I):
    """按位置合并顶点后的面积加权法线（描边外扩方向）"""
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); J = inv[I]; f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); n = np.zeros((inv.max() + 1, 3)); [np.add.at(n, J[:, k], f) for k in range(3)]
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]; return n[inv]

def octa(n):
    """八面体法线，10 位"""
    n = n / np.abs(n).sum(1)[:, None]; e = n[:, :2].copy(); w = n[:, 2] < 0; e[w] = (1 - np.abs(n[w][:, [1, 0]])) * np.where(n[w][:, :2] >= 0, 1, -1); return np.round(e * 511).astype(int)

def convert(src, cid, dst):
    o = glb(f'{src}/{cid}/head.glb'); cfg = CFG[cid]; V = []; soft = []; hard = []; base = 0; mats = [[1, 1, 1, -9] for _ in range(6)]; ink = [[0, 0, 0]] * 6; ow = [0] * 6
    for name, m in o.items():
        part = {'head_eyes': EYE, 'head_face': INK, 'head_skin': SKIN, 'hair': HAIR, 'hair_long': LONG, 'acc': ACC}[name]; n = len(m['P']); tag = np.full(n, part); x = m['x']
        if part >= SKIN: mats[part] = [*np.round(lin(x['shadowTint']), 4).tolist(), cfg['thr'][{SKIN: 'skin', HAIR: 'hair', LONG: 'hair_long', ACC: 'acc'}[part]]]; ink[part] = np.round(lin(hexc(x['outline'])), 4).tolist(); ow[part] = x['outlineWidthH']
        cc = comps(m['I'], n); P = m['P']
        if part == INK:   # 眉：眼睛上方的墨块
            for c in np.unique(cc):
                q = cc == c
                if P[q, 1].min() > .522 and P[q, 1].max() - P[q, 1].min() < .07 and np.abs(P[q, 0]).min() < .32 and P[q, 2].min() > -.2: tag[q] = BROW
        if part == SKIN:  # 腮红：贴在脸颊上的小块，不进描边
            for c in np.unique(cc):
                q = cc == c
                if q.sum() < 200 and P[q, 1].min() > .25 and P[q, 1].max() < .38 and P[q, 2].min() > -.25: tag[q] = BLUSH
        uv = np.zeros((n, 2)); u0 = m['UV']
        if m['tex'] and part == EYE: uv = np.c_[u0[:, 0] * 512 / W, (HH + u0[:, 1] * HE) / (HH + HE)]
        elif m['tex']: uv = np.c_[u0[:, 0], u0[:, 1] * HH / (HH + HE)]
        else: uv[:] = (768 / W, (HH + HE / 2) / (HH + HE))
        out = smooth_out(P, m['I']); wd = np.full(n, ow[min(part, 5)] / .01)
        if part == SKIN: wd[(P[:, 1] > 0) & (P[:, 1] < .14) & (P[:, 2] > -.74) & (P[:, 2] < -.435)] = 0   # 下颌与脖子相接的一圈不描
        V.append(dict(P=P, N=m['N'], uv=uv, C=m['C'], B=m['B'] if m['B'] is not None else np.zeros((n, 3)), tag=tag, out=out, wd=wd)); I = m['I'] + base; s = np.isin(tag[m['I'][:, 0]], (EYE, INK, BROW, BLUSH)); soft.append(I[s]); hard.append(I[~s]); base += n
    A = {k: np.concatenate([v[k] for v in V]) for k in V[0]}; I = np.concatenate(soft + hard); ns = sum(map(len, soft))
    # 顶点按首次使用排序：索引差分小、缓存友好
    u, first = np.unique(I.ravel(), return_index=True); order = u[np.argsort(first)]; rm = np.zeros(base, int); rm[order] = np.arange(len(order)); I = rm[I]; A = {k: v[order] for k, v in A.items()}; n = len(order); nb = int(np.nonzero(np.abs(A['B']).sum(1) > 0)[0].max()) + 1
    c8 = np.round(srgb(A['C'][:, :3]) * 255).astype(int).clip(0, 255); pal, ci = np.unique(c8, axis=0, return_inverse=True); assert len(pal) < 256
    zz = lambda d: ((d << 1) ^ (d >> 31)) & 0xffff; planes = []
    def put16(x):   # 逐分量差分 → 之字编码 → 高低字节分开
        x = np.asarray(x, int); x = x.reshape(len(x), -1)
        for k in range(x.shape[1]): d = zz(((np.diff(x[:, k], prepend=0) + 32768) & 0xffff) - 32768); planes.append((d & 255).astype('u1').tobytes()); planes.append((d >> 8).astype('u1').tobytes())
    put8 = lambda x: planes.append(np.diff(np.asarray(x, int), prepend=0).astype('u1').tobytes())
    hi = np.maximum.accumulate(np.r_[-1, I.ravel()[:-1]]) + 1; put16(np.cumsum(hi - I.ravel()))  # 索引：与“下一个新顶点”的距离（put16 会再差分回来）
    pk = lambda x: np.round(np.clip(x / Q, -1, 1) * 32767).astype(int); assert np.abs(A['P']).max() < Q
    put16(pk(A['P'])); put16(octa(A['N'])); put16(np.round(A['uv'] * 65535).astype(int)); put16(pk(A['B'][:nb])); put8(ci.ravel()); put8(np.round(A['C'][:, 3] * 255).astype(int)); put8(A['tag']); put16(octa(np.where(np.abs(A['out']).sum(1)[:, None] > 0, A['out'], [0, 0, 1]))); put8(np.round(A['wd'] * 200).astype(int))
    z = zlib.compressobj(9, zlib.DEFLATED, -15); geo = z.compress(b''.join(planes)) + z.flush()
    hair = Image.open(f'{src}/{cid}/hair.png').convert('RGB'); eye = Image.open(f'{src}/{cid}/eye.png').convert('RGB'); at = Image.new('RGB', (W, HH + HE), '#ffffff'); at.paste(hair.resize((W, HH), Image.BOX) if hair.size != (W, HH) else hair, (0, 0)); at.paste(eye.resize((512, HE), Image.BOX), (0, HH)); f = io.BytesIO(); at.save(f, 'webp', lossless=True, quality=100, method=6); img = f.getvalue()
    skin = c8[A['tag'] == SKIN]; uu, ct = np.unique(skin, axis=0, return_counts=True)
    H = dict(id=cid, q=Q, n=n, nb=nb, tris=len(I), soft=ns, geo=len(geo), img=len(img), size=[W, HH + HE], pal=pal.ravel().tolist(), mat=mats, ink=ink, skin='#%02x%02x%02x' % tuple(uu[ct.argmax()]), ramp=cfg['ramp'], accent=cfg['accent'], box=[np.round(A['P'].min(0), 4).tolist(), np.round(A['P'].max(0), 4).tolist()])
    h = json.dumps(H, separators=(',', ':'), ensure_ascii=False).encode(); h += b' ' * (-len(h) % 4); os.makedirs(dst, exist_ok=True); p = f'{dst}/{cid}.bin'; open(p, 'wb').write(b'SRB1' + struct.pack('<I', len(h)) + h + geo + img)
    print(cid, f'{os.path.getsize(p) / 1024:.1f}KB', f'几何 {len(geo) / 1024:.1f} 图 {len(img) / 1024:.1f}', f'顶点 {n} 三角 {len(I)} 其中不描边 {ns}', '眉', int((A['tag'] == BROW).sum()), '腮红', int((A['tag'] == BLUSH).sum()))

if __name__ == '__main__': [convert(sys.argv[1], c, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/client/assets/bust')) for c in sys.argv[2:]]
