// 弦、鱼、船的运动。弦是带阻尼的弹簧，沿弦方向隐式求解，任何步长与输入都稳定；鱼的速度始终连续。
import { clamp, damp, smooth, wrapPi } from '../../core/math';
import { CD, K, MINL, REEL, TIP, noteOf } from './kit';
import type { Sim } from './sim';

/** 各体型级每单位张力把船拖动的速度 m/s */
const TOW = [0, 0, 0.05, 0.1, 0.25, 0.9, 1.3, 1.9, 2.4, 2.8, 3];

/** 线长变化率：放为正，收为负 */
function lineRate(S: Sim): number {
  const { b, inp, st, T } = S; if (S.stun > 0) return 0;
  if (inp.give && b.even) return REEL * inp.amt! * b.rate; // 定音时收放一样慢，才调得准
  if (inp.give) return inp.amt! * (1.6 + clamp((T - 0.2) * 40, 0, 18)) * b.rate;
  if (!inp.reel || (b.stuck && T > 0.8)) return 0;
  let v = REEL * (b.even ? 1 : st.reel) * (S.state.phase === 'broken' ? 3 : 1) * inp.amt! * b.rate * clamp((1.25 - T) / 0.85, 0, 1.4);
  if (T < 0.35 && S.state.phase !== 'broken') v *= 1 + 3 * (1 - T / 0.35); // 空线好摇，冲船时追得上
  return -Math.min(v, 15);
}

export function physics(S: Sim, dt: number) {
  const s = S.state, f = s.fish, l = s.line, bt = s.boat, { b, st, inp } = S, tier = f.inst.tier, len = f.inst.len;
  const rl = s.rod.lean, kl = 1 - Math.exp(-14 * dt); rl[0] += (inp.lean[0] - rl[0]) * kl; rl[1] += (inp.lean[1] - rl[1]) * kl;
  // ── 船 ──
  if (!S.helm) {
    const w = TOW[tier]! * S.T * (S.anchorT > 0 ? 0 : 1) / Math.max(0.3, st.tow), kv = 1 - Math.exp(-1.3 * dt), wd = S.setup.env.windDir, ws = 0.018 * S.setup.env.wind;
    S.bvx += (S.hx * w - Math.sin(wd) * ws - S.bvx) * kv; S.bvz += (S.hz * w - Math.cos(wd) * ws - S.bvz) * kv;
    const beta = Math.atan2(-S.hx, -S.hz), d = wrapPi(beta - bt.yaw); S.byr = damp(S.byr, S.dh > 3.5 ? clamp(d * 1.4, -0.55, 0.55) : 0, 3, dt); bt.steer = damp(bt.steer, 0, 4, dt);
  }
  if (S.thrust) { const p = S.thrust * dt * 2; S.bvx -= Math.sin(bt.yaw) * p; S.bvz -= Math.cos(bt.yaw) * p; S.thrust = Math.abs(S.thrust) < 0.05 ? 0 : S.thrust * Math.exp(-2 * dt); }
  bt.yaw = wrapPi(bt.yaw + S.byr * dt);
  let nx = bt.x + S.bvx * dt, nz = bt.z + S.bvz * dt;
  if (S.setup.depthAt && S.bvx * S.bvx + S.bvz * S.bvz > 0.04 && (S.shoreT -= dt) <= 0) { S.shoreT = 0.12; const v = Math.hypot(S.bvx, S.bvz), q = 2.5 / v; S.aground = S.setup.depthAt(nx + S.bvx * q, nz + S.bvz * q) < 0.7; }
  if (S.aground) { S.bvx *= 0.86; S.bvz *= 0.86; nx = bt.x + S.bvx * dt * 0.3; nz = bt.z + S.bvz * dt * 0.3; if (Math.hypot(S.bvx, S.bvz) < 0.05) S.aground = false; }
  bt.x = nx; bt.z = nz; bt.speed = Math.hypot(S.bvx, S.bvz); bt.towed = bt.speed > 1.2;
  const beamPull = Math.sin(bt.yaw - Math.atan2(-S.hx, -S.hz)); // >0 鱼在右舷，右舷被拉低
  S.rollV += ((-beamPull * S.T * 0.2 - bt.roll) * 9 - S.rollV * 3) * dt; bt.roll = clamp(bt.roll + S.rollV * dt, -0.7, 0.7);
  // ── 沿弦坐标系 ──
  let dx = f.x - bt.x, dz = f.z - bt.z, dh = Math.hypot(dx, dz); if (dh > 0.05) { S.hx = dx / dh; S.hz = dz / dh; }
  const hx = S.hx, hz = S.hz, dy = f.y - TIP, D = Math.max(0.3, Math.hypot(dh, dy)), hh = dh / D, dn = dy / D;
  let ur = f.vx * hx + f.vz * hz, ul = -f.vx * hz + f.vz * hx, vy = f.vy;
  const el = Math.pow(st.elastic, 0.6), k = K / el, cd = CD * el, off = rl[1] * 0.45 + Math.abs(rl[0]) * 0.15, e = D + off - l.out;
  const minL = b.hold ? 0.5 : MINL; // 它扒住不动时，贴着船也绞得紧，否则弦强越高越挑不动洞里的鱼
  let Ld = lineRate(S); if ((l.out <= minL && Ld < 0) || (l.out >= l.max && Ld > 0)) Ld = 0; S.reelV = Ld < 0 ? damp(S.reelV, Ld, 18, dt) : Ld; Ld = S.reelV; if (Ld < 0 && l.out <= minL) Ld = S.reelV = 0;
  const ub = (S.bvx * hx + S.bvz * hz) * hh, slow = S.slow;
  const kt = 1 - Math.exp(-b.agil * dt); let T = 0;
  if (b.cmd >= 0) { // 拖舟：张力由脚本给，鱼按世界航向跑
    f.vx += (b.kx * slow - f.vx) * kt; f.vz += (b.kz * slow - f.vz) * kt; vy += (b.vert - vy) * kt; T = damp(S.T, b.cmd, 9, dt); ur = f.vx * hx + f.vz * hz; ul = -f.vx * hz + f.vz * hx;
  } else {
    ul += (b.lat * slow - ul) * kt;
    const M = 0.016 + 0.0016 * tier; let a1: number, u0: number, v0: number, a2: number;
    if (b.hold) { u0 = ur * Math.exp(-7 * dt); v0 = b.vk ? vy + (b.vert - vy) * (1 - Math.exp(-b.vkk * dt)) : vy * Math.exp(-7 * dt); a1 = a2 = 0; }
    else {
      const c = b.drag, den = 1 / (1 + (c * dt) / M); // 水平：M u' = pull + c(−inb) − c u − T·hh
      const pull = b.pull * S.force; u0 = b.inb > 0 ? ur + (-b.inb * slow - ur) * (1 - Math.exp(-8 * dt)) : (ur + (dt / M) * pull * hh * slow) * den; a1 = b.inb > 0 ? 0 : (dt / M) * hh * den;
      if (b.air) { v0 = vy; a2 = 0; } // 腾空走抛物线，弦拉不动它的高度
      else if (b.vk) { v0 = vy + (b.vert - vy) * (1 - Math.exp(-b.vkk * dt)); a2 = 0; }
      else { const dv = 1 / (1 + b.agil * dt); v0 = (vy + dt * b.agil * b.vert * slow + (dt / M) * pull * dn * 0.5) * dv; a2 = (dt / M) * dn * 0.5 * dv; }
    }
    // T = k(e + dt·rate) + cd·rate，rate = R0 − T·Q
    const R0 = hh * u0 + dn * v0 - ub - Ld, Q = hh * a1 + dn * a2, stretch = e + dt * R0;
    T = stretch > 0 ? Math.max(0, (k * stretch + cd * R0) / (1 + (k * dt + cd) * Q)) : 0;
    ur = u0 - T * a1; vy = v0 - T * a2;
    const r0 = 1.3 + 0.32 * Math.min(len, 30); if (dh < r0 && f.y > -3 - len * 0.2 && !b.air) { const out = Math.min(3, (r0 - dh) * 2.5); if (ur < out) ur = damp(ur, out, 24, dt); b.slip = Math.min(b.slip, S.inp.reel ? 1 : 0.85); } // 不从船身里穿过去。把它顶开的是船，不是它在使劲，轮子得让线：不然大鱼贴着船，两手都松着也会绷断
  }
  if (S.pullQ || S.pullV) { // 外力拉近推远：有个加速过程，不瞬移
    S.pullV = damp(S.pullV, clamp(S.pullQ * 7, -12, 12), 11, dt); if (S.pullV > 0 && dh <= 2.2) S.pullV = S.pullQ = 0; const q = S.pullV * dt; S.pullQ -= q; if (Math.abs(S.pullQ) < 2e-3 && Math.abs(S.pullV) < 0.05) S.pullQ = S.pullV = 0; ur -= S.pullV; Ld -= S.pullV; S.pulled = S.pullV;
  } else S.pulled = 0;
  // ── 竖向边界：软限位，不穿底不出水 ──
  const lo = S.lo, hi = S.hi;
  if (b.air) { vy -= b.grav * dt; } else { if (vy < (lo - f.y) * 5) vy = damp(vy, (lo - f.y) * 5, 30, dt); if (!b.vk && vy > (hi - f.y) * 6) vy = damp(vy, (hi - f.y) * 6, 22, dt); }
  if (S.shoal > 0) { S.shoal -= dt; if (ur > 0) ur *= 0.9; }
  ur = clamp(ur, -40, 40); ul = clamp(ul, -40, 40); vy = clamp(vy, -30, 30);
  if (b.cmd < 0) { f.vx = hx * ur - hz * ul; f.vz = hz * ur + hx * ul; } else if (S.pulled) { f.vx -= hx * S.pulled; f.vz -= hz * S.pulled; } f.vy = vy; // 拖舟时速度按世界系存，外力也得先减后还，否则越拉越远
  f.x += f.vx * dt; f.z += f.vz * dt; f.y += (vy + (b.air ? b.grav * dt * 0.5 : 0)) * dt; if (S.pulled) { f.vx += hx * S.pulled; f.vz += hz * S.pulled; }
  // ── 弦 ──
  dx = f.x - bt.x; dz = f.z - bt.z; dh = Math.hypot(dx, dz); const D1 = Math.max(0.3, Math.hypot(dh, f.y - TIP)); S.dh = dh;
  let L = b.cmd >= 0 ? D1 + off - T / k : l.out + Ld * dt;
  if (S.prot && T > 0.98) { T = 0.98; L = Math.max(L, D1 + off - 0.98 / k); } else if (T > b.slip) { T = b.slip; L = Math.max(L, D1 + off - b.slip / k); } // 泄力：轮子打滑
  L = clamp(L, minL * 0.9, Math.min(D1 + off + 2.5, Math.max(l.max, 1))); if (L < D1 + off - 1.6 / k) L = D1 + off - 1.6 / k;
  S.T = T; l.reelSpeed = damp(l.reelSpeed, b.cmd >= 0 ? (l.out - L) / dt : -Ld, 20, dt); l.out = L; l.dist = D1;
  S.jolt *= Math.exp(-6 * dt); let show = T + S.jolt / el + S.weedT; if (show > 0.8) show = 0.8 + (show - 0.8) * S.soft; show = S.modTension(show); if (S.prot) show = Math.min(show, 0.98);
  l.tension = clamp(damp(l.tension, show, 32, dt), 0, 2);
  s.rod.bend = damp(s.rod.bend, clamp(l.tension * 0.8 + Math.max(0, rl[1]) * 0.1, 0, 1.2), 14, dt);
  // ── 朝向：头指着想去的地方，不是被拉去的地方 ──
  const inbound = b.inb > 0, fo = Number.isNaN(b.fo) ? (inbound ? -b.inb : Math.max(0.4, b.pull * 2.4)) : b.fo, fl = Number.isNaN(b.fl) ? b.lat : b.fl;
  const wx = b.cmd >= 0 ? b.kx : hx * fo - hz * fl, wz = b.cmd >= 0 ? b.kz : hz * fo + hx * fl;
  let yr = 0; if (wx * wx + wz * wz > 1e-4 && !(b.hold && Number.isNaN(b.fo))) yr = clamp(wrapPi(Math.atan2(-wx, -wz) - f.yaw) * 5, -b.turn, b.turn) * (slow * 1.1) / (1 + 0.05 * len);
  S.yawR = damp(S.yawR, yr, 9, dt); f.yaw = wrapPi(f.yaw + S.yawR * dt);
  if (b.spin) f.roll += b.spin * dt; else { const g = b.roll + clamp(S.yawR * 0.2, -0.65, 0.65); f.roll = damp(f.roll, g + 6.283185307 * Math.round((f.roll - g) / 6.283185307), 4.5, dt); if (Math.abs(f.roll) > 6.3) f.roll = wrapPi(f.roll); }
  // ── 弦音与震动 ──
  const vt = clamp(0.06 + 0.3 * l.tension * l.tension + S.vibK, 0, 1); S.vibK *= Math.exp(-5 * dt); l.vib = damp(l.vib, S.vibF >= 0 ? S.vibF : vt, 12, dt); S.vibF = -1; l.note = noteOf(l.tension);
  // ── 镜头朝向：限速，发动时更慢，贴近时不动 ──
  const lim = (S.run?.h.lock && S.run.m.phase === 'act' ? 0.35 : 1.15) * smooth(3.6, 6.5, dh); S.viewR = damp(S.viewR, clamp(wrapPi(Math.atan2(-dx, -dz) - s.viewYaw) * 2.6, -lim, lim), 7, dt); if (Math.abs(S.viewR) > lim) S.viewR = Math.sign(S.viewR) * lim;
  s.viewYaw = wrapPi(s.viewYaw + S.viewR * dt);
}

/** 每 0.1 秒采一次水深，平滑成鱼的活动上下界 */
export function sounding(S: Sim, dt: number) {
  const f = S.state.fish, len = f.inst.len;
  if ((S.floorT -= dt) <= 0) { S.floorT = 0.1; const g = S.setup.depthAt; if (g) { const d = g(f.x + f.vx * 0.25, f.z + f.vz * 0.25); if (Number.isFinite(d)) { S.floorTo = Math.max(0.6, d); if (d < 1 + len * 0.15) { S.shoal = 0.3; } } } }
  S.floor = damp(S.floor, S.floorTo, 3, dt);
  S.lo = Math.min(-0.5, -S.floor + 0.25 + Math.min(len * 0.12, S.floor * 0.3)); S.hi = Math.max(S.lo + 0.2, -(0.12 + 0.09 * Math.min(len, 8)));
}
