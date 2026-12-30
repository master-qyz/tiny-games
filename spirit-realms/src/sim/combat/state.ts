/** 战斗引擎的私有状态：世界级（投射物/区域/…）与单位级（护盾条目/内置冷却/位移…） */
import type { BeamOp, Element, OrbitOp, Proc, ProjOp, SkillKey, SkillOp, TrapOp, WallOp, WorldFx, ZoneOp } from '../../shared/types';
import type { Aim } from '../../shared/protocol';
import type { CastCtx, Unit } from '../ents';
import type { World } from '../world';

export const MAX_PROJ = 600, MAX_ZONE = 200, MAX_SUMMON = 80, MAX_PLATFORM = 120, MAX_OPS = 1500, MAX_DEPTH = 4;
/** 反应限流：每施法者令牌桶(容量/每秒回复) 与每 tick 全场上限。超限时附着保留，稍后再触发 */
export const REACT_BURST = 8, REACT_RATE = 8, REACT_TICK = 8;
/** 重力加速度（与玩家控制器一致） */
export const GRAV = 22;
/** 比 Math.hypot 快一个数量级，热路径统一用它 */
export const hyp = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);

export interface Proj {
  id: number; caster: Unit | null; ctx: CastCtx; op: ProjOp; el: Element; x: number; y: number; z: number; vx: number; vy: number; vz: number; speed: number;
  left: number; trav: number; r: number; age: number; hits: Set<number>; pierce: number; bounce: number; back: boolean; rain: boolean; g: number; turn: number;
  tgt?: number; retarget: number; life: number; trailAt: number; trails: number; frozen: number; skip?: number; fx?: WorldFx | null;
  /** 平射弹的离地高度：下坡时沿地形降低，不会越飞越高 */
  hug?: number;
}
export interface Zone { id: number; caster: Unit | null; ctx: CastCtx; op: ZoneOp; el: Element; x: number; y: number; z: number; r: number; until: number; next: number; dx: number; dz: number; reactAt: number; groundAt: number; inert: boolean; dead?: boolean; src?: ZoneOp }
export interface Beam { id: number; caster: Unit | null; ctx: CastCtx; op: BeamOp; el: Element; x: number; y: number; z: number; rot: number; pitch: number; until: number; next: number }
export interface Orbit { id: number; caster: Unit; ctx: CastCtx; op: OrbitOp; el: Element; until: number; hits: Map<number, number>; lifeAt: number; icd: number }
export interface Trap { id: number; caster: Unit | null; ctx: CastCtx; op: TrapOp; el: Element; x: number; y: number; z: number; armed: number; until: number; dead?: boolean }
export interface Delay { t: number; run: () => void; owner?: Unit | null }
export interface Rift { a: number; b: number; team: string; until: number }
export interface Wall { id: number; caster: Unit | null; ctx: CastCtx; op: WallOp; next: number }
export interface CombatState {
  projs: Proj[]; zones: Zone[]; beams: Beam[]; orbits: Orbit[]; traps: Trap[]; delays: Delay[]; rifts: Rift[]; summons: number[]; platforms: number[]; walls: Wall[];
  deaths: { x: number; z: number; t: number; by: Set<number> }[]; ops: number; lifeReact: number; rainAt: number; pairAt: number; inLife: number;
  /** 本 tick 已触发的反应数；同目标同元素的伤害数字在同一 tick 内合并 */
  reacts: number; nums: Map<string, { n: number }> | null;
}
export const cs = (w: World): CombatState => (w.state.combat ??= { projs: [], zones: [], beams: [], orbits: [], traps: [], delays: [], rifts: [], summons: [], platforms: [], walls: [], deaths: [], ops: 0, lifeReact: 0, rainAt: 0, pairAt: 0, inLife: 0, reacts: 0, nums: null } as CombatState);

export interface DashState { evadable?: boolean; x0: number; z0: number; dx: number; dz: number; dist: number; time: number; t: number; hits: Set<number>; step: (x: number, z: number) => void; end: () => void }
/** 单位私有战斗状态 */
export interface UnitState {
  casts?: Map<string, { retired?: boolean }>;
  art?: import('./ultimate').ArtState;
  wing?: import('./stance').Stance; armor?: import('./stance').Stance;
  follow?: import('./follow').Follow;
  landing?: { until: number; run: () => void };
  icd: Map<Proc | string, number>;
  shields: { n: number; until: number; art?: 'brace' | 'variant'; src?: number }[];
  flowers?: { until: number; ratio: number; src: number }[];
  petals?: { next: number; until: number; ratio: number; src: number };
  revealedUntil?: number;
  parry?: { until: number; n: number; ops: SkillOp[]; ctx: CastCtx };
  rebirth?: { ops: SkillOp[]; ctx: CastCtx };
  burrow?: { until: number; ops: SkillOp[]; ctx: CastCtx };
  absorb?: { n: number; mul: number; until: number };
  link?: { group: Unit[]; until: number };
  flow?: number;
  dash?: DashState;
  travel?: { x: number; z: number; dx: number; dz: number; left: number; until: number; hop: boolean };
  boost?: { top: number; until: number };
  rvx: number; rvy: number; rvz: number;             // 上一 tick 末的外力速度：AI 未推进时由引擎代为积分
  ctrlN: number; ctrlUntil: number;                  // 控制递减
  busy: number; busyKey?: string; queue?: { key: SkillKey; aim: Aim; until: number; palm?: string };   // 出招占用与预输入
  castId: number; ulting?: string; stUsed: number; rampAt: number; ultT: number; ultBudget: number; riftAt: number; sampleAt: number; dotAt: number; reactN: number; reactT: number;
  /** 同名反应的热度：短时间内反复触发时伤害递减 */
  heat: Map<string, { n: number; t: number }>;
}
const units = new WeakMap<Unit, UnitState>();
export function uc(u: Unit): UnitState {
  let s = units.get(u);
  if (!s) units.set(u, s = { icd: new Map(), shields: [], rvx: 0, rvy: 0, rvz: 0, ctrlN: 0, ctrlUntil: 0, busy: 0, castId: 0, stUsed: -9, rampAt: 0, ultT: 0, ultBudget: 0, riftAt: 0, sampleAt: 0, dotAt: 0, reactN: REACT_BURST, reactT: 0, heat: new Map() });
  return s;
}
/** 换世界后各实例时间轴不同：清空私有状态 */
export const resetUnit = (u: Unit) => { units.delete(u); };
/** 延迟执行；owner 离开世界时自动取消 */
export function later(w: World, sec: number, run: () => void, owner?: Unit | null) { const l = cs(w).delays; if (l.length < 4000) l.push({ t: w.time + sec, run, owner }); }
/** 单位是否仍在该世界且有效 */
export const here = (w: World, u: Unit | null | undefined): u is Unit => !!u && !u.dead && w.units.get(u.id) === u;
/** 施法者是否属于玩家方（只有玩家方产生生活作用） */
export const playerSide = (u: Unit | null, ctx: CastCtx) => !ctx.follow && (!!ctx.fac || ctx.key === 'facility' || u?.faction === 'player');
