/** 走跑的手脚、落脚与持械：反相、不打滑、不突跳，兵刃不穿地、不横戳、手腕不折 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { AnimState } from '../src/client/contract';
import { SPECIES } from '../src/shared/data';
import type { WeaponType } from '../src/shared/types';
import { createGearModel } from '../src/client/render/models/gear';
import { Animator, type AnimIn, type HoldKey } from '../src/client/render/models/human/anim';
import { Skel } from '../src/client/render/models/human/rig';
import { held } from '../src/client/render/models/human/tools';
import { Store } from '../src/client/state';
import type { EntView, MoveSnap, SMsg, Vitals } from '../src/shared/protocol';

const gx: unknown = new Proxy(function () { /* 画布占位 */ }, { get: () => gx, apply: () => gx, set: () => true }); (globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => gx }) };
const V = THREE.Vector3, DEG = 180 / Math.PI, FIGS = ['f', 'm'] as const;
const bare = (o: Partial<AnimIn> = {}): AnimIn => ({ kind: null, tip: 1, two: null, hold: null, tool: null, swing: 0, twoT: null, wing: null, wingKind: null, npc: false, ...o });
const joints = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'];
class Doll {
  sk: Skel; an: Animator; root = new THREE.Group(); t = 0; private last = new Map<string, THREE.Quaternion>();
  constructor(fig: 'f' | 'm', public I = bare()) { this.sk = new Skel(fig); this.an = new Animator(this.sk); this.root.add(this.sk.root); }
  step(dt: number, v: number, s: Partial<AnimState> = {}, dir = 0) { this.root.position.x += Math.sin(dir) * v * dt; this.root.position.z += Math.cos(dir) * v * dt; this.root.updateMatrixWorld(true); this.an.update(dt, { anim: v > 6 ? 'run' : v > 0 ? 'walk' : 'idle', speed: v, t: this.t += dt, ...s }, this.I, this.root); this.root.updateMatrixWorld(true); }
  run(sec: number, v: number, dt = 1 / 60) { for (let i = 0; i < sec / dt; i++) this.step(dt, v); return this; }
  at(b: string, x = 0, y = 0, z = 0) { return this.sk.b(b).localToWorld(new V(x, y, z)); }
  get g() { const a = this.an as unknown as { ph: number; gait: { b: number; per: number } }; return { ph: a.ph, b: a.gait.b, per: a.gait.per }; }
  /** 各关节比上一次调用转过的最大角度 */
  turn(names = joints) { let m = 0; for (const n of names) { const q = this.sk.b(n).quaternion, p = this.last.get(n); if (p) { m = Math.max(m, q.angleTo(p) * DEG); p.copy(q); } else this.last.set(n, q.clone()); } return m; }
}
const corr = (a: number[], b: number[]) => { const m = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length, p = m(a), q = m(b); let ab = 0, aa = 0, bb = 0; a.forEach((x, i) => { ab += (x - p) * (b[i] - q); aa += (x - p) ** 2; bb += (b[i] - q) ** 2; }); return ab / Math.sqrt(aa * bb); };
describe('走跑', () => {
  for (const fig of FIGS) for (const v of [1.6, 3, 5, 8.2, 11]) it(`${fig} ${v} 米/秒：左右反相，支撑脚钉在地上`, () => {
    const d = new Doll(fig).run(2, v), dt = 1 / 60, z: Record<string, number[]> = { footL: [], footR: [], handL: [], handR: [] }, slip: number[] = []; let prev: Record<string, { on: boolean; h: THREE.Vector3; t: THREE.Vector3 }> = {}, low = 1, air = 0, swing = 1;
    for (let i = 0; i < 180; i++) {
      d.step(dt, v); for (const k in z) z[k].push(d.at(k).z - d.root.position.z); const now: typeof prev = {}, { ph, b } = d.g; let on = 0;
      for (const [s, o] of [['L', 0], ['R', .5]] as const) { const p = (ph + o) % 1, h = d.at('foot' + s, 0, -.08, -.075), t = d.at('foot' + s, 0, -.08, .15), q = (p - b) / (1 - b), y = Math.min(h.y, t.y); now[s] = { on: p < b, h, t }; low = Math.min(low, y); if (p < b) { on++; expect(y).toBeLessThan(.006); } else if (q > .15 && q < .85) swing = Math.min(swing, y); const w = prev[s]; if (w?.on && p < b) slip.push(Math.min(...(['h', 't'] as const).filter(k => now[s][k].y < .008 && w[k].y < .008).map(k => Math.hypot(now[s][k].x - w[k].x, now[s][k].z - w[k].z))) / dt); }
      air += on ? 0 : 1; prev = now;
    }
    expect(corr(z.footL, z.footR)).toBeLessThan(-.85); expect(corr(z.handL, z.handR)).toBeLessThan(-.95); expect(corr(z.handL, z.footL)).toBeLessThan(-.8);
    expect(low).toBeGreaterThan(-.004); expect(swing).toBeGreaterThan(.008);   // 不陷地，摆动脚不蹭地
    expect(slip.reduce((a, b) => a + b, 0) / slip.length / v).toBeLessThan(.03); expect(Math.max(...slip) / v).toBeLessThan(.08);
    if (v > 4) expect(air / 180).toBeGreaterThan(.2); else if (v < 2) expect(air).toBe(0);
  });
  it('脚步声的拍子就是落脚的拍子：起步、走、跑、倒退都在脚踩实的那一两帧里响', () => {
    for (const [v, dir] of [[1.6, 0], [3, 0], [5, 0], [8.2, 0], [4, Math.PI]] as const) {
      const d = new Doll('f').run(1, 0), dt = 1 / 60, high: number[] = [0, 0]; let n = d.an.falls, hits = 0; const low = (k: string) => Math.min(d.at(k, 0, -.08, -.075).y, d.at(k, 0, -.08, .15).y);
      for (let i = 0; i < 300; i++) { d.step(dt, v, {}, dir); const y = [low('footL'), low('footR')]; if (d.an.falls !== n) { expect(d.an.falls).toBe(n + 1); n++; hits++; expect(Math.min(...y), `${v} 第 ${i} 帧`).toBeLessThan(.012); expect(Math.max(...high), '落下前是抬着的').toBeGreaterThan(.012); high.fill(0); } y.forEach((q, k) => { high[k] = Math.max(high[k], q); }); }
      expect(Math.abs(hits - 5 / d.g.per * 2)).toBeLessThan(2.5);
    }
  });
  it('面朝目标侧走、后退，绕圈跑：脚都不打滑，后退不会迈成向前跑', () => {
    for (const [name, go, face, spin] of [['右侧', 1.57, 0, 0], ['斜退', 2.4, 0, 0], ['倒退', Math.PI, 0, 0], ['绕圈', 0, 0, 1.5]] as const) {
      const d = new Doll('f'), v = 5, dt = 1 / 60, slip: number[] = [], prev: (number[] | null)[] = [null, null]; let r = 0;
      for (let i = 0; i < 240; i++) { r += spin * dt; d.root.rotation.y = face + r; d.step(dt, Math.min(v, i), {}, go + r); if (i > 60) ['footL', 'footR'].forEach((n, k) => { const w = [-.075, .15].flatMap(z => { const p = d.at(n, 0, -.08, z); return [p.x, p.y, p.z]; }), q = prev[k]; if (q) { const c = [0, 3].filter(j => w[j + 1] < .004 && q[j + 1] < .004); if (c.length) slip.push(Math.min(...c.map(j => Math.hypot(w[j] - q[j], w[j + 2] - q[j + 2]))) / dt / v); } prev[k] = w; }); }
      expect(slip.length, name).toBeGreaterThan(60); expect(slip.reduce((a, b) => a + b, 0) / slip.length, name).toBeLessThan(.08);
    }
  });
  it('关节角随相位连续：细分步长下没有一处硬切', () => {
    for (const v of [1.6, 5, 8.2]) { const d = new Doll('f').run(2, v), n = 480; d.turn(); let m = 0; for (let i = 0; i < n; i++) { d.step(1 / n, v); m = Math.max(m, d.turn()); } expect(m, String(v)).toBeLessThan(v < 2 ? 2.4 : 5); }
  });
  it('头稳：起伏小于骨盆的一倍半，左右偏不过三厘米，不摇头', () => {
    const d = new Doll('f').run(2, 5), y: number[] = [], x: number[] = [], w: number[] = [], h: number[] = []; for (let i = 0; i < 72; i++) { d.step(1 / 60, 5); const p = d.at('head'), f = new V(0, 0, 1).applyQuaternion(d.sk.b('head').getWorldQuaternion(new THREE.Quaternion())); y.push(p.y); x.push(p.x); w.push(Math.atan2(f.x, f.z) * DEG); h.push(d.at('hips').y); }
    const r = (l: number[]) => Math.max(...l) - Math.min(...l); expect(r(y)).toBeLessThan(r(h) * 1.5); expect(r(h)).toBeGreaterThan(.03); expect(r(h)).toBeLessThan(.09); expect(r(x)).toBeLessThan(.03); expect(r(w)).toBeLessThan(3);
  });
  it('速度抖动两成，步频几乎不跳', () => {
    const d = new Doll('m').run(2, 5), step: number[] = []; let p = d.g.ph; for (let i = 0; i < 240; i++) { d.step(1 / 60, 5 * (1 + .2 * Math.sin(i * 1.7) * (i % 3 ? 1 : -1))); const q = d.g.ph; step.push(((q - p + 1) % 1) * 60); p = q; } expect(Math.max(...step) / Math.min(...step)).toBeLessThan(1.12);
  });
  it('起步、急停、冲刺、掉头、跳落、翻滚、上岸都不突跳', () => {
    type Seg = [anim: string, v: number, sec: number, vy?: number, dir?: number];
    const run: Seg = ['walk', 5, 1.07], S: Seg[][] = [[['idle', 0, 1], run], [run, ['idle', 0, 1]], [run, ['run', 8.2, 1]], [['run', 8.2, 1.1], ['idle', 0, 1]], [run, ['walk', 5, 1, 0, Math.PI]], [run, ['jump', 5, .35, 6], ['fall', 5, .35, -6], run], [run, ['dodge', 16, .36], run], [run, ['swim', 3.2, 1], run], [['idle', 0, 1], ['jump', 0, .35, 6], ['fall', 0, .35, -6], ['idle', 0, 1]]];
    for (const kind of [null, 'sword', 'spear', 'hammer', 'dagger'] as (WeaponType | null)[]) for (const q of S) for (const ph of [.1, .35, .6, .85]) { const d = new Doll('f', bare({ kind, two: kind === 'spear' ? [0, .36, 0] : null })); (d.an as unknown as { ph: number }).ph = ph; let v = q[0][1], y = 0, m = 0, r = 0; for (const [i, [anim, tv, sec, vy, dir]] of q.entries()) for (let t = 0; t < sec; t += 1 / 60) { v += (tv - v) * .2; y = Math.max(0, y + (vy ?? 0) / 60); if (dir) r += (dir - r) * .2; d.root.position.y = y; d.root.rotation.y = r; d.step(1 / 60, v, { anim: anim as AnimState['anim'], airborne: anim === 'jump' || anim === 'fall' }, r); const k = d.turn(); if (i || t > .1) m = Math.max(m, k); } expect(m, `${kind} ${q.map(x => x[0])} ${ph}`).toBeLessThan(47); }   // 最坏是翻滚起身那一下的小腿，约 44 度
  });
});

/** 兵器网格在 26 个方向上的最远点(握点坐标，已含穿戴放大) */
const DIRS = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => new V(x, y, z)))).filter(d => d.lengthSq());
type Bp = { solid: THREE.BufferGeometry | null; glass: THREE.BufferGeometry | null };
const hull = (bp: Bp, k: number, kind: string) => { const best = DIRS.map(() => [-1e9, null as THREE.Vector3 | null] as [number, THREE.Vector3 | null]), p = new V(); for (const g of [bp.solid, bp.glass]) { const a = g?.getAttribute('position'); if (a) for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).multiplyScalar(k); if (kind === 'bow' && p.z > .2 || kind === 'umbrella' && Math.hypot(p.x, p.z) > .13) continue; /* 搭上的箭平时不显示，伞跑起来是收着的 */ DIRS.forEach((d, j) => { const s = p.dot(d); if (s > best[j][0]) best[j] = [s, p.clone()]; }); } } return best.map(b => b[1]!); };
interface Arm { name: string; I: AnimIn; pts: [string, THREE.Vector3[]][] }
const arms: Arm[] = [...Object.values(SPECIES).map((s): Arm => { const g = createGearModel('weapon', s.id, false, new Skel('f')); return { name: `${g.kind} ${s.id}`, I: bare({ kind: s.forms.weapon.kind as WeaponType, tip: g.meta!.tip, two: g.meta!.two }), pts: g.pieces.map(p => [p.m, hull(p.inst.bp, p.inst.root.scale.x, g.kind)]) }; }),
  ...['axe1', 'pick1', 'hoe1', 'can1', 'sickle1', 'axe3', '@rod', '@lantern', '@oar', '@gourd', '@mallet', '@whisk', '@scroll', '@astrolabe', '@camelbell'].map((id): Arm => { const d = held(id)!; return { name: id, I: bare({ hold: d.key as HoldKey, tool: d.tool, twoT: d.two }), pts: [['handR', hull(d.bp, 1, '')]] }; })];
/** 挂点：握点处的手骨坐标，兵器绕自身长轴转 roll */
const mount = (d: Doll, m: string) => { const L = m === 'handL', [x, y, z] = d.sk.dims.GRIP; return new THREE.Matrix4().compose(new V(L ? -x : x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, d.an.out.roll[L ? 1 : 0], 0)), new V(1, 1, 1)).premultiply(d.sk.b(m).matrixWorld); };
/** 往后拖着跑的几类 */
const TRAIL = ['sword', 'dagger', 'whip', 'fan', 'umbrella'];
describe('持械走跑', () => {
  for (const fig of FIGS) it(`${fig}：兵刃不穿地、不横戳、朝向合理，手腕不折`, () => {
    const bad: string[] = [];
    for (const { name, I, pts } of arms) for (const v of [1.6, 5, 8.2]) {
      const d = new Doll(fig, I).run(1.5, v), kind = name.split(' ')[0]; let low = 9, side = 0, wrist = 0, el = [99, -99], back = -9;
      for (let i = 0; i < 24; i++) { d.step(1 / 40, v); for (const [m, ps] of pts) { const M = mount(d, m), q = m === 'handL' ? 'L' : 'R'; for (const p of ps) { const w = p.clone().applyMatrix4(M).sub(d.root.position); low = Math.min(low, w.y); side = Math.max(side, Math.abs(w.x)); }
        const dir = new V(0, 1, 0).transformDirection(M), fore = d.at('hand' + q).sub(d.at('fore' + q)).normalize(), fing = new V(0, -1, 0).transformDirection(d.sk.b('hand' + q).matrixWorld); wrist = Math.max(wrist, fore.angleTo(fing) * DEG); el = [Math.min(el[0], Math.asin(dir.y) * DEG), Math.max(el[1], Math.asin(dir.y) * DEG)]; back = Math.max(back, dir.z); } }
      const say = (ok: boolean, what: string, n: number) => { if (!ok) bad.push(`${name} ${v} ${what} ${n.toFixed(2)}`); };
      say(kind === 'whip' || kind === '@camelbell' || low > .03, '最低点', low); say(side < (v < 2 ? .95 : kind === 'whip' ? .8 : .72), '侧伸', side); say(wrist < 76, '折腕', wrist); say(kind === 'fist' || el[1] - el[0] < 35, '上下晃', el[1] - el[0]);
      if (v > 4 && TRAIL.includes(kind)) { say(back < -.8, '没朝后', back); say(el[0] > -40, '太垂', el[0]); say(el[1] < 5, '翘起', el[1]); }   // 刃尖朝身后略斜下，不指天
      if (v > 4 && kind === 'spear') { say(el[0] > 0, '枪尖朝下', el[0]); say(el[1] < 35, '枪尖太高', el[1]); }
    }
    expect(bad).toEqual([]);
  });
  it('起步、急停途中兵刃也不扎进地里', () => {
    const bad: string[] = []; for (const { name, I, pts } of arms) { const kind = name.split(' ')[0]; if (kind === 'whip' || kind === '@camelbell') continue; for (const [n, a, b] of [['起步', 0, 5], ['备战起步', 0, 5], ['急停', 5, 0], ['走变跑', 1.6, 5]] as const) for (const off of [0, .2, .4]) { const d = new Doll('f', I); if (n[0] === '备') d.an.combat = 1.4 + off; d.run(.9 + off, a, 1 / 30); let v: number = a, low = 9, at = 0; for (let i = 0; i < 36; i++) { v += (b - v) * .2; if (v < .05) v = 0; d.step(1 / 60, v); for (const [m, ps] of pts) { const M = mount(d, m); for (const p of ps) { const y = p.clone().applyMatrix4(M).y; if (y < low) { low = y; at = i / 60; } } } } /* 待机相位带随机，刃尖偶尔擦地一两毫米，看不出来 */ if (low < -.005) bad.push(`${name} ${n} ${off} 最低 ${low.toFixed(3)} @${at.toFixed(2)}`); } }
    expect(bad).toEqual([]);
  }, 30000);
  it('双持左右对称', () => { const d = new Doll('f', bare({ kind: 'dagger' })).run(2, 5); let y = 0; const a: THREE.Vector3[] = [], b: THREE.Vector3[] = []; for (let i = 0; i < 36; i++) { d.step(.6 / 36, 5); a.push(d.at('handR').sub(d.root.position)); b.push(d.at('handL').sub(d.root.position)); } a.forEach((p, i) => { const q = b[(i + 18) % 36]; y = Math.max(y, Math.abs(p.x + q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z)); }); expect(y).toBeLessThan(.04); });
});
describe('远端人物插值', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('位置包早到晚到四十毫秒：走得匀，脚不打滑，起步不蹿', () => {
    for (const v of [5, 8.2]) {
      let now = 3, sd = 7, k = 0, pz = 0, jump = 0, pp = 0; vi.spyOn(performance, 'now').mockImplementation(() => now * 1000); const st = new Store(), rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, q: { at: number; ms: SMsg[] }[] = [];
      for (let i = 0; i < 300; i++) q.push({ at: Math.max(q[i - 1]?.at ?? 0, 3.03 + i * .05 + rnd() * .04), ms: [...(i ? [] : [{ m: 'ents', add: [{ id: 9, k: 'player', x: 0, y: 0, z: 0, rot: 0 } as unknown as EntView] } as SMsg]), { m: 'snap', t: Math.round(1e4 + i * 5) / 100, u: i > 20 ? [[9, 0, 0, Math.round((i - 20) * 5 * v) / 100, 0, 1, 1] as MoveSnap] : [], v: {} as Vitals, time: 0 }] });
      const d = new Doll('f'), sp: number[] = [], slip: number[] = []; let prev: number[] | null = null;
      for (let f = 0; f < 780; f++) {
        now = 3 + f / 60; while (k < q.length && q[k].at <= now) st.recv(q[k++].ms); st.interpolate(1 / 60); const e = st.ents.get(9); if (!e) continue; const dz = e.z - pz; pz = e.z; if (now < 5) jump = Math.max(jump, dz);
        d.root.position.z = e.z; d.step(1 / 60, 0, { anim: e.speed > .3 ? 'walk' : 'idle', speed: e.speed }); const { ph, b } = d.g, z = ['footL', 'footR'].map((n, i) => (ph + i / 2) % 1 < b && (pp + i / 2) % 1 < (ph + i / 2) % 1 && d.at(n, 0, -.08, .15).y < .006 ? d.at(n, 0, -.08, .15).z : NaN); pp = ph;
        if (now > 7) { sp.push(dz * 60); z.forEach((x, i) => { const s = Math.abs(x - (prev?.[i] ?? NaN)) * 60 / v; if (s === s) slip.push(s); }); } prev = z;
      }
      expect(Math.min(...sp) / v).toBeGreaterThan(.9); expect(Math.max(...sp) / v).toBeLessThan(1.18); expect(slip.length).toBeGreaterThan(50); expect(slip.reduce((a, b) => a + b, 0) / slip.length).toBeLessThan(.04); expect(jump).toBeLessThan(v / 60 * 1.6);
    }
  });
  it('服务器跑慢、网络卡顿后一齐到：不一停一蹿，追上时也不瞬移', () => {
    const go = (at: (i: number) => number) => { let now = 3, k = 0, pz = 0; vi.spyOn(performance, 'now').mockImplementation(() => now * 1000); const st = new Store(), d: number[] = [], late: number[] = []; for (let f = 0; f < 900; f++) { now = 3 + f / 60; while (3 + at(k) <= now) { st.recv([...(k ? [] : [{ m: 'ents', add: [{ id: 9, k: 'player', x: 0, y: 0, z: 0, rot: 0 } as unknown as EntView] } as SMsg]), { m: 'snap', t: Math.round(1e4 + k * 5) / 100, u: [[9, 0, 0, Math.round(k * 25) / 100, 0, 1, 1] as MoveSnap], v: {} as Vitals, time: 0 }]); k++; } st.interpolate(1 / 60); const z = st.ents.get(9)?.z ?? 0; if (now > 5) { d.push((z - pz) * 60 / 5); late.push((k - 1) * .05 - z / 5); } pz = z; } return { min: Math.min(...d), max: Math.max(...d), late: Math.max(...late) }; };
    const slow = go(i => i * .05 / .85 + .03); expect(slow.min).toBeGreaterThan(.6); expect(slow.max).toBeLessThan(1.1);
    const stall = go(i => { const m = i % 80 - 40; return i * .05 + .03 + (m >= 0 && m * .05 < .2 ? .2 - m * .05 : 0); }); expect(stall.max).toBeLessThan(2.8); expect(stall.late).toBeLessThan(.35);
  });
});
