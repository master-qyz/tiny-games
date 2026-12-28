/**
 * 移动校验。客户端预测并上报位置，服务器用「距离预算」限速：预算按最大移速随时间累积（上限 1 秒量），
 * 因而容忍网络抖动造成的成批到达，但长期平均速度不会超过上限 ×1.35。位移技能期间(impulseUntil)大幅放宽。
 * 主世界是浮岛：跌出岛外、往下掉满 PLUNGE 秒（或掉到虚空线）就坠入云海，直接死亡，见 death.plunge。
 */
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import type { MoveAnim } from '../../../shared/protocol';
import { ANIM_CODES } from '../../../shared/protocol';
import { PLAYER } from '../../../shared/constants';
import { gameOf, svc } from '../../services';
import { uc } from '../../combat/state';
import { bump, priv } from './priv';
import { plunge } from './death';

export const TOL = 1.35, SLACK = 0.6, IMPULSE_CAP = 32, HOVER_SEC = 2, JUMP_CAP = 2.8, EDGE = 3;
/** 低过离岸处一米后再掉这么久算坠海；连同离岸到掉过一米，整个下坠约一秒半 */
export const PLUNGE = 1.2;
const ANIMS = new Set<string>(['idle', 'walk', 'run', 'jump', 'fall', 'glide', 'swim', 'dodge']);

/** 脚下支撑高度：可站立面，或水面（游泳算有支撑）；岛外什么也托不住，返回虚空线 */
export function support(w: World, x: number, z: number, y: number) { const t = w.terrain, g = w.ground(x, z, y + 0.1), wt = t.water; if (t.void !== null && g <= t.void) return t.void; return wt !== null && g < wt && y <= wt + 0.6 ? Math.max(g, Math.min(y, wt)) : g; }
const correct = (w: World, p: PlayerEnt, force = false) => { const v = priv(p), t = gameOf(p).save.played; if (!force && t - v.corrAt < 0.2) return; v.corrAt = t; gameOf(p).send(p, { m: 'move', x: p.x, y: p.y, z: p.z, why: 'correct' }); };
/** 位移技能开始时一次性放宽预算 */
function impulse(w: World, p: PlayerEnt) { const v = priv(p); if (p.impulseUntil > v.lastImp + 1e-6) { v.lastImp = p.impulseUntil; v.freeUntil = p.impulseUntil + 1.5; v.budget = Math.max(v.budget, IMPULSE_CAP); v.airT = 0; } return w.time < v.freeUntil; }
export function resetMove(p: PlayerEnt) { const v = priv(p); v.lastImp = 0; v.freeUntil = 0; v.budget = 10; v.groundY = p.y; v.airT = 0; v.airY = v.fallY = p.y; v.fallT = 0; p.airborne = 0; }

/** 服务器强制位移（复活、传送石、调试传送） */
export function place(w: World, p: PlayerEnt, x: number, z: number, y?: number) {
  uc(p).dash = undefined;   // 没走完的冲刺按起点推进，不掐掉下一帧就会把人拽回原路
  p.x = x; p.z = z; p.y = y ?? w.ground(x, z); p.vx = p.vy = p.vz = 0; p.impulseUntil = w.time + 0.5; w.reindex(p); resetMove(p); if (!w.isVoid(x, z)) p.safePos = [p.x, p.y, p.z];
  gameOf(p).send(p, { m: 'move', x: p.x, y: p.y, z: p.z, why: 'tp' });
}
export function onMove(w: World, p: PlayerEnt, c: { x: number; y: number; z: number; rot: number; a: MoveAnim; seq: number }) {
  if (p.hp <= 0 || p.downed !== undefined) return; if (![c.x, c.y, c.z, c.rot].every(Number.isFinite)) return;
  if (c.seq > p.lastSeq) p.lastSeq = c.seq; p.rot = Math.atan2(Math.sin(c.rot), Math.cos(c.rot));
  const v = priv(p), free = impulse(w, p), d = Math.hypot(c.x - p.x, c.z - p.z), lim = w.terrain.half + EDGE;
  if (d > v.budget + SLACK || Math.abs(c.x) > lim * 1.2 || Math.abs(c.z) > lim * 1.2) return correct(w, p);
  // 高度：钻地拉回地面；离地过高且无位移技能支撑则拒绝
  const g = support(w, c.x, c.z, c.y); let y = c.y;
  if (y < g) { if (y < g - 1.5 && !w.isVoid(c.x, c.z)) { p.x = c.x; p.z = c.z; p.y = g; w.reindex(p); v.budget -= d; return correct(w, p); } y = g; }
  const air = y > g + 0.35; if (free) v.groundY = Math.max(v.groundY, y); else if (!air) v.groundY = y;
  if (air && !free && y > v.groundY + JUMP_CAP) return correct(w, p);
  v.budget -= d; v.dist += d; if (v.sleeping && Math.hypot(c.x - v.sleeping.x, c.z - v.sleeping.z) > 0.4) v.sleeping = undefined;   // 走上床时按下就寝，收步的那点滑动不算起身
  p.x = c.x; p.y = y; p.z = c.z; p.moveAnim = ANIMS.has(c.a) ? c.a : 'idle'; if (!air) p.airborne = 0; else if (!p.airborne) p.airborne = 1e-3;
  if (p.animLock <= 0) p.anim = v.sleeping ? 'sleep' : ANIM_CODES[Math.max(0, ANIM_CODES.indexOf(p.moveAnim as MoveAnim))];
}
/** 正往下掉时，八米内低处还有没有接得住人的地面（往矮岛上跳的，等它落完） */
const below = (w: World, p: PlayerEnt) => { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 4, r = i < 8 ? 4 : 8, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!w.isVoid(x, z) && w.terrain.height(x, z) < p.y - 1) return true; } return false; };
/** 每 tick：预算恢复、悬空检测、落脚点记录、坠海与边界 */
export function tickMove(w: World, p: PlayerEnt, dt: number) {
  const v = priv(p), free = impulse(w, p), mv = Math.max(0, 1 + (p.stats.mods.move ?? 0));   // 被定身时引擎把 move 置为 -1
  const base = p.moveAnim === 'glide' ? PLAYER.glideSpeed : v.exhausted ? PLAYER.walk : PLAYER.sprint, vmax = base * mv * TOL;
  if (w.time < p.impulseUntil) v.budget = Math.min(IMPULSE_CAP, v.budget + 45 * dt); else v.budget = Math.min(Math.max(vmax, 3), v.budget + vmax * dt);
  if (v.dist >= 10) { bump(p, 'dist', Math.floor(v.dist)); v.dist -= Math.floor(v.dist); }
  const g = support(w, p.x, p.z, p.y), t = w.terrain, sea = t.void !== null && g <= t.void, air = sea || p.y > g + 0.35;
  if (!air) {
    p.airborne = 0; v.airT = 0; v.airY = v.fallY = p.y; v.fallT = 0;
    if (w.game.tickN % 10 === p.id % 10 && Math.abs(p.y - t.height(p.x, p.z)) < 0.6 && !w.isVoid(p.x, p.z) && !w.isWater(p.x, p.z) && t.biome(p.x, p.z) !== 'lava' && Math.abs(p.x) <= t.half && Math.abs(p.z) <= t.half) p.safePos = [p.x, p.y, p.z];
  } else {
    p.airborne += dt;
    // 滑翔也必须持续下降：任意 2 秒窗口内净下降不足 0.5m 视为悬空作弊
    if (free) { v.airT = 0; v.airY = p.y; } else if ((v.airT += dt) >= HOVER_SEC) { if (v.airY - p.y < 0.5) { if (sea) return void unhook(w, p); p.y = g; v.groundY = p.y; correct(w, p, true); } v.airT = 0; v.airY = p.y; }
  }
  if (sea) { if (p.y < v.fallY - 1 && p.moveAnim !== 'glide' && !p.statuses.some(s => s.id === 'feather')) v.fallT += dt; if (p.y <= t.void! + 0.5 || (v.fallT >= PLUNGE && !below(w, p))) return void plunge(w, p); } else v.fallT = 0;
  if ((Math.abs(p.x) > t.half + EDGE || Math.abs(p.z) > t.half + EDGE) && p.hp > 0) { unhook(w, p); svc.toast(p, '界壁将你推了回来', 'bad'); svc.hurt(w, p, p.stats.maxHp * 0.15, { trueDmg: true }); }
}
/** 送回上一处落脚地；那里也踏空了就回出生广场 */
export function unhook(w: World, p: PlayerEnt) {
  let [x, y, z] = p.safePos; const s = w.terrain.pois.find(q => q.kind === 'spawn');
  if (![x, y, z].every(Number.isFinite) || w.isVoid(x, z) || Math.abs(x) > w.terrain.half || Math.abs(z) > w.terrain.half) [x, y, z] = s ? [s.x, w.ground(s.x, s.z), s.z] : [0, w.ground(0, 0), 0];
  place(w, p, x, z, y);
}
