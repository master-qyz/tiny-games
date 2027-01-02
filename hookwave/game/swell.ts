// 长浪的形状：规则与画面共用同一个式子，船才不会悬在浪上或埋进浪里。
import { smooth } from '../src/core/math';
import type { Swell } from './api';
/** 长浪在这一点把海面抬多高。走着的浪从半长七成二开始往两头矮下去。守在原地的浪墙一直高到头，头上收成一个圆头；几段墙挨着的地方取最高的那个，不往上加：第二道浪是三段接起来的，这样拐角上才没有豁口。海面着色器里写着同一个式子 */
export function swellAt(list: readonly Swell[], x: number, z: number): number {
  let h = 0, wall = 0; for (const q of list) { if (q.h < 0.02) continue; const dx = x - q.x, dz = z - q.z, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), d = dx * fx + dz * fz; if (Math.abs(d) > q.w * 2.6) continue; const a = Math.abs(-dx * fz + dz * fx); if (q.wall) { const o = Math.max(0, a - q.half); wall = Math.max(wall, q.h * Math.exp(-(d * d + o * o) / (q.w * q.w))); } else h += q.h * Math.exp(-((d / q.w) ** 2)) * smooth(q.half, q.half * 0.72, a); }
  return h + wall;
}
/** 浪过来时，漂在水面上的东西（沫、碎光、沙丁）顺着它走的方向被带出去几米：浪脊到了带得最远，过去以后慢慢退回来。浪高的几倍、身后退得多慢（每个浪厚退掉的指数）。海面着色器里写着同一个式子，改一边必须改另一边。浪墙守在原地不走，不带：带了那一条水面就永远是歪的 */
export const CARRY = { far: 1.5, back: 0.26 } as const;
export function swellCarry(list: readonly Swell[], x: number, z: number, out: { x: number; z: number }) {
  out.x = out.z = 0; for (const q of list) { if (q.h < 0.05 || q.wall) continue; const dx = x - q.x, dz = z - q.z, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), s = (dx * fx + dz * fz) / q.w; if (s > 2.6 || s < -12) continue; const a = Math.abs(-dx * fz + dz * fx); if (a > q.half) continue; const k = CARRY.far * q.h * (s > 0 ? Math.exp(-1.1 * s * s) : Math.exp(CARRY.back * s) * smooth(-12, -8, s)) * smooth(q.half, q.half * 0.72, a); out.x += fx * k; out.z += fz * k; }
  return out;
}
