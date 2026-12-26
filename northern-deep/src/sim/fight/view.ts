// 渲染插值：模拟固定 60 步，屏幕多快都不抖。只插位置、角度与连续量，其余直接引用当前状态。
import { lerp, wrapPi } from '../../core/math';
import type { FightState, FishBody } from './api';
const FISH = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'animT', 'stamina', 'posture'] as const, BOAT = ['x', 'z', 'speed', 'roll', 'steer'] as const, LINE = ['out', 'dist', 'tension', 'hp', 'hook', 'vib', 'note', 'heat', 'ice', 'shock', 'reelSpeed'] as const;
type P3 = { x: number; y: number; z: number };
interface Shell { fish: FishBody; boat: FightState['boat']; line: FightState['line']; rod: { lean: [number, number]; bend: number }; pts: P3[]; np: number }
/** prev / view 的空壳，开局各建一个，之后反复写 */
export const makeView = (): FightState => ({}) as FightState;
const shell = (v: FightState): Shell => { const o = v as unknown as Shell; if (!o.pts) { o.fish = {} as FishBody; o.boat = {} as FightState['boat']; o.line = {} as FightState['line']; o.rod = { lean: [0, 0], bend: 0 }; Object.defineProperty(o, 'pts', { value: [], enumerable: false }); Object.defineProperty(o, 'np', { value: 0, writable: true, enumerable: false }); } return o; };
const angle = (a: number, b: number, t: number) => a + wrapPi(b - a) * t;
/** 把插值要用的量抄进 prev */
export function copyView(prev: FightState, s: FightState): void {
  const o = shell(prev), f = o.fish, g = s.fish; o.fish.inst = g.inst; f.anim = g.anim; for (const k of FISH) f[k] = g[k]; f.yaw = g.yaw; f.roll = g.roll; for (const k of BOAT) o.boat[k] = s.boat[k]; o.boat.yaw = s.boat.yaw; for (const k of LINE) o.line[k] = s.line[k]; o.rod.lean[0] = s.rod.lean[0]; o.rod.lean[1] = s.rod.lean[1]; o.rod.bend = s.rod.bend; prev.viewYaw = s.viewYaw; prev.t = s.t; prev.phase = s.phase;
  let n = 0; for (const a of [s.chain.predators, s.companions]) for (const p of a) { const q = (o.pts[n++] ??= { x: 0, y: 0, z: 0 }); q.x = p.x; q.y = p.y; q.z = p.z; } o.np = n;
}
const PRED = new WeakMap<FightState, FightState['chain']['predators']>(), COMP = new WeakMap<FightState, FightState['companions']>(), CHAIN = new WeakMap<FightState, FightState['chain']>();
/** 在 prev 与 cur 之间取 a（0..1）写进 out。换了鱼或刚开局时直接用当前值 */
export function lerpView(prev: FightState, cur: FightState, a: number, out: FightState): FightState {
  const o = shell(out), p = prev as unknown as Shell, fish = o.fish, boat = o.boat, line = o.line, rod = o.rod; a = a < 0 ? 0 : a > 1 ? 1 : a; if (!p.pts) copyView(prev, cur); const same = p.fish.inst === cur.fish.inst, k = same ? a : 1;
  for (const key in cur) (out as unknown as Record<string, unknown>)[key] = (cur as unknown as Record<string, unknown>)[key]; for (const key in out) if (!(key in cur)) delete (out as unknown as Record<string, unknown>)[key]; out.fish = fish; out.boat = boat; out.line = line; out.rod = rod;
  const f = cur.fish, q = p.fish; Object.assign(fish, f); for (const n of FISH) fish[n] = lerp(q[n], f[n], k); if (q.anim !== f.anim || f.animT < q.animT) fish.animT = f.animT; fish.yaw = angle(q.yaw, f.yaw, k); fish.roll = angle(q.roll, f.roll, k);
  Object.assign(boat, cur.boat); for (const n of BOAT) boat[n] = lerp(p.boat[n], cur.boat[n], a); boat.yaw = angle(p.boat.yaw, cur.boat.yaw, a); Object.assign(line, cur.line); for (const n of LINE) line[n] = lerp(p.line[n], cur.line[n], k);
  rod.lean[0] = lerp(p.rod.lean[0], cur.rod.lean[0], a); rod.lean[1] = lerp(p.rod.lean[1], cur.rod.lean[1], a); rod.bend = lerp(p.rod.bend, cur.rod.bend, a); out.viewYaw = angle(prev.viewYaw, cur.viewYaw, a); out.t = lerp(prev.t, cur.t, a);
  const np = cur.chain.predators.length, nc = cur.companions.length; if (np + nc === 0) return out; const ok = p.np === np + nc;
  let A = PRED.get(out), C = COMP.get(out), H = CHAIN.get(out); if (!A) PRED.set(out, (A = [])); if (!C) COMP.set(out, (C = [])); if (!H) CHAIN.set(out, (H = {} as FightState['chain'])); A.length = np; C.length = nc; Object.assign(H, cur.chain); H.predators = A; out.chain = H; out.companions = C;
  for (let i = 0; i < np; i++) { const x = cur.chain.predators[i]!, y = (A[i] = Object.assign(A[i] ?? {}, x)); if (ok) mix(p.pts[i]!, x, a, y); } for (let i = 0; i < nc; i++) { const x = cur.companions[i]!, y = (C[i] = Object.assign(C[i] ?? {}, x)); if (ok) mix(p.pts[np + i]!, x, a, y); } return out;
}
const mix = (u: P3, v: P3, a: number, o: P3) => { o.x = lerp(u.x, v.x, a); o.y = lerp(u.y, v.y, a); o.z = lerp(u.z, v.z, a); };
