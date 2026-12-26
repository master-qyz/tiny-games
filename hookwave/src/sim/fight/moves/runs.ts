// 让：它冲你就放，冲势尽时扭头。追：它冲船来，收住线，最后一刻侧身。
import { clamp } from '../../../core/math';
import type { Sim } from '../sim';
import { TAIL, gradeAt, guide, jab, surge, type Handler } from '../kit';
export const give: Handler = {
  tech: 'give', safe: true, lock: true,
  setup(S, r) { r.side = S.b.lat ? (S.b.lat > 0 ? 1 : -1) : r.side; r.m.need = [-r.side, 0]; r.m.hitAt = r.m.dur * 0.8; if (r.p.air) r.m.tell = Math.max(r.m.tell, -S.state.fish.y / (4.5 + 1.1 * S.state.fish.inst.tier) + 0.4); },
  tell(S, r, dt) { const b = S.b, q = r.m.t / r.m.tell; b.pull = 0.3; b.fo = 2; b.fl = 0; b.turn = 6; b.lat = 0; b.vert = 0; if (r.p.air) { b.vk = true; b.vkk = 500; b.vert = guide(S.state.fish.y, S.state.fish.vy, 0, 3.2, r.m.tell - r.m.t, dt); } if (q > 0.7) b.pull = 0.42; },
  prep: (S) => S.inp.give,
  begin(S, r) { r.m.window = (r.p.turnWin ?? 0.45) * r.w; r.m.dur = r.m.hitAt! + r.m.window + TAIL; if (r.p.air) S.emit({ k: 'jump', size: 0.6 }), S.ctxs.fire0('jump'); },
  act(S, r, dt) {
    const { m, p } = r, b = S.b, T = m.hitAt!, x = m.t / T, w = m.window, f = S.state.fish; if (m.t <= T && S.inp.give) r.giveT += dt;
    if (S.inp.lean[0] * m.need![0] >= 0.5) r.last = m.t; r.ok = S.inp.give || (m.t > T - w && (S.inp.lean[0] * m.need![0] >= 0.5 || r.hit > 0)) || (m.t < 0.12 && r.m.early === true);
    if (x < 1) { // 冲出 dist 米：自由游速由 drag 定，锁线时整段都绷在九成以上
      const e = surge(x, 0.14, 0.22), v = Math.max(3, ((p.dist ?? 14) / T) * 1.45); b.pull = (0.3 + 0.46 * e + 0.34 * jab(m.t, T * 0.22, 0.7)) * (0.4 + 0.6 * r.k); b.slip = 1.2; b.drag = clamp((b.pull * S.force - 0.26) / (v * Math.max(0.15, e) * (0.55 + 0.45 * r.k)), 0.02, 0.4); b.lat = Math.sin(m.t * 3) * 0.6; b.fo = 3; b.fl = 0; b.turn = 5; b.agil = 4;
    } else { b.pull = 0.3; b.lat = r.side * 2.4; b.fo = 0.5; b.fl = r.side * 2; b.turn = 5.5; b.agil = 5; }
    if (p.air) { const y = 0.85 + 0.16 * Math.sin(m.t * 5); if (m.t < T - 0.4) { b.vk = true; b.vkk = 500; b.air = false; b.vert = f.y < 0.7 && m.t < 0.4 ? guide(f.y, f.vy, 0.85, 0, 0.45 - m.t, dt) : (y - f.y) * 4; } else if (m.t < T) { b.vk = true; b.vkk = 500; b.vert = guide(f.y, f.vy, 0, -3, T - m.t, dt); } else if (!r.free) { r.free = true; S.emit({ k: 'splash', size: 0.7, x: f.x, z: f.z }); S.ctxs.fire0('splash'); } }
    m.progress = clamp(r.giveT / (T * 0.7)); if (m.t < m.dur && !r.hit) return 0;
    if (r.hit && m.t < T - w) return 0; const q = r.giveT / Math.max(0.3, Math.min(m.t, T)); return q < 0.7 ? 'miss' : r.hit === 2 ? 'perfect' : 'good';
  },
  strike(S, r, at) {
    const m = r.m, d = at - m.hitAt!; if (d < -m.window) { if (d > -m.window - 0.7 && !r.bad) { r.bad = 1; S.emit({ k: 'beat', i: 0, grade: 'miss' }); } return false; }
    if (r.bad || r.hit) return false; const g = gradeAt(d, m.window); r.hit = g === 'perfect' && (S.inp.lean[0] * m.need![0] >= 0.5 || m.t - r.last < 0.18) ? 2 : 1; S.emit({ k: 'beat', i: 0, grade: r.hit === 2 ? 'perfect' : 'good' }); return true;
  },
};
/** 冲船的终点：船边四米上下，大鱼按身长往外让 */
const near = (S: Sim) => 3.4 + 0.3 * Math.min(20, S.state.fish.inst.len);
export const chase: Handler = {
  tech: 'chase', safe: true, lock: true,
  setup(S, r) { r.side = S.b.lat ? (S.b.lat > 0 ? 1 : -1) : r.side; r.m.hitAt = r.m.dur * 0.78; if (r.p.dodge) r.m.need = [r.side, 0]; r.gap = r.p.feint ? 0.3 : 0; },
  tell(S, r) { const b = S.b; b.pull = S.dh < 9 ? 0.5 : 0.34; b.lat = r.side * 1.2; b.vert = (-1.2 - S.state.fish.y) * 0.8; b.fo = r.p.feint ? 2 : -1.5; b.fl = 0.4 * r.side; b.turn = 4.5; if (S.dh < 9) { b.drag = 0.07; S.state.line.out = Math.min(S.state.line.max, S.state.line.out + 5 * S.dt); } },
  prep: (S) => S.inp.reel,
  begin(S, r) { r.m.window = 0.36 * r.w; r.y0 = near(S); r.d0 = Math.max(S.dh, r.y0 + 1); r.m.hitAt = Math.max(r.m.hitAt!, (r.d0 - r.y0) / (12 * (1 - r.gap))); r.m.dur = r.m.hitAt + r.m.window + 0.06; r.t0 = r.gap * r.m.hitAt; },
  act(S, r, dt) {
    const { m, p } = r, b = S.b, T = m.hitAt!, inp = S.inp, w = m.window, f = S.state.fish; b.vert = (-0.9 - f.y) * 1.2; b.turn = 6;
    if (m.t < r.t0) { b.pull = 0.85 * (0.5 + 0.5 * r.k); b.drag = 0.1; b.fo = 3; b.fl = 0; r.ok = inp.give; if (inp.give) r.giveT += dt; r.d0 = Math.max(S.dh, r.y0 + 1); return 0; }
    const span = T - r.t0, x = (m.t - r.t0) / span;
    if (x < 1) { // 先慢后快扑过来：目标距离是时间的函数，近远都在判定时刻到船边
      const want = r.d0 + (r.y0 - r.d0) * x * x * (2.3 - 1.3 * x), rate = ((r.d0 - r.y0) * (4.6 * x - 3.9 * x * x)) / span; b.inb = clamp(rate + (S.dh - want) * 4, 0.05, 24); b.lat = r.side * Math.sin(x * 3.14) * 1.4; b.fo = -3; b.fl = 0.3 * r.side; if (inp.reel) r.reelT += dt;
    } else { b.lat = r.side * 5; b.pull = 0.42; b.fo = 0.8; b.fl = r.side * 3; b.agil = 6; }
    const lean = m.need ? inp.lean[0] * m.need[0] >= 0.6 : false, dodge = lean && !inp.reel; r.ok = inp.reel || r.hit > 0 || (dodge && m.t > T - w - 0.05) || m.t - r.t0 < 0.1;
    if (dodge && !r.hit && !r.bad) { const d = m.t - T; if (d >= -w) { r.hit = 2; S.emit({ k: 'beat', i: 0, grade: 'perfect' }); } else if (d > -w - 0.4) { r.bad = 1; } }
    const ratio = r.reelT / Math.max(0.2, Math.min(m.t, T - w * 0.5) - r.t0); m.progress = clamp(x); if (m.t < m.dur && !(r.hit && m.t >= T)) return 0;
    if (ratio < 0.6) { S.rollV += r.side * 1.6; S.fx('splash', 1.2); return 'miss'; }
    if (p.dodge) return r.hit === 2 ? 'perfect' : 'good'; return ratio >= 0.8 && r.giveT >= r.t0 * 0.45 ? 'perfect' : 'good';
  },
};
