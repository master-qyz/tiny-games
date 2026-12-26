// 合：它在前兆里唱一遍，你照着拍子顿一遍。定：把弦调到它唱的那个音上稳住。
import { clamp } from '../../../core/math';
import { TAIL, bump, gradeAt, type Handler } from '../kit';
/** 两次有效顿至少隔 0.4 秒，拍子留点余地 */
const MIN = 0.5;
export const rhythm: Handler = {
  tech: 'rhythm',
  setup(S, r) {
    const n = Math.max(2, Math.round(r.p.n ?? 4)), beat = 60 / (r.p.bpm ?? 100), mo = S.state.fish.sp.motif, bs = mo.beats.length ? mo.beats : [1], ns = mo.notes.length ? mo.notes : [0], demo: { at: number; note: number }[] = []; let t = 0;
    // 节奏来自它自己的动机：同一手法，每种鱼的拍子都不一样
    for (let i = 0; demo.length < n && i < 64; i++) { const j = i % bs.length; if (!demo.length || t - demo[demo.length - 1]!.at >= MIN - 1e-6) demo.push({ at: t, note: ns[j % ns.length]! }); t += Math.min(1.1, Math.max(0.25, bs[j]! * beat)) * (r.real.id === 'drum' ? 1 - 0.018 * i : 1); if (!(t - demo[demo.length - 1]!.at >= MIN - 1e-6)) t = Math.max(t, 0); }
    const span = demo[n - 1]!.at; r.gap = MIN; for (let i = 1; i < n; i++) r.gap = Math.min(r.gap + (i === 1 ? 9 : 0), demo[i]!.at - demo[i - 1]!.at);
    const lead = 0.25, off = r.p.off ? 0.5 * Math.min(0.6, r.gap) : 0; for (const d of demo) d.at += lead; r.m.tell = Math.max(r.m.tell, lead + span + 0.55); r.m.demo = demo; r.d0 = off; r.n = n; r.side = 1;
    r.m.beats = demo.map((d) => ({ at: d.at - lead + 0.45 + off })); r.m.dur = r.m.beats[n - 1]!.at + 0.3; r.q = 0; r.s = 0;
  },
  tell(S, r) { const b = S.b, d = r.m.demo![r.s]; b.pull = 0.42; b.lat = 0.4; if (d && r.m.t >= d.at) { S.emit({ k: 'sing', i: r.s, note: d.note, demo: true }); S.vibK = 0.6; r.s++; } b.roll = 0; },
  prep: (S, r) => !S.inp.reel && !S.inp.give && r.m.t > 0.25,
  begin(_S, r) { r.m.window = Math.min(0.15 * r.w, r.gap * 0.42); r.m.dur = r.m.beats![r.n - 1]!.at + r.m.window + TAIL + 0.02; r.s = 0; },
  act(S, r) {
    const { m } = r, b = S.b, B = m.beats!, lat = S.setup.latency ?? 0; while (r.q < r.n && m.t - lat > B[r.q]!.at + m.window + TAIL) { B[r.q]!.hit ??= 'miss'; if (B[r.q]!.hit === 'miss') { r.bad++; S.emit({ k: 'beat', i: r.q, grade: 'miss' }); } r.q++; }
    if (r.s < r.n && m.t >= B[r.s]!.at - r.d0) { S.emit({ k: 'sing', i: r.s, note: m.demo![r.s]!.note }); r.last = m.t; r.s++; } m.hitAt = B[Math.min(r.q, r.n - 1)]!.at;
    r.ok = r.okT >= r.bad; b.pull = (0.5 + 0.3 * bump((m.t - r.last) / 0.3)) * (r.ok ? 0.85 : 1.25); b.lat = 0.5; b.drag = 0.14; m.progress = r.okT / r.n; if (r.q < r.n) return 0;
    const q = r.okT / r.n; return q >= 0.8 - 1e-6 ? 'perfect' : q >= 0.5 ? 'good' : 'miss';
  },
  strike(S, r, at) {
    const m = r.m, B = m.beats!, t = at - (S.setup.latency ?? 0); let k = -1, bd = 9; for (let i = r.q; i < r.n; i++) if (!B[i]!.hit) { const d = Math.abs(t - B[i]!.at); if (d < bd) { bd = d; k = i; } }
    if (k < 0 || bd > r.gap * 0.6) return false; const g = gradeAt(t - B[k]!.at, m.window); B[k]!.hit = g; S.emit({ k: 'beat', i: k, grade: g }); if (g === 'miss') { r.bad++; return false; } r.okT++; S.vibK = 0.8; return true; // 按早了也算这一拍的，抢了就没了
  },
};
const SPAN: [number, number] = [0.3, 0.82];
export const tune: Handler = {
  tech: 'tune',
  setup(S, r) { r.n = Math.max(1, Math.round(r.p.targets ?? 1)); r.gap = r.p.hold ?? 1.4; r.q = 0; r.side = S.rng.chance(0.5) ? 1 : -1; r.m.beats = undefined; pick(S, r); r.m.dur = Math.max(r.m.dur, r.n * (r.gap + 1.3)); },
  tell(S, r) { const b = S.b; b.pull = 0.45; b.lat = 0; b.vert = 0; b.fo = 1; if (r.m.t > 0.25 && !r.free) { r.free = true; sing(S, r); } },
  prep: (S, r) => Math.abs(S.state.line.tension - r.m.target!) <= r.m.tol! * 1.3,
  begin(S, r) { r.free = false; r.m.tol = (r.p.tol ?? 0.09) * clamp(r.w, 0.7, 1.7); r.bad = 0; r.t0 = 0; void S; },
  act(S, r, dt) {
    const { m, p } = r, b = S.b, d = Math.abs(S.state.line.tension - m.target!); b.hold = true; b.rate = 0.5; b.even = true; b.anim = r.real.anim; b.vert = 0;
    if (p.drift) { m.target! += r.side * p.drift * dt * 0.5; if (m.target! > SPAN[1] || m.target! < SPAN[0]) { r.side = -r.side as 1 | -1; m.target = clamp(m.target!, SPAN[0], SPAN[1]); } }
    const tol = m.tol!; if (d <= tol) { r.okT += dt; r.t0 += dt; r.free = true; } else if (r.free && d > tol * 1.25) { r.free = false; if (r.t0 > 0.06) r.bad++; r.t0 = 0; }
    r.ok = d <= tol * 3 || m.t < 0.5; S.vibF = clamp(1 - d / 0.4) * 0.8 + 0.1; m.progress = clamp((r.q + r.okT / r.gap) / r.n); // 越接近，弦颤得越厉害
    if (r.okT >= r.gap) { S.emit({ k: 'beat', i: r.q, grade: r.bad ? 'good' : 'perfect' }); r.q++; r.okT = 0; r.t0 = 0; r.free = false; if (r.q >= r.n) return r.bad ? 'good' : 'perfect'; pick(S, r); sing(S, r); }
    if (m.t < m.dur) return 0; return r.n > 1 && r.q >= Math.ceil(r.n * 0.6) ? 'good' : r.n === 1 && r.okT >= r.gap * 0.8 ? 'good' : 'miss';
  },
};
/** 挑一个离眼下弦音够远的目标，不让人站着就过 */
function pick(S: import('../sim').Sim, r: import('../kit').Run) { const T = S.state.line.tension, a = clamp(r.m.target ?? T, 0, 1); let x = 0.55; for (let i = 0; i < 8; i++) { x = S.rng.range(SPAN[0] + 0.04, SPAN[1] - 0.04); if (Math.abs(x - T) > 0.16 && Math.abs(x - a) > 0.13) break; } r.m.target = x; r.m.tol ??= r.p.tol ?? 0.09; }
/** 张力换算成五声音级，供音频唱出来 */
const sing = (S: import('../sim').Sim, r: import('../kit').Run) => S.emit({ k: 'sing', i: r.q, note: Math.round(((r.m.target! * 24 - 12) / 12) * 5) });
