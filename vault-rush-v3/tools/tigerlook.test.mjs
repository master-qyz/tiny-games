// 铁皮老虎和赌场家具的模型：定稿、初稿各量一遍，零件齐、面数不超、十盏灯各在各的灯座上、嘴合得上张得开。跑法：node --test tools/tigerlook.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (id, ctx, next) => (id.includes('?worker') ? { url: 'data:text/javascript,export default class {}', shortCircuit: true } : next(id, ctx)) });
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};

const THREE = await import('three'), G = await import('../src/art/gpt/index.js'), C = await import('../src/art/special/casino.js'), { CASINO } = await import('../src/data/maps/special.js');
const tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += m.geometry.index.count / 3; }); return n; }, size = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
/** 家具：[占地宽, 深, 最高, 面数上限] */
const FURN = { rsofa: [2.7, 2.7, 1.5, 3000], bar: [2.1, 1.05, 1.5, 3000], bottles: [2, 0.6, 2.1, 3000], rack: [1.9, 0.9, 2.1, 3000], mirror: [1.7, 0.9, 1.9, 3000], table: [1.3, 1.3, 1, 1500], spot: [0.9, 0.9, 1.6, 1500] };
/** 几何里最亮的自发光有多强 */
const lit = (o) => { let m = 0; o.traverse((q) => { const P = q.geometry?.attributes.pbr; if (P) for (let i = 0; i < P.count; i++) m = Math.max(m, P.getZ(i)); }); return m; };
const furniture = (t) => { for (const [id, [w, d, h, cap]] of Object.entries(FURN)) { const o = C.MAKE[id]({}), s = size(o), n = tris(o), b = new THREE.Box3().setFromObject(o); assert.ok(n > 100 && n <= cap, `${t} ${id}：${n} 面，上限 ${cap}`); assert.ok(s.x <= w && s.z <= d && s.y <= h, `${t} ${id}：${s.toArray().map((v) => v.toFixed(2))} 出了占地 ${[w, h, d]}`); assert.ok(Math.abs(b.min.y) < 0.06, `${t} ${id}：没站在地上 ${b.min.y}`); assert.ok(lit(C.MAKE[id]({ dark: true })) < 0.05, `${t} ${id}：停电了还亮着`); } };
function tiger(T, t) {
  const P = T.tigerParts(), one = ['stand', 'body', 'head', 'jaw', 'eyes', 'shut', 'tongue', 'star'], all = [...one.map((k) => P[k]), ...P.cheek, ...(P.arch ? [P.arch] : [])]; assert.equal(P.cheek.length, 2); let n = 0;
  for (const g of all) { assert.ok(g?.index?.count > 0, t + '：缺零件'); assert.ok(g.userData.shared, t + '：没标共用，离场会被释放'); assert.equal(g.attributes.pbr.count, g.attributes.position.count); n += g.index.count / 3; }
  assert.ok(n <= 7000, `${t}：一只 ${n} 面`); assert.equal(T.tigerParts().head, P.head, '几何只做一次');
  const l = Array.from({ length: 10 }, (_, i) => T.lampAt(i)); for (let i = 1; i < 10; i++) { assert.ok(l[i].distanceTo(l[i - 1]) > 0.18, `${t}：第 ${i} 盏灯和前一盏叠在一起`); if (i < 9) assert.ok(l[i].distanceTo(l[i - 1]) < 0.75); } assert.ok(l[0].x < -0.4 && l[9].x > 0.4, t + '：从屏幕左边数到右边'); assert.ok(Math.abs(l[0].x + l[9].x) < 0.15 && l.every((p) => p.y > 0.8), t);
  assert.ok(T.jawTurn(1) - T.jawTurn(0) > 0.5, t + '：张嘴和闭嘴差得不够'); assert.ok(T.puffed(1) > T.puffed(0) * 1.4, t + '：鼓腮看不出来'); return n;
}

test('没有定稿：初稿老虎和七样家具都在，停电夜一样不发光', async () => { assert.ok(!G.has('tiger')); tiger(await import('../src/art/tiger.js'), '初稿'); furniture('初稿'); });

test('有定稿：老虎拆开重新摆，家具换成定稿，尺寸和初稿对得上', async () => {
  for (const id of ['tiger', 'casino_sofa', 'casino_lounge', 'casino_smalls']) G.register((await import(`../src/art/gpt/${id}.js`)).default);
  const T = await import('../src/art/tiger.js?final'), n = tiger(T, '定稿'); assert.ok(T.tigerParts().arch, '灯拱单独一块，老街那只要挪它'); assert.ok(n * 8 < 60000, `八只一共 ${n * 8} 面`); furniture('定稿');
});

test('赌场地图上点名要的摆设，MAKE 里都有', () => {
  const list = JSON.stringify(CASINO), own = Object.keys(C.MAKE); for (const id of ['rsofa', 'bar', 'bottles', 'rack', 'mirror']) { assert.ok(list.includes(`"${id}"`), id); assert.ok(own.includes(id), id); }
});
