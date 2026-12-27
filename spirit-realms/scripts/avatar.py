"""python scripts/avatar.py $GM/{base,head,set-*,hair-*}/out
SRA1 + u16 顶点数、近/远三角数、标记 + u32 Adler32 + raw-deflate。改动时同步 avatar-load.ts。
"""
import argparse, io, json, re, struct, subprocess, sys, zlib
from pathlib import Path
import numpy as np
from PIL import Image
sys.dont_write_bytecode = True
from bust import octa

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT/'src/client'
MORPH = ['jaw', 'chin', 'cheek', 'nose', 'ear']
# 用项目已有的 meshoptimizer。保留拆点形成的接缝，按法线和 UV 计误差，避免挑染、贴花和衣缘塌缩。
SIMPLIFY = """
import { MeshoptSimplifier as m } from 'meshoptimizer/simplifier';
import { readFileSync } from 'node:fs';
await m.ready;
const b = readFileSync(0), n = b.readUInt32LE(0), data = b.buffer.slice(b.byteOffset + 4, b.byteOffset + b.length);
const p = new Float32Array(data, 0, 3*n), a = new Float32Array(data, 12*n, 5*n), t = new Uint32Array(data, 32*n);
const [low] = m.simplifyWithAttributes(t, p, 3, a, 5, [.065,.065,.065,.1,.1], null, Math.max(1, Math.round(t.length*.15))*3, 1);
process.stdout.write(Buffer.from(low.buffer, low.byteOffset, low.byteLength));
"""

def simplify(a, t):
    p = a['pos']
    data = struct.pack('<I', len(p)) + p.astype('<f4').tobytes() + np.c_[a['nrm'], a['uv']].astype('<f4').tobytes() + t.astype('<u4').tobytes()
    out = subprocess.check_output(['node', '--input-type=module', '-e', SIMPLIFY], input=data, cwd=ROOT)
    return np.frombuffer(out, '<u4').astype(int).reshape(-1, 3)

def encode(path, meta):
    with np.load(path) as z: a = dict(z)
    t = a.pop('tri').astype(int)
    if meta.get('bare'):   # 贴身的肤色覆面会和身体互相闪，改由引擎把露出的打底染成肤色
        t = t[~np.isin(a['sub'][t[:, 0]], [i for i, x in enumerate(meta['subs']) if x['name'] == 'skin'])]; meta['tris'] = len(t)
    if len(t) != meta['tris'] or t.min() < 0 or t.max() >= len(a['pos']): raise ValueError(path)
    # 首次出现的顶点不用写下标，后续引用大多只向前几步。
    ids, first = np.unique(t, return_index=True)
    order = ids[np.argsort(first)]
    n = len(order)
    remap = np.zeros(len(a['pos']), int); remap[order] = np.arange(n)
    t = remap[t]; a = {k: v[order] for k, v in a.items()}
    if not all(np.isfinite(v).all() for v in a.values()) or np.any(np.linalg.norm(a['nrm'], axis=1) < .01): raise ValueError(f'{path}: 非法顶点')
    for k in ('sub', 'zone', 'region'):
        if k in a and a[k].max() >= len(meta[k + 's']): raise ValueError(f'{path}: {k}')
    low = simplify(a, t)
    for k in ('sub', 'zone', 'region'):
        if k in a and not np.ptp(a[k][t], axis=1).any() and np.ptp(a[k][low], axis=1).any(): raise ValueError(f'{path}: LOD {k}')
    planes = []
    def put16(x):
        for v in x.reshape(len(x), -1).T:
            d = np.diff(v.astype(int), prepend=0).astype('i2').astype(int)
            z = ((d << 1) ^ (d >> 31)) & 65535
            planes.extend([z.astype('u1').tobytes(), (z >> 8).astype('u1').tobytes()])
    def put8(x):
        for v in x.reshape(n, -1).T: planes.append(np.diff(v.astype(int), prepend=0).astype('u1').tobytes())
    def pos(x):
        if not np.isfinite(x).all() or np.abs(x).max() >= 2: raise ValueError(path)
        return np.rint(x * 16384).astype(int)
    hi = np.maximum.accumulate(np.r_[-1, t.ravel()[:-1]]) + 1
    put16(np.cumsum(hi - t.ravel())); put16(low.ravel())
    p = pos(a['pos']); put16(p)
    slot, body = meta['slot'], meta['body']
    alt = body != 'any' and slot not in ('body', 'head', 'hair', 'npc')
    if alt:
        import kit
        put16(pos(kit.refit(a['pos'], body, 'm' if body == 'f' else 'f')) - p)
    put16(octa(a['nrm'])); put16(np.rint(a['uv'].clip(0, 1) * 65535))
    w = a['weights']
    if w.min() < -1e-6 or not np.allclose(w.sum(1), 1, atol=.001): raise ValueError(f'{path}: weights')
    q = np.rint(w * 255).astype(int)
    q[np.arange(n), w.argmax(1)] += 255 - q.sum(1)
    put8(a['joints']); put8(q)
    for k in ('sub', 'zone', 'shade'): put8(a[k])
    put8(np.rint(a['ink'] * 32768).clip(0, 255))
    if slot == 'body': put8(a['region'])
    morph = path.with_suffix('.morphs.npz')
    if morph.exists():
        with np.load(morph) as z:
            for k in MORPH: put16(pos(z['d_' + k][order]))
    raw = b''.join(planes)
    flags = int(alt) + 2 * int(morph.exists()) + 4 * int(slot == 'body')
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    blob = z.compress(raw) + z.flush()
    return struct.pack('<4s4HI', b'SRA1', n, len(t), len(low), flags, zlib.adler32(blob)) + blob, len(low)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dirs', nargs='+', type=Path)
    parser.add_argument('--base', type=Path, help='gm/base（默认从输入目录推断）')
    parser.add_argument('--fallback', type=Path, help='只在缺件时取用的临时目录')
    args = parser.parse_args()
    dirs = [d.resolve() for d in args.dirs]
    base = args.base or next((d.parent.parent/'base' for d in dirs if (d.parents[1]/'base/kit.py').exists()), dirs[0].parent)
    sys.path.insert(0, str(base))
    dst = CLIENT/'assets/avatar'; dst.mkdir(exist_ok=True)
    parts = {}; data = {}
    paths = {}
    for d in dirs:
        for p in d.glob('*.npz'):
            if p.name.endswith('.morphs.npz') or not p.with_suffix('.json').exists() or p == base/'out/test.npz': continue
            if p.stem in paths: raise ValueError(f'重名模块 {p.stem}')
            paths[p.stem] = p
    if args.fallback:
        for p in args.fallback.glob('*.npz'):
            if p.with_suffix('.json').exists(): paths.setdefault(p.stem, p)
    for path in sorted(paths.values()):
        meta = json.loads(path.with_suffix('.json').read_text())
        id = meta['id']
        if meta['slot'] == 'bottom' and any(x['name'] == 'skin' for x in meta['subs']): meta['bare'] = True
        if id != path.stem or not re.fullmatch('[a-z0-9-]{1,24}', id) or id in data: raise ValueError(path)
        blob, low = encode(path, meta)
        data[id] = blob
        row = {k: meta[k] for k in ('id', 'name', 'slot', 'body', 'tris', 'zones', 'subs', 'hides', 'regions', 'bare', 'look') if k in meta}
        row['subs'] = [{**x, 'hideWith': x.get('hideWith', [])} for x in row['subs']]; row.setdefault('hides', [])
        if meta.get('shadeHex'):
            for z in row['zones']:
                if z['name'] == 'skin': z.setdefault('shadeHex', meta['shadeHex'])
        if meta['slot'] == 'body' and row['name'] == id: row['name'] = '少女' if meta['body'] == 'f' else '少年'
        if 'look' in row: row['look'] = {k: v for k, v in row['look'].items() if k != 'tall'}   # 身高由 npc.ts 定
        row.update(bytes=len(blob), low=low)
        parts.setdefault(meta['slot'], []).append(row)
        print(f"{id:16} {len(blob):6} B  {meta['tris']:4} → {low:4}", flush=True)
    if not data: parser.error('未找到模块')
    atlas = base/'atlas.png'
    if atlas.exists(): im = Image.open(atlas).convert('RGBA')
    else:
        print('尚无 atlas.png，暂用透明图集')
        im = Image.new('RGBA', (4, 4))
    # 徽纹色块少，先量化调色板，避免有损 WebP 的色度抽样污染透明边缘。
    f = io.BytesIO()
    im.quantize(256).convert('RGBA').save(f, 'WEBP', lossless=True, method=6)
    # 玩家部件：单件 60KB、合计 1.6MB。NPC 是整身一件、各自按需取：单件 76KB、合计 900KB
    npc = {r['id'] for r in parts.get('npc', [])}
    for name, sizes, one, cap in (('部件', [f.tell(), *(len(b) for k, b in data.items() if k not in npc)], 60, 1600000), ('NPC', [len(data[k]) for k in npc], 76, 900000)):
        if sizes and (max(sizes) > one*1024 or sum(sizes) > cap): raise SystemExit(f'{name}超出体积预算 {max(sizes)} / {sum(sizes)}')
    (dst/'atlas.webp').write_bytes(f.getvalue())
    for id, blob in data.items(): (dst/(id+'.bin')).write_bytes(blob)
    lines = ["// 由 scripts/avatar.py 生成", "import type { PartInfo } from './avatar-load';", 'export const avatarIndex: Record<string, PartInfo[]> = {']
    for key, group in sorted(parts.items()):
        lines.append(f'  {key}: [')
        for row in sorted(group, key=lambda r: r['id']): lines.append('    ' + json.dumps(row, ensure_ascii=False, separators=(',', ':')) + ',')
        lines.append('  ],')
    rig = json.loads((base.parent/'ref/rig.json').read_text())
    lines += ['};', 'export const apose: Record<string, number[]> = {']
    for bone in rig['bones']:
        m = bone['apose']
        assert m[3] == [0, 0, 0, 1]
        lines.append("  " + bone['name'] + ": " + json.dumps(sum(m[:3], []), separators=(',', ':')) + ",")
    (CLIENT/'render/models/human/avatar-index.ts').write_text('\n'.join(lines) + '\n};\n')
    print(f'{len(data)} 件，含图集 {f.tell() + sum(map(len, data.values()))} B')

if __name__ == '__main__': main()
