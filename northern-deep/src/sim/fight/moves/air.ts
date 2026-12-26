// 躬：出水压竿松手，落水再顿。空中是真实的抛物线。
import { clamp } from '../../../core/math';
import { speedOf } from '../ai';
import { TAIL, bump, gradeAt, jab, guide, type Handler } from '../kit';
import type { Sim } from '../sim';
const G = 9.81; // r.s 是连跃之间在水里的时间，越大的鱼越久
export const bow: Handler = {
  tech: 'bow', safe: true,
  setup(S, r) {
    const f = S.state.fish, m = r.m, h = Math.round(r.p.hops ?? 1); r.side = S.b.lat ? (S.b.lat > 0 ? 1 : -1) : r.side; m.need = [0, -1]; r.n = h; r.s = 0.5 * (1 + 0.13 * Math.max(0, f.inst.tier - 4));
    if (h) { r.gap = (r.p.air ?? 1) * (1 + 0.13 * Math.max(0, f.inst.tier - 4)); m.tell = Math.max(m.tell, -f.y / (4.5 + 1.1 * f.inst.tier) + 0.4); m.beats = Array.from({ length: h }, (_, i) => ({ at: i * (r.gap + r.s) + r.gap })); m.hitAt = r.gap; }
    else m.hitAt = m.dur * 0.8;
  },
  tell(S, r, dt) {
    const b = S.b, f = S.state.fish, left = r.m.tell - r.m.t; b.lat = r.side * 1.6; b.fo = 1.4; b.fl = r.side; b.pull = 0.36; if (!r.n) { b.vert = (-1 - f.y) * 0.5; return; }
    b.vk = true; b.vkk = 500; b.vert = guide(f.y, f.vy, 0, (G * r.gap) / 2, left, dt); if (left < 0.3) b.pull = 0.5;
  },
  prep: (S) => S.inp.lean[1] <= -0.5 && !S.inp.reel,
  begin(S, r) { const m = r.m; m.window = (r.p.landWin ?? 0.35) * r.w; if (r.n) m.window = Math.min(m.window, r.gap * 0.6); m.dur = (r.n ? r.n * r.gap + (r.n - 1) * r.s : m.hitAt!) + m.window + TAIL; r.q = 0; r.acc = 0; if (r.n) leap(S, r.gap); },
  act(S, r, dt) {
    const { m } = r, b = S.b, f = S.state.fish, low = S.inp.lean[1] <= -0.5 && !S.inp.reel, w = m.window;
    if (!r.n) { // 灼线：不跃，热沿着线爬
      const T = m.hitAt!; r.ok = low || r.hit > 0 || m.t > T - w * 0.7; if (m.t > 0.3 && m.t < T - w * 0.7 && !low) r.acc += dt; b.pull = (0.76 + 0.36 * jab(m.t, T * 0.4)) * r.k; b.lat = r.side * speedOf(S) * 0.6; S.state.line.heat = Math.max(S.state.line.heat, low ? 0.1 : 0.14 * bump(m.t / T)); m.progress = clamp(m.t / T);
      if (m.t < m.dur && !r.hit) return 0; return r.acc > 0.3 * (T - 0.3) || r.bad ? 'miss' : r.hit === 2 ? 'perfect' : 'good';
    }
    const cyc = r.gap + r.s, i = r.q, tau = m.t - i * cyc, air = tau < r.gap;
    if (air) {
      b.air = true; b.grav = G; b.agil = 0.6; b.pull = low ? 0.14 : 0.86; b.slip = low ? 0.7 : 0.9 + 0.24 * jab(tau, 0.1, Math.min(0.7, r.gap * 0.7)); b.drag = 0.2; b.lat = r.side * 2.2; b.fl = r.side * 2; b.fo = 1; b.turn = 3; b.roll = r.real.anim === 'shake' ? Math.sin(tau * 26) * 0.5 : Math.sin(tau * 5) * 0.9;
      if (tau > 0.25 && tau < r.gap - w * 0.6 && !low) r.acc += dt;
    } else if (i < r.n - 1) { b.vk = true; b.vkk = 500; b.vert = guide(f.y, f.vy, 0, (G * r.gap) / 2, r.s - (tau - r.gap), dt); f.animT = 0.42 * clamp((tau - r.gap) / r.s); b.pull = 0.4; b.lat = -r.side * 2.5; b.turn = 6; }
    else { b.vert = -1.6; b.agil = 3.5; b.pull = 0.34; b.lat = r.side * 1.5; }
    if (!air && !r.free) { r.free = true; const z = clamp(0.4 + f.inst.len * 0.25, 0.4, 4); S.emit({ k: 'splash', size: z, x: f.x, z: f.z }); S.ctxs.fire0('splash'); }
    r.ok = low || !air || tau < 0.12 || tau > r.gap - w * 0.6; m.progress = clamp(m.t / (m.dur - w));
    const done = i < r.n - 1 ? tau >= cyc : tau >= r.gap + w + TAIL || r.hit > 0; if (!done) return 0;
    const bowed = r.acc <= 0.3 * Math.max(0.1, r.gap - 0.25 - w * 0.6), g = !bowed || r.bad ? 'miss' : r.hit === 2 ? 'perfect' : 'good'; m.beats![i]!.hit = g; S.emit({ k: 'beat', i, grade: g }); if (g === 'miss') r.done = true; else r.okT++;
    if (i < r.n - 1) { r.q++; r.acc = 0; r.hit = 0; r.bad = 0; r.free = false; r.side = -r.side as 1 | -1; m.hitAt = r.q * cyc + r.gap; leap(S, r.gap); return 0; }
    return r.okT === r.n && r.hit === 2 ? 'perfect' : r.okT >= Math.ceil(r.n / 2) && g !== 'miss' ? 'good' : 'miss';
  },
  strike(S, r, at) {
    const m = r.m, d = at - m.hitAt!; if (r.hit || r.bad) return false; if (d < -m.window) { r.bad = 1; if (!r.n) S.emit({ k: 'beat', i: 0, grade: 'miss' }); return false; } // 半空里猛提，等于替它甩钩
    if (d > m.window) return false; r.hit = gradeAt(d, m.window) === 'perfect' ? 2 : 1; if (!r.n) S.emit({ k: 'beat', i: 0, grade: r.hit === 2 ? 'perfect' : 'good' }); return true;
  },
};
function leap(S: Sim, air: number) { const f = S.state.fish; f.vy = (G * air) / 2; S.b.vk = false; S.b.air = true; S.b.grav = G; S.emit({ k: 'jump', size: clamp(0.4 + f.inst.len * 0.25, 0.4, 4) }); S.ctxs.fire0('jump'); }
