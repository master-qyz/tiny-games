// 豪宅里不用开浏览器就能查的：呼吸和拧一道的时间配得上、套娃柜五层的次序和钱、地图上的位置对得上、初稿模型没超面数、摇篮曲的乐谱和采样健康。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (id, ctx, next) => (id.includes('?worker') ? { url: 'data:text/javascript,export default class {}', shortCircuit: true } : next(id, ctx)) }); // 声音的后台线程在 node 里用不上
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
await import('../src/art/cast3/special.js'); // 游戏里从抢劫入口进来时登记

const { DOLL } = await import('../src/data/tune.js'), { SAY, NEST, SPECIALS } = await import('../src/data/special.js'), { MANSION } = await import('../src/data/maps/special.js'), { Breath, Doll } = await import('../src/heist/mods/place/mansion.js');
const { cachedGeo } = await import('../src/art/kit.js'), A = await import('../src/art/special/mansion.js'), F = await import('../src/art/special/mansionFolk.js'), { bedProp } = await import('../src/art/special/deco.js');
const { TRACKS } = await import('../src/audio/tracks.js'), { compile, samplesOf } = await import('../src/audio/music.js'), { rawSample } = await import('../src/audio/synth.js'), { peakOf } = await import('../src/audio/dsp.js'), lullaby = (await import('../src/audio/tracks/lullaby.js')).default;
const tris = (g) => g.index.count / 3;

test('呼吸：呼 1.6 吸 1.2，拧一道 0.9 秒塞得进一次呼气、塞不进两道', () => {
  const b = new Breath(), log = []; for (let t = 0; t < 14; t += 0.01) if (b.update(0.01)) log.push([b.phase, +t.toFixed(1)]); assert.deepEqual(log.slice(0, 4).map((x) => x[0]), ['in', 'out', 'in', 'out']); assert.ok(Math.abs(log[2][1] - log[0][1] - 2.8) < 0.11);
  assert.ok(DOLL.turn < DOLL.out && DOLL.turn * 2 > DOLL.out, '一口气只够一道'); const c = new Breath(); c.phase = 'in'; c.t = 0.05; assert.ok(c.ok, '刚吸气宽限'); c.t = 0.6; assert.ok(!c.ok); c.t = DOLL.in - 0.05; assert.ok(c.ok, '快呼了宽限');
});
test('五层：道数 1→5，全开要 15 口气，180 秒里绰绰有余；钱 1:2:3:5:9', () => {
  assert.deepEqual(DOLL.locks, [1, 2, 3, 4, 5]); assert.deepEqual(DOLL.pay, [1, 2, 3, 5, 9]); assert.equal(NEST.length, 5); const n = DOLL.locks.reduce((a, b) => a + b, 0), sec = n * (DOLL.out + DOLL.in) + 5 * DOLL.open; assert.ok(sec < SPECIALS.mansion.time * 0.45, `全开要 ${sec.toFixed(0)} 秒`);
  const M = { mouth: 1120, S: { run: { kit: { has: {} } } } }, W = new Doll(M, { x: 0, z: 0 }); assert.equal(Math.round(W.rest()), 1120 * 20 * 0.4); W.layer = 3; assert.equal(Math.round(W.rest()), Math.round(1120 * 14 * 0.4)); W.layer = 5; assert.equal(W.rest(), 0); assert.equal(W.open, false);
});
test('地图：床脚就是柜子，柜子落在主卧里，两只床头柜在床两边', () => {
  const r = MANSION.rooms.find((q) => q.id === 'bed').r, [bx, bz] = MANSION.bed, [dx, dz] = MANSION.doll.at; assert.ok(dx >= r[0] && dx <= r[2] + 1 && dz >= r[1] && dz <= r[3] + 1); assert.ok(Math.abs(bx - dx) < 0.05 && bz - dz > 1.2 && (bz - dz) * 2 > A.BED.size[2] / 2 + A.NESTBOX.size[2] / 2, '床和柜子不打架');
  assert.equal(SPECIALS.mansion.time, 180); assert.equal(SPECIALS.mansion.music, 'lullaby'); for (const k of ['teach', 'enter', 'two', 'wake', 'egg', 'door', 'butler', 'teeth']) assert.ok(SAY.mansion[k], k);
});
test('模型：面数在单子上，广场那张床四次绘制以内', () => {
  assert.ok(tris(cachedGeo('ms_bed', A.bedGeo)) <= 4000); assert.ok(tris(A.shellGeo(0, 1)) + tris(A.shellGeo(0, -1)) <= 3000); for (const id in A.MAKE) assert.ok(A.MAKE[id](), id); const p = bedProp(); let n = 0, m = 0; p.root.traverse((o) => { if (o.isMesh) { n += tris(o.geometry); m++; } }); assert.ok(n <= 6000 && m <= 4, `床 ${n} 面 ${m} 次`); assert.ok(p.top.isMesh);
  for (const f of [F.makeChairman, F.makeButler]) { const c = f(); assert.ok(tris(c.mesh.geometry) < 10000); c.animate(1 / 60, { speed: 1, action: 'none' }); }
});
test('lullaby：86 拍、F 大调、没有鼓、主题头 A C D 拉长一倍，用到的采样都健康', () => {
  TRACKS.lullaby ??= lullaby; const C = compile('lullaby'); assert.equal(lullaby.bpm, 86); assert.ok(Math.abs((240 / lullaby.bpm) - (DOLL.out + DOLL.in)) < 0.02, '一小节就是一次呼吸'); for (const s of ['A', 'B']) { assert.equal(C[s].len, 8 * 16, s); assert.ok(!lullaby.sections[s].kit, '没有鼓'); }
  const at = (k) => C.A.steps[k].find((e) => e.v === 'vibes')?.notes?.[0]; assert.deepEqual([at(0), at(4), at(8)], [69, 72, 74]); const all = samplesOf('lullaby'); assert.ok(all.length > 12); for (const [n, k] of all) { const x = rawSample(n, k); assert.ok(x.every(Number.isFinite) && peakOf(x) < 0.97, `${n}:${k}`); }
});

test('打呼时胸口和下巴一起动，翻身不丢眼罩，拖鞋甩完才光脚', async () => {
  const { Chairman } = await import('../src/heist/mods/place/chairman.js'), { B } = await import('../src/art/characterKit.js');
  const S = { engine: { mobile: true }, guards: { spawn: (kind, x, z, o) => ({ kind, x, z, ...o }) }, player: { pos: { x: 4, z: 0 }, vx: 0, vz: 0 }, audio: { play: nop } };
  const boss = new Chairman(S, { x: 0, z: 0, yaw: 0 }), c = boss.ch, breath = (v) => { boss.breath = v; boss._snore(.01); c.animate(.05, { duty: 'sleep' }); return [c.bones[B.chest].scale.z, c.bones[B.jaw].rotation.x]; };
  const a = breath(0), b = breath(1); assert.ok(c.skin && a[1] > 0 && b[0] > a[0] && b[1] > a[1]); boss.roll(); boss._snore(DOLL.boss.roll / 2); assert.notEqual(c.turn, Math.PI); assert.ok(c.mask > 0);
  const { Mesh, Vector3 } = await import('three'); boss.stock([1, -1].map((s) => new Mesh(F.slipperGeo(s)))); c.slip.forEach((m) => m.visible = true);
  for (const i of [1, 0]) { const at = c.slip[i].getWorldPosition(new Vector3()); boss._toss(boss.g); assert.ok(at.distanceTo(boss.spare[i].position) < 1e-6); assert.equal(c.slip[i].visible, false); assert.equal(c.slip[0].visible, !!i); assert.equal(boss.spare[i].geometry, c.slip[i].geometry); assert.ok(boss.spare[i].visible); }
  S.grid = { los: () => true }; boss.update(.01); for (const q of boss.shots) assert.ok(q.m.position.y < q.y);
  boss.update(.15); for (const q of boss.shots) assert.deepEqual(q.m.position.toArray(), [q.x, q.y, q.z]);
  c.mesh.geometry.dispose();
});
test('端稳烛台，走路、鞠躬、受惊时握柄都在掌心', async () => {
  const { B } = await import('../src/art/characterKit.js'), { Vector3 } = await import('three'), { SKIN } = await import('../src/data/tune/skin.js');
  for (const local of [false, true]) {
    const c = F.makeButler(local); c.root.rotation.y = 1.3;
    for (const [speed, bow, fear] of [[2.3, 0, false], [0, .95, false], [0, 0, true]]) {
      c.bow = bow; c.fear = fear;
      for (let i = 0; i < 30; i++) {
        c.animate(1 / 30, { speed, duty: 'sleep' }); c.root.updateMatrixWorld(true);
        const palm = c.bones[B.handL].localToWorld(new Vector3(...SKIN.who.butler.palm)), handle = c.candle.getWorldPosition(new Vector3());
        assert.ok(handle.distanceTo(palm) < 1e-5); assert.ok(new Vector3(0, 1, 0).transformDirection(c.candle.matrixWorld).y > .999);
      }
    }
    c.mesh.geometry.dispose();
  }
});
