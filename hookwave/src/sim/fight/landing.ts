// 最后一搏：它在船边做最后几次挣扎，每次收圈到底顿一下，然后出水上船。慌了也能上来，只是不好看。
import { clamp, damp } from '../../core/math';
import { TAIL, ease, setAnim } from './kit';
import type { Sim } from './sim';

export function landStart(S: Sim, auto: boolean) {
  const s = S.state, f = s.fish, t = f.inst.tier, L = S.land; s.phase = 'landing'; delete s.broken; delete s.move; delete s.hint; S.run = null; s.chain.ready = false; s.chain.hold = 0; s.line.hook = Math.min(60, s.line.hook);
  L.miss = 0; L.perf = true; L.lift = -1; L.auto = auto; const need = auto ? 0 : t <= 3 ? 1 : t <= 6 ? 2 : 3; s.landing = { t: auto ? 0 : -0.35, dur: auto ? 0.01 : t <= 2 ? 0.75 : 0.95, hits: 0, need, window: 0.24 * clamp(S.st.window * (S.setup.assist ?? 1), 0.6, 2) }; L.win = s.landing.window!;
  if (!auto) S.time(0.55, 0.5); S.emit({ k: 'landing' }); S.ctxs.fire0('landing'); setAnim(S, 'shake', true); if (auto) lift(S);
}
export function landStep(S: Sim, dt: number) {
  const s = S.state, q = s.landing!, f = s.fish, b = S.b, L = S.land; q.t += dt;
  if (L.lift >= 0) { // 提上船：六级以下走一道弧线落进舱里，更大的靠到船舷
    L.lift += dt; const T = f.inst.tier <= 6 ? 0.75 : 0.9, k = clamp(L.lift / T), by = f.inst.tier <= 6; b.anim = by ? 'leap' : 'limp'; b.air = true; b.grav = 0; b.cmd = 0.6 - 0.3 * k; const side = by ? 0 : 1.6 + f.inst.len * 0.18, tx = s.boat.x + S.hx * side, tz = s.boat.z + S.hz * side;
    const e = ease(k), x = L.x + (tx - L.x) * e, z = L.z + (tz - L.z) * e, y = L.y * (1 - e) + (by ? 0.7 : -0.25) * e + (by ? 4 * (0.8 + 0.2 * f.inst.len) * e * (1 - e) : 0); b.kx = (x - f.x) / dt; b.kz = (z - f.z) / dt; b.agil = 1e4; b.vert = clamp((y - f.y) / dt, -30, 30); b.roll = by ? 0 : 1.4;
    if (L.lift >= T + 0.25) { const perfect = L.perf && !L.miss; if (perfect) S.addQuality(8); S.emit({ k: 'landed', perfect }); S.end('landed'); } return;
  }
  // 绕着船头打转，圈越收越紧
  const c = Math.sin(q.t * 3.2 + q.hits * 2) * 1.6, close = clamp(q.t / q.dur); b.pull = 0.3 + 0.3 * close; b.lat = c + (L.miss ? 1.5 : 0); b.vert = clamp((-0.5 - f.y) * 2, -2, 3); b.anim = 'shake'; b.fl = c; b.fo = 0.5; b.roll = 0.6 * c; S.vibK = Math.max(S.vibK, 0.3 * close);
  if (S.dh > 6 + f.inst.len * 0.4) S.pullQ = Math.max(S.pullQ, 0.45);
  if (q.t > q.dur + L.win + TAIL) fail(S);
}
export function landStrike(S: Sim, age: number) {
  const s = S.state, q = s.landing; if (!q || S.land.lift >= 0) return; const d = q.t - age - q.dur; if (q.t < 0) return; if (d < -S.land.win) { if (q.t > q.dur * 0.25) fail(S); return; }
  const pf = Math.abs(d) <= S.land.win * 0.3; if (!pf) S.land.perf = false; S.emit({ k: 'beat', i: q.hits, grade: pf ? 'perfect' : 'good' }); S.emit({ k: 'strike', hit: true, power: 1 }); q.hits++; q.t = -0.3; q.dur = 0.95 - 0.1 * q.hits; S.vibK = 1; S.emit({ k: 'splash', size: 0.8, x: s.fish.x, z: s.fish.z }); if (q.hits >= q.need) lift(S);
}
function fail(S: Sim) {
  const s = S.state, q = s.landing!; S.land.miss++; S.land.perf = false; S.emit({ k: 'beat', i: q.hits, grade: 'miss' }); S.addQuality(-5); S.unhook(9 / S.st.hook); S.pullQ -= 2.5; S.emit({ k: 'splash', size: 1.2, x: s.fish.x, z: s.fish.z }); q.t = -0.5; q.dur = 1.05;
  if (S.land.miss >= 3) { q.hits = q.need; lift(S); } // 折腾三回，它也没劲了
}
function lift(S: Sim) { const f = S.state.fish, L = S.land; L.lift = 0; L.x = f.x; L.z = f.z; L.y = f.y; S.pullQ = 0; S.time(0.45, 0.6); setAnim(S, f.inst.tier <= 6 ? 'leap' : 'limp', true); S.emit({ k: 'jump', size: clamp(0.4 + f.inst.len * 0.2, 0.4, 3) }); S.emit({ k: 'splash', size: clamp(0.4 + f.inst.len * 0.25, 0.4, 4), x: f.x, z: f.z }); void damp; }
