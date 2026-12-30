// 抢食：一把捞得太多，血腥味把附近的大鱼全招来了。那一片水面开锅，几条背鳍划着水从四面往里冲，十几秒里慢慢平下去。只读规则的状态。
import { TAU, clamp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import { P, WHITE, rnd, rr } from '../ride/splash';
import type { SeaState } from './api';
import { HUE } from './fishes-coat';
import { M, type Marks } from './fishes-marks';
import type { Wakes } from './wakes';
import type { Fx } from './fx';
import { G } from './spec';

/** 只露一片鳍的影子鱼：真冲过来的那几条另有真身 */
interface Fin { x: number; z: number; yaw: number; v: number; t: number; T: number; h: number; wait: number }
const R = 11;
export class Boil {
  private x = 0; private z = 0; private k = 0; private tick = 0; private fins: Fin[] = Array.from({ length: 5 }, (_, i) => ({ x: 0, z: 0, yaw: 0, v: 9, t: 9, T: 1, h: 1, wait: i * 0.35 }));
  constructor(private st: Stage, private fx: Fx, private marks: Marks, private wakes: Wakes) {}
  reset() { this.k = 0; for (const f of this.fins) f.t = 9; }
  /** 刚招来的那一下 */
  start(x: number, z: number) { const st = this.st; this.x = x; this.z = z; this.fx.pops.add({ x, y: st.seaAt(x, z) + 0.06, z, kind: P.shock, flat: true, r0: 2, r1: R + 5, life: 1.1, w: 0.34, al: 0.9, up: 0.5 }); this.fx.swells.ring(x, z, 0.5, 8, 1.5); for (let i = 0; i < 6; i++) this.pop(1); this.fins.forEach((f, i) => { f.t = 9; f.wait = 0.2 + i * 0.4; }); }
  /** 随便一处冒一股：碎白、水珠、一串泡 */
  private pop(k: number) { const st = this.st, a = rnd() * TAU, r = R * 0.85 * Math.sqrt(rnd()), x = this.x + Math.cos(a) * r, z = this.z + Math.sin(a) * r, c = 1 - r / (R * 1.1); this.fx.spray.toss(x, z, 3 + 5 * k * c, { R: 0.3, out: 2 + 1.5 * k, up: 2.4 + 3.6 * k * c, r: 0.09 + 0.07 * k }); st.ocean.foam(x, z, 0.9 + 1.1 * k * c, 0.35 + 0.4 * k); if (rnd() < 0.35) st.ocean.disturb(x, z, 0.8, 0.35 * k); if (rnd() < 0.34 * k) this.fx.spray.hit(x, z, 0.9 + 1.5 * k * c, { n: 7, quiet: true, tall: 1.2 }); }
  place(s: SeaState, f: FrameInfo) {
    const q = s.frenzy, on = q ? smooth(0, G.frenzy.t * 0.75, q.t) * smooth(0, 0.6, G.frenzy.t - q.t) * 0.85 + 0.15 : 0; if (q) { this.x = q.x; this.z = q.z; } this.k += (on - this.k) * (1 - Math.exp(-2.5 * f.dt)); const k = this.k, st = this.st, b = s.boat; if (k < 0.03 || Math.hypot(this.x - b.x, this.z - b.z) > 90) return;
    this.marks.add(M.boil, this.x, this.z, R * 1.25, R * 1.25, 0, smooth(0.03, 0.25, k) * (0.4 + 0.6 * k), k, 0, 0, 0.3); if ((this.tick += f.dt) > 0.07) { this.tick = 0; if (rnd() < 0.35 + 0.65 * k) this.pop(k); }
    for (let i = 0; i < this.fins.length; i++) { // 越往后来得越少
      const p = this.fins[i]!; if (p.t >= p.T) { if (!q || q.t < 1.5 || (p.wait -= f.dt) > 0 || i > 5 * k + 0.6) continue; const a = rnd() * TAU, r = rr(16, 22), x = this.x + Math.cos(a) * r, z = this.z + Math.sin(a) * r; p.wait = 0.15; if (Math.hypot(x - b.x, z - b.z) < 6 || s.rocks.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 6 || Math.hypot(c.x - (x + this.x) / 2, c.z - (z + this.z) / 2) < c.r + 5)) continue; p.x = x; p.z = z; p.yaw = Math.atan2(Math.cos(a), Math.sin(a)) + rr(-0.25, 0.25); p.v = rr(8.5, 12); p.t = 0; p.T = (r - 2) / p.v; p.h = rr(0.85, 1.35); p.wait = rr(0.3, 0.9) + (1 - k) * 1.6; }
      p.t += f.dt; const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), u = p.t / p.T, al = smooth(0, 0.18, u) * (1 - smooth(0.86, 1, u)), w = 0.12 * Math.sin(p.t * 9 + i); p.x += (fx - fz * w) * p.v * f.dt; p.z += (fz + fx * w) * p.v * f.dt; if (al > 0.03) this.wakes.step(-20 - i, p.x, p.z, (fx - fz * w) * p.v, (fz + fx * w) * p.v, al, 0.3); this.marks.add(M.fin, p.x, p.z, 0.8 * p.h, 1.5 * p.h * al, p.yaw + w, clamp(al * 1.5), 0, 0, 0, 0.15);
      if (rnd() < f.dt * 14) { this.fx.spray.drip(p.x, st.seaAt(p.x, p.z) + 0.2, p.z, 1, fx * p.v * 0.7, 2.6, fz * p.v * 0.7, 2); st.ocean.foam(p.x - fx * 0.8, p.z - fz * 0.8, 0.6, 0.4); }
      if (p.t >= p.T) { this.fx.spray.toss(p.x, p.z, 9, { R: 0.3, out: 3.5, up: 5.5, r: 0.15 }); this.fx.pops.add({ x: p.x, y: st.seaAt(p.x, p.z) + 0.5, z: p.z, kind: P.spark, r0: 0.9, r1: 0.1, life: 0.3, a: WHITE, b: HUE.plain, up: 1 }); }
    }
  }
}
