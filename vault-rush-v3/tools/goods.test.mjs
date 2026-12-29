// 路上的好东西一眼认得出来：每样有自己的颜色、外形、名字，跟哪种路障都不撞；捡到了写清楚给了多少：node --test tools/goods.test.mjs（LIST=1 列出每种路障的颜色）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop: nop, setTransform: nop }) : nop, set: (t, k, v) => { t[k] = v; return true; } });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '?lang=zh', href: 'http://localhost/', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Path2D ||= class {};

const { GOODS, Goods } = await import('../src/escape/goods.js'), { K } = await import('../src/escape/obstacles.js'), { SIGN, ICONS } = await import('../src/ui/icons/goods.js'), { GOOD, ESCAPE } = await import('../src/data/tune.js'), THREE = await import('three');
const IDS = Object.keys(GOODS), tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n; };
/** 颜色 → [色相 0–360, 鲜艳 0–1, 亮 0–1]（按看到的颜色算，不按线性光） */
const hue = (c) => { const { r, g, b } = c.clone().convertLinearToSRGB(), M = Math.max(r, g, b), d = M - Math.min(r, g, b), h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, d, M]; };
const apart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }, HUE = Object.fromEntries(IDS.map((k) => [k, hue(new THREE.Color(GOODS[k].color))[0]]));

test('能捡的、能开上去的，样样有自己的牌子', () => {
  assert.deepEqual([...Object.keys(K).filter((k) => K[k].pick), 'ramp'].sort(), [...IDS].sort(), '加了新道具，要在 goods.js 的 GOODS 里给它颜色、外形、名字');
  for (const f of ['name', 'shape', 'color', 'deep']) assert.equal(new Set(IDS.map((k) => GOODS[k][f])).size, IDS.length, f + ' 重了');
  assert.equal(new Set(IDS.map((k) => SIGN[k].out)).size, IDS.length, '外形重了'); for (const k of IDS) { assert.ok(GOODS[k].name && ICONS['good_' + k], k); for (const bare of [true, false]) assert.ok(GOODS[k].tell({ bare }).length > 5); }
  for (const a of IDS) for (const b of IDS) if (a < b) assert.ok(apart(HUE[a], HUE[b]) >= 45, `${a} 和 ${b} 颜色太近：${HUE[a] | 0} / ${HUE[b] | 0}`);
  for (const k of IDS) assert.ok(HUE[k] > 90 && HUE[k] < 310, k + '：红橙黄是坏东西的颜色');
});
test('没有哪种路障用了好东西的颜色，也没有牌子', () => {
  for (const [k, d] of Object.entries(K)) { if (GOODS[k] && !(process.env.LIST && k === 'ramp')) continue;
    const near = {}, hex = {}; let all = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), c = new THREE.Color();
    d.make().traverse((m) => { const g = m.geometry; if (!m.isMesh || !g.attributes.color) return; const P = g.attributes.position, V = g.attributes.color, I = g.index, n = I ? I.count : P.count;
      for (let i = 0; i < n; i += 3) { const [a, b, e] = [0, 1, 2].map((j) => (I ? I.getX(i + j) : i + j)); A.fromBufferAttribute(P, a); B.fromBufferAttribute(P, b).sub(A); C.fromBufferAttribute(P, e).sub(A); const s = B.cross(C).length() / 2; all += s; c.setRGB(V.getX(a), V.getY(a), V.getZ(a)); const [h, sat, lum] = hue(c); if (process.env.LIST && s) { const x = '#' + c.getHexString(); hex[x] = (hex[x] || 0) + s; } if (sat < 0.3 || lum < 0.55) continue; /* 发灰的、暗的（路障上的藏青条）不会跟发亮的牌子看混 */ for (const q of IDS) if (apart(h, HUE[q]) < 22) near[q] = (near[q] || 0) + s; } });
    if (process.env.LIST) console.log(k.padEnd(10), all.toFixed(1), Object.fromEntries(Object.entries(near).map(([q, s]) => [q, (s / all * 100).toFixed(1) + '%'])), Object.entries(hex).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([x, s]) => x + ' ' + (s / all * 100 | 0)).join('  '));
    if (GOODS[k]) continue; assert.ok(all > 0, k); for (const q in near) assert.ok(near[q] / all < 0.06, `${k} 有 ${(near[q] / all * 100).toFixed(0)}% 是${GOODS[q].name}的颜色`); }
});
test('时速两百时提前两秒就看得清；模型不超过 800 面', () => {
  assert.ok(GOOD.see[1] / (200 / 3.6 * 0.677) >= 2, '全亮得太晚'); assert.ok(GOOD.see[0] > GOOD.see[1] && GOOD.px[2] >= 28 && GOOD.lift > 2.6); for (const k of IDS) if (K[k].pick) assert.ok(tris(K[k].make()) <= 800, `${k} ${tris(K[k].make())} 面`);
});
test('撞到了：数一个没变，飘字写的就是真加上去的', () => {
  const said = [], heard = [], van = { s: 0, x: 0, h: 0, nitro: 0.2, nitroMax: 1, hp: 50, maxHp: 100, flat: 2 }, seen = {}, g = { van, state: { d: { seen } }, run: { no: 3 }, audio: { play: (n) => heard.push(n) }, fx: { emit: nop }, engine: { shake: nop }, hud: { gain: nop }, pops: { say: (t, k) => said.push([t, k]) } };
  const T = Object.assign(Object.create(Goods.prototype), { g, list: [], pops: [] }), hit = (kind) => { said.length = heard.length = 0; T.take({ kind, x: 0 }); return said[0]; };
  assert.deepEqual([ESCAPE.nitro, ESCAPE.repair], [0.55, 0.16]);
  assert.deepEqual(hit('nitro'), ['氮气 +55%', 'good.nitro']); const a = heard.join(); assert.equal(+van.nitro.toFixed(2), 0.75); assert.equal(hit('nitro')[0], '氮气 +25%'); assert.equal(van.nitro, 1); assert.equal(hit('nitro')[0], '氮气满了');
  assert.deepEqual(hit('repair'), ['补好胎，修好 16%', 'good.repair']); assert.notEqual(heard.join(), a, '两样听着要不一样'); assert.deepEqual([van.hp, van.flat], [66, 0]); assert.equal(hit('repair')[0], '修好 16%'); van.hp = 100; assert.equal(hit('repair')[0], '车好好的，不用修'); assert.equal(van.hp, 100);
  assert.deepEqual(seen, { 'road.nitro': 3, 'road.repair': 3 }, '捡过就算认得，不再提示'); assert.equal(T.pops.length, 6);
  assert.ok(!/Math\.random/.test(readFileSync(new URL('../src/escape/goods.js', import.meta.url), 'utf8')));
});
