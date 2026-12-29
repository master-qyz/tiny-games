// 画面上不该有的黑线：墙顶嵌条在接头处互相叠着，会透出断断续续的细黑线和压顶上的黑色短条；光柱着色器给负数取幂，真显卡上是 NaN，合成以后是黑线（软件渲染看不出来，只能在这里拦）。
// node --test tools/blackline.test.mjs
import t from 'node:test'; import a from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 建墙的模块顺带会建几张画布贴图，假装有一个页面给它
const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => new Proxy({}, { get: () => () => 0 })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.location ??= { search: '', hostname: '' };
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
t('光柱：高度先夹到 0~1 再取幂', () => { const s = src('heist/light.js'), f = s.slice(s.indexOf('const shaftMat')); a.match(f, /float h = clamp\(vS\.y, 0\., 1\.\)/); a.doesNotMatch(f, /pow\(1\. - vS\.y/); });
