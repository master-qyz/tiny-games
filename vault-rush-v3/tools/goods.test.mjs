// 路上的好东西一眼认得出来：只看道具自己的颜色、外形和光，跟哪种路障都不撞；捡到了写清楚给了多少：node --test tools/goods.test.mjs（LIST=1 列出每种路障的颜色）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop: nop, setTransform: nop }) : nop, set: (t, k, v) => { t[k] = v; return true; } });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '?lang=zh', href: 'http://localhost/', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Path2D ||= class {};

const { GOODS, Goods } = await import('../src/escape/goods.js'), { K } = await import('../src/escape/obstacles.js'), { GOOD, ESCAPE } = await import('../src/data/tune.js'), THREE = await import('three');
const IDS = Object.keys(GOODS), tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n; };
/** 颜色 → [色相 0–360, 鲜艳 0–1, 亮 0–1]（按看到的颜色算，不按线性光） */
const hue = (c) => { const { r, g, b } = c.clone().convertLinearToSRGB(), M = Math.max(r, g, b), d = M - Math.min(r, g, b), h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, d, M]; };
const apart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }, HUE = Object.fromEntries(IDS.map((k) => [k, hue(new THREE.Color(GOODS[k].color))[0]]));

test('四种好东西颜色分开，第一次只说一句', () => {
  assert.deepEqual([...Object.keys(K).filter((k) => K[k].pick), 'ramp', 'box'].sort(), [...IDS].sort());
  for (const k of IDS) for (const bare of [true, false]) assert.ok(GOODS[k].tell({ bare }).length <= 9 && GOODS[k].tell({ bare }).length > 3);
  for (const a of IDS) for (const b of IDS) if (a < b) assert.ok(apart(HUE[a], HUE[b]) >= 45, `${a} 和 ${b} 颜色太近：${HUE[a] | 0} / ${HUE[b] | 0}`);
  for (const k of IDS) assert.ok(HUE[k] > 90 && HUE[k] < 320, k + '：红橙黄是坏东西的颜色');
});
test('每种路障都不发光，也不用补给色', () => {
  for (const [k, d] of Object.entries(K)) { if (GOODS[k] && !(process.env.LIST && k === 'ramp')) continue;
    const near = {}, hex = {}; let all = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), c = new THREE.Color();
    d.make().traverse((m) => { const g = m.geometry; if (!m.isMesh) return;
      if (!GOODS[k]) { assert.notEqual(m.material.name, 'pickup'); const p = g.attributes.pbr; if (p) for (let i = 0; i < p.count; i++) assert.ok(p.getZ(i) <= 0, k + ' 有自发光'); }
      if (!g.attributes.color) return; const P = g.attributes.position, V = g.attributes.color, I = g.index, n = I ? I.count : P.count;
      for (let i = 0; i < n; i += 3) { const [a, b, e] = [0, 1, 2].map((j) => (I ? I.getX(i + j) : i + j)); A.fromBufferAttribute(P, a); B.fromBufferAttribute(P, b).sub(A); C.fromBufferAttribute(P, e).sub(A); const s = B.cross(C).length() / 2; all += s; c.setRGB(V.getX(a), V.getY(a), V.getZ(a)); const [h, sat, lum] = hue(c); if (process.env.LIST && s) { const x = '#' + c.getHexString(); hex[x] = (hex[x] || 0) + s; } if (sat < 0.3 || lum < 0.55) continue; /* 发灰的、暗的（路障上的藏青条）不会跟补给看混 */ for (const q of IDS) if (apart(h, HUE[q]) < 22) near[q] = (near[q] || 0) + s; } });
    if (process.env.LIST) console.log(k.padEnd(10), all.toFixed(1), Object.fromEntries(Object.entries(near).map(([q, s]) => [q, (s / all * 100).toFixed(1) + '%'])), Object.entries(hex).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([x, s]) => x + ' ' + (s / all * 100 | 0)).join('  '));
    if (GOODS[k]) continue; assert.ok(all > 0, k); for (const q in near) assert.ok(near[q] / all < 0.06, `${k} 有 ${(near[q] / all * 100).toFixed(0)}% 是${GOODS[q].name}的颜色`); }
});
test('只画瓶子和包的边光、扫光、脚下柔光和三颗星，坡道没有悬浮附件', () => {
  const names = [], time = { value: 0 }, T = new Goods({ scene: new THREE.Scene(), dyn: { def: (k, make) => { names.push(k); return make(); } } });
  assert.deepEqual(names, ['glow_nitro', 'glow_repair', 'glow_box']); assert.ok(GOOD.see >= 100 && GOOD.sweep >= 1 && GOOD.sweep <= 2);
  for (const k of ['nitro', 'repair']) {
    const m = K[k].make(time), a = m.material, glow = T.glow[k]; assert.equal(a.name, 'pickup'); assert.equal(a.uniforms.time, time); assert.match(a.fragmentShader, /dot\(N, V\)/); assert.match(a.fragmentShader, /time \/ period/);
    assert.ok(tris(m) + tris(glow) <= 800, k + ' 面数'); assert.equal(tris(glow), 10); assert.equal(glow.material.uniforms.time, T.time);
    assert.ok(glow.material.uniforms.radius.value * 2 <= 1.5 * GOOD.scale * GOOD.width[k]); assert.equal(glow.material.depthWrite, false); assert.equal(glow.material.depthTest, true);
  }
  const src = readFileSync(new URL('../src/escape/goods.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /needsUpdate|createElement|SpriteMaterial|CanvasTexture|gl_Position\.[xy]/);
});
test('老模型只放大一成半到两成半，960×600 画面百米外至少五像素高，近处不占半个百分点', () => {
  const cam = new THREE.PerspectiveCamera(65, 1.6, .1, 400), p = new THREE.Vector3(); cam.position.set(0, 3.9, -8.1); cam.lookAt(0, 1.3, 14); cam.updateMatrixWorld();
  for (const [k, base] of [['nitro', [.7091, 1.5, .74]], ['repair', [.95, .9479, .44]]]) {
    const m = K[k].make(), size = new THREE.Box3().setFromObject(m).getSize(p).toArray(), v = m.geometry.attributes.position;
    for (const [i, x] of size.entries()) assert.ok(x >= base[i] * 1.15 && x <= base[i] * 1.25, k + ' ' + size);
    for (const d of [5, 30, 90, 100]) for (const yaw of [0, 1, 2]) {
      m.position.set(0, GOOD.lift, d); m.rotation.y = yaw; m.updateMatrixWorld(); const box = new THREE.Box2();
      for (let i = 0; i < v.count; i++) { p.fromBufferAttribute(v, i).applyMatrix4(m.matrixWorld).project(cam); box.expandByPoint(new THREE.Vector2(p.x * 480, p.y * 300)); }
      const { x, y } = box.getSize(new THREE.Vector2()); if (process.env.LIST) console.log(k, d, yaw, x, y, x * y / 5760);
      assert.ok(y >= 5 && x * y / 5760 < .5, [k, d, x, y].join(' '));
    }
  }
});
test('撞到只响一声、亮对应的表、散小星星，飘字报实数，0.8 秒就散', () => {
  const said = [], heard = [], van = { s: 0, x: 0, h: 0, hw: 1, hl: 2.5, nitro: 0.2, nitroMax: 1, hp: 50, maxHp: 100, flat: 2 }, seen = {}, gains = [], stars = [], g = { scene: new THREE.Scene(), dyn: { def: nop }, van, state: { d: { seen } }, run: { no: 3 }, audio: { play: (n) => heard.push(n) }, fx: { emit: (...a) => stars.push(a) }, hud: { gain: (k) => gains.push(k) }, pops: { say: (t, k, s, o) => { assert.equal(o.life, .8); said.push([t, k]); } } };
  const T = new Goods(g), hit = (kind) => { said.length = heard.length = 0; T.take({ kind, x: 0 }); assert.equal(heard.length, 1); assert.equal(gains.pop(), kind); assert.equal(stars[0][0], 'star'); assert.ok(stars[0][1] < van.s && Number.isFinite(stars[0][2])); assert.ok(stars.pop()[4] <= 6); assert.ok(T.pop > 0 && T.pop <= .8); return said[0]; };
  assert.deepEqual([ESCAPE.nitro, ESCAPE.repair], [0.55, 0.16]);
  assert.deepEqual(hit('nitro'), ['氮气 +55%', 'good.nitro']); const a = heard.join(); assert.equal(+van.nitro.toFixed(2), 0.75); assert.equal(hit('nitro')[0], '氮气 +25%'); assert.equal(van.nitro, 1); assert.equal(hit('nitro')[0], '氮气满了');
  assert.deepEqual(hit('repair'), ['补胎 +16%', 'good.repair']); assert.notEqual(heard.join(), a, '两样听着要不一样'); assert.deepEqual([van.hp, van.flat], [66, 0]); assert.equal(hit('repair')[0], '车况 +16%'); van.hp = 100; assert.equal(hit('repair')[0], '车况满了'); assert.equal(van.hp, 100);
  assert.deepEqual(seen, { 'road.nitro': 3, 'road.repair': 3 }, '捡过就算认得，不再提示'); assert.equal(g.scene.children.length, 1);
  assert.ok(!/Math\.random/.test(readFileSync(new URL('../src/escape/goods.js', import.meta.url), 'utf8')));
});
test('同一种只提醒一次，死掉就撤光，不给坡道和路障挂悬浮物', () => {
  const notes = [], lights = [], g = { t: 4, introT: 2, van: { s: 0, v: 30 }, state: { d: { seen: {} } }, run: { no: 2 }, scene: new THREE.Scene(), track: { at: () => ({ slope: 0 }) }, dyn: { def: (k) => k, put: (k) => lights.push(k) }, say: { clear: true, note: (t) => notes.push(t) } };
  const T = new Goods(g); for (const kind of ['nitro', 'repair', 'ramp', 'nitro']) T.add({ kind, s: 60, x: 1 });
  T.update(.1); T.update(.1); T.draw(); assert.deepEqual(notes, ['撞蓝瓶补氮气', '撞绿包修车', '冲上坡道赚奖金']);
  assert.deepEqual(lights, ['glow_nitro', 'glow_repair', 'glow_nitro']); lights.length = 0;
  for (const o of T.list) o.dead = true; T.update(.1); T.draw(); assert.equal(lights.length + T.list.length, 0);
});
