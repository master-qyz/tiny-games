// 角色贴图要在第一幕之前就解好，不然会闪一下全黑
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
test('开机等角色贴图解完才搭第一幕', () => {
  const s = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'); const at = s.indexOf('await skins;'), go = s.indexOf("this.go('street', { mode: 'title' })");
  assert.ok(at > 0 && go > at);
});
test('每个角色近、中两档都预先解，解坏一张不挡开机，再叫不重来', async () => {
  const made = []; const Old = globalThis.Image;
  globalThis.Image = class { constructor() { made.push(this); this.n = made.length; } set src(v) { this._s = v; } get src() { return this._s; } decode() { if (this.n === 2) return Promise.reject(new Error('坏图')); this.width = 8; return Promise.resolve(); } };
  try {
    const m = await import('../src/art/castSkin.js?prime'); await m.primeSkins(); assert.equal(made.length, 4); assert.ok(made.every((i) => /^data:image/.test(i.src)));
    assert.equal(m.skinOn.ready, false, '坏的那张还没好'); made[1].width = 8; made[1].onload(); assert.equal(m.skinOn.ready, true); await m.primeSkins(); assert.equal(made.length, 4, '再叫一遍不重新解');
  } finally { globalThis.Image = Old; }
});

test('换色看的分色图：要换色的每一段都标了颜色，贴图碎块之间留了空', async () => {
  const { inflateSync } = await import('three/examples/jsm/libs/fflate.module.js'), { skinParts } = await import('../src/art/castSkin.js');
  for (const [q, n] of [['near', 1024], ['game', 512]]) {
    const d = (await import(`../src/art/cast3/cat${q === 'near' ? 'Near' : 'Game'}.js`)).default, map = inflateSync(new Uint8Array(Buffer.from(d.cls, 'base64'))); assert.equal(map.length, 65536);
    let bare = 0, all = 0; for (const p of skinParts('player', q, (id) => ['head', 'vest', 'tail'].includes(id))) if ([1, 2, 3, 7].includes(p.region)) for (let i = 0; i < p.uv.length; i += 2) { if (p.uv[i + 1] < .06) continue; all++; if (!map[(p.uv[i + 1] * 256 | 0) * 256 + (p.uv[i] * 256 | 0)]) bare++; } assert.ok(all > 900 && bare < all * .01, `${q} ${bare}/${all}`);
    // 每块摊开的皮往外两格以内不许碰到别的块：挨着就会渗色
    const own = new Int32Array(n * n).fill(-1); let hit = 0, id = 0; const root = []; const find = (x) => { while (root[x] !== x) x = root[x] = root[root[x]]; return x; };
    const P = skinParts('player', q); let base = 0; for (const p of P) { for (let i = 0; i < p.uv.length / 2; i++) root.push(base + i); for (let t = 0; t < p.idx.length; t += 3) for (const j of [1, 2]) root[find(base + p.idx[t + j])] = find(base + p.idx[t]); base += p.uv.length / 2; }
    base = 0; const spot = new Map(); for (const p of P) { for (let i = 0; i < p.uv.length / 2; i++) { const k = p.uv[i * 2].toFixed(4) + p.uv[i * 2 + 1].toFixed(4); if (spot.has(k)) root[find(base + i)] = find(spot.get(k)); else spot.set(k, base + i); } base += p.uv.length / 2; } // 同一块皮分给两个部位的算一块
    base = 0; for (const p of P) { for (let i = 0; i < p.uv.length / 2; i++) { const x = p.uv[i * 2] * n | 0, y = p.uv[i * 2 + 1] * n | 0, r = find(base + i); if (y < n * .062) continue; id++; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = own[(y + a) * n + x + b]; if (c >= 0 && c !== r) hit++; } own[y * n + x] = r; } base += p.uv.length / 2; }
    assert.ok(hit < id * .004, `${q} 有 ${hit} 处挨着别的块`);
  }
});

test('低面那批的胳膊：握手电、盾牌的拳头绕自己转，披肩跟着上臂走', async () => {
  const old = globalThis.location.search; globalThis.location.search = '?newCast'; const m = await import('../src/art/castSkin.js?arms'); globalThis.location.search = old;
  // 每个点占某几块骨头多少
  const points = (kind) => m.skinParts(kind, 'game').flatMap((p) => Array.from({ length: p.n }, (_, i) => ({ id: p.id, p: [...p.pos.subarray(i * 3, i * 3 + 3)], w: (...b) => { let s = 0; for (let k = 0; k < 4; k++) if (b.includes(p.si[i * 4 + k])) s += p.sw[i * 4 + k]; return s; } })));
  for (const [kind, hand] of [['guard', 8], ['swat', 5]]) { // 手腕会掰回来让手电、盾牌朝前：转轴不在拳心，手就折进袖口
    const o = m.restOf(kind)[hand], own = points(kind).filter((v) => v.w(hand) > .5), far = Math.max(...own.map((v) => Math.hypot(...v.p.map((x, k) => x - o[k])))); assert.ok(own.length > 30 && far < .13, `${kind} 的拳头离转轴 ${far.toFixed(3)} 米`);
    const mid = own.reduce((s, v) => s + v.p[1], 0) / own.length - o[1]; assert.ok(Math.abs(mid) < .03, `${kind} 的转轴偏了 ${mid.toFixed(3)} 米`);
  }
  // 贵婆：胳膊藏在披肩里，披肩外沿跟着上臂；裙子一点也不许跟
  const all = points('granny'), arm = [3, 4, 5, 6, 7, 8, 32, 33, 34, 35], [sx, sy] = m.restOf('granny')[3], edge = all.filter((v) => !v.w(4, 5, 7, 8) && Math.abs(v.p[0]) > .38 && v.p[1] > .74 && v.p[1] < .95 && v.p[2] > 0);
  assert.ok(edge.length > 8 && edge.every((v) => v.w(...arm) > .6), '披肩外沿没跟着胳膊'); assert.ok(sx < .36 && Math.max(...edge.map((v) => Math.abs(v.p[0]))) > sx + .07, '肩膀露在披肩外面'); assert.ok(all.every((v) => v.p[1] > .55 || v.w(5, 8) > .5 || !v.w(...arm)), `裙子被胳膊扯动了 ${sy}`);
});
