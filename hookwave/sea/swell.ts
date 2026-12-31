// 长浪的形状：规则与画面共用同一个式子，船才不会悬在浪上或埋进浪里。
import { smooth } from '../src/core/math';
import type { Swell } from './api';
/** 长浪在这一点把海面抬多高 */
export function swellAt(list: readonly Swell[], x: number, z: number): number {
  let h = 0; for (const q of list) { if (q.h < 0.02) continue; const dx = x - q.x, dz = z - q.z, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), d = dx * fx + dz * fz; if (Math.abs(d) > q.w * 2.6) continue; const a = Math.abs(-dx * fz + dz * fx); h += q.h * Math.exp(-((d / q.w) ** 2)) * smooth(q.half, q.half * 0.72, a); }
  return h;
}
/** 浪过来时，漂在水面上的东西（沫、碎光、沙丁）顺着它走的方向被带出去几米：浪脊到了带得最远，过去以后慢慢退回来。浪高的几倍、身后退得多慢（每个浪厚退掉的指数）。海面着色器里写着同一个式子，改一边必须改另一边 */
export const CARRY = { far: 1.5, back: 0.26 } as const;
export function swellCarry(list: readonly Swell[], x: number, z: number, out: { x: number; z: number }) {
  out.x = out.z = 0; for (const q of list) { if (q.h < 0.05) continue; const dx = x - q.x, dz = z - q.z, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), s = (dx * fx + dz * fz) / q.w; if (s > 2.6 || s < -12) continue; const a = Math.abs(-dx * fz + dz * fx); if (a > q.half) continue; const k = CARRY.far * q.h * (s > 0 ? Math.exp(-1.1 * s * s) : Math.exp(CARRY.back * s) * smooth(-12, -8, s)) * smooth(q.half, q.half * 0.72, a); out.x += fx * k; out.z += fz * k; }
  return out;
}
