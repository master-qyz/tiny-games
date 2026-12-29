// 抛物线：从肩上到目标怎么飞、路上碰不碰得到墙。只算数，不碰画面；单测直接喂一张地图。
// 锁住车厢的那一下是“算好了才亮金圈”：这里说飞得进，扔出去就一定飞得进。
import { TOSS } from '../../data/tune/toss.js';

export const G = 16; // 与 items.js 一致
/** 几种抛法，越往后越高：[滞空几倍, 落点离车尾多远]。站在墙根底下平着扔会砸墙，就改成高抛 */
export const LOBS = [[1, -0.35], [1.25, -0.35], [1.55, 0.15], [1.9, 0.25], [2.3, 0.25]];
/** 从 o 到 (x, z) 平常飞几秒 */
export const flight = (o, x, z) => TOSS.air + Math.hypot(x - o.x, z - o.z) * TOSS.per;

/** 高 y 的地方，(x, z) 是不是蹭着实心东西。pad：离墙角几米算蹭着 */
export function solidAt(grid, x, y, z, pad) {
  for (const s of grid.near(x, z)) if (s.on && y <= s.h && x > s.x0 - pad && x < s.x1 + pad && z > s.z0 - pad && z < s.z1 + pad) return true;
  return false;
}
/** 站在车身旁边：直着扔进不去，往外鼓一点、拐进车尾。返回一路上往车头方向的加速度，不用拐就是 0 */
export function curlOf(o, c, T, dz) { return o.z > c.z + 1 ? 0 : (-8 * Math.max(TOSS.curl.out, (c.z + dz - o.z) / 4 + 0.9)) / (T * T); }
/** 用 T 秒从 o 飞到车厢口 c（中心 x y z，半径 r），落点再往车尾外挪 dz：路上不碰东西、又正好从口子里进去。men：半路站着的人，从头上过；az 见 curlOf */
export function clearVan(grid, o, c, r, T, dz, men = null, az = 0) {
  const n = 48, ty = c.y - 0.1, tz = c.z + dz, dx = c.x - o.x, dzz = tz - o.z, vz = dzz / T - 0.5 * az * T, vy = (ty - o.y) / T + 0.5 * G * T, top = c.y + r - 0.15, bot = c.y - r + 0.05;
  if (vz + az * T > -0.4) return false; // 到口子那儿得是往车里去的
  for (let i = 1; i <= n + 6; i++) {
    const u = i / n, t = u * T, x = o.x + dx * u, z = o.z + vz * t + 0.5 * az * t * t, y = o.y + vy * t - 0.5 * G * t * t;
    if (z < c.z + 0.6 && vz + az * t < 0 && Math.abs(x - c.x) < r) { if (y < top) return y > bot; continue; } // 到车厢口了：从上沿以下进去才算
    if (i > 3 && solidAt(grid, x, y, z, TOSS.slim)) return false;                               // 头三步还在自己肩膀边上，贴着墙站也不算蹭
    if (men && y < 2.1) for (const g of men) if (g.state !== 'gone' && !(g.stun > 0) && Math.abs(g.x - x) < 0.8 && Math.abs(g.z - z) < 0.8) return false;
  }
  return false;
}
/** 飞到 (x, y, z) 那一点，路上碰不碰墙；快到了的那一截不查（人贴着墙站着也砸得到） */
export function clearTo(grid, o, x, y, z, T, spare = 0.7) {
  const d = Math.hypot(x - o.x, z - o.z), n = Math.max(6, Math.ceil(d / 0.22)), vy = (y - o.y) / T + 0.5 * G * T, stop = d > spare ? 1 - spare / d : 0;
  for (let i = 1; i < n; i++) { const u = i / n; if (u > stop) break; const t = u * T; if (i > 2 && solidAt(grid, o.x + (x - o.x) * u, o.y + vy * t - 0.5 * G * t * t, o.z + (z - o.z) * u, TOSS.slim)) return false; }
  return true;
}
function lobs(grid, o, c, r, T0, power, men, out) {
  const go = (T, dz) => { const az = curlOf(o, c, T, dz); if (!clearVan(grid, o, c, r, T, dz, men, az)) return false; out.T = T; out.dz = dz; out.az = az; return true; };
  if (power > 0.3 && go(T0 * (1 - TOSS.fast * power), LOBS[0][1])) return out; for (const [m, dz] of LOBS) if (go(T0 * m, dz)) return out; return null;
}
/** 往车厢扔用哪一条：蓄得越满越平越快，挡着就越抛越高，都不行返回 null。先找从站着的人头顶过去的，绕不开才从他身上过。flat：平着飞的几成时间。写进 out { T, dz, az } */
export function vanArc(grid, o, c, r, power, men, out, flat = 1) { const T0 = flight(o, c.x, c.z - 0.35) * flat; return (men && lobs(grid, o, c, r, T0, power, men, out)) || lobs(grid, o, c, r, T0, power, null, out); }
const COP = [1, 1.35, 1.75, 2.2];
/** 往人身上扔：平着扔得到就平着扔 */
export function copArc(grid, o, x, y, z, power, out) {
  const T0 = flight(o, x, z) * TOSS.cop * (1 - TOSS.fast * power); for (const m of COP) if (clearTo(grid, o, x, y, z, T0 * m)) { out.T = T0 * m; out.dz = out.az = 0; return out; } return null;
}
/** T 秒从 o 到 (x, y, z) 的初速度，az 是一路上的拐弯 */
export function speed(o, x, y, z, T, v, az = 0) { v.T = T; v.az = az; v.x = (x - o.x) / T; v.z = (z - o.z) / T - 0.5 * az * T; v.y = (y - o.y) / T + 0.5 * G * T; return v; }
