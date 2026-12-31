/**
 * 移动校验。客户端预测并上报位置，服务器用「距离预算」限速：预算按最大移速随时间累积（上限 1 秒量），
 * 因而容忍网络抖动造成的成批到达，但长期平均速度不会超过上限 ×1.35。位移技能期间(impulseUntil)大幅放宽。
 * 骑乘时速度、起跳高度、离地、滑翔都换成坐骑自己的上限（shared/ride.ts），坐稳之前、没骑着时一概照原规则。
 * 主世界是浮岛：跌出岛外、往下掉满 PLUNGE 秒（或掉到虚空线）就坠入云海，直接死亡，见 death.plunge。
 */
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { followJump } from '../../combat/follow';
import type { Aim, MoveAnim } from '../../../shared/protocol';
import { ANIM_CODES } from '../../../shared/protocol';
import { PLAYER } from '../../../shared/constants';
import { type RideDef, rideMul, rideOf } from '../../../shared/ride';
import { gameOf, svc } from '../../services';
import { uc } from '../../combat/state';
import { pinned } from '../../combat/player';
import { type Priv, bump, clock, priv } from './priv';
import { plunge } from './death';

export const TOL = 1.35, SLACK = 0.6, IMPULSE_CAP = 32, HOVER_SEC = 2, JUMP_CAP = 2.8, EDGE = 3;
/** 低过离岸处一米后再掉这么久算坠海；连同离岸到掉过一米，整个下坠约一秒半 */
export const PLUNGE = 1.2;
const ANIMS = new Set<string>(['idle', 'walk', 'run', 'jump', 'fall', 'glide', 'swim', 'dodge']);

/** 此刻按哪只坐骑校验：坐稳了的；没坐稳或没骑着，下来不到半秒多的仍照原来那只（客户端骑着时发出的位置还在路上，半空里下来又马上再骑也算） */
export function riding(p: PlayerEnt): RideDef | undefined { const v = priv(p), t = clock(p); return p.ride && t >= p.ride.at - 0.06 ? rideOf(p.ride.sp) : v.rode && t < v.rode.until ? rideOf(v.rode.sp) : undefined; }
/** 能跳多高：徒手 JUMP_CAP 里含着 1.1 米的宽余，坐骑按起跳速度的平方放高 */
const jumpCap = (r: RideDef | undefined) => r ? JUMP_CAP + HOP_H * Math.max(0, r.jump * r.jump - 1) : JUMP_CAP;
const HOP_H = PLAYER.jump * PLAYER.jump / 2 / PLAYER.gravity;
/** 脚下支撑高度：可站立面，或水面（游泳算有支撑）；岛外什么也托不住，返回虚空线 */
export function support(w: World, x: number, z: number, y: number) { const t = w.terrain, g = w.ground(x, z, y + 0.1), wt = t.water; if (t.void !== null && g <= t.void) return t.void; return wt !== null && g < wt && y <= wt + 0.6 ? Math.max(g, Math.min(y, wt)) : g; }
const correct = (w: World, p: PlayerEnt, force = false) => { const v = priv(p), t = gameOf(p).save.played; if (!force && t - v.corrAt < 0.2) return; v.corrAt = t; gameOf(p).send(p, { m: 'move', x: p.x, y: p.y, z: p.z, why: 'correct', ...(v.warp && { warp: v.warp.id }) }); };   // 客户端总拿最后一条的编号回话：瞬移还没确认时漏带，后面两秒的移动就全不算了
/** 位移技能开始时一次性放宽预算 */
function impulse(w: World, p: PlayerEnt) { const v = priv(p); if (p.impulseUntil > v.lastImp + 1e-6) { v.lastImp = p.impulseUntil; v.freeUntil = p.impulseUntil + 1.5; v.budget = Math.max(v.budget, IMPULSE_CAP); v.airT = 0; v.airN = 0; } return w.time < v.freeUntil; }
export function resetMove(p: PlayerEnt) { const v = priv(p); uc(p).travel = uc(p).boost = undefined; v.warp = undefined; v.lastImp = 0; v.freeUntil = 0; v.budget = 10; v.groundY = p.y; settle(v, p.y); v.fallT = 0; p.airborne = 0; }
const settle = (v: Priv, y: number) => { v.airT = v.airN = 0; v.rose = false; v.airY = v.fallY = y; };

/** 服务器强制位移（复活、传送石、调试传送） */
export function place(w: World, p: PlayerEnt, x: number, z: number, y?: number) {
  uc(p).dash = undefined;   // 没走完的冲刺按起点推进，不掐掉下一帧就会把人拽回原路
  p.x = x; p.z = z; p.y = y ?? w.ground(x, z); p.vx = p.vy = p.vz = 0; p.impulseUntil = w.time + 0.5; w.reindex(p); resetMove(p); if (!w.isVoid(x, z)) p.safePos = [p.x, p.y, p.z];
  gameOf(p).send(p, { m: 'move', x: p.x, y: p.y, z: p.z, why: 'tp', warp: fence(w, p) });
}
/** 瞬移后客户端确认之前，路上还有老地方发来的移动包：预算放得宽时会被当成走回去，倒在家门口的人就醒在原地。带着这次编号的才算数，两秒没确认也照常收 */
function fence(w: World, p: PlayerEnt) { const id = w.game.nextId(); priv(p).warp = { id, until: w.time + 2 }; return id; }
export function returnShadow(w: World, p: PlayerEnt, x: number, y: number, z: number) {
  const v = priv(p), budget = v.budget;
  uc(p).dash = undefined; p.impulseUntil = 0;
  p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.safePos = [x, y, z];
  w.reindex(p); resetMove(p); v.budget = Math.min(2, budget);
  w.game.send(p, { m: 'move', why: 'tp', x, y, z, warp: fence(w, p) });
}
export function onMove(w: World, p: PlayerEnt, c: { warp?: number; x: number; y: number; z: number; rot: number; a: MoveAnim; seq: number; jump?: Aim }) {
  if (p.hp <= 0 || p.downed !== undefined) return; if (![c.x, c.y, c.z, c.rot].every(Number.isFinite)) return;
  const state = priv(p);
  if (state.warp && state.warp.id !== c.warp && state.warp.until > w.time) return;
  state.warp = undefined;
  const s = uc(p), wing = s.wing, airStep = !!wing?.jumped || p.airborne >= .15;
  const canStep = wing && !wing.airStep && (wing.form === 'wings' || wing.form === 'boots' || p.statuses.some(s => s.id === 'feather'));
  const jumped = c.jump && c.seq > p.lastSeq && c.y > p.y && (!airStep || canStep || !wing && p.statuses.some(s => s.id === 'feather'));
  if (c.seq > p.lastSeq) p.lastSeq = c.seq; p.rot = Math.atan2(Math.sin(c.rot), Math.cos(c.rot));
  const v = priv(p), free = impulse(w, p), r = riding(p), up = 0.35 + (r?.hover ?? 0), lim = w.terrain.half + EDGE;
  const dash = s.travel && s.travel.until > w.time ? s.travel : undefined;
  const dx = c.x - (dash?.x ?? p.x), dz = c.z - (dash?.z ?? p.z);
  const used = dash ? Math.min(dash.left, Math.max(0, dx * dash.dx + dz * dash.dz)) : 0;
  const d = Math.hypot(dx - used * (dash?.dx ?? 0), dz - used * (dash?.dz ?? 0));
  if ((s.boost || dash && !dash.hop) && w.terrain.void !== null && !w.isVoid(p.x, p.z)) {
    const n = Math.ceil(Math.hypot(dx, dz) * 2);
    if (n > 128) return correct(w, p);
    for (let i = 0; i < n; i++) if (w.isVoid(c.x - dx * i / n, c.z - dz * i / n)) return correct(w, p);
  }
  if (d > v.budget + SLACK || Math.abs(c.x) > lim * 1.2 || Math.abs(c.z) > lim * 1.2) return correct(w, p);
  // 高度：钻地拉回地面；离地过高且无位移技能支撑则拒绝
  const g = support(w, c.x, c.z, c.y); let y = c.y;
  if (y > g + up && !free && y > Math.max(v.groundY + jumpCap(r), s.boost?.top ?? -Infinity)) return correct(w, p);
  if (dash) { dash.left -= used; dash.x = c.x; dash.z = c.z; }
  if (y < g) { if (y < g - 1.5 && !w.isVoid(c.x, c.z)) { p.x = c.x; p.z = c.z; p.y = g; w.reindex(p); v.budget -= d; return correct(w, p); } y = g; }
  const air = y > g + up; if (free) v.groundY = Math.max(v.groundY, y); else if (!air) v.groundY = y;
  v.budget -= d; v.dist += d; if (v.sleeping && Math.hypot(c.x - v.sleeping.x, c.z - v.sleeping.z) > 0.4) v.sleeping = undefined;   // 走上床时按下就寝，收步的那点滑动不算起身
  p.x = c.x; p.y = y; p.z = c.z; p.moveAnim = ANIMS.has(c.a) ? c.a : 'idle'; if (!air) p.airborne = 0; else if (!p.airborne) p.airborne = 1e-3;
  {
    if (jumped && c.jump && c.a === 'jump' && !s.dash && !pinned(w, p)) {
      if (wing) { wing.jumped = true; if (airStep) wing.airStep = true; }
      followJump(w, p, c.jump);
    }
    if (!air && c.a !== 'jump' && c.a !== 'dodge') s.boost = undefined;
    if (wing && !air && c.a !== 'jump' && c.a !== 'dodge') wing.airStep = wing.jumped = false;
    if (s.landing && !air && (c.a === 'idle' || c.a === 'walk' || c.a === 'run' || c.a === 'swim')) { const land = s.landing; s.landing = undefined; land.run(); }
  }
  if (p.animLock <= 0) p.anim = v.sleeping ? 'sleep' : ANIM_CODES[Math.max(0, ANIM_CODES.indexOf(p.moveAnim as MoveAnim))];
}
/** 正往下掉时，八米内低处还有没有接得住人的地面（往矮岛上跳的，等它落完） */
const below = (w: World, p: PlayerEnt) => { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 4, r = i < 8 ? 4 : 8, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!w.isVoid(x, z) && w.terrain.height(x, z) < p.y - 1) return true; } return false; };
/** 坐骑此处的速度倍率：离了岸与人一样快；深水按水里算，浅滩两者取快的 */
function gait(w: World, p: PlayerEnt, r: RideDef) { const t = w.terrain; if (w.isVoid(p.x, p.z) && p.airborne > 0) return 1; const dep = t.water === null ? 0 : t.water - t.height(p.x, p.z); return dep > 1.2 ? r.water : dep > 0 ? Math.max(r.speed, r.water) : r.speed; }
/** 每 tick：预算恢复、悬空检测、落脚点记录、坠海与边界 */
export function tickMove(w: World, p: PlayerEnt, dt: number) {
  const v = priv(p), free = impulse(w, p), r = riding(p), mv = pinned(w, p) && !(p.airborne > 0) ? 0 : Math.max(0, 1 + (p.stats.mods.move ?? 0));   // 被定身时引擎把 move 置为 -1；变身那套动作里人也不走，只是空中按下的还照惯性飘着，预算照涨才不会被拉回
  const base = r ? PLAYER.sprint * gait(w, p, r) : p.moveAnim === 'glide' ? PLAYER.glideSpeed : v.exhausted ? PLAYER.walk : PLAYER.sprint, vmax = base * (r ? rideMul(mv) : mv) * TOL;
  if (w.time < p.impulseUntil) v.budget = Math.min(IMPULSE_CAP, v.budget + 45 * dt); else v.budget = Math.min(Math.max(vmax, 3), v.budget + vmax * dt);
  if (v.dist >= 10) { bump(p, 'dist', Math.floor(v.dist)); v.dist -= Math.floor(v.dist); }
  const g = support(w, p.x, p.z, p.y), t = w.terrain, sea = t.void !== null && g <= t.void, air = sea || p.y > g + 0.35 + (r?.hover ?? 0);
  if (!air) {
    p.airborne = 0; settle(v, p.y); v.fallT = 0;
    if (w.game.tickN % 10 === p.id % 10 && Math.abs(p.y - t.height(p.x, p.z)) < 0.6 && !w.isVoid(p.x, p.z) && !w.isWater(p.x, p.z) && t.biome(p.x, p.z) !== 'lava' && Math.abs(p.x) <= t.half && Math.abs(p.z) <= t.half) p.safePos = [p.x, p.y, p.z];
  } else {
    p.airborne += dt;
    // 滑翔也必须持续下降：2 秒内比基准低不到 0.5m 视为悬空作弊。头一个窗口的基准是到过的最高点（起跳先升后降，坐骑能升两米半），之后是上个窗口末的高度；轻身踏云能再升一次，照头一个窗口重来
    if (free || (uc(p).boost?.until ?? 0) > w.time) { v.airT = v.airN = 0; v.airY = p.y; }
    else {
      if (v.airN && !v.rose && p.y > v.airY + 0.3 && p.statuses.some(s => s.id === 'feather')) { v.airT = v.airN = 0; v.rose = true; } if (!v.airN) v.airY = Math.max(v.airY, p.y);
      if ((v.airT += dt) >= HOVER_SEC) { if (v.airY - p.y < 0.5) { if (sea) return void unhook(w, p); p.y = Math.max(g, t.water ?? g); v.groundY = p.y; settle(v, p.y); correct(w, p, true); } else { v.airT = 0; v.airN++; v.airY = p.y; } }   // 按回脚下；水上按回水面，不是海底
    }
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
