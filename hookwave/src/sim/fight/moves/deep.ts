// 提：它往下扎，抬竿收线抢在到底之前顶住。抽：贴底的家伙要一上一下揭起来。
import { clamp } from '../../../core/math';
import { speedOf } from '../ai';
import { bump, extend, jab, lax, wide, type Handler } from '../kit';
export const hoist: Handler = {
  tech: 'hoist',
  setup(S, r) { r.side = S.b.lat ? (S.b.lat > 0 ? 1 : -1) : r.side; r.m.need = [0, 1]; },
  tell(S, r) { const b = S.b, f = S.state.fish, room = f.y - S.lo, want = Math.min(4, (r.p.depth ?? 12) * 0.5); b.vert = room < want ? Math.min(3.5, (want - room) * 1.4) : -0.4; b.lat = r.side * 1.2; b.fo = 1; b.fl = r.side * 0.5; b.pull = 0.36; },
  prep: (S) => S.inp.lean[1] >= 0.5 && S.inp.reel,
  begin(S, r) { r.y0 = S.state.fish.y; r.d0 = Math.max(1.2, Math.min(r.p.depth ?? 12, r.y0 - S.lo - 0.05)); r.gap = Math.min(0.62 * r.m.dur, 0.3 * r.m.dur + 0.32) / Math.sqrt(clamp(r.w, 0.7, 1.8)); r.q = 0; r.acc = 0; },
  act(S, r, dt) {
    const { m, p } = r, b = S.b, f = S.state.fish, rate = (p.speed ?? 1) / (0.8 * m.dur); r.ok = S.inp.lean[1] >= 0.5 && S.inp.reel; if (r.ok) r.acc += dt; else r.acc = Math.max(0, r.acc - dt * 0.4);
    r.q += rate * (0.35 + 0.65 * clamp((r.k - 0.6) / 0.4)) * dt; const spd = r.d0 * rate * (0.35 + 0.65 * clamp((r.k - 0.6) / 0.4)) * clamp(m.t / 0.25);
    b.vk = true; b.vkk = 12; b.vert = -Math.min(spd, 26) - (f.y - (r.y0 - r.d0 * r.q)) * 1.5; b.lat = r.side * speedOf(S) * 0.25; b.fo = 1.2; b.pull = 0.8 * r.k; b.slip = r.ok ? 0.98 : 0.92 + 0.24 * jab(m.t, 0.35, 0.8); b.turn = 4; m.progress = clamp(r.acc / r.gap);
    if (r.acc >= r.gap) return r.q <= 0.4 ? 'perfect' : 'good'; if (r.q >= 1) return 'miss'; return m.t >= m.dur ? (r.acc >= r.gap * 0.55 ? 'good' : 'miss') : 0;
  },
};
/** 用带惯性的竿位判定，光抖手腕不算 */
export const pump: Handler = {
  tech: 'pump',
  setup(S, r) { r.m.need = [0, 1]; r.n = Math.max(1, Math.round(r.p.n ?? 4)); r.side = 1; void S; },
  tell(S, r) { const b = S.b, f = S.state.fish; b.vert = clamp((Math.max(S.lo + 0.1, f.y - 6) - f.y) * 1.2, -7, 0); b.pull = 0.4; b.lat = 0; b.fo = 0.6; if (r.m.t > r.m.tell * 0.7) b.pull = 0.5; },
  prep: (S) => S.inp.lean[1] >= 0.5 && !S.inp.reel,
  begin(_S, r) { extend(r); },
  act(S, r, dt) {
    const { m } = r, b = S.b, y = S.state.rod.lean[1], reel = S.inp.reel; // s: 0 等抬 1 抬着 2 落着；reelT/last 落竿累计
    if (r.s === 0) { if (y >= 0.5) { r.s = 1; r.acc = 0; r.gap = 0; } } else if (r.s === 1) { r.acc += dt; if (reel) r.gap += dt; if (y < 0.4) { r.s = 2; r.d0 = 0; r.y0 = 0; if (r.gap > r.acc * 0.5) { r.s = 0; r.bad++; } else if (r.acc < 0.12) r.s = 0; } }
    if (r.s === 2) { r.d0 += dt; r.sweetT += dt; if (reel) { r.y0 += dt; r.reelT += dt; } if ((r.d0 >= 0.14 && y >= 0.5) || r.d0 >= 0.45 || (r.d0 >= 0.2 && y < -0.5)) { r.last = m.t; if (r.y0 >= (r.d0 * 0.35) / wide(r.w)) { r.hit = 0; r.q++; S.pullQ += 0.5; S.vibK = 0.6; S.emit({ k: 'beat', i: r.q - 1, grade: r.y0 >= r.d0 * 0.7 ? 'perfect' : 'good' }); } else r.bad++; r.s = y >= 0.5 ? 1 : 3; r.acc = 0; r.gap = 0; } }
    if (r.s === 3 && y >= 0.5) { r.s = 1; r.acc = 0; r.gap = 0; }
    r.ok = (y >= 0.4 && !reel) || (reel && (r.s === 2 || m.t - r.last < 0.3)) || m.t < 0.15; // 落竿那一下收线才算数，平着竿死绞不算 b.hold = S.pullQ === 0; b.vk = true; b.vkk = 4; b.vert = r.s === 1 ? 0.9 : -0.25; b.anim = r.real.anim; b.pull = (0.72 + 0.12 * bump((m.t % 1.2) / 1.2)) * r.k; b.slip = r.ok ? 0.98 : 0.94 + 0.24 * jab((m.t - 0.9) % 2.4, 0, 0.8); b.stuck = !r.ok; // 不应对也只是一阵一阵地拽，不会一直绷在断线上 m.need = r.s === 1 && r.acc > 0.18 ? [0, -1] : r.s === 2 || r.s === 3 ? (r.s === 3 || r.d0 > 0.2 ? [0, 1] : [0, -1]) : [0, 1];
    m.progress = clamp(r.q / r.n); const frac = r.reelT / Math.max(0.05, r.sweetT);
    if (r.q >= r.n) return frac >= lax(0.75, r.w) && r.bad === 0 ? 'perfect' : 'good'; if (m.t < m.dur) return 0; return r.q >= Math.ceil(r.n * 0.6) ? 'good' : 'miss';
  },
};
