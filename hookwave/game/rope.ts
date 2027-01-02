// 一根真的绳子：从船到尾巴，碰到立着的柱子就贴着绕上去，绕回来就松开。只算平面几何与长度，不管受力。
import { wrapPi } from '../src/core/math';
import type { Rock, RopeState, Wrap } from './api';

/** 绳子贴着柱子走，离石面留一点 */
const SKIN = 0.18;
export interface End { x: number; y: number; z: number }

/** 从点 p 出发，切着圆走。dir 1 为进入（绳子随后顺着 side 方向绕），-1 为离开 */
const tangent = (px: number, pz: number, c: Rock, side: number, dir: number) => { const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), R = c.r + SKIN; return Math.atan2(dz, dx) + dir * side * Math.acos(Math.min(1, R / Math.max(R, d))); };
const put = (w: Wrap, a: number, end: 0 | 1) => { const R = w.rock.r + SKIN, x = w.rock.x + Math.cos(a) * R, z = w.rock.z + Math.sin(a) * R; if (end) { w.bx = x; w.bz = z; } else { w.ax = x; w.az = z; w.a0 = a; } };

/** 重算每个绕点，补上新碰到的柱子，去掉已经松开的。返回这一步新绕上的柱子（没有为 null）与是否松开过 */
export function lay(r: RopeState, a: End, b: End, rocks: readonly Rock[]): { on: Rock | null; off: boolean } {
  const W = r.wraps, out: { on: Rock | null; off: boolean } = { on: null, off: false };
  settle(W, a, b);
  for (let i = W.length - 1; i >= 0; i--) if (W[i]!.arc < 0) { W.splice(i, 1); out.off = true; }
  if (out.off) settle(W, a, b);
  // 每一段直线都看看有没有穿过别的柱子；一步里最多新绕两根
  for (let pass = 0; pass < 2 && W.length < 6; pass++) {
    let best: { i: number; rock: Rock; side: 1 | -1; t: number } | null = null;
    for (let i = 0; i <= W.length; i++) {
      const p = W[i - 1], q = W[i], x0 = p ? p.bx : a.x, z0 = p ? p.bz : a.z, x1 = q ? q.ax : b.x, z1 = q ? q.az : b.z, dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz; if (l2 < 0.01) continue;
      for (const c of rocks) {
        if (!c.tall || c === p?.rock || c === q?.rock) continue; const t = ((c.x - x0) * dx + (c.z - z0) * dz) / l2; if (t <= 0.01 || t >= 0.99) continue;
        const ex = x0 + dx * t - c.x, ez = z0 + dz * t - c.z; if (ex * ex + ez * ez >= (c.r + SKIN * 0.6) ** 2) continue;
        if (!best || t < best.t) best = { i, rock: c, side: dx * (c.z - z0) - dz * (c.x - x0) > 0 ? 1 : -1, t };
      }
    }
    if (!best) break; W.splice(best.i, 0, { rock: best.rock, side: best.side, arc: 0, ax: 0, az: 0, bx: 0, bz: 0, a0: 0 }); const w = W[best.i]!, p = W[best.i - 1], q = W[best.i + 1];
    put(w, tangent(p ? p.bx : a.x, p ? p.bz : a.z, w.rock, w.side, 1), 0); put(w, tangent(q ? q.ax : b.x, q ? q.az : b.z, w.rock, w.side, -1), 1); settle(W, a, b); if (w.arc < 0) w.arc = 0; out.on = best.rock;
  }
  r.span = measure(W, a, b); return out;
}
function settle(W: Wrap[], a: End, b: End) {
  for (let n = 0; n < (W.length > 1 ? 4 : 1); n++) for (let i = 0; i < W.length; i++) { const w = W[i]!, p = W[i - 1], q = W[i + 1]; put(w, tangent(p ? p.bx : a.x, p ? p.bz : a.z, w.rock, w.side, 1), 0); const a1 = tangent(q ? q.ax : b.x, q ? q.az : b.z, w.rock, w.side, -1); put(w, a1, 1); if (n === 0 || W.length > 1) w.arc += wrapPi(w.side * (a1 - w.a0) - w.arc); }
}
function measure(W: Wrap[], a: End, b: End) {
  if (!W.length) return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); let s = Math.hypot(W[0]!.ax - a.x, W[0]!.az - a.z);
  for (let i = 0; i < W.length; i++) { const w = W[i]!, q = W[i + 1]; s += (w.rock.r + SKIN) * w.arc + Math.hypot((q ? q.ax : b.x) - w.bx, (q ? q.az : b.z) - w.bz); } return s;
}
/** 绳子在两头各朝哪儿拽（单位向量，三维）。船那头、尾巴那头 */
export function pulls(r: RopeState, a: End, b: End, A: End, B: End) {
  const f = r.wraps[0], l = r.wraps[r.wraps.length - 1], set = (o: End, x: number, y: number, z: number) => { const d = Math.hypot(x, y, z) || 1; o.x = x / d; o.y = y / d; o.z = z / d; };
  if (f && l) { set(A, f.ax - a.x, 0, f.az - a.z); set(B, l.bx - b.x, 0.4 - b.y, l.bz - b.z); } else { set(A, b.x - a.x, b.y - a.y, b.z - a.z); set(B, a.x - b.x, a.y - b.y, a.z - b.z); }
}
export const turns = (r: RopeState) => r.wraps.reduce((s, w) => s + w.arc, 0);
