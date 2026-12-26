// 船随浪。采九个点拟合一张贴着船底的水面，弹簧跟过去；再用干舷兜底，任何浪都不会漫过甲板中心，也不会把船抛到天上。
import { clamp, hypot2, smooth } from '../core/math';
import type { RideState, RideWaves } from './api';

export const newRide = (y = 0): RideState => ({ y, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, slam: 0, air: 0, wet: 0 });
/** 采样点：沿船长与船宽的比例 */
const PTS: [number, number, number][] = [[0.5, 0, 1], [0.25, 0, 1], [0, 0, 1.4], [-0.25, 0, 1], [-0.5, 0, 1], [0.2, 0.5, 0.8], [0.2, -0.5, 0.8], [-0.25, 0.5, 0.8], [-0.25, -0.5, 0.8]];
const H = new Float64Array(PTS.length);
/** 船首干舷：船首离静水面的高度，越长的船越高 */
export const freeboard = (len: number) => 0.35 + len * 0.055;
/** 记忆槽位 */
const M = { ty: 0, tp: 1, tr: 2, vty: 3, vtp: 4, vtr: 5, air: 6, cool: 7, x: 8, z: 9, peak: 10 } as const;

/** 二阶弹簧，目标带速度前馈（长涌不滞后）；半隐式子步，dt 再大也稳 */
function spring(p: number, v: number, t: number, vt: number, w: number, z: number, dt: number): [number, number] {
  const n = Math.max(1, Math.ceil(dt * w * 3)), h = dt / n, c = 2 * z * w;
  for (let i = 0; i < n; i++) { v = (v + h * (w * w * (t - (n - 1 - i) * h * vt - p) + c * vt)) / (1 + h * c + h * h * w * w); p += v * h; }
  return [p, v];
}

export const rideWaves: RideWaves = (h, x, z, yaw, len, beam, dt, st) => {
  st.slam = 0; st.wet = 0; if (!(dt > 0)) return; dt = Math.min(dt, 0.1);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), L = len, B = Math.max(beam, len * 0.22); // 窄船按略宽取样，免得碎浪把它晃散
  // 加权最小二乘拟合平面：y0 + 俯仰·s + 横向·c
  let W = 0, y0 = 0, sx = 0, sxx = 0, cxx = 0, sh = 0, ch = 0;
  for (let i = 0; i < PTS.length; i++) { const [a, b, w] = PTS[i]!, s = a * L, c = b * B, q = h(x + fx * s + rx * c, z + fz * s + rz * c); H[i] = Number.isFinite(q) ? q : 0; W += w; y0 += w * H[i]!; sx += w * s; }
  y0 /= W; const ms = sx / W;
  for (let i = 0; i < PTS.length; i++) { const [a, b, w] = PTS[i]!, s = a * L - ms, c = b * B; sxx += w * s * s; cxx += w * c * c; sh += w * s * (H[i]! - y0); ch += w * c * (H[i]! - y0); }
  const kp = sh / sxx, kr = ch / cxx, ty = y0 - kp * ms, tp = clamp(Math.atan(kp), -0.62, 0.62), tr = clamp(Math.atan(kr) * 0.85, -0.5, 0.5); // 水面右高 → 右舷抬起、左舷下沉 → roll>0
  const m = (st.m ??= []), jump = m[M.x] === undefined || hypot2(x - m[M.x]!, z - m[M.z]!) > 4 + 40 * dt;
  if (jump) { st.y = ty; st.pitch = tp; st.roll = tr; st.vy = st.vp = st.vr = 0; m[M.ty] = ty; m[M.tp] = tp; m[M.tr] = tr; m[M.vty] = m[M.vtp] = m[M.vtr] = 0; m[M.air] = 0; m[M.cool] = 0; m[M.peak] = 0; m[M.x] = x; m[M.z] = z; return; }
  m[M.x] = x; m[M.z] = z;
  const wy = clamp(6.4 - len * 0.13, 2.9, 6), wp = clamp(5.6 - len * 0.12, 2.4, 5.2), wr = clamp(4.6 - beam * 0.3, 2, 4.2);
  // 目标的速度只跟低频：长涌靠前馈不滞后，碎浪交给弹簧滤掉
  const vel = (a: number, b: number, t: number, cap: number, w: number) => { const v = clamp((t - m[a]!) / dt, -cap, cap); m[a] = t; return (m[b] = m[b]! + (v - m[b]!) * (1 - Math.exp(-w * 0.55 * dt))); };
  const vty = vel(M.ty, M.vty, ty, 9, wy), vtp = vel(M.tp, M.vtp, tp, 1.4, wp), vtr = vel(M.tr, M.vtr, tr, 1.4, wr);
  // 浮力随吃水差变硬：小起伏软绵绵，快要没顶或腾空时用力拽回来，硬兜底就很少出手。落下时不比自由落体快，巨浪背后船首会悬空
  const fb = freeboard(len), stiff = (e: number) => 1 + 1.6 * Math.min(1.6, (e / fb) * (e / fb)), vy0 = st.vy, vp0 = st.vp, ey = Math.abs(ty - st.y), ep = Math.abs(tp - st.pitch) * L * 0.4;
  [st.y, st.vy] = spring(st.y, st.vy, ty, vty, wy * stiff(ey), 0.95, dt); if (st.vy < vy0 - 13 * dt) { st.y += (vy0 - 13 * dt - st.vy) * dt; st.vy = vy0 - 13 * dt; }
  [st.pitch, st.vp] = spring(st.pitch, st.vp, tp, vtp, wp * stiff(ep), 0.9, dt); const drop = (30 / Math.max(4, len)) * dt; if (st.vp < vp0 - drop) { st.pitch += (vp0 - drop - st.vp) * dt; st.vp = vp0 - drop; }
  [st.roll, st.vr] = spring(st.roll, st.vr, tr, vtr, wr, 0.7, dt);
  st.pitch = clamp(st.pitch, -0.7, 0.7); st.roll = clamp(st.roll, -0.6, 0.6);

  // 兜底：中段五点水面不得高过甲板线；船底不得离开最高的水面太多
  const sp = Math.sin(st.pitch), sr = Math.sin(st.roll); let up = -1e9, top = -1e9;
  for (let i = 1; i < PTS.length; i++) { if (i === 4) continue; const [a, b] = PTS[i]!, hull = st.y + sp * a * L + sr * b * B; up = Math.max(up, H[i]! - hull - fb * 0.8); top = Math.max(top, H[i]! - sp * a * L - sr * b * B); }
  const soft = up + fb * 0.35; if (soft > 0) { const q = Math.max(up, soft * (1 - Math.exp(-7 * dt))); st.y += q; if (st.vy < vty) st.vy += (vty - st.vy) * (up > 0 ? 1 : 1 - Math.exp(-12 * dt)); } // 临近没顶先软推，真要没顶才硬托
  const lid = st.y - top - 0.4 - len * 0.03; if (lid > 0) { const q = 1 - Math.exp(-8 * dt); st.y -= lid * q; if (st.vy > vty) st.vy += (vty - st.vy) * q; }

  // 船首悬空有上限：再高就让船头沉下去，不能像跷跷板
  const cap = 0.35 + len * 0.13, over = st.y + Math.sin(st.pitch) * L * 0.5 - H[0]! - cap; if (over > 0) { st.pitch -= (over / (L * 0.5)) * (1 - Math.exp(-9 * dt)); if (st.vp > vtp) st.vp += (vtp - st.vp) * (1 - Math.exp(-9 * dt)); }

  // 船首：悬空过、落回来、而且落得够快，才算砸水
  const bow = st.y + Math.sin(st.pitch) * L * 0.5, air = bow - H[0]!, vrel = (m[M.air]! - air) / dt; st.air = Math.max(0, air); m[M.cool] = Math.max(0, m[M.cool]! - dt);
  const th = 0.24 + len * 0.026, peak = Math.max(air, m[M.peak]! - dt * 0.6); // m[peak] 记最近的悬空峰值
  if (air < th * 0.3 && m[M.peak]! > th && m[M.cool]! <= 0 && vrel > 0.8) { st.slam = clamp(0.1 + 0.4 * smooth(0.8, 7, vrel) + 0.5 * smooth(th, th * 1.5 + 1.6, m[M.peak]!)); m[M.cool] = 0.8 + 1.3 * st.slam; m[M.peak] = 0; } else m[M.peak] = Math.max(0, peak);
  if (air < -fb * 1.15 && m[M.cool]! <= 0) { st.wet = clamp((-air - fb) / fb + 0.25); m[M.cool] = 1.1; }
  m[M.air] = air;
};
