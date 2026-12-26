// 静：什么都别按。息：吸气放、呼气收。疑（反钓）：它垂下来的饵，别碰。
import { clamp } from '../../../core/math';
import { TAIL, bump, gradeAt, lax, quiet, wide, type Handler, type Run } from '../kit';
/** 字露面前后还没停手，就不算完美；窗口越宽越宽容 */
const hushed = (r: Run) => r.noise < Math.min(r.m.lead ?? r.m.reveal, r.m.tell) + 0.3 * wide(r.w);
export const still: Handler = {
  tech: 'still', safe: true,
  setup(_S, r) { const n = Math.max(1, Math.round(r.p.pulses ?? 1)), d = r.p.dur1 ?? 1, g = r.p.gap ?? 0; r.n = n; r.gap = g; r.d0 = d; r.side = 1; r.m.beats = Array.from({ length: n }, (_, i) => ({ at: i * (d + g) })); r.m.dur = n * d + (n - 1) * g; if (r.p.glint) r.m.hitAt = d; },
  tell(S, r) { const b = S.b; if (!quiet(S)) r.noise = r.m.t; b.pull = 0.3; b.lat = 0; b.vert = r.p.glint ? (-0.6 - S.state.fish.y) * 0.5 : 0; if (r.p.glint) { b.roll = 2.6 * clamp(r.m.t / r.m.tell); b.fo = 0.3; } },
  prep: (S) => quiet(S),
  begin(S, r) { if (r.p.glint) { r.m.window = 0.4 * r.w; r.m.dur = r.m.hitAt! + r.m.window + TAIL; } r.free = hushed(r); r.acc = 0; void S; },
  act(S, r, dt) {
    const { m } = r, b = S.b, cyc = r.d0 + r.gap, i = Math.min(r.n - 1, Math.floor(m.t / cyc)), tau = m.t - i * cyc, on = tau < r.d0, q = quiet(S), T = m.hitAt, W = wide(r.w), grace = (i ? 0.2 : 0.1) * W, lim = 0.08 * W; b.lat = 0; b.vert = 0; b.anim = r.real.anim;
    if (T !== undefined) { b.roll = 2.7; b.fo = 0.3; } // 诈死
    if (on) { if (!q && tau > grace && !(T !== undefined && m.t > T - m.window * 0.5)) r.acc += dt; if (S.inp.strike && T === undefined && tau > 0.02) r.acc = 1; if (r.d0 > 0.3 && T === undefined && r.real.tags?.includes('electric')) S.state.line.shock = Math.max(S.state.line.shock, Math.min(0.95, bump(tau / r.d0))); }
    else { r.sweetT += dt; if (S.inp.reel) r.reelT += dt; }
    b.pull = on ? 0.3 + (q ? 0 : 0.8 * clamp(tau / 0.3)) : 0.42; r.ok = !on || q || tau < grace || r.hit > 0 || (T !== undefined && m.t > T - m.window * 0.5); m.progress = clamp(m.t / m.dur); m.beats![i]!.hit = r.acc > lim ? 'miss' : on ? undefined : 'perfect';
    if (r.acc > lim) return 'miss'; if (T !== undefined) { if (r.hit) return r.hit === 2 ? 'perfect' : 'good'; return m.t < m.dur ? 0 : 'miss'; }
    if (m.t < m.dur) return 0; return r.free && (r.n === 1 || r.reelT >= lax(0.35, r.w) * r.sweetT) ? 'perfect' : 'good';
  },
  strike(S, r, at) { const m = r.m; if (m.hitAt === undefined) return false; const g = gradeAt(at - m.hitAt, m.window); if (g === 'miss') { r.acc = 1; return false; } r.hit = g === 'perfect' ? 2 : 1; S.emit({ k: 'beat', i: 0, grade: g }); return true; },
};
const GR = 0.12;
export const breath: Handler = {
  tech: 'breath', safe: true,
  setup(_S, r) { const a = r.p.inT ?? 1, b = r.p.outT ?? 1; r.n = Math.max(1, Math.round(r.p.cycles ?? 2)); r.gap = a; r.d0 = b; r.m.dur = r.n * (a + b); r.m.exhale = false; r.m.beats = Array.from({ length: r.n * 2 }, (_, i) => ({ at: Math.floor(i / 2) * (a + b) + (i % 2 ? a : 0) })); },
  tell(S, r) { const b = S.b; b.pull = 0.32; b.lat = 0.5 * r.side; b.fo = 1.2; },
  prep: (S) => S.inp.give,
  act(S, r, dt) {
    const { m } = r, b = S.b, cyc = r.gap + r.d0, tau = m.t % cyc, out = tau >= r.gap, since = out ? tau - r.gap : tau, len = out ? r.d0 : r.gap; if (m.exhale !== out) { m.exhale = out; S.vibK = 0.5; }
    const good = out ? S.inp.reel : S.inp.give, gr = GR * wide(r.w); r.ok = good || since < gr; if (since >= gr) { r.sweetT += dt; if (good) r.okT += dt; }
    const e = bump(since / len); b.pull = out ? 0.3 : (0.66 + 0.5 * e) * r.k; b.drag = out ? 0.13 : 0.16; b.lat = Math.sin(m.t * (r.real.anim === 'shake' ? 24 : 2)) * (r.real.anim === 'shake' ? 1.6 : 0.5); b.fl = b.lat; b.fo = 1.4; b.agil = 7; m.progress = clamp(m.t / m.dur);
    if (m.t < m.dur) return 0; const q = r.okT / Math.max(0.1, r.sweetT); return q >= lax(0.85, r.w) ? 'perfect' : q >= lax(0.6, r.w) ? 'good' : 'miss';
  },
};
/** 反钓：真招就是别伸手。倾竿轻轻带着没关系 */
export const doubt: Handler = {
  tech: 'doubt', safe: true,
  setup(_S, r) { r.side = 1; }, tell(S, r) { if (!quiet(S)) r.noise = r.m.t; S.b.pull = 0.32; S.b.lat = 0; S.b.fo = -0.6; S.b.fl = 0; S.b.vert = 0; }, prep: (S) => quiet(S),
  begin(_S, r) { r.free = hushed(r); },
  act(S, r, dt) { const { m } = r, b = S.b, l = S.inp.lean, lim = 0.12 * wide(r.w), q = quiet(S) && l[0] * l[0] + l[1] * l[1] < 0.5; if (!q && m.t > lim) r.acc += dt; if (S.inp.strike && m.t > 0.02) r.acc = 1; r.ok = q || m.t < lim; b.pull = 0.32 + (q ? 0 : 0.7); b.lat = 0; b.vert = 0; b.fo = -0.6; b.fl = 0; m.progress = clamp(m.t / m.dur); if (r.acc > lim) return 'miss'; return m.t < m.dur ? 0 : r.free ? 'perfect' : 'good'; },
};
