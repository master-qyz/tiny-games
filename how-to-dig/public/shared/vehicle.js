// 挖掘机的移动物理。服务器权威模拟与客户端预测共用同一份代码。
import { clamp, angDiff } from './rng.js';

export const VEH_R = 1.55;      // 碰撞半径
export const VEH_H = 2.3;       // 车身高度（可以叠罗汉）
export const G_VEH = 21;
const MAX_CLIMB = 1.0;          // 能稳稳开上去的坡度 tan

export function newVehicle(x = 0, y = 0, z = 0) {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, aim: 0,
    ground: true, jcd: 0, stun: 0, float: false, slip: 0, claw: 0,
    speed: 8.5, jump: 9.5, climb: 0,
  };
}

// 参与状态同步与重放的字段
export const VEH_FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'jcd', 'stun', 'speed', 'jump'];

/**
 * inp: {mx, mz: 世界坐标方向的移动 (-1..1), aim: 朝向弧度, jump: bool, slow: 0..1, air: 空中操控系数}
 * others: [{x,y,z,bot}] 其他挖掘机（只读，用于互相顶开/踩头顶）
 * 返回本步发生的事件：{jumped, landed(速度)}
 */
export function stepVehicle(v, inp, dt, terrain, others) {
  const ev = { jumped: false, landed: 0 };
  v.jcd = Math.max(0, v.jcd - dt);
  v.stun = Math.max(0, v.stun - dt);
  v.aim = inp.aim;
  const can = v.stun <= 0;
  let mx = can ? inp.mx : 0, mz = can ? inp.mz : 0;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }

  const depth = terrain.waterDepth(v.x, v.z);
  let g0 = support(terrain, v.x, v.z);
  const surf = g0 + depth;
  v.float = depth > 1.5 && v.y < surf - 0.9;

  let top = v.speed * (inp.slow ? 1 - 0.6 * inp.slow : 1);
  if (depth > 0.5) top *= v.float ? 0.45 : 0.65;

  // 坡度
  const [gx, gz] = terrain.grad(v.x, v.z, 1.1);
  const slope = Math.hypot(gx, gz);
  v.slip = 0;

  const acc = v.ground || v.float ? 34 : 9;
  let tx = mx * top, tz = mz * top;
  const claw = v.claw > 0.8;                           // 顶着陡坡踩油门一会儿，就用铲斗扒着往上爬：永远不会被困在坑里
  if (v.ground && slope > 0.05) {
    const ux = gx / slope, uz = gz / slope;           // 上坡方向
    const up = tx * ux + tz * uz;
    if (up > 0) {
      const f = claw ? clamp(3.2 / (slope * up), 0, 1) : clamp((MAX_CLIMB + 0.35 - slope) / 0.7, 0, 1); // 越陡越没劲
      tx -= ux * up * (1 - f); tz -= uz * up * (1 - f);
    }
    if (slope > MAX_CLIMB && !claw) {                  // 打滑，往下出溜
      v.slip = clamp((slope - MAX_CLIMB) * 1.2, 0, 1);
      const s = Math.min(9, (slope - MAX_CLIMB) * 9);
      tx -= ux * s; tz -= uz * s;
    }
  }
  const dvx = tx - v.vx, dvz = tz - v.vz, dl = Math.hypot(dvx, dvz);
  const fast = Math.hypot(v.vx, v.vz) > top + 2;       // 被炸飞/扔出去时别立刻刹住
  const lim = (v.ground && !fast ? acc : v.float ? 14 : ml > 0.1 ? 9 : 2.5) * (v.stun > 0 && v.ground ? 0.5 : 1) * dt;
  const sc = dl > lim ? lim / dl : 1;
  v.vx += dvx * sc; v.vz += dvz * sc;

  if (ml > 0.1 && can) v.yaw += clamp(angDiff(v.yaw, Math.atan2(mx, mz)), -7 * dt, 7 * dt);

  // 撑臂跳
  if (inp.jump && can && v.jcd <= 0 && (v.ground || v.float)) {
    v.vy = v.jump * (v.float ? 0.8 : 1);
    v.vx += mx * 2.2; v.vz += mz * 2.2;
    v.ground = false; v.jcd = 0.55; ev.jumped = true;
  }

  // 水平移动 + 撞墙
  const px = v.x, pz = v.z;
  let nx = v.x + v.vx * dt, nz = v.z + v.vz * dt;
  const wall = support(terrain, nx, nz) - v.y;
  let blocked = false;
  if (wall > (claw ? 1.1 : 0.55)) {
    blocked = true;
    const [wx, wz] = terrain.grad(nx, nz, 0.9);
    const wl = Math.hypot(wx, wz) || 1, ux = wx / wl, uz = wz / wl;
    const into = v.vx * ux + v.vz * uz;
    if (into > 0) { v.vx -= ux * into; v.vz -= uz * into; }
    nx = v.x + v.vx * dt; nz = v.z + v.vz * dt;
    if (support(terrain, nx, nz) - v.y > (claw ? 1.1 : 0.55)) { nx = v.x; nz = v.z; }
  }
  v.x = nx; v.z = nz;
  // 爬墙计时：油门踩着却几乎没动
  if (ml > 0.4 && can) {
    const moved = ((v.x - px) * mx + (v.z - pz) * mz) / dt;
    if ((blocked || slope > 0.85) && moved < 1.6) v.claw = Math.min(1.6, v.claw + dt);
    else if (v.ground && slope < 0.7) v.claw = Math.max(0, v.claw - dt * 2.5);
  } else v.claw = Math.max(0, v.claw - dt * 4);

  // 互相顶开；踩在别人头上
  let plat = -Infinity;
  if (others) for (const o of others) {
    const dx = v.x - o.x, dz = v.z - o.z, d = Math.hypot(dx, dz), min = VEH_R * 2;
    if (d >= min) continue;
    const dy = v.y - o.y;
    if (dy > VEH_H * 0.6 && v.vy <= 0.5) { if (d < min * 0.75) plat = Math.max(plat, o.y + VEH_H); continue; }
    if (Math.abs(dy) > VEH_H) continue;
    if (o.bot && !v.bot) continue;                     // 小铲挡不住真人：只有它被挤开的份
    const push = (min - d) * (v.bot ? 0.7 : 0.35), ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0;
    v.x += ux * push; v.z += uz * push;
  }

  // 海流把人推回岸
  const r = Math.hypot(v.x, v.z);
  if (r > 68) { const k = (r - 68) * 1.6 * dt; v.vx -= (v.x / r) * k * 6; v.vz -= (v.z / r) * k * 6; }
  if (r > 74) { v.x *= 74 / r; v.z *= 74 / r; }

  // 竖直方向
  g0 = support(terrain, v.x, v.z);
  const floor = Math.max(g0, plat);
  if (v.float) {
    const target = g0 + terrain.waterDepth(v.x, v.z) - 1.25;
    v.vy += (clamp((target - v.y) * 5, -4, 5) - v.vy) * Math.min(1, 5 * dt);
    v.y += v.vy * dt;
    if (v.y < floor) { v.y = floor; v.vy = Math.max(0, v.vy); }
    v.ground = false;
    return ev;
  }
  if (v.ground) {
    // 贴地；冲出坡顶时保留上升速度（飞坡）
    const rise = (floor - v.y) / dt;
    if (floor < v.y - 0.32 || (v.climb - rise > 5 && v.climb > 1.5)) {
      v.ground = false; v.vy = clamp(v.climb * 1.05, -3, 11);
    } else {
      v.climb += (clamp(rise, -12, 11) - v.climb) * 0.45;
      v.y = rise > 14 ? v.y + 14 * dt : floor; v.vy = 0; // 地面突然抬高时平滑顶起
    }
  }
  if (!v.ground) {
    v.vy -= G_VEH * dt;
    v.y += v.vy * dt;
    if (v.y <= floor) {
      if (v.vy < -3) ev.landed = -v.vy;
      v.y = floor; v.vy = 0; v.ground = true; v.climb = 0;
    }
  }
  return ev;
}

// 履带支撑高度：中心与四角的平均，兼顾中心不穿地
export function support(t, x, z) {
  const c = t.height(x, z);
  const m = (t.height(x + 0.8, z + 0.8) + t.height(x - 0.8, z + 0.8) + t.height(x + 0.8, z - 0.8) + t.height(x - 0.8, z - 0.8)) / 4;
  return c * 0.45 + m * 0.55;
}
