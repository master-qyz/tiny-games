// 瞄准时海面上的记号：一只半透明的影子漂顺着方向越走越远，身后留下一串越来越疏的小点。不画圈（圈留给接鱼），不写字。只读规则。
import { clamp, damp, dampAngle, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { SeaState } from './api';
import { D, LEAST, type Dabs } from './float';
import { G } from './spec';

/** 小点各离船多远：头一颗出了船头，往后每颗隔得比上一颗更开 */
const DOTS = (() => { const a = [3.4]; let g = 1.35; while (a[a.length - 1]! < 58) { a.push(a[a.length - 1]! + g); g *= 1.24; } return a; })();
export class Aim {
  private k = 0; /** 离船多远、朝哪：跟着规则走，抹掉慢动作和不匀的帧里那点抖 */ private far = 0; private yaw = 0; private on = false; /** 底下正好有鱼影几成 */ private hit = 0; private t = 0; /** 从哪儿起、漂飞过去多远了：落了水就停在最后那一刻，收尾时不闪回来 */ private x0 = 0; private z0 = 0; private past = 0;
  constructor(private st: Stage, private dabs: Dabs) {}
  reset() { this.k = this.hit = 0; this.on = false; }
  place(s: SeaState, f: FrameInfo) {
    const c = s.cast, dt = f.dt, b = s.boat, on = c.phase === 'charge', fly = c.phase === 'fly'; this.t += dt; if (on && !this.on) { this.far = c.far; this.yaw = c.yaw; } this.on = on;
    if (on) { this.far = damp(this.far, c.far, 24, dt); this.yaw = dampAngle(this.yaw, c.yaw, 20, dt); let near = 0; for (const q of s.fish) if (q.mood === 'roam' && q.show > 0.4) near = Math.max(near, smooth(G.cast.slow + 1, G.cast.slow - 1.5, Math.hypot(q.x - c.x, q.z - c.z))); this.hit = damp(this.hit, near, 12, dt); }
    this.k = damp(this.k, on || (fly && c.t < 0.86) ? 1 : 0, on ? 18 : 14, dt); if (this.k < 0.02) return; const st = this.st, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); if (on || fly) { this.x0 = fly ? c.x - fx * this.far : b.x; this.z0 = fly ? c.z - fz * this.far : b.z; this.past = fly ? c.t * this.far : 0; } const { x0, z0, past } = this; // 漂飞到哪儿，哪儿的小点就收掉
    for (let i = 0; i < DOTS.length; i++) { const d = DOTS[i]!, a = this.k * smooth(0.6, 2.2, this.far - d) * smooth(past - 1, past + 1.5, d) * (0.62 + 0.33 * (i / DOTS.length)); if (a < 0.02) continue; const x = x0 + fx * d, z = z0 + fz * d, y = st.seaAt(x, z) + 0.06, r = Math.max(0.15, 2.9 * this.dabs.per(x, y, z)); this.dabs.add(D.dot, x, y, z, r * (0.6 + 0.4 * smooth(0.6, 2.2, this.far - d)), 0, 1, 0, a, y); }
    const full = on && c.k >= 1 ? 1 : 0, x = x0 + fx * this.far, z = z0 + fz * this.far, y = st.seaAt(x, z), tr = 0.05 * full * Math.sin(this.t * 52), H = Math.max(1.05, (LEAST + 14) * this.dabs.per(x, y, z)) * (1 + 0.16 * this.hit) * (0.55 + 0.45 * smooth(0, 1, this.k)), lean = 0.13 * Math.sin(this.t * 2.6) + tr;
    this.dabs.add(D.ghost, x, y + 0.1 * H * (0.5 + 0.5 * Math.sin(this.t * 3.4)), z, H, clamp(lean, -0.4, 0.4), 1, tr, this.k * (0.82 + 0.18 * this.hit), -99);
  }
}
