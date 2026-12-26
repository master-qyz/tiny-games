// 等口：影子绕过来试探，几次假咬之后弦音一沉，那一下才是真的。
import { clamp } from '../../core/math';
import { oneRod } from './fish';
import { setAnim } from './kit';
import type { Grade } from './api';
import type { Sim } from './sim';

/** 真咬之后：先手、咬稳、钩浅的时限（秒，未乘宽松度） */
const SHARP = 0.34, SURE = 0.75, LATE = 1.35;
export function biteInit(S: Sim) {
  const s = S.state, f = s.fish, r = S.rng, sp = f.sp, cun = sp.stat.cunning ?? 1, k = 1 / clamp(S.st.bite, 0.4, 3), n = clamp(Math.floor(r.range(0, 2.2) * cun + (f.inst.mood === 'jing' ? 0.8 : 0) + (f.inst.mood === 'lie' ? -0.8 : 0)), 0, 3), t: number[] = [];
  let at = r.range(0.7, 1.4) * k; for (let i = 0; i < n; i++) { t.push(at); at += r.range(0.55, 1.05) * Math.max(0.7, k); } S.bite.times = t; S.bite.i = 0; S.bite.ang = r.range(0, 6.28);
  s.bite = { t: 0, state: 'wait', nibbles: 0, takeAt: at + r.range(0.1, 0.5), motif: sp.motif }; const d = 5 + f.inst.len; f.x += Math.cos(S.bite.ang) * d; f.z += Math.sin(S.bite.ang) * d; f.anim = 'swim';
}
export function biteStep(S: Sim, dt: number) {
  const s = S.state, q = s.bite!, f = s.fish, B = S.bite, h = S.setup.hook, b = S.b, w = (S.setup.assist ?? 1) * Math.min(1.5, S.st.window); q.t += dt;
  if (q.state === 'miss') { b.pull = 0.8; b.drag = 0.12; b.fo = 3; if (q.t > q.takeAt + 1) S.end(B.perfect === -1 ? 'spooked' : 'left'); return; }
  const near = q.state === 'take' ? 0.1 : B.i > 0 || q.t > q.takeAt - 0.4 ? 0.9 : clamp(1 - q.t / Math.max(0.4, B.times[0] ?? q.takeAt)) * 5 + 1; B.ang += dt * 0.9;
  const tx = h.x + Math.cos(B.ang) * (near + f.inst.len * 0.5), tz = h.z + Math.sin(B.ang) * (near + f.inst.len * 0.5), ty = Math.max(S.lo, -h.depth), v = q.state === 'take' ? 6 : 2.6;
  b.cmd = q.state === 'take' ? 0.5 + 0.2 * Math.sin(q.t * 20) : 0.1; b.agil = 5; b.turn = 6; b.kx = clamp((tx - f.x) * 2.2, -v, v); b.kz = clamp((tz - f.z) * 2.2, -v, v); b.vert = clamp((ty - f.y) * 2, -3, 3); if (q.state === 'take') { b.vert = -1.4; b.kx = -Math.sin(f.yaw) * 1.2; b.kz = -Math.cos(f.yaw) * 1.2; }
  if (B.i < B.times.length && q.t >= B.times[B.i]!) { B.i++; q.nibbles++; q.state = 'nibble'; S.vibK = 0.35 + 0.15 * S.rng.next(); S.T = 0.3; setAnim(S, 'open', true); S.emit({ k: 'bite', state: 'nibble' }); }
  else if (q.state !== 'take' && q.t >= q.takeAt) { q.takeAt = q.t; q.state = 'take'; S.vibK = 1; setAnim(S, 'open', true); S.emit({ k: 'bite', state: 'take' }); }
  else if (q.state === 'take' && q.t - q.takeAt > LATE * w) { q.state = 'miss'; q.takeAt = q.t; S.emit({ k: 'bite', state: 'gone' }); }
  b.anim = f.anim === 'open' && f.animT < 0.45 ? 'open' : 'swim';
}
export function biteStrike(S: Sim, age: number) {
  const s = S.state, q = s.bite; if (!q || q.state === 'miss') return; const w = (S.setup.assist ?? 1) * Math.min(1.5, S.st.window);
  if (q.state === 'wait') { q.takeAt += 0.5; S.emit({ k: 'strike', hit: false, power: 0 }); return; } // 还没动静就提竿：影子只是愣一下
  if (q.state === 'nibble') { q.state = 'miss'; q.takeAt = q.t; S.bite.perfect = -1; S.emit({ k: 'bite', state: 'early' }); return; }
  const d = q.t - q.takeAt - age, g: Grade = d <= SHARP * w ? 'perfect' : d <= SURE * w ? 'good' : 'miss'; S.emit({ k: 'bite', state: g === 'perfect' ? 'perfect' : g === 'good' ? 'hooked' : 'late' });
  S.beginFight(g); if (g === 'perfect' && oneRod(s.fish.inst, S.g, S.setup.known ?? 0)) S.flyUp(); S.emit({ k: 'strike', hit: true, power: 1 });
}
