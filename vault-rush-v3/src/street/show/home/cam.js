// 演出里会跟着东西走的镜头：每帧把机位往目标上靠一点。固定机位还用 cam.to。
import { dampAngle, lerp } from '../../../core/util.js';
import { solve } from '../../cam.js';

const KEYS = ['x', 'y', 'z', 'pitch', 'd', 'fov', 'ox', 'oy'];
/** 往 shot 靠：rate 越大跟得越紧，0 直接切过去。shot 可以每帧改 look 里的数再传进来，是同一个对象就行 */
export function glide(cam, shot, dt, rate = 2.2) {
  const p = solve(shot, cam.W, cam.H, cam.rect || undefined); if (cam.tw) { const t = cam.tw; cam.tw = null; t.ok?.(); } cam.shot = shot; const c = cam.cur; if (!c || !rate || cam.still) { cam.cur = p; cam._put(); return; }
  const k = 1 - Math.exp(-rate * dt); for (const n of KEYS) c[n] = lerp(c[n], p[n], k); c.yaw = dampAngle(c.yaw, p.yaw, rate, dt);
}
/** 一串机位照进度插着走：list [[进度, 机位], …]，结果写进 out（同一个对象） */
export function along(list, u, out) {
  let i = 0; while (i < list.length - 2 && u > list[i + 1][0]) i++; const [a, A] = list[i], [b, B] = list[i + 1], q = Math.min(1, Math.max(0, (u - a) / (b - a || 1))), k = q * q * (3 - 2 * q);
  for (const n of ['yaw', 'pitch', 'fov', 'w', 'h']) out[n] = lerp(A[n], B[n], k); out.look ||= [0, 0, 0]; for (let j = 0; j < 3; j++) out.look[j] = lerp(A.look[j], B.look[j], k); if (A.tall && B.tall) { out.tall ||= {}; for (const n of ['fov', 'w', 'h']) out.tall[n] = lerp(A.tall[n], B.tall[n], k); const P = A.tall.look || A.look, Q = B.tall.look || B.look, o = (out.tall.look ||= [0, 0, 0]); for (let j = 0; j < 3; j++) o[j] = lerp(P[j], Q[j], k); } return out;
}
