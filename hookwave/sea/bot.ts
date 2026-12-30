// 自动玩：几种不同的开法，用来量「换种办法是不是真有不同结果」，也能替真人把整套走一遍。只看画面上看得见的东西。
import { clamp, wrapPi } from '../src/core/math';
import type { FishState, SeaInput, SeaState } from './api';
import { GATE, K, at, uv } from './map';

/** 对付钩上的鱼：matador 等它冲过来擦身急转；pillar 绕柱子；wave 骑浪往上拔；pull 死拽着往反方向开；follow 跟在后头；idle 不动 */
export type Fight = 'matador' | 'pillar' | 'wave' | 'pull' | 'follow' | 'idle';
/** 引鱼：still 开过去停下来等；drag 直着拖；hop 让饵跳；swing 来回急转把饵甩出去；reel 一直收着 */
export type Lure = 'still' | 'drag' | 'hop' | 'swing' | 'reel';
const dir = (x: number, z: number, k = 1): { x: number; y: number } => { const l = Math.hypot(x, z) || 1, c = Math.cos(K), s = Math.sin(K); return { x: ((c * x - s * z) / l) * k, y: ((-s * x - c * z) / l) * k }; };
const fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a);

export class SeaBot {
  /** 反应慢多少秒 */ react = 0.22; /** 斗牛：还差几秒撞上时急转 */ late = 1.3; private q: { t: number; i: SeaInput }[] = []; private side = 1; private run = 0; /** 几时钩上的 */ private met = 0; private who = 0; private out: SeaInput = { x: 0, y: 0, reel: false };
  constructor(public o: { fight?: Fight; lure?: Lure; react?: number } = {}) { if (o.react !== undefined) this.react = o.react; }
  play(s: SeaState): SeaInput {
    const i = this.think(s); this.q.push({ t: s.t, i }); while (this.q.length > 1 && this.q[1]!.t <= s.t - this.react) this.q.shift(); this.out = this.q[0]!.t <= s.t - this.react ? this.q[0]!.i : this.out; return this.out;
  }
  private think(s: SeaState): SeaInput { const f = s.hooked; if (!f) return this.lure(s); return f.kind === 'mako' ? this.shark(s, f) : this.mahi(s, f); }
  /** 右手：只看线。红了、快红了就松，垂下来了就收；不红不松就照旧 */
  static hand(s: SeaState) { const f = s.hooked, g = s.tug; if (!f || f.mood === 'belly' || f.mood === 'flip' || g.slack > 0.5) return true; if (g.heat > 0.8 || g.strain > 0.12) return false; return g.heat < 0.45 && g.strain < 0.3 ? true : s.rope.reeling; }
  /** 开到某处 */
  static go(s: SeaState, x: number, z: number, k = 1) { return dir(x - s.boat.x, z - s.boat.z, k); }
  lure(s: SeaState): SeaInput {
    const b = s.boat, L = this.o.lure ?? 'swing', want = L === 'hop' ? 'mahi' : 'mako'; let best: FishState | null = null, bd = 1e9; for (const f of s.fish) { if (f.kind !== want || f.mood === 'gone' || f.big) continue; const d = Math.hypot(f.x - b.x, f.z - b.z); if (d < bd) { bd = d; best = f; } }
    let p = { x: 0, y: 1 }; if (L === 'still') return { ...(s.rope.tail === 'bait' && s.t > 3 ? { x: 0, y: 0 } : this.clear(s, p)), reel: false }; if (best) { const dx = best.x - b.x, dz = best.z - b.z; if (bd > 24) p = dir(dx, dz); else { const a = Math.atan2(-dx, -dz) + this.side * 1.45; p = dir(fx(a), fz(a), 0.85); } } // 绕着它兜圈
    const w = s.t % 2.6; if (L === 'swing' && bd < 26) { const a = Math.atan2(-b.vx, -b.vz) + (w < 1.3 ? 1.3 : -1.3); p = dir(fx(a), fz(a)); } const reel = L === 'reel' ? true : L === 'hop' ? s.t % 1.1 < 0.18 && bd < 26 : false; return { ...this.clear(s, p), reel };
  }
  mahi(s: SeaState, f: FishState): SeaInput {
    const b = s.boat; if (f.mood === 'leap') { const t = Math.max(0.05, f.landT), dx = f.landX - b.x, dz = f.landZ - b.z, d = Math.hypot(dx, dz); return { ...(d < 1.2 ? { x: 0, y: 0 } : dir(dx, dz, clamp(d / t / 9))), reel: SeaBot.hand(s) }; }
    if (f.mood === 'belly') return { ...dir(f.x - b.x, f.z - b.z, 0.8), reel: true }; const tx = f.x + f.vx * 0.8, tz = f.z + f.vz * 0.8; return { ...dir(tx - b.x, tz - b.z), reel: SeaBot.hand(s) };
  }
  shark(s: SeaState, f: FishState): SeaInput {
    if (this.who !== f.id) { this.who = f.id; this.met = s.t; } const b = s.boat, F = this.o.fight ?? 'matador', dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz), hv = Math.atan2(-f.vx, -f.vz); if (f.mood === 'belly' || f.mood === 'flip') return { ...dir(dx, dz, d > 4 ? 0.7 : 0), reel: true }; if (F === 'idle') return { x: 0, y: 0, reel: false };
    if (f.deed === 'sink' || f.deed === 'lurk' || f.deed === 'rise') { const v = b.speed > 2 ? { x: b.vx, z: b.vz } : { x: -dx, z: -dz }, up = f.deed === 'rise'; if (!up) this.run = Math.atan2(-v.x, -v.z) + 1.6 * this.side; return { ...this.clear(s, up ? dir(fx(this.run), fz(this.run)) : dir(v.x, v.z)), reel: SeaBot.hand(s) }; } // 它在船底下：先往前开，见了圈就往旁边拐
    if (F === 'pull') return { ...this.clear(s, dir(-dx, -dz)), reel: true }; if (F === 'follow') return { ...dir(dx, dz), reel: SeaBot.hand(s) };
    if (F === 'wave') { const q = s.swells.reduce<{ x: number; z: number; d: number; yaw: number } | null>((a, w) => { const e = (b.x - w.x) * fx(w.yaw) + (b.z - w.z) * fz(w.yaw); return w.h > 1 && e < 2 && (!a || e > a.d) ? { x: w.x, z: w.z, d: e, yaw: w.yaw } : a; }, null), u = uv(b.x, b.z); const p = u.u > -46 || u.u < -98 || u.v < -60 ? at(-72, -40) : q ? { x: b.x + fx(q.yaw) * 20, z: b.z + fz(q.yaw) * 20 } : at(-72, -10); return { ...SeaBot.go(s, p.x, p.z), reel: SeaBot.hand(s) }; }
    if (F === 'pillar') { let c = s.rocks[0]!, e = 1e9; for (const r of s.rocks) { const u = uv(r.x, r.z).u; if (!r.tall || u < 15) continue; const g = Math.hypot(r.x - (b.x + f.x) / 2, r.z - (b.z + f.z) / 2); if (g < e) { e = g; c = r; } } const a = Math.atan2(f.x - c.x, f.z - c.z), t = a + Math.PI + 0.5 * this.side, px = c.x + Math.sin(t) * (c.r + 7), pz = c.z + Math.cos(t) * (c.r + 7); return { ...this.clear(s, SeaBot.go(s, px, pz)), reel: s.rope.wraps.length > 0 || SeaBot.hand(s) }; }
    // 斗牛：它掉头时横着开起来，等它冲到跟前再往旁边急转，一过去就背着它使劲
    if (f.deed === 'charge') { const tc = d / Math.max(4, ((f.vx - b.vx) * -dx + (f.vz - b.vz) * -dz) / d), a = tc < this.late ? hv + this.side * 1.55 : Math.atan2(dx, dz); return { ...dir(fx(a), fz(a)), reel: SeaBot.hand(s) }; }
    if (f.deed === 'veer') return { ...dir(-dx, -dz), reel: SeaBot.hand(s) }; // 假动作：先别急，背着它开，等它真冲
    if (f.deed === 'turn' || f.deed === 'burst') { this.side = (fx(b.yaw) * -dz + fz(b.yaw) * dx) > 0 ? 1 : -1; const a = Math.atan2(dx, dz); this.run = a; return { ...dir(fx(a), fz(a)), reel: SeaBot.hand(s) }; }
    // 它往外逃：往旁边带，把它的头扳过来；线太紧就顺着它追一截
    const k = s.tug.heat > 0.72 ? 0.9 : 0.15; return { ...dir(dx * k - dz * this.side, dz * k + dx * this.side, f.surge ? 1 : 0.4), reel: SeaBot.hand(s) };
  }
  /** 拖小船：挂上以后往水道外使劲，松一下、冲一下 */
  tug(s: SeaState): SeaInput { const k = s.skiff, o = { x: fx(GATE.out), z: fz(GATE.out) }; if (s.rope.tail === 'skiff') { const w = s.t % 2.8, out = w > 0.95; return { ...dir(o.x * (out ? 1 : -1), o.z * (out ? 1 : -1), out ? 1 : 0.5), reel: false }; } const p = { x: k.x + o.x * 6, z: k.z + o.z * 6 }; return { ...this.clear(s, SeaBot.go(s, p.x, p.z)), reel: false }; }
  /** 眼前有石头就往边上让 */
  clear(s: SeaState, p: { x: number; y: number }) { const b = s.boat, c = Math.cos(K), n = Math.sin(K), wx = c * p.x - n * p.y, wz = -n * p.x - c * p.y; let ox = wx, oz = wz; for (const r of s.rocks) { const dx = r.x - b.x, dz = r.z - b.z, d = Math.hypot(dx, dz) - r.r; if (d > 9 || dx * wx + dz * wz < 0) continue; const side = wx * dz - wz * dx > 0 ? -1 : 1, k = 1.6 * (1 - d / 9); ox += side * -wz * k; oz += side * wx * k; } const l = Math.hypot(p.x, p.y); return l < 0.05 ? p : dir(ox, oz, l); }
}
export const turnTo = (a: number, b: number) => wrapPi(b - a);
