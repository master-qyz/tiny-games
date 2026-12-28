/** 灵兽/掠夺者的位移：外力、重力、水面/虚空/陡坡约束、碰撞推出、避障转向与脱困 */
import { angDiff, clamp, TAU } from '../../../shared/math';
import { pushOut } from '../../../shared/physics';
import { isUnit } from '../../ents';
import { svc } from '../../services';
import type { World } from '../../world';
import { brain, caps, d2, hasSt, playerOf, setAnim, type Caps, type Npc } from './common';
import { clearLine, findPath, solidAt } from './nav';
const G = 22;

/** 脚下高度（含水面漂浮；虚空上飞行单位保持原高度） */
function floorY(w: World, u: Npc, c: Caps, x: number, z: number): number {
  const b = brain(u), t = w.terrain;
  if (c.fly && w.isVoid(x, z)) return b.fy;
  let g = w.ground(x, z, u.y);
  if (t.water !== null && g < t.water) g = Math.max(g, c.fly ? t.water : t.water - u.height * 0.55);
  return b.fy = g;
}
/** 主动行走能否踏入该处 */
function enterable(w: World, u: Npc, c: Caps, x: number, z: number): boolean {
  const half = w.terrain.half - 2; if (Math.abs(x) > half || Math.abs(z) > half) return Math.abs(x) + Math.abs(z) < Math.abs(u.x) + Math.abs(u.z);
  if (c.fly) return true;
  // 平台（冰桥/藤桥）能让陆行单位越过水面与虚空
  const g = w.ground(x, z, u.y);
  if (w.isVoid(x, z) && g <= w.terrain.void! + 0.1) return w.isVoid(u.x, u.z);
  if (!c.aqua && w.isWater(x, z) && g < w.terrain.water! - 0.3) return w.isWater(u.x, u.z);
  const dist = Math.hypot(x - u.x, z - u.z); return g - u.y <= 0.6 + dist * 1.3;
}
/** 陆行单位踏到这里就掉下去了（桥、平台上不算） */
const sheer = (w: World, u: Npc, x: number, z: number) => w.isVoid(x, z) && w.ground(x, z, u.y) <= w.terrain.void! + 0.1;
const bodyR = (u: Npc) => clamp(u.radius, 0.3, 0.9);

/** 推进一步。(hx,hz) 为期望方向单位向量，face 覆盖朝向 */
export function drive(w: World, u: Npc, dt: number, hx: number, hz: number, speed: number, face?: number, rest: Npc['anim'] = 'idle') {
  const b = brain(u), c = caps(u), moving = speed > 0.01 && (hx !== 0 || hz !== 0), ext = Math.abs(u.vx) + Math.abs(u.vz) > 0.05 || u.vy !== 0, lift = hasSt(u, 'float');
  if (u.animLock > 0) u.animLock -= dt;
  const want = face ?? (moving ? Math.atan2(hx, hz) : undefined);
  if (want !== undefined) { const d = angDiff(u.rot, want), m = (u.radius > 1.4 ? 4 : 10) * dt; u.rot = Math.abs(d) <= m ? want : u.rot + Math.sign(d) * m; if (u.rot > Math.PI) u.rot -= TAU; else if (u.rot < -Math.PI) u.rot += TAU; }
  if (!moving && !ext && !lift && !b.sx && !b.sz && ++b.idleN % 20 && b.idleN > 6) { setAnim(u, rest); return; }   // 静止单位每秒只核对一次脚下
  if (moving || ext) b.idleN = 0;
  const sp = moving ? speed * clamp(1 + (u.stats.mods.move ?? 0), 0.15, 2.5) : 0;
  let nx = u.x + (hx * sp + b.sx) * dt, nz = u.z + (hz * sp + b.sz) * dt;
  if (!enterable(w, u, c, nx, nz)) { if (enterable(w, u, c, nx, u.z)) nz = u.z; else if (enterable(w, u, c, u.x, nz)) nx = u.x; else { nx = u.x; nz = u.z; } }
  if (ext) {
    // 外力（击退、牵引、击飞）推不出岛缘：先试着沿岸滑，再不行就停在边上
    if (!c.fly && !sheer(w, u, u.x, u.z) && sheer(w, u, nx + u.vx * dt, nz + u.vz * dt)) { if (!sheer(w, u, nx + u.vx * dt, nz)) u.vz = 0; else { u.vx = 0; if (sheer(w, u, nx, nz + u.vz * dt)) u.vz = 0; } }
    nx += u.vx * dt; nz += u.vz * dt; const k = Math.exp(-(u.vy !== 0 ? 1.2 : 7) * dt); u.vx *= k; u.vz *= k; if (Math.abs(u.vx) + Math.abs(u.vz) < 0.05) u.vx = u.vz = 0;
  }
  if (nx !== u.x || nz !== u.z) {
    const lim = w.terrain.half - 1.5; nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim);
    const o = pushOut(w.cols, nx, nz, u.y, bodyR(u), Math.min(u.height, 2.4)); if (c.fly || !o.hit || !sheer(w, u, o.x, o.z)) { u.x = o.x; u.z = o.z; }   // 也不会被墙挤下去
  }
  const g = floorY(w, u, c, u.x, u.z) + (lift ? 1.8 : 0);
  if (c.fly || lift) {
    const y = g + (lift ? 0 : c.hover); if (u.vy > 0) { u.y += u.vy * dt; u.vy = Math.max(0, u.vy - G * dt); } else { u.vy = 0; u.y += clamp(y - u.y, -7 * dt, 7 * dt); }
  } else if (u.vy !== 0 || u.y > g + 0.45) {
    u.vy -= G * dt; u.y += u.vy * dt; if (u.y <= g) { u.y = g; u.vy = 0; }
    if (w.terrain.void !== null && u.y < w.terrain.void - 6) { u.vy = 0; fallen(w, u); return; }
  } else u.y = g;
  setAnim(u, !moving ? rest : c.fly ? 'fly' : w.isWater(u.x, u.z) && u.y < w.terrain.water! ? 'swim' : speed > 3 ? 'run' : 'walk');
}
/** 脚下的桥散了而坠入虚空：随行回到主人身边（主人也在半空就回他上一处落脚地），牲畜与没在交战的野兽回自己的地盘，其余视为被最后攻击者击败 */
function fallen(w: World, u: Npc) {
  const p = playerOf(w, u); if (p) { [u.x, u.y, u.z] = w.isVoid(p.x, p.z) ? p.safePos : [p.x, p.y, p.z]; return; }
  if (u.kind === 'beast' && (u.mode === 'ranch' || w.time - u.lastHurt > 10) && !w.isVoid(u.home.x, u.home.z)) { u.x = u.home.x; u.z = u.home.z; u.y = w.ground(u.x, u.z); return; }
  svc.hurt(w, u, u.stats.maxHp * 10, { src: w.unit(u.lastHurtBy) ?? null, trueDmg: true }); if (u.hp > 0) { u.hp = 0; svc.unitDied(w, u, w.unit(u.lastHurtBy) ?? null); }
}
function free(w: World, u: Npc, c: Caps, a: number, len: number): boolean {
  const s = Math.sin(a), k = Math.cos(a), r = bodyR(u);
  for (const l of [len * 0.5, len]) { const x = u.x + s * l, z = u.z + k * l; if (!enterable(w, u, c, x, z) || solidAt(w, x, z, u.y + (c.fly ? 0 : 0.1), r * 0.9, Math.min(u.height, 2))) return false; }
  return true;
}
const OFFS = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2, 2.7, -2.7];
/** 避障转向：0.2s 重算一次朝向，优先保持上次绕行侧，避免抖动 */
function steer(w: World, u: Npc, tx: number, tz: number, speed: number) {
  const b = brain(u); if (w.time < b.steerAt) return; b.steerAt = w.time + 0.2;
  const c = caps(u), a = Math.atan2(tx - u.x, tz - u.z), len = Math.min(Math.hypot(tx - u.x, tz - u.z), 1 + bodyR(u) + speed * 0.25);
  for (const o of OFFS) { const h = a + o * b.side; if (free(w, u, c, h, len)) { if (o < 0) b.side = -b.side as 1 | -1; b.heading = h; return; } }
  b.heading = a + Math.PI * (0.6 + w.rng.next() * 0.8);
}
/**
 * 朝目标点移动一步，抵达 stop 距离内返回 true。
 * 直线受阻或原地打转时自动启用寻路；b.stuck 记录连续卡住的秒数，供上层放弃/传送。
 */
export function goTo(w: World, u: Npc, dt: number, tx: number, tz: number, speed: number, stop = 0.6, face?: number): boolean {
  const b = brain(u), d = Math.hypot(tx - u.x, tz - u.z);
  if (d <= stop) { b.stuck = 0; b.path = undefined; drive(w, u, dt, 0, 0, 0, face); return true; }
  if (w.time - b.pt >= 1) {
    const moved = Math.hypot(u.x - b.px, u.z - b.pz), stale = w.time - b.pt > 2; b.px = u.x; b.pz = u.z; b.pt = w.time;
    if (!stale) { if (moved < speed * 0.3 * clamp(1 + (u.stats.mods.move ?? 0), 0.15, 1)) { b.stuck++; b.path = undefined; b.wantPath = 1; b.side = -b.side as 1 | -1; } else b.stuck = Math.max(0, b.stuck - 1); if (!b.path && d > 4 && !clearLine(w, caps(u), u.x, u.z, tx, tz)) b.wantPath = 1; }
  }
  let p = b.path; if (p && Math.hypot(p.tx - tx, p.tz - tz) > Math.max(2.5, d * 0.25)) { b.path = p = undefined; b.wantPath = 1; }
  if (b.wantPath && !p) { const n = findPath(w, caps(u), u.x, u.z, tx, tz); if (n) { b.wantPath = 0; if (n.pts.length) b.path = p = n; } }
  let gx = tx, gz = tz;
  if (p) { while (p.i < p.pts.length && Math.hypot(p.pts[p.i][0] - u.x, p.pts[p.i][1] - u.z) < 0.9) { p.i++; b.steerAt = 0; } if (p.i >= p.pts.length) b.path = undefined; else [gx, gz] = p.pts[p.i]; }
  steer(w, u, gx, gz, speed); drive(w, u, dt, Math.sin(b.heading), Math.cos(b.heading), Math.min(speed, d / dt), face); return false;
}
export const stand = (w: World, u: Npc, dt: number, face?: number, rest?: Npc['anim']) => drive(w, u, dt, 0, 0, 0, face, rest);
/** 远离某点；被堵时沿侧向滑开 */
export function awayFrom(w: World, u: Npc, dt: number, x: number, z: number, speed: number, face?: number) {
  const b = brain(u), dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz) || 1; if (w.time >= b.steerAt) steer(w, u, u.x + dx / d * 6, u.z + dz / d * 6, speed);
  drive(w, u, dt, Math.sin(b.heading), Math.cos(b.heading), speed, face);
}
/** 群体分离：写入 b.sx/sz（低频调用） */
export function separate(w: World, u: Npc) {
  const b = brain(u); b.sx = b.sz = 0; if (u.radius > 1.4) return;
  w.eachUnit(u.x, u.z, u.radius + 1, (e, d) => { if (e === u || (e.kind !== 'beast' && e.kind !== 'raider')) return; const m = u.radius + Math.min(e.radius, 1.6) + 0.15 - d; if (m > 0) { const a = d > 0.01 ? Math.atan2(u.x - e.x, u.z - e.z) : b.seed; b.sx += Math.sin(a) * m * 3; b.sz += Math.cos(a) * m * 3; } });
  const l = Math.hypot(b.sx, b.sz); if (l > 2.5) { b.sx *= 2.5 / l; b.sz *= 2.5 / l; } else if (l < 0.1) b.sx = b.sz = 0;
}
/** 在中心附近找一个可站立的点；找不到返回 undefined */
export function randomSpot(w: World, u: Npc, cx: number, cz: number, r: number): [number, number] | undefined {
  const c = caps(u); for (let i = 0; i < 6; i++) { const a = w.rng.next() * TAU, q = r * Math.sqrt(w.rng.next()), x = cx + Math.sin(a) * q, z = cz + Math.cos(a) * q; if (Math.abs(x) < w.terrain.half - 4 && Math.abs(z) < w.terrain.half - 4 && !w.isVoid(x, z) && (c.aqua || c.fly || !w.isWater(x, z)) && w.terrain.slope(x, z) < 0.75 && !solidAt(w, x, z, w.terrain.height(x, z), 0.5, 1.5)) return [x, z]; }
  return undefined;
}
export const near = (u: Npc, e: { x: number; z: number; radius?: number }, r: number) => d2(u, e) - (e.radius ?? 0) <= r;
