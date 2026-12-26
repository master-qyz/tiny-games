// 挑：绷住弦按节拍顿，像推秋千。绕：反着旋向画圈。
import { clamp, wrapPi } from '../../../core/math';
import { speedOf } from '../ai';
import { TAIL, bump, extend, jab, lax, wide, type Handler } from '../kit';
export const pluck: Handler = {
  tech: 'pluck',
  setup(S, r) { r.n = Math.max(1, Math.round(r.p.n ?? 3)); r.gap = Math.max(0.5, r.p.gap ?? 0.55); r.m.beats = Array.from({ length: r.n }, (_, i) => ({ at: 0.6 + i * r.gap })); r.free = true; void S; },
  tell(S, r) { const b = S.b, f = S.state.fish; b.vert = r.real.id === 'burrow' ? clamp((S.lo + 0.2 - f.y) * 1.3, -8, 0) : 0; b.pull = 0.42; b.lat = 0.4 * r.side; b.fo = 0.8; },
  prep: (S) => S.state.line.tension >= 0.6 && !S.inp.give,
  begin(_S, r) { r.m.window = Math.min(0.17 * r.w, r.gap * 0.42); r.m.dur = Math.max(r.m.dur, 0.9 + r.n * r.gap + 0.6); },
  act(S, r) {
    const { m } = r, b = S.b, q = m.beats![Math.min(r.q, r.n - 1)]!; b.hold = true; b.vert = 0; b.pull = 0.6; b.anim = r.real.anim; r.ok = S.state.line.tension >= 0.5; const shake = r.q / r.n; b.roll = Math.sin(m.t * 22) * 0.12 * shake * (1 + 2 * bump((m.t - r.last) / 0.4));
    if (r.free) { if (m.t > q.at) q.at = Math.min(m.t, m.dur); shift(m.beats!, r.q, r.gap); } else if (m.t > q.at + m.window + TAIL) { r.bad++; r.free = true; S.emit({ k: 'beat', i: r.q, grade: 'miss' }); }
    m.hitAt = q.at; m.progress = r.q / r.n; if (r.q >= r.n) return r.bad === 0 ? 'perfect' : 'good'; if (m.t < m.dur) return 0; return r.q >= Math.ceil(r.n / 2) && r.q > 1 ? 'good' : 'miss';
  },
  strike(S, r, at) {
    const m = r.m, B = m.beats!, q = B[r.q]; if (!q) return false; if (S.state.line.tension < 0.6) { if (!r.free) { r.bad++; r.free = true; } S.emit({ k: 'beat', i: r.q, grade: 'miss' }); return false; }
    const d = at - q.at; if (!r.free && Math.abs(d) > m.window) { r.bad++; q.at = at + r.gap; shift(B, r.q, r.gap); S.emit({ k: 'beat', i: r.q, grade: 'miss' }); return false; } // 错了拍，秋千得重新荡
    q.hit = r.free || Math.abs(d) <= m.window * 0.3 ? 'perfect' : 'good'; q.at = at; r.last = at; r.free = false; S.vibK = 0.4 + (0.6 * (r.q + 1)) / r.n; S.emit({ k: 'beat', i: r.q, grade: q.hit }); r.q++; const nx = B[r.q]; if (nx) { nx.at = at + r.gap; shift(B, r.q, r.gap); } return true;
  },
};
const shift = (B: { at: number }[], from: number, gap: number) => { for (let i = from + 1; i < B.length; i++) B[i]!.at = B[i - 1]!.at + gap; };
const TURN = Math.PI * 2;
export const unwind: Handler = {
  tech: 'unwind',
  setup(S, r) { r.m.spin = S.rng.chance(0.5) ? 1 : -1; r.side = r.m.spin; r.n = r.p.turns ?? 2; r.y0 = NaN; r.t0 = -1; r.m.window = 0; },
  tell(S, r, dt) { const b = S.b; b.pull = 0.42; b.lat = r.side; b.spin = -r.m.spin! * 5 * clamp(r.m.t / r.m.tell); track(S, r, dt); r.acc = Math.min(r.acc, TURN * 0.35); r.bad = 0; },
  prep: (_S, r) => r.acc > 0.9,
  begin(_S, r) { r.t0 = r.acc > 0.5 ? 0 : -1; r.acc = Math.min(r.acc, TURN * 0.2); r.gap = r.p.flip ? 1 : 0; r.d0 = -9; extend(r); },
  act(S, r, dt) {
    const { m } = r, b = S.b; if (r.t0 < 0 && r.acc > 0.4) r.t0 = m.t - 0.1; const v = track(S, r, dt); r.s += (v - r.s) * (1 - Math.exp(-6 * dt)); // 平滑转速，圈/秒
    const turns = r.acc / TURN; if (r.gap && turns >= r.n / 2) { r.gap = 0; m.spin = -m.spin! as 1 | -1; r.side = m.spin; r.d0 = m.t; r.last = 0; S.vibK = 0.9; S.emit({ k: 'fx', id: 'flip', v: m.spin }); }
    r.ok = r.s > 0.3 || m.t < 0.2 || m.t - r.d0 < 0.45; b.spin = -m.spin! * (5 + 4 * bump(m.t * 0.7)); b.pull = (0.72 + 0.1 * bump((m.t * 0.8) % 1) + 0.28 * jab(m.t, 0.9)) * r.k; b.slip = r.ok ? 0.98 : 0.95 + 0.25 * jab((m.t - 0.8) % 2.4, 0, 0.8); b.lat = r.side * speedOf(S) * 0.5; b.vert = Math.sin(m.t * 3) * 0.6; if (r.p.frost) { const l = S.state.line; l.ice = clamp(l.ice + (r.ok ? 0.05 : 0.45) * dt * (1 - S.st.resCold)); }
    m.progress = clamp(turns / r.n); if (turns >= r.n) { const avg = r.n / Math.max(0.1, m.t - Math.max(0, r.t0)); if (r.p.frost) S.state.line.ice *= 0.3; const W = wide(r.w); return avg >= 0.8 / W && avg <= 1.6 * W && r.bad < 0.6 * W ? 'perfect' : 'good'; }
    if (m.t < m.dur * 1.08) return 0; return turns >= r.n * lax(0.85, r.w) ? 'good' : 'miss';
  },
};
/** 竿头转过的角度累计（顺着应转方向为正），返回瞬时转速；倒转记到 bad 里 */
function track(S: import('../sim').Sim, r: import('../kit').Run, dt: number): number {
  const l = S.inp.lean; if (l[0] * l[0] + l[1] * l[1] < 0.25) return 0; const a = Math.atan2(l[1], l[0]); if (Number.isNaN(r.y0)) { r.y0 = a; return 0; }
  const d = -wrapPi(a - r.y0) * r.m.spin!; r.y0 = a; if (Math.abs(d) > 2.4) return 0; if (d > 0) r.acc += d; else if (d < 0 && r.m.t - r.d0 > 0.45) { r.bad -= d; r.acc = Math.max(0, r.acc + d * 0.5); } return d / TURN / Math.max(dt, 1e-3);
}
