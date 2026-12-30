/** 模拟层实体（可变对象）。所有字段改变后若需要同步到客户端，调用 world.touch(ent)。 */
import type { BeastInst, BuildingDef, CompiledLoadout, Element, ItemStack, NodeDef, PlayerSave, Proc, RuneDef, SkillKey, SkillOp, StatMods, StatusId, UnitStats } from '../shared/types';
import type { AnimName, EntKind, Faction, RealmHud } from '../shared/protocol';
import type { World } from './world';

export interface EntBase {
  id: number; kind: EntKind; x: number; y: number; z: number; rot: number; radius: number; height: number;
  wet?: Element; carried?: number;
  rev: number;                 // 视图版本（touch 递增）
  mrev: number;                // 位移快照版本（单位专用，world 自动维护）
  dead?: boolean;              // 标记后于本 tick 末移除
  expire?: number;             // world.time 到期自动移除（onExpire 回调）
  onExpire?: () => void;
  persist?: boolean;           // 由所属系统负责存档
}
export interface StatusInst { cast?: CastCtx; id: StatusId; left: number; stack: number; power: number; src?: number; tick?: number; field?: boolean; art?: boolean }
export interface BuffInst { id: string; name: string; left: number; stats?: StatMods; procs?: Proc[]; src?: number; data?: Record<string, unknown> }
export interface UnitBase extends EntBase {
  name: string; lv: number; faction: Faction;
  team: string;                // 同 team 不互伤。玩家默认 'P'；秘境争锋时为小队 id；野兽 'W'；掠夺者为小队 id
  hp: number;
  base: UnitStats;             // 不含 buff 的面板（由所属系统写入）
  stats: UnitStats;            // 含 buff/状态，由 svc.refreshStats 计算
  shield: number;
  element?: Element; element2?: Element;
  gauges: Partial<Record<Element, number>>;   // 附着元素量，随时间衰减
  statuses: StatusInst[]; buffs: BuffInst[];
  anim: AnimName; animLock: number;           // animLock>0 时 AI/移动不覆盖动画
  vx: number; vy: number; vz: number;         // 受击/击飞等外力速度
  cds: Record<string, number>;                // 冷却剩余
  lastHurt: number; lastHurtBy?: number; lastCombat: number;   // world.time
  dmgBy: Record<number, number>;              // 伤害统计（玩家实体 id -> 伤害）
  mood?: string;
  /** 历史轨迹（rewind 用），每 0.25s 采样，战斗引擎维护 */
  trail?: { t: number; x: number; y: number; z: number; hp: number }[];
}
export interface PlayerEnt extends UnitBase {
  attach?: import('./systems/attach').AttachState;
  kind: 'player'; pid: string; save: PlayerSave; conn: Conn | null;
  sp: number; stamina: number; ult: number;
  /** 变身中：剩余秒数与领头灵兽；rise=那套动作还要多久触地，触地之前剩余秒数不走 */ ultOn?: Partial<import('../shared/data/ult-styles').UltGauge> & { left: number; sp: string; rise?: number; base: number; added: number; recent: { tick: number; sec: number }[] };
  compiled: CompiledLoadout; ramp: Partial<Record<SkillKey, number>>; prism: number; comboStep: number; comboAt: number;
  downed?: number;             // 倒地剩余秒
  fell?: boolean;              // 坠入云海：没有尸身可救，等着醒来
  way?: { id: string; name: string; left: number; total: number; x: number; z: number; at: number };   // 正在引导传往哪块传送石，at=起手时刻
  aim: { x: number; y: number; z: number; rot: number; pitch: number; target?: number };
  hold?: string;               // 手持物
  cmdMode: 'follow' | 'attack' | 'gather' | 'stay'; cmdTarget?: number;
  lastSeq: number; moveAnim: string; airborne: number;
  realm?: RealmPlayer;         // 在秘境中的状态
  /** 本 tick 需要重发的自身分区 */
  dirty: Set<string>;
  impulseUntil: number;        // 位移技能期间放宽移动校验
  safePos: [number, number, number];
  /** 骑着的灵兽；at=坐稳的时刻（上马要半秒，save.played 计） */ ride?: { uid: string; sp: string; shiny?: boolean; at: number };
  /** 摔下来后到这一刻才能再骑（save.played） */ rideBan?: number;
}
export interface RealmPlayer { squad: string; bag: (ItemStack | null)[]; safe: boolean[]; beasts: BeastInst[]; startedAt: number; kills: number; hud?: RealmHud; extracting?: { id: number; left: number }; search?: { id: number; left: number; total: number } }
export interface BeastEnt extends UnitBase {
  kind: 'beast'; sp: string; inst?: BeastInst; owner?: number;       // owner=玩家实体 id（随行/牧场）
  mode: 'wild' | 'boss' | 'follow' | 'ranch' | 'summon';
  shiny: boolean; mut?: string; scale: number; phase: number;
  home: { x: number; z: number; r: number };
  ai: Record<string, any>;     // AI 系统私有
  atkMul: number;
  tame: number;                // 投喂亲和 0..100
}
export interface RaiderEnt extends UnitBase {
  guard?: import('./systems/attach').Guard;
  kind: 'raider'; squad: string; gear: { weapon?: string; armor?: string; wing?: string; relic?: string }; compiled: CompiledLoadout; ultOn?: { left: number; sp: string; rise?: number }; loot: ItemStack[]; ai: Record<string, any>; look: PlayerSave['look'] }
/** 召唤物：图腾/灵体/分身/幻象 */
export interface SummonEnt extends UnitBase { kind: 'summon'; form: 'totem' | 'spirit' | 'beast' | 'clone' | 'decoy'; shape: string; owner: number; interval: number; next: number; reach: number; ops: SkillOp[]; ctx: any; taunt?: boolean; sp?: string; scale: number; look?: PlayerSave['look']; gear?: any }
export interface NodeEnt extends EntBase { kind: 'node'; def: NodeDef; hp: number; scale: number; respawnAt: number; slot: number; temp?: boolean; /** 重生用时倍率（出生区的资源地长得快），缺省 1 */ quick?: number }
/** magnet=正飞向的实体 id；owner 在 ownUntil(world.time) 前独占；from=丢弃者 pid（走开前不会被自己吸回） */
export interface DropEnt extends EntBase { kind: 'drop'; stack: ItemStack; owner?: string; vx: number; vz: number; magnet?: number; ownUntil?: number; from?: string }
export interface BldEnt extends EntBase { kind: 'bld'; def: BuildingDef; hp: number; owner: string; core?: { inst: BeastInst; owner: string }; data: Record<string, any> }
export interface PlotEnt extends EntBase {
  data?: import('./systems/attach-home').PlotData;
  kind: 'plot'; crop?: string; growth: number; water: number; quality: number; boost: Partial<Record<Element, number>>; owner: string; bld?: number; dry: number }
export interface ChestEnt extends EntBase { kind: 'chest'; def: string; opened: boolean; items: (ItemStack | null)[]; lock?: Element; searched: number; poi?: string }
export interface NpcEnt extends EntBase { kind: 'npc'; def: string }
export interface MiscEnt extends EntBase { kind: 'portal' | 'platform' | 'wall' | 'extract' | 'grave'; def?: string; r: number; h?: number; el?: Element; owner?: number; team?: string; data: Record<string, any> }
export type Unit = PlayerEnt | BeastEnt | RaiderEnt | SummonEnt;
export type Ent = Unit | NodeEnt | DropEnt | BldEnt | PlotEnt | ChestEnt | NpcEnt | MiscEnt;
export const isUnit = (e: Ent | undefined): e is Unit => !!e && (e.kind === 'player' || e.kind === 'beast' || e.kind === 'raider' || e.kind === 'summon');

export interface Conn { id: string; send(msgs: unknown[]): void; close(why?: string): void; remote: boolean; /** 先前发的还积在路上：视野快照先停一停，等对方收完再合并补发 */ busy?(): boolean }

/** 一次施放的上下文，贯穿 op 递归执行 */
export interface CastCtx {
  array?: import('./systems/array').ArraySource;
  round?: { crack: number; seen: Set<number> };
  bond?: import('./combat/stance').ArmorBond;
  key: SkillKey | 'proc' | 'reaction' | 'ai' | 'facility';
  atk: number; spi: number; element: Element;
  /** 瞄准点（地面/目标）与朝向 */
  ax: number; ay: number; az: number; rot: number; pitch?: number; target?: number;
  /** 触发原点（onHit/onEnd 时为命中点） */
  ox: number; oy: number; oz: number;
  procs: Proc[]; depth: number;      // depth 限制连锁层数（>=4 不再触发 proc）
  mul: number;                       // 全局倍率
  hitSet?: Set<number>;
  originalHits?: Set<number>;          // 同一记普攻各段共用，甲遁只补漏
  follow?: boolean;                    // 接招与其反应只打敌人，不引出追加
  /** 同一次施放衍生的投射物、区域和后续各段浅拷贝上下文，共用这一次续时机会 */
  batch?: { retired?: boolean; marks?: Set<number>; ordered?: boolean };
  extend?: { used: boolean }; periodic?: boolean;
  skillId?: string; species?: string; world?: number;   // world=生活作用倍率
  // —— 以下由战斗引擎维护 ——
  nested?: boolean;                  // 处于 onHit/onEnd/release/proc 内：op 默认作用点变为 origin
  chain?: Proc[];                    // 本条连锁上已触发过的 proc（同一 proc 不会自我递归）
  prism?: Element;                   // 轮换元素：覆盖一切 payload/op 元素
  idle?: boolean;                    // 普攻及其引出的一切：只打架，不砍树采矿、不收割翻地（机关与浇灌催熟之类照旧）
  fac?: boolean;                     // 设施（灵枢柱）施放：无施法者但视为玩家方
  /** 采集产物的去向：设施等无主来源可接管（不传则掉在地上） */
  sink?: (s: ItemStack) => void;
}
export type { RuneDef, World };
