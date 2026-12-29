// 抛：弧线说飞得进就真飞得进；挑目标按方向、按值不值、按鼠标；够不着时说得出差几米：node --test tools/toss.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TOSS } from '../src/data/tune.js';
import { G, clearVan, copArc, flight, solidAt, speed, vanArc } from '../src/heist/toss/arc.js';
import { Aim } from '../src/heist/toss/aim.js';

const HOOP = { x: 0, y: 1.35, z: -8 }, R = 1, D = Math.PI / 180;
const grid = (...boxes) => { const S = boxes.map(([x0, z0, x1, z1, h]) => ({ x0, z0, x1, z1, h, on: true })); return { near: () => S, los: () => true }; };
const rnd = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
/** 照 items.js 的步子把这一抛飞完（套住了目标的那种积分），返回进没进车厢口；半路碰到墙算没进（蹭着角的一点点不算，玩家看不出来） */
function fly(g, o, u, dt = 1 / 60) {
  const p = { ...o }, v = { ...u }; let vy = v.y; const n = Math.ceil((Math.hypot(v.x, v.z) * dt) / 0.2) || 1, h = dt / n;
  for (let i = 0; i < 300 * n; i++) { vy -= G * h; p.x += v.x * h; p.y += (vy + 0.5 * G * h) * h; p.z += v.z * h; v.z += v.az * h; p.z += 0.5 * v.az * h * h; if (v.z < 0 && p.z < HOOP.z + 0.6 && p.z > HOOP.z - 0.9 && Math.abs(p.x) < R && Math.abs(p.y - HOOP.y) < R) return 'in'; if (i > 6 * n && solidAt(g, p.x, p.y + 0.12, p.z, -0.1)) return 'wall'; if (p.y < 0) return 'ground'; }
  return 'lost';
}

test('说飞得进的，不管从哪扔、蓄多少、一帧多长，都真的进', () => {
  const r = rnd(5), out = { T: 1, dz: 0 }; let shown = 0;
  for (let i = 0; i < 3000; i++) {
    const g = grid([-1.5, -5, 1.5, -4.6, 1.25], [3, -7, 3.4, 0, 2.7], [-6, -6.2, -2.5, -5.8, 1.95]), o = { x: (r() - 0.5) * 14, y: 1.45, z: -10.4 + r() * 14 }; if (o.z < -7.4 && Math.abs(o.x) < 1.7) continue; if (solidAt(g, o.x, 1, o.z, 0.3)) continue; const k = r(), a = vanArc(g, o, HOOP, R, k, null, out, r() < 0.2 ? TOSS.flat : 1); if (!a) continue;
    shown++; const v = speed(o, HOOP.x, HOOP.y - 0.1, HOOP.z + a.dz, a.T, {}, a.az); assert.equal(fly(g, o, v, [1 / 120, 1 / 60, 1 / 30, 1 / 20][i & 3]), 'in', JSON.stringify({ o, k, a }));
  }
  assert.ok(shown > 1500, '大多数地方都该扔得进：' + shown);
});
test('隔着整面墙就老实说扔不进；站在矮柜台、墙根底下会改成高抛', () => {
  const o = { x: 0, y: 1.45, z: 0 }, out = { T: 1, dz: 0 }; assert.equal(vanArc(grid([-9, -4, 9, -3.7, 30]), o, HOOP, R, 0, null, out), null); assert.equal(copArc(grid([-9, -4, 9, -3.7, 30]), o, 0, 1, -7, 0, out), null);
  const low = vanArc(grid(), o, HOOP, R, 0, null, { T: 0, dz: 0 }), wall = grid([-9, -1.2, 9, -0.9, 2.7]), hi = vanArc(wall, o, HOOP, R, 0, null, { T: 0, dz: 0 }); assert.ok(hi && hi.T > low.T * 1.2); assert.equal(fly(wall, o, speed(o, 0, HOOP.y - 0.1, HOOP.z + hi.dz, hi.T, {})), 'in');
  assert.ok(!clearVan(grid(), { x: 0, y: 1.45, z: -9 }, HOOP, R, 1, -0.35), '车头那边不算');
});
test('蓄满更快更平；半路站着人就从他头顶过', () => {
  const o = { x: 0, y: 1.45, z: 0 }, g = grid(), a = { ...vanArc(g, o, HOOP, R, 0, null, {}) }, b = { ...vanArc(g, o, HOOP, R, 1, null, {}) }; assert.ok(b.T < a.T * 0.9);
  const man = [{ x: 0, z: -3, state: 'chase', stun: 0 }], c = vanArc(g, o, HOOP, R, 0, man, {}), v = speed(o, 0, HOOP.y - 0.1, HOOP.z + c.dz, c.T, {}), t = 3 / -v.z; assert.ok(o.y + v.y * t - 0.5 * G * t * t > 2, '过人头顶');
});

/** 一个只够 Aim 用的假场子：我站在 (x, z)，朝 yaw */
function stage({ x = 0, z = 0, yaw = 0, men = [], move = [0, 0], by = 'keys', cursor = null, wheel = null, lock = null, range = 7, g = grid(), full = false } = {}) {
  const cam = new THREE.PerspectiveCamera(36, 1.6, 1, 220); cam.position.set(x, 16, z + 13); cam.lookAt(x, 0, z); cam.updateMatrixWorld(true); const m = { x: 0, y: 0 }; if (cursor) { const p = new THREE.Vector3(cursor[0], cursor[2] || 0, cursor[1]).project(cam); m.x = p.x; m.y = p.y; }
  const S = { camera: cam, grid: g, input: { move: { x: move[0], y: move[1] }, point: wheel ? { x: wheel[0], y: wheel[1], k: 1, on: true } : { on: false }, device: by === 'pad' ? 'pad' : by === 'touch' ? 'touch' : 'kbm', aimBy: by, mouse: m }, player: { pos: { x, y: 0, z }, yaw, aimYaw: yaw, held: { kind: 'sack', h: [{ it: { type: 'coin' } }] } }, run: { stats: { throwRange: range } }, guards: { list: men.map((q) => ({ state: 'chase', stun: 0, pin: 0, vx: 0, vz: 0, ...q })) }, van: { van: { hoop: { r: R } }, hoop: (o) => o.set(HOOP.x, HOOP.y, HOOP.z), full: full ? 30 : 0, total: 30, accepts: () => !full }, mods: { has: () => !!lock, first: (_, ...a) => lock(...a) } };
  return S;
}
const spec = (o = {}) => ({ range: 7, ...o }), O = (S) => ({ x: S.player.pos.x, y: 1.45, z: S.player.pos.z }), pick = (S, s = spec(), k = 0, live = false) => new Aim(S).pick(s, O(S), k, 1, live);

test('朝车厢偏 40 度、甚至背对着，都套得上', () => { for (const a of [180, 140, 220, 60, 0]) { const q = pick(stage({ yaw: a * D })); assert.equal(q?.kind, 'van', a + ' 度'); assert.ok(q.ok); } });
test('按方向就换人：左边保安、上边车', () => {
  const men = [{ x: -4, z: 0 }]; assert.equal(pick(stage({ men, move: [-1, 0] })).kind, 'cop'); assert.equal(pick(stage({ men, move: [0, 1] })).kind, 'van'); assert.equal(pick(stage({ men, wheel: [-1, 0], by: 'touch' }), spec(), 0.3, true).kind, 'cop'); assert.equal(pick(stage({ men, wheel: [0, 1], by: 'pad' })).kind, 'van');
});
test('睡着的、晕了的、没进门的保安不当靶子', () => { for (const o of [{ state: 'sleep' }, { state: 'gone' }, { state: 'enter' }, { stun: 2 }, { pin: 1 }]) assert.notEqual(pick(stage({ men: [{ x: -4, z: 0, ...o }], move: [-1, 0] }))?.kind, 'cop'); });
test('够不着：蓄一下够得着的说要蓄多少，再远就说差几米，车头那边说绕过来，满了说满了', () => {
  const a = pick(stage({ z: 1.6 })); assert.equal(a.why, 'hold'); assert.ok(a.need > 0 && a.need < 1); assert.ok(pick(stage({ z: 1.6 }), spec(), a.need).ok, '蓄到那么多就够');
  const b = pick(stage({ z: 6 })); assert.equal(b.why, 'far'); assert.ok(Math.abs(b.gap - (14 - (7 * (1 + TOSS.more) + TOSS.pad))) < 1e-6); assert.equal(pick(stage({ z: 30 })), null); assert.equal(pick(stage({ z: -11, x: 3 })).why, 'side'); assert.ok(pick(stage({ z: -9.5, x: 3 })).ok, '站在车身旁边：弧线球'); assert.equal(pick(stage({ full: true })).why, 'full'); assert.equal(pick(stage({ g: grid([-9, -4, 9, -3.7, 30]) })).why, 'wall');
});
test('鼠标：离车厢口 1 米以内都套住；指着保安就是保安；指着空地就谁也不套', () => {
  const men = [{ x: 4, z: -3 }]; for (let a = 0; a < 6.28; a += 0.5) assert.equal(pick(stage({ by: 'mouse', men, cursor: [Math.sin(a), HOOP.z + Math.cos(a)] }))?.kind, 'van', a.toFixed(1)); assert.equal(pick(stage({ by: 'mouse', men, cursor: [0, HOOP.z, HOOP.y] })).kind, 'van', '指着车厢口本身');
  assert.equal(pick(stage({ by: 'mouse', men, cursor: [4.4, -3.4] })).kind, 'cop'); assert.equal(pick(stage({ by: 'mouse', men, cursor: [-4, 2] })), null);
});
test('按下去那一刻亮着谁的金圈，点一下就是谁：手指还按着的时候方向乱推、光标滑开、跑远一点都不换', () => {
  const men = [{ x: -4, z: 0, state: 'chase' }], S = stage({ men, move: [0, 1] }), A = new Aim(S), go = (dt = 1 / 60) => A.pick(spec(), O(S), 0.1, dt, true); assert.equal(A.pick(spec(), O(S), 0, 1, false).kind, 'van'); A.swear();
  S.input.move.x = -1; S.input.move.y = 0; assert.equal(go().kind, 'van', '往左抖了一下，还是车厢'); S.player.pos.z = TOSS.more * 7 + 7 + TOSS.pad - 8 + TOSS.slack - 0.2; assert.ok(go().ok || A.goal.need > 0, '答应了的，多跑出一米多也够得着'); S.player.pos.z = 0;
  assert.equal(go(TOSS.vow).kind, 'cop', '按得久了：听方向的'); A.drop(); assert.equal(go().kind, 'cop', '收手以后不记仇');
  const M = stage({ by: 'mouse', men, cursor: [0, HOOP.z] }), B = new Aim(M); B.pick(spec(), O(M), 0, 1, false); B.swear(); M.input.mouse.x += 0.4; assert.equal(B.pick(spec(), O(M), 0.1, 1 / 60, true).kind, 'van', '光标滑开了');
  const W = stage({ by: 'touch', men, move: [0, 1] }), C = new Aim(W); C.pick(spec(), O(W), 0, 1, false); C.swear(); Object.assign(W.input.point, { on: true, x: -1, y: 0 }); assert.equal(C.pick(spec(), O(W), 0.1, 1 / 60, true).kind, 'cop', '轮盘是特意拖的，马上听');
});
test('鼠标：光标落在脚边、朝着车那头，也套得上，没有哪一圈是指了白指的', () => { for (const d of [0.95, 1.2, 1.5, 1.8, 2.5, 4]) assert.equal(pick(stage({ by: 'mouse', cursor: [0.1, -d] }))?.kind, 'van', d + ' 米'); });
test('插件给的靶子：左右各问几遍，套得上旁边那个；往前抛的只看面前；写死距离的蓄满也不加远', () => {
  const at = { x: 5, z: 0 }, lock = (x, z, yaw, r) => { const a = Math.atan2(at.x - x, at.z - z); return Math.hypot(at.x - x, at.z - z) < r && Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))) < 0.25 ? { x: at.x, y: 1, z: at.z } : null; };
  const q = pick(stage({ yaw: 60 * D, lock })); assert.equal(q.kind, 'plug'); assert.equal(q.x, 5); assert.equal(pick(stage({ yaw: 60 * D, lock }), spec({ range: 4.5, n: 0 }))?.kind === 'plug', false); const S = stage({ lock }); pick(S); assert.deepEqual([S.input.move.x, S.input.move.y], [0, 0]);
  const A = new Aim(stage()); assert.equal(A.reach(spec({ range: 5 }), 1), A.reach(spec({ range: 5 }), 0)); assert.ok(A.reach(spec(), 1) > A.reach(spec(), 0) + 2);
});
test('滞空和老算法一样（插件照这个数提前算好了墙上弹哪儿）', () => { assert.equal(flight({ x: 0, z: 0 }, 3, 4), 0.42 + 5 * 0.062); });
