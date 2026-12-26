// 逆：横切时把竿压向反侧。引：顺着弧线一段段扫。
import { clamp } from '../../../core/math';
import { speedOf } from '../ai';
import { DIR8, ease, jab, lax, surge, type Handler } from '../kit';
import type { Sim } from '../sim';

const dot = (S: Sim, n: [number, number]) => S.inp.lean[0] * n[0] + S.inp.lean[1] * n[1];
export const oppose: Handler = {
  tech: 'oppose', lock: true,
  setup(S, r) { r.s = r.side = S.b.lat ? (S.b.lat > 0 ? 1 : -1) : r.side; r.m.need = [-r.side, 0]; },
  tell(S, r) { const b = S.b, q = ease(r.m.t / r.m.tell); b.lat = r.side * speedOf(S) * 0.5 * q; b.fo = 0.5; b.fl = r.side * (0.3 + 2 * q); b.turn = 4; b.pull = 0.36; },
  prep: (S, r) => dot(S, r.m.need!) >= 0.6,
  act(S, r, dt) {
    const { m, p } = r, b = S.b, n = Math.round(p.flip ?? 0) + 1, x = m.t / m.dur, k = Math.min(n - 1, Math.floor(x * n)), side = (k % 2 ? -r.s : r.s) as 1 | -1, F = Math.sqrt(p.force ?? 1);
    if (side !== r.side) { r.side = side; m.need = [-side, 0]; S.vibK = 0.7; }
    const seg = clamp(x * n - k), hold = p.hold ?? 0.55; r.ok = dot(S, m.need!) >= 0.6; if (r.ok) r.okT += dt; if (S.state.line.zone === 'sweet') r.sweetT += dt; if (S.inp.reel) r.reelT += dt;
    b.lat = side * (speedOf(S) * 1.15 + 1.6) * F * (0.35 + 0.65 * surge(seg, 0.2, 0.2)) * (0.5 + 0.5 * r.k); b.agil = 5.5; b.turn = 7; b.fo = 0.5; b.fl = side * 2.6; b.pull = (0.78 + 0.32 * jab(m.t, (k + 0.35) * (m.dur / n), n > 1 ? 0.45 : 0.75)) * Math.pow(p.force ?? 1, 0.15) * r.k; b.slip = 1.2;
    m.progress = clamp(r.okT / (m.dur * 0.8)); if (m.t < m.dur) return 0;
    const q = r.okT / m.dur, W = r.w; return q >= lax(Math.max(0.8, Math.min(0.92, hold + 0.12)), W) - 1e-6 && r.sweetT >= m.dur * lax(0.5, W) && r.reelT >= m.dur * lax(0.12, W) ? 'perfect' : q >= lax(hold, W) ? 'good' : 'miss';
  },
};
const TOL = Math.cos((40 * Math.PI) / 180);
export const arc: Handler = {
  tech: 'arc', lock: true,
  setup(S, r) {
    const n = Math.max(2, Math.round(r.p.n ?? 3)), g = (r.p.gap ?? 0.9), d = S.rng.chance(0.5) ? 1 : -1, path: [number, number][] = []; let a = S.rng.int(0, 7);
    for (let i = 0; i < n; i++) { path.push([...DIR8[((a % 8) + 8) % 8]!]); a += d * (i % 2 && n > 3 ? 2 : 1); } r.m.path = path; r.m.pathAt = 0; r.gap = g; r.s = d; r.side = d as 1 | -1; r.m.dur = n * g + 0.35; r.m.need = path[0];
  },
  tell(S, r) { const b = S.b; b.lat = r.s * 1.5; b.pull = 0.4; b.fl = r.s * 2; b.fo = 0.6; },
  prep: (S, r) => dot(S, r.m.path![0]!) >= TOL * 0.8,
  begin(_S, r) { r.t0 = 0; },
  act(S, r) {
    const { m } = r, b = S.b, path = m.path!, i = m.pathAt!, lean = S.inp.lean, mag = Math.hypot(lean[0], lean[1]), need = path[i]!, lim = r.gap * clamp(r.w, 0.8, 1.6) + (i === 0 ? 0.3 : 0), el = m.t - r.t0;
    const near = (q?: [number, number]) => !!q && mag >= 0.55 && (lean[0] * q[0] + lean[1] * q[1]) / mag >= 0.45; r.ok = near(need) || near(path[i - 1]) || (i === 0 && el < 0.3);
    const ph = r.s * (m.t * 2.6) + 1.2, v = speedOf(S) + 1.2; b.lat = Math.cos(ph) * v * 1.1 * (0.5 + 0.5 * r.k); b.vert = Math.sin(ph) * v * 0.35; b.fl = Math.cos(ph) * 2.4; b.fo = 0.4 + Math.sin(ph) * 1.2; b.turn = 6; b.agil = 5; b.pull = (0.8 + 0.32 * jab(m.t, 0.5, 0.7)) * r.k; b.slip = 1.2;
    const hit = mag >= 0.6 && (lean[0] * need[0] + lean[1] * need[1]) / mag >= TOL;
    if (hit || el > lim) { if (hit) { const quick = el <= lim * 0.6; if (!quick) r.n++; S.emit({ k: 'beat', i, grade: quick ? 'perfect' : 'good' }); S.vibK = 0.6; } else { r.bad++; S.emit({ k: 'beat', i, grade: 'miss' }); } m.pathAt = i + 1; r.t0 = m.t; m.progress = m.pathAt / path.length; if (m.pathAt < path.length) m.need = path[m.pathAt]; }
    if (m.pathAt! < path.length) return 0; m.pathAt = path.length - 1; return r.bad === 0 && r.n === 0 ? 'perfect' : r.bad <= Math.floor(path.length / 4) ? 'good' : 'miss';
  },
};
