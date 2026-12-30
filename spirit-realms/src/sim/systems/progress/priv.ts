/** 玩家运行时私有状态（不存档、不同步）与本模块组共用的小工具 */
import type { Ent, PlayerEnt, Unit } from '../../ents';
import type { World } from '../../world';
import { REACH } from '../../../shared/constants';
import { gameOf } from '../../services';

export interface Priv {
  // 移动校验
  warp?: { id: number; until: number }; budget: number; lastImp: number; freeUntil: number; groundY: number; airT: number; airY: number; /** 离开支撑后过了几个悬空窗口；踏云重来一次记在 rose */ airN: number; rose: boolean; corrAt: number; dist: number; exhausted: boolean; /** 离岸时的高度、在虚空上方往下掉了多久 */ fallY: number; fallT: number;
  /** 刚从什么坐骑上下来：在途的位置还照骑乘的上限放行到 until（clock） */ rode?: { sp: string; until: number };
  // 节流时间戳（均为 clock(p)，跨世界单调递增）
  at: Record<string, number>;
  // 死亡与救援
  downAt: number; killer?: number; revive?: { id: number; left: number };
  sleeping?: { x: number; z: number; t: number };
  /** 正在查看的储物箱实体 */
  store?: number; storeRev?: number;
  god?: boolean;
}
const P = new WeakMap<PlayerEnt, Priv>();
export const priv = (p: PlayerEnt): Priv => { let v = P.get(p); if (!v) P.set(p, v = { budget: 10, lastImp: 0, freeUntil: 0, groundY: p.y, airT: 0, airY: p.y, airN: 0, rose: false, corrAt: -9, dist: 0, exhausted: false, fallY: p.y, fallT: 0, at: {}, downAt: 0 }); return v; };
/** 本局单调时钟（秒）。w.time 随世界实例变化，冷却类时间戳统一用它 */
export const clock = (p: PlayerEnt) => gameOf(p).save.played;
/** 节流：距上次同名动作不足 sec 秒则返回 false */
export const every = (p: PlayerEnt, k: string, sec: number) => { const v = priv(p), t = clock(p); if (t - (v.at[k] ?? -1e9) < sec - 1e-6) return false; v.at[k] = t; return true; };
export const near = (p: PlayerEnt, e: Ent, r = REACH + 2.5) => Math.hypot(e.x - p.x, e.z - p.z) <= r + e.radius && Math.abs(e.y - p.y) < 8;
/** 单位背后的玩家：玩家本人 / 随行灵兽与召唤物的主人 */
export function playerOf(w: World, u: Unit | null | undefined): PlayerEnt | null {
  for (let i = 0; u && i < 3; i++) { if (u.kind === 'player') return u; if (u.kind === 'raider' || u.owner === undefined) return null; u = w.unit(u.owner); }
  return null;
}
export const alive = (p: PlayerEnt) => p.hp > 0 && p.downed === undefined;
export const bump = (p: PlayerEnt, k: string, n = 1) => { p.save.stats[k] = Math.round(((p.save.stats[k] ?? 0) + n) * 10) / 10; };
/** 累计标记（任务回溯用），返回累计值 */
export const mark = (p: PlayerEnt, k: string, n = 1) => { const m = p.save.marks ??= {}; return m[k] = (m[k] ?? 0) + n; };
export const marked = (p: PlayerEnt, k: string) => p.save.marks?.[k] ?? 0;
