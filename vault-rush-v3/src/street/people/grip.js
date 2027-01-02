// 手够东西：把世界里的一个点算成肩膀、胳膊肘该转多少，写回姿势表的前八格。只在 Person.grip 挂上东西的时候算，平时不花时间。
import { clamp } from '../../core/util.js';
import { shrug } from '../../art/castSkin.js';
import { I } from './acts.js';

const { sin, cos, atan2, acos, asin, hypot } = Math;
/** c 姿势；at { x y z yaw s }；spec { scale bulk }；s 左手 1、右手 -1；p 要握住的点 */
function arm(c, at, spec, s, p) {
  const F = spec.frame, UP = F ? F.up : .2, DOWN = s < 0 && F?.right ? F.abs[22] - F.right[1] : F ? F.low : .255, K = spec.scale * at.s, a = sin(at.yaw), b = cos(at.yaw), dx = (p.x - at.x) / K, dz = (p.z - at.z) / K, lean = c[I.lean], x = dx * b - dz * a; let y = (p.y - at.y) / K - c[I.hop] - ((F ? F.hip : .56) - c[I.crouch] + c[I.tip] * .05), z = dx * a + dz * b;
  // 顺着胯、胸两节把腰弯的那点角度倒回去
  for (const [r, up] of [[lean * .35, F ? F.chest : .18], [lean * .65, F ? F.sh : .25]]) { const m = cos(r), n = sin(r), y0 = y; y = y0 * m + z * n - up; z = z * m - y0 * n; }
  // 肩、肘、拳心不在一根竖线上。先扣掉肩的前后偏移，再把两截骨头各自的倾角算进去。
  if (F) {
    const i = s > 0 ? 0 : 4, A = F.abs, palm = s < 0 && F.right || F.palm, u = A[14] - A[11], v = palm[2] - A[14], U = hypot(UP, u), D = hypot(DOWN, v), X = Math.abs(palm[0]) - F.arm;
    z -= A[11]; let lift = 0;
    for (let j = 0; j < 4; j++) {
      const side = x * s - F.arm + F.root.in * lift, h = y - F.root.up * lift;
      const e = Math.max(0, acos(clamp((side * side + h * h + z * z - X * X - U * U - D * D) / (2 * U * D), -1, 1)) + atan2(u, UP) - atan2(v, DOWN));
      const L = UP + DOWN * cos(e) - v * sin(e), Z = u + DOWN * sin(e) + v * cos(e), out = asin(clamp(side / hypot(L, X), -1, 1)) - atan2(X, L);
      const Y = X * sin(out) - L * cos(out);
      c[i] = atan2(h * Z - z * Y, h * Y + z * Z); c[i + 1] = out; c[i + 2] = e; c[i + 3] = 0;
      const next = shrug(-c[i]); if (next === lift) break; lift = next;
    }
    return;
  }
  const side = x - s * (.235 * spec.bulk), l = clamp(hypot(side, y, z), .12, UP + DOWN - .004), e = acos(clamp((l * l - UP * UP - DOWN * DOWN) / (2 * UP * DOWN), -1, 1)), L = UP + DOWN * cos(e), full = hypot(side, y, z) || 1, k = l / full, out = asin(clamp(side * k / L, -1, 1)), i = s > 0 ? 0 : 4;
  c[i] = -(atan2(z, y) - atan2(DOWN * sin(e), -L * cos(out))); if (c[i] < -Math.PI) c[i] += Math.PI * 2; if (c[i] > Math.PI * 1.5) c[i] -= Math.PI * 2; c[i + 1] = s * out; c[i + 2] = e;
}
/** 左右手各握一个点（活的对象就行，每帧现读）；哪只给空的就照原来的姿势 */
export const grip = (L, R) => (c, at, spec) => { if (L) arm(c, at, spec, 1, L); if (R) arm(c, at, spec, -1, R); };
