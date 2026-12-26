// 辨：竿指向谁，弦就替你摸一摸它的真假。
import { clamp, wrapPi } from '../../../core/math';
import { extend, wide, type Handler, type Run } from '../kit';
import type { Sim } from '../sim';
const D5: [number, number][] = [[-1, 0], [-0.7071, 0.7071], [0, 1], [0.7071, 0.7071], [1, 0]], ANG = [0.62, 0.34, 0, -0.34, -0.62], FAR = [0.92, 1.1, 1.22, 1.1, 0.92]; // 左、左上、上、右上、右
const CONFIRM = 0.5;
interface Dec { slot: number[]; }
const SLOTS = new WeakMap<Run, Dec>();
function lay(S: Sim, r: Run) {
  const n = clamp(Math.round(r.p.n ?? 2), 0, 4) + 1, slots = S.rng.shuffle([0, 1, 2, 3, 4]).slice(0, n), real = S.rng.int(0, n - 1), base = Math.max(8, S.dh); SLOTS.set(r, { slot: slots });
  r.m.decoys = slots.map((s, i) => ({ bearing: S.state.viewYaw + ANG[s]!, dist: base * FAR[s]!, real: i === real, dir: [...D5[s]!] as [number, number] })); r.d0 = base;
}
export const track: Handler = {
  tech: 'track', lock: true,
  setup(_S, r) { r.q = Math.round(r.p.swaps ?? 0); r.side = 1; r.n = -1; r.last = 0; if (r.p.jump) r.q = 0; r.m.dur = Math.max(r.m.dur, 1.9 + 0.95 * r.q); },
  tell(S, r) { const b = S.b; b.pull = 0.36; if (r.m.t > r.m.tell * 0.45 && !r.m.decoys && !r.p.jump) { lay(S, r); S.fx('ink.burst', 1); } if (r.m.decoys) go(S, r); },
  prep: (S, r) => !!r.m.decoys && point(S, r) >= 0 && r.m.decoys[point(S, r)]!.real,
  begin(S, r) { if (!r.m.decoys) lay(S, r); r.t0 = 0.55; r.acc = 0; r.n = -1; extend(r); if (r.p.jump) S.fx('ink.burst', 0.6); },
  act(S, r, dt) {
    const { m } = r, b = S.b, D = m.decoys!; go(S, r); b.anim = r.real.anim; b.pull = 0.62 * r.k;
    if (r.q > 0 && m.t >= r.t0) { r.q--; r.t0 = m.t + 0.9; swap(S, r); r.acc = 0; }
    const sl = SLOTS.get(r)!.slot; for (let i = 0; i < D.length; i++) { const d = D[i]!, s = sl[i]!; d.bearing = wrapPi(d.bearing + clamp(wrapPi(S.state.viewYaw + ANG[s]! + 0.03 * Math.sin(m.t * 3 + i * 2) - d.bearing), -4 * dt, 4 * dt)); d.dist += (r.d0 * FAR[s]! - d.dist) * Math.min(1, 6 * dt); }
    const k = point(S, r); if (k !== r.n) { r.n = k; r.acc = 0; } const hit = k >= 0 && D[k]!.real; S.vibF = k < 0 ? 0.3 : hit ? 0.92 : 0.1; r.ok = hit || m.t < 0.35 || (k >= 0 && r.acc < 0.25);
    if (k >= 0 && !(r.free && !hit)) { r.acc += dt; const need = hit ? CONFIRM : CONFIRM * wide(r.w); m.progress = clamp(r.acc / need); if (r.acc >= need) { S.emit({ k: 'beat', i: k, grade: hit ? 'perfect' : 'miss' }); if (hit) return r.bad || (r.p.jump && m.t > 1.1 * wide(r.w)) ? 'good' : 'perfect'; r.bad++; r.acc = 0; m.dur = Math.max(m.dur, m.t + 1.3); D.splice(k, 1); sl.splice(k, 1); r.n = -1; if (r.bad >= 2) return 'miss'; } } else { r.acc = 0; m.progress = 0; }
    return m.t < m.dur ? 0 : 'miss';
  },
};
/** 竿指着第几个候选（容差 ±26°），没指着为 -1 */
function point(S: Sim, r: Run): number { const l = S.inp.lean, m = Math.hypot(l[0], l[1]), D = r.m.decoys; if (m < 0.5 || !D) return -1; let k = -1, best = 0.9; for (let i = 0; i < D.length; i++) { const d = D[i]!.dir, c = (l[0] * d[0] + l[1] * d[1]) / m; if (c > best) { best = c; k = i; } } return k; }
/** 真身悄悄游向自己那一格 */
function go(S: Sim, r: Run) { const d = r.m.decoys!.find((x) => x.real)!, b = S.b, f = S.state.fish, now = Math.atan2(-(f.x - S.state.boat.x), -(f.z - S.state.boat.z)), v = wrapPi(now - d.bearing) * S.dh; b.lat = clamp(v * 3.2, -16, 16); b.agil = 7; b.turn = 7; b.fo = 0.6; }
function swap(S: Sim, r: Run) { const D = r.m.decoys!, sl = SLOTS.get(r)!.slot, a = D.findIndex((x) => x.real), o = [0, 1, 2, 3, 4].filter((s) => s !== sl[a]), to = S.rng.pick(o), j = sl.indexOf(to), from = sl[a]!; sl[a] = to; D[a]!.dir = [...D5[to]!] as [number, number]; if (j >= 0) { sl[j] = from; D[j]!.dir = [...D5[from]!] as [number, number]; } S.vibK = 0.8; S.fx('ink.ring', 0.7); }
