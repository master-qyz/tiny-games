// 成长、经济、存档、任务的契约。界面 / 主循环 / 机器人只通过 can / run / addCatch / arrive 改状态。
import type { EnvState, GearSlot, MatId, RegionId, SpeciesId, Tech } from '../../core/types';
import type { FightResult, FishInstance, Loadout, Passive } from '../fight/api';
import type { Preset } from '../build/api';
import type { ShipDef, ShipId } from '../../data/ids';
import type { Line, QuestDef, RodCond } from '../../data/quests/types';

export interface DexEntry { seen: number; n: number; best: number; big: number; gold: number; perfect: number; first?: number /* 游戏日 */; lost?: number }
export interface QuestState { id: string; step: number; prog: number[]; at: number; /** kinds 目标已计过的鱼种 */ seen?: string[] }
/** want 直接复用 RodCond（时段、天气、限时、不失手……）。n=0 且有 techN 为「纯手法」委托，prog 跨竿累计拆招次数 */
export interface Contract { id: string; giver: string; text: string; /** 用了此人的第几句、第几句收尾（-1 没有），见 board.ts 的 gigText */ say?: [number, number]; region: RegionId; want: { sp?: SpeciesId; clan?: string; tierMin?: number; n: number; sizeMin?: number; qualityMin?: number; chainMin?: number; tech?: Tech; techN?: number; mood?: string; noSkill?: boolean } & RodCond; prog: number; reward: { coin?: number; xp?: number; mats?: Partial<Record<MatId, number>>; bait?: Record<string, number>; pearl?: number }; expire: number; taken: boolean }
export interface Save {
  v: 1; rev: number; seed: number; playtime: number; day: number; time: number;
  lv: number; xp: number; coin: number; pearl: number; token: number /* 天涯令 */;
  region: RegionId; pos: { x: number; z: number; yaw: number }; docked: string | null; unlocked: RegionId[];
  gear: Record<string, { plus: number; forge?: number }>; baits: Record<string, number>; mats: Partial<Record<MatId, number>>;
  ships: ShipId[]; ship: ShipId; shipMods: Record<string, number>; paint?: string;
  presets: Preset[]; preset: number;
  dex: Record<SpeciesId, DexEntry>; hold: (FishInstance & { q: number; /** 连钓倍率 */ cm?: number; /** 追加：链上被吃过的那条，只值一成（cm 已折好） */ eaten?: true })[]; pond: (FishInstance & { lv: number; xp: number })[];
  home: Record<string, number>; homeAt: number;
  quests: QuestState[]; done: string[]; flags: Record<string, number>; board: Contract[]; boardDay: number;
  rivals: (FishInstance & { region?: RegionId })[]; // 老相识，最多 8 条
  checkpoint?: { sp: SpeciesId; phase: number };
  fam: Partial<Record<Tech, number>>; taught: Tech[];
  chains: string[]; records: Record<string, number>;
  expedition: { best: number; runs: number; wins: number; unlocks: string[]; run?: unknown };
  // ── 以下为追加字段：旧档缺省由 repair() 补齐，运行时一定存在 ──
  bag?: Record<string, number>;      // 剧情物件（非饵非装备的 reward.items）
  count?: Record<string, number>;    // 累计计数：sold freed snapped breaks strings earlies offline …
  ach?: string[];                    // 已得成就
  track?: string | null;             // 追踪中的任务
  paints?: string[];                 // 已有涂装
  soulGift?: Record<SpeciesId, 1 | 2 | 3>; // 任务或早得规则直接给的鱼魄阶
  shopDay?: number; shopBuy?: Record<string, number>; /** 正站在雾里游商的货担前；主循环开关，不必存 */ fogShop?: boolean; // 今日货架上已买的数量
  tea?: { id: string; day: number } | null;
  /** 名册：见过的那一回。见没见过以 flags[id] 为准 */ named?: Record<string, { day: number; sec: number; tries: number; /** 见成时的品相 */ q?: number }>;
  /** 今天放走过的鱼种（换日清空） */ freedDay?: { day: number; sp: SpeciesId[] };
}
export type Cmd =
  | { c: 'sell'; uids: string[] | 'all' } | { c: 'keep'; uid: string /* 入塘 */ } | { c: 'free'; uid: string }
  | { c: 'buy'; id: string; n?: number } | { c: 'craft'; id: string; n?: number } | { c: 'temper'; id: string } | { c: 'forge'; id: string }
  | { c: 'equip'; slot: GearSlot; id: string } | { c: 'bait'; id: string | null }
  | { c: 'learn'; node: string; variant?: 3 | 4 } | { c: 'respec'; school?: string }
  | { c: 'slot'; kind: 'active' | 'heart' | 'soul' | 'companion' | 'ult' | 'bond'; i: number; id: string | null }
  | { c: 'preset'; i: number } | { c: 'presetName'; i: number; name: string }
  | { c: 'ship'; id: ShipId } | { c: 'buyShip'; id: ShipId } | { c: 'mod'; id: string } | { c: 'paint'; id: string }
  | { c: 'build'; id: string } | { c: 'collect' }
  | { c: 'accept'; id: string } | { c: 'turnin'; id: string } | { c: 'drop'; id: string } | { c: 'refreshBoard' }
  | { c: 'talk'; npc: string } | { c: 'choose'; quest: string; choice: number }
  | { c: 'flag'; id: string; v: number } | { c: 'rest'; until: number } | { c: 'unlockToken'; id: string }
  // 追加
  | { c: 'track'; id: string | null } | { c: 'tea'; id: string } | { c: 'feed'; uid: string; food: string /* 舱里的鱼 uid */ }
  /** 奇遇、远航等外部结算入账。数额直接来自 EncResult，可为负；flags 逐条写入 */
  | { c: 'gain'; coin?: number; xp?: number; pearl?: number; token?: number; mats?: Partial<Record<MatId, number>>; baits?: Record<string, number>; flags?: Record<string, number>; hours?: number };
/** 状态变化的可展示结果，界面按顺序演出 */
export type PEvent =
  | { k: 'coin'; v: number } | { k: 'xp'; v: number } | { k: 'level'; lv: number; unlocks: string[] } | { k: 'pearl'; v: number } | { k: 'token'; v: number }
  | { k: 'mat'; id: MatId; n: number } | { k: 'item'; id: string; n: number }
  | { k: 'dex'; sp: SpeciesId; first: boolean; rank: number; ranked: boolean } | { k: 'record'; sp: SpeciesId; len: number }
  | { k: 'soul'; sp: SpeciesId; rank: 1 | 2 | 3 }
  | { k: 'quest'; id: string; state: 'new' | 'step' | 'ready' | 'done' } | { k: 'contract'; id: string; state: 'step' | 'ready' | 'done' }
  | { k: 'region'; id: RegionId } | { k: 'flag'; id: string; v: number } | { k: 'chain'; name: string; first: boolean } | { k: 'rival'; sp: SpeciesId } | { k: 'full' } | { k: 'dialog'; id: string }
  // 追加
  | { k: 'named'; id: string; first: boolean } /* 名册添了一页 */
  | { k: 'ach'; id: string; name: string } | { k: 'home'; id: string; lv: number } | { k: 'pond'; uid: string; lv: number } | { k: 'note'; text: string } | { k: 'checkpoint'; sp: SpeciesId; phase: number };
/** 价目：price() 与货架共用 */
export interface Cost { coin?: number; mats?: Partial<Record<MatId, number>>; pearl?: number; token?: number }
export interface ShopItem { id: string; kind: 'gear' | 'bait' | 'mat' | 'paint' | 'special'; name: string; desc: string; cost: Cost; /** 今日剩余，缺省不限 */ left?: number; /** 今日特供 */ today?: boolean; owned?: boolean }
export interface QuestView { def: QuestDef; state: 'open' | 'active' | 'ready' | 'done'; step: number; text: string; prog: [number, number][]; at?: { region: RegionId; x?: number; z?: number; harbor?: string }; /** 要见的人眼下哪儿都找不到：他的去向（text 也换成这句，at 留空） */ away?: string }
export interface Progress {
  readonly s: Readonly<Save>;
  /** 返回不可执行的原因（中文），可执行为 null */
  can(c: Cmd): string | null;
  run(c: Cmd): PEvent[];
  /** 结算一竿（含断线：每环计精通与半经验，可能留下老相识与检查点） */
  addCatch(r: FightResult, at: { region: RegionId; zone?: string; env: EnvState; /** 追加：咬钩的那条（FightSetup.fish），left 时结果里没有它，请补上 */ fish?: FishInstance }): PEvent[];
  /** 时间、位置推进：到港、入海域、秘境、过夜 */
  arrive(e: { kind: 'dock' | 'sea' | 'zone' | 'day' | 'find' | 'giant' | /* 追加：离线 v 秒 */ 'offline' | /* 追加：会过一条有名字的鱼。ok 见成了没有，v 用时，q 品相 */ 'named'; id: string; v?: number; ok?: boolean; q?: number; /** 追加：给了才能判 go / watch 目标的天气 */ env?: EnvState }): PEvent[];
  tick(dt: number): void;
  loadout(extra?: { def: Passive; lv: number }[]): Loadout;
  soulRank(sp: SpeciesId): 0 | 1 | 2 | 3;
  /** 精通：0 未见 1 识名 2 看清招式 3 得魄 4 二阶 5 三阶 */
  mastery(sp: SpeciesId): { rank: 0 | 1 | 2 | 3 | 4 | 5; n: number; next: number };
  points(): { total: number; used: number };
  quests(): QuestView[]; tracked(): QuestView | null;
  price(id: string): { coin?: number; mats?: Partial<Record<MatId, number>>; pearl?: number } | null;
  sellValue(f: FishInstance & { q: number; cm?: number }): number;
  holdMax(): number;
  serialize(): string;
  // ── 追加 ──
  /** 取走 tick 里积下的事件（换日、到点的任务）；run / addCatch / arrive 的返回值也会带上它们 */
  drain(): PEvent[];
  holdUsed(): number;
  /** 本港货架（随海域、等级、鱼市等级与日子变） */
  shop(): ShopItem[];
  /** 天涯令可换之物 */
  tokenShop(): ShopItem[];
  /** 归岛效果的当前值，键见 data/home.ts HOME_FX；缺省 0 */
  fx(key: string): number;
  /** 当前船（含改装）的实际参数，直接喂给 sail.setShip */
  shipNow(): ShipDef;
  /** PEvent{k:'dialog'} 的 id → 对白 */
  dialog(id: string): Line[];
  /** 该港可说话的任务对象：npc id → 可接 / 可交的任务 */
  talkable(npc: string): { open: string[]; ready: string[] };
  /** 本海域的老相识，直接塞进 BiteQuery.rivals */
  rivalsIn(region: RegionId): FishInstance[];
  /** 喂给 BiteQuery.flags 的旗标：在 s.flags 之上，把「任务正要你去钓」的海主放出来。生态用 lord_<id> 当开关，而剧情在打赢之后才置它 */
  seaFlags(): Record<string, number>;
  /** 归岛待收：产出预览 */
  pending(): { coin: number; mats: Partial<Record<MatId, number>>; baits: Record<string, number>; hours: number; capHours: number };
  /** 今日行情 */
  market(): { hot: string; cold: string };
  /** 装载其他存档（导入文字码后） */
  load(s: Save): void;
  /** 每次改动 +1，界面据此判断要不要重画 */
  readonly rev: number;
}
/** 注入的存储。浏览器层传 localStorage 包装；写入失败应抛错，存档层会接住并回报 */
export interface SaveStorage { get(key: string): string | null; set(key: string, v: string): void; remove?(key: string): void }
