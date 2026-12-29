// 画面上不该有的黑线：墙顶嵌条在接头处互相叠着，会透出断断续续的细黑线和压顶上的黑色短条；着色器给负数取幂，真显卡上是 NaN，合成以后是黑线（软件渲染看不出来，只能在这里拦）；
// 盖板相邻两块的侧面顺着接缝透出来的深色细线；金库钢板的板缝画成横贯全场的黑杠；金库门前后的十几条黑色拖痕。
// node --test tools/blackline.test.mjs
import t from 'node:test'; import a from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';

// 建墙的模块顺带会建几张画布贴图，假装有一个页面给它
const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => new Proxy({}, { get: () => () => 0 })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.Node ??= class {}; globalThis.location ??= { search: '', hostname: '' };
globalThis.document ??= { documentElement: { style: {} }, body: { style: {}, classList: { add() {}, toggle() {} }, append() {} }, title: '', getElementById: () => null, querySelector: () => null, addEventListener() {}, createElement: () => ({ style: {}, getContext: () => pen, setAttribute() {}, append() {} }), fonts: { add() {}, load: async () => [] } };
const { MAPS } = await import('../src/data/maps/index.js'), { Grid } = await import('../src/heist/grid.js'), { inlays, buildWalls } = await import('../src/heist/walls.js');
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

/** 一段嵌条在平面上占的方块（宽度按墙宽减两边的压顶算） */
const plan = ({ w, lo, hi }) => { const d = w.type === '%' ? 0.1125 : 0.1; return w.dir === 'h' ? [lo, hi, w.z0 + d, w.z1 - d] : [w.x0 + d, w.x1 - d, lo, hi]; };
t('墙顶嵌条：每张图的接头处都不叠着，一段也没漏铺', () => {
  for (const id in MAPS) {
    const G = new Grid(MAPS[id]), L = inlays(G.walls), at = (p) => `${id} ${p.w.dir}${p.w.j} ${p.lo.toFixed(2)}–${p.hi.toFixed(2)}`;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const p = L[i], q = L[j]; if (p.w === q.w || Math.abs(p.w.h - q.w.h) > 0.02) continue; const [a0, a1, a2, a3] = plan(p), [b0, b1, b2, b3] = plan(q), x = Math.min(a1, b1) - Math.max(a0, b0), z = Math.min(a3, b3) - Math.max(a2, b2);
      a.ok(x < 0.006 || z < 0.006, `${at(p)} 和 ${at(q)} 叠着 ${x.toFixed(3)}×${z.toFixed(3)}`);
    }
    for (const w of G.walls) { const lo = w.dir === 'h' ? 'x' : 'z', full = w[lo + '1'] - w[lo + '0'], mine = L.filter((p) => p.w === w), got = mine.reduce((s, p) => s + p.hi - p.lo, 0), cut = G.walls.filter((o) => o.dir !== w.dir && o.x0 < w.x1 && o.x1 > w.x0 && o.z0 < w.z1 && o.z1 > w.z0).length; a.ok(mine.length && got > full - cut * 1.12 - 0.001 && got <= full + 0.001, `${id} 有一面墙的嵌条少了一截：${got.toFixed(2)} / ${full.toFixed(2)}`); }
  }
});
t('墙的三角形不比原来多', () => { // 上限是改嵌条之前量的（高画质），留 2% 给以后改图
  const MAX = { corner: 17072, savings: 29592, jewel: 36432, central: 44860, museum: 39524, reserve: 54796 }, pal = { wall: '#176b72', wall2: '#e8d2a0', trim: '#d9a441' };
  for (const id in MAX) { const { group } = buildWalls(new Grid(MAPS[id]), pal, { tube: '#ffd090', globe: '#fff' }, 0, 2); let n = 0; for (const m of group.children) n += m.geometry.index.count / 3; a.ok(n <= MAX[id] * 1.02, `${id} 的墙 ${n} 个三角形`); }
});
t('压顶：竖墙的压顶不从横墙的嵌条底下穿过去', () => { // 穿过去的话侧面正对镜头，会在横墙顶上透出一串浅点
  const pal = { wall: '#176b72', wall2: '#e8d2a0', trim: '#d9a441' };
  for (const id in MAPS) {
    const G = new Grid(MAPS[id]), hs = inlays(G.walls).filter((p) => p.w.dir === 'h').map((p) => ({ ...p.w, x0: p.lo, x1: p.hi })), bad = new Set(), { group } = buildWalls(G, pal, { tube: '#ffd090', globe: '#fff' }, 0, 1);
    for (const m of group.children) { const P = m.geometry.attributes.position, I = m.geometry.index.array; for (let i = 0; i < I.length; i += 3) { const p = [0, 1, 2].map((j) => I[i + j]), X = p.map((k) => P.getX(k)), Y = p.map((k) => P.getY(k)), Z = p.map((k) => P.getZ(k)), z0 = Math.min(...Z), z1 = Math.max(...Z), x = Math.min(...X), x1 = Math.max(...X), y = Math.max(...Y); if (z1 - z0 < 1) continue; for (const w of hs) if (y > w.h && y < w.h + 0.011 && z0 < w.z0 + 0.1 && z1 > w.z1 - 0.1 && x > w.x0 + 0.2 && x1 < w.x1 - 0.2) bad.add(`${id} (${x.toFixed(1)}, ${w.z0.toFixed(1)})`); } }
    a.deepEqual([...bad], []);
  }
});
t('墙面是实的：看得见的三角形里，每面墙朝外那面都在', async () => { // 中高档墙里还藏着一套只投影的方块，墙面漏建了会被它挡着，看着像没事；低画质没有那套，会直接看到墙里头
  const THREE = await import('three'), pal = { wall: '#176b72', wall2: '#e8d2a0', trim: '#d9a441' }, bad = [], R = new THREE.Raycaster();
  for (const id in MAPS) for (const tier of [0, 2]) {
    const G = new Grid(MAPS[id]), { group } = buildWalls(G, pal, { tube: '#ffd090', globe: '#fff' }, 0, tier), seen = group.children.filter((m) => m.material.colorWrite !== false); if (tier) a.equal(group.children.length - seen.length, 1, '投影用的方块不出画面');
    for (const w of G.walls) for (const f of w.dir === 'h' ? [1] : [1, -1]) for (const k of [0.23, 0.5, 0.71]) {
      const H = w.dir === 'h', at = (o) => (H ? new THREE.Vector3(w.x0 + (w.x1 - w.x0) * k, 0.62, (f > 0 ? w.z1 : w.z0) + f * o) : new THREE.Vector3((f > 0 ? w.x1 : w.x0) + f * o, 0.62, w.z0 + (w.z1 - w.z0) * k)), p = at(0.3); if (G.walls.some((o) => o !== w && p.x > o.x0 - 0.1 && p.x < o.x1 + 0.1 && p.z > o.z0 - 0.1 && p.z < o.z1 + 0.1)) continue;
      R.set(p, at(0).sub(p).normalize()); const q = R.intersectObjects(seen, false)[0]; if (!q || q.distance > 0.312) bad.push(`${id} 画质${tier} ${w.dir}${w.j} ${k}：${q ? q.distance.toFixed(3) : '没打到'}`);
    }
  }
  a.deepEqual(bad.slice(0, 5), [], `${bad.length} 处`);
});
t('光柱：高度先夹到 0~1 再取幂', () => { const s = src('heist/light.js'), f = s.slice(s.indexOf('const shaftMat')); a.match(f, /float h = clamp\(vS\.y, 0\., 1\.\)/); a.doesNotMatch(f, /pow\(1\. - vS\.y/); });

/** 着色器里取幂、开方的第一个数：要么当场用 max / clamp / abs 夹住，要么写在这张表里，说清楚为什么不会是负数。顶点传下来的数在抗锯齿的边上会外推到两端以外 */
const SAFE = {
  'art/carlights.js': ['fx', 'f', '1. - t'], // 三个都先夹过
  'art/detail.js': ['m'], 'art/toyShader.js': ['r + .001', 'dc'], 'art/goldcat.js': ['dc'], // 平方和；顶点色在 toyShader 开头夹过
  'art/fxSprites.js': ['p', '1. - r * r', '1. - z', 'fx'], // p 是绝对值；r > 1 的已经丢掉，z 是开方出来的
  'art/sky.js': ['m', 'y'], // m 夹过；y 是平方
  'core/post.js': ['vv', '(float(i) + k) / 26.'], 'core/reflect.js': ['1. - clamp(dot(rv, vec3(0., 1., 0.)), 0., 1.)'],
  'escape/atmos.js': ['x'], 'escape/backdrop.js': ['x', 'rs', '1. - max(0., dot(N, v))'], // x 是距离；rs 夹过；N、v 都是单位长
  'heist/light.js': ['1. - h', '.5 + .5 * sin(t * (.5 + ph) + a * 9.)'], 'heist/tiles.js': ['a', 'e', 'vn(f * 2.2 + k * 30., 999.)'], // h 夹过；噪声都在 0~1
  'hub/garageRoom.js': ['e'], // 绝对值
};
const SRC = new URL('../src/', import.meta.url), walk = (d) => readdirSync(new URL(d, SRC)).flatMap((f) => (statSync(new URL(d + f, SRC)).isDirectory() ? walk(d + f + '/') : f.endsWith('.js') ? [d + f] : []));
t('着色器：不给可能是负数的东西取幂、开方', () => {
  const bad = []; for (const f of walk('')) { const s = src(f); for (const m of s.matchAll(/(?<![\w.])(pow|sqrt|inversesqrt|acos|asin)\(/g)) { let d = 1, i = m.index + m[0].length; const at = i; for (; d; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && d === 1) break; } const x = s.slice(at, d ? i : i - 1).trim(); if (!/^(max|clamp|abs|saturate)\(/.test(x) && !SAFE[f]?.includes(x)) bad.push(`${f}: ${m[1]}(${x.slice(0, 60)}`); } }
  a.deepEqual(bad, [], '第一个数用 max(…, 0.) 夹住');
});
t('盖板：相邻两块的边落在同一个浮点数上，挨着的侧面盖着时不画', async () => {
  const { Lids } = await import('../src/heist/rooms/lids.js'), r = { id: 'x', x0: -10.35, x1: 1.45, z0: -4.65, z1: 4.45, map: { r: [0, 0, 1, 1], at: [0, 0] }, doors: [] }, at = () => [6, 6, 300, 300];
  const g = Lids.prototype._geo.call({ rooms: [r], sheet: { n: 1024, at }, slot: new Map([[r, { doors: new Map(), marks: [] }]]), S: { grid: { X: (x) => x, Z: (z) => z } }, _uv: Lids.prototype._uv }), P = g.attributes.position, C = g.attributes.aC, K = g.attributes.aK, N = g.attributes.normal, xs = new Set(), zs = new Set(); let hid = 0, rim = 0;
  for (let i = 0; i < P.count; i++) { if (K.getX(i) > 0.5) continue; xs.add(Math.fround(C.getX(i) + P.getX(i))); zs.add(Math.fround(C.getZ(i) + P.getZ(i))); if (Math.abs(N.getY(i)) < 0.5) K.getX(i) > 0.1 ? hid++ : rim++; }
  const nx = xs.size - 1, nz = zs.size - 1; a.ok(nx > 5 && nz > 4 && nx < 20 && nz < 20, `同一条缝算出了好几个位置：${xs.size}×${zs.size}`); a.equal(rim, 4 * 2 * (nx + nz)); a.equal(hid, 4 * 4 * nx * nz - rim);
  a.match(src('heist/rooms/lids.js'), /aK\.x > \.1 && A\.z < 0\./);
});
t('金库钢板的板缝不画成黑线', () => { const s = src('heist/tiles.js'), i = s.indexOf('  plate: ['), f = s.slice(i, s.indexOf('`]', i)); a.ok(i > 0 && !/\bc4\b/.test(f)); });
t('金库门口的地面不画黑色拖痕', () => { const s = src('heist/marks.js'), f = s.slice(s.indexOf('export function wear')); a.ok(f.length > 200 && !/stroke/.test(f)); });
