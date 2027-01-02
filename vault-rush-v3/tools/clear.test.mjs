// 演出看不看得懂：街坊开头点题、对表各拨各的、救生圈是吊进来的、一脚踹穿玻璃、两句喊话不叠着。node --test tools/clear.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { fresh } from '../src/game/fresh.js';
const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
const { Folk } = await import('../src/street/people/folk.js'), { Runner } = await import('../src/street/show/runner.js'), { default: reacts, SECS } = await import('../src/street/show/reacts.js'), { createCharacter } = await import('../src/art/characters.js'), { B } = await import('../src/art/characterKit.js'), { props } = await import('../src/heist/breakin/odds.js'), { playBit } = await import('../src/heist/breakin/bits.js'), { ACTS, KICK } = await import('../src/heist/breakin/acts.js'), { BreakIn } = await import('../src/heist/breakin.js');
const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8'), V = new THREE.Vector3(), tick = () => new Promise((ok) => setImmediate(ok));

test('街坊学你上一单：九件事开头都有人点一句题，小票上有数的报得出数，每句不超过十二个汉字', async () => {
  for (const k of Object.keys(SECS)) for (const n of [0, 9]) {
    const d = fresh(0); d.seed = 5; d.stat.runs = 9; d.street.tier = 3; Object.assign(d.street.shops, { noodle: 2, tea: 1, grocer: 1 }); d.story.staff = ['bear', 'rabbit']; const folk = new Folk({ low: true }); for (const _ of folk.cast(d)) void _; const said = [], scene = new THREE.Scene(); scene.add(folk.group);
    const R = new Runner({ scene, folk, save: () => d, live: d, shown() {}, cam: { to: () => Promise.resolve(), skip() {} }, fx: { emit() {} }, audio: { play() {} }, talk: { say: (id, zh) => { said.push([id, zh, R.now?.x.t]); return Promise.resolve(); }, hush() {} } });
    R.push(reacts({ reacts: [k], snap: { [k]: n || true } })); for (let t = 0; R.busy && t < 2; t += 1 / 30) { R.update(1 / 30); folk.update(1 / 30); await tick(); } R.skipAll();
    assert.equal(said.length, 1, k + ' 没点题'); assert.ok(said[0][1].replace(/[^一-鿿]/g, '').length <= 12, said[0][1]); if (n && ['fell', 'swish', 'downs', 'heavy'].includes(k)) assert.match(said[0][1], /9/); assert.ok(said[0][2] < 1, k + ' 开口太晚 ' + said[0][2]);
  }
});
const bit = (id, b) => { const D = { id, root: new THREE.Group(), dt: 1 / 30, st: { speed: 0, look: 0, action: 'none', pose: null, rate: 24 }, a: createCharacter({ kind: 'player' }), b: createCharacter({ kind: b, seed: 3 }) }; props(D); D.root.add(D.a.root, D.b.root); return D; };
const palm = (c, s) => { c.root.updateWorldMatrix(true, true); return c.mesh.skeleton.bones[B['hand' + s]].localToWorld(V.set(0, -.055, 0)).clone(); };
test('对表：拨左边是猫的手，拨右边是熊的手，中间两人一起抢；最后三只三个点', () => {
  const D = bit('watch', 'muscle'), near = { L: 9, R: 9, a: 9, b: 9 }; for (let u = 0; u < 1; u += 1 / 84) {
    playBit(D, u); const top = (i) => new THREE.Vector3(D.faces[i].position.x, 1.25, D.faces[i].position.z);
    if (u > .17 && u < .24) near.L = Math.min(near.L, palm(D.a, 'R').distanceTo(top(0))); if (u > .36 && u < .42) near.R = Math.min(near.R, palm(D.b, 'L').distanceTo(top(2))); if (u > .62 && u < .72) { near.a = Math.min(near.a, palm(D.a, 'L').distanceTo(top(1))); near.b = Math.min(near.b, palm(D.b, 'R').distanceTo(top(1))); }
  }
  for (const k in near) assert.ok(near[k] < .2, `${k} 手离钟还有 ${near[k].toFixed(2)} 米`); const a = D.hands.map((m, i) => ((m.rotation.z - D.faces[i].rotation.z) % 6.283 + 6.283) % 6.283); for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) assert.ok(Math.abs(a[i] - a[j]) > .5, `第 ${i} ${j} 只一样`);
});
test('救生圈：人站在圈里从上头放下来，头在横架底下；圈先走了人才往下掉', () => {
  const D = bit('ring', 'runner'), feet = [], ring = []; for (let u = 0; u <= 1; u += .05) { playBit(D, u); feet.push(D.a.root.position.y); ring.push(D.ring.position.clone()); } assert.ok(feet[0] > feet[7] + .6, '不是从上头放下来的'); const gone = ring.findIndex((p) => Math.abs(p.x + .26) > 1), down = feet.findIndex((y, i) => i > 7 && y < .3); assert.ok(gone > 7 && down > gone, `${gone} ${down}`);
  playBit(D, .35); D.root.updateWorldMatrix(true, true); const box = new THREE.Box3().setFromObject(D.hook); assert.ok(box.max.y > 4 && D.ring.position.distanceTo(D.hook.position) < .01);
});
test('一脚踹穿玻璃：整只靴子到了门里头，正好在洞中间，门转起来也套着', () => {
  const ch = createCharacter({ kind: 'player' }), g = new THREE.Group(), crack = new THREE.Object3D(), D = { S: { player: { ch } }, st: { crack }, leg: BreakIn.prototype.leg }; crack.visible = false; g.add(crack);
  for (const a of [0, .8, 2.4]) { g.rotation.y = a; for (let i = 0; i < 20; i++) { ch.root.rotation.set(0, a, 0, 'YXZ'); ch.root.position.set(-Math.sin(a) * .52, 0, -Math.cos(a) * .52); ch.animate(1 / 30, { speed: 0, look: 0, pose: KICK, rate: 26, action: 'none' }); ACTS.kick.stuck(D, g); } ch.root.updateWorldMatrix(true, true); g.updateWorldMatrix(true, true); const f = g.worldToLocal(ch.mesh.skeleton.bones[B.footR].getWorldPosition(new THREE.Vector3())); assert.ok(f.z > .02, `脚还在门外 ${f.z.toFixed(2)}`); assert.ok(Math.hypot(f.x - crack.position.x, f.y - crack.position.y) < .02); }
});
test('印钞厂：喊“停住了”以前先收掉“停！停”；几家一起揭幕，牌子等看清了再出', () => {
  const m = src('heist/show/mint.js'); assert.ok(m.indexOf('this.cry?.remove') > 0 && m.indexOf('this.cry?.remove') < m.indexOf('停住了！\'')); const u = src('street/show/unveil.js'), s = u.slice(u.indexOf('export function unveilAll')); assert.match(s, /修好了！[\s\S]*?x\.wait\(\.7\)[\s\S]*?fly/);
});
