// 长浪的形状：规则与画面共用同一个式子，船才不会悬在浪上或埋进浪里。
import { smooth } from '../src/core/math';
import type { Swell } from './api';
/** 长浪在这一点把海面抬多高 */
export function swellAt(list: readonly Swell[], x: number, z: number): number {
  let h = 0; for (const q of list) { if (q.h < 0.02) continue; const dx = x - q.x, dz = z - q.z, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), d = dx * fx + dz * fz; if (Math.abs(d) > q.w * 2.6) continue; const a = Math.abs(-dx * fz + dz * fx); h += q.h * Math.exp(-((d / q.w) ** 2)) * smooth(q.half, q.half * 0.72, a); }
  return h;
}
