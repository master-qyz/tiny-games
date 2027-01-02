// 只在第一次造远景时减面。保留原顶点（包括 UV、权重和法线），不动投影替身，也不碰银行缓存的原件。
import { STREET_PRINT, STREET_DYES, KEEPER_DYES } from '../../data/tune/neighbours.js';
import { STREET } from '../../data/tune/street.js';
import { B } from '../../art/characterKit.js';
import { blank } from '../../art/castSkin.js';
import { MeshoptSimplifier as reduce } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
const ready = reduce.supported && await reduce.ready.then(() => true, () => false), cache = new Map();
export function distant(d, key, prop) {
  const small = STREET_DYES[key] || KEEPER_DYES[key] || ['blacksmith', 'sales', 'guide'].includes(key), budget = (small ? STREET_PRINT.far : STREET_PRINT.max) * 3 - prop, id = key + ':' + budget;
  if (!ready || d.idx.length <= budget) return d;
  if (cache.has(id)) return { ...cache.get(id), mat: d.mat };
  // 纯色装备单独分面数，否则有 UV 的身体会挤掉整条背带。先保留接缝，超了才沿缝收边。
  // 睁眼时贴在脑袋里的眼皮很薄。跟头一起收边会被全部吞掉，闭眼时就露馅了。
  const plain = blank(1), body = [], gear = [], lids = [];
  for (let i = 0; i < d.idx.length; i += 3) {
    const v = d.idx[i], u = 2 * v, group = d.si[v * 4] === B.eyes ? lids : d.uv[u] === plain[0] && d.uv[u + 1] === plain[1] ? gear : body;
    group.push(v, d.idx[i + 1], d.idx[i + 2]);
  }
  const count = Math.min(gear.length, Math.floor(budget / 3 / 4) * 3);
  function cut(a, n, attr, size) {
    const src = new Uint32Array(a); if (n >= src.length) return src;
    const run = (a, flags) => reduce.simplifyWithAttributes(a, d.pos, 3, attr, size, Array(size).fill(1), null, n, 1, flags)[0];
    const first = run(src, []); return first.length <= n ? first : run(first, ['Permissive']);
  }
  const eyes = cut(lids, Math.floor(lids.length * budget / d.idx.length / 3) * 3, d.uv, 2);
  const extras = cut(gear, count, d.col, 3), main = cut(body, budget - extras.length - eyes.length, d.uv, 2);
  const idx = new Uint32Array(main.length + eyes.length + extras.length); idx.set(main); idx.set(eyes, main.length); idx.set(extras, main.length + eyes.length);
  const remap = new Map(), src = [], out = { idx };
  const add = (i) => { if (!remap.has(i)) { remap.set(i, src.length); src.push(i); } return remap.get(i); };
  for (let i = 0; i < idx.length; i++) idx[i] = add(idx[i]);
  out.shade = d.shade.map(add);
  for (const k of ['pos', 'nor', 'col', 'pbr', 'si', 'sw', 'uv']) {
    const n = k === 'uv' ? 2 : k[0] === 's' ? 4 : 3, a = d[k], b = out[k] = new a.constructor(n * src.length);
    for (let i = 0; i < src.length; i++) for (let j = 0; j < n; j++) b[i * n + j] = a[src[i] * n + j];
  }
  // 每种身材只留各道具档的简网。换色换种子都一样，猫换整套装备才重做。
  if (cache.size >= STREET.keepRaw) cache.delete(cache.keys().next().value);
  cache.set(id, out); return { ...out, mat: d.mat };
}
