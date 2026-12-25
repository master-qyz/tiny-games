// 成长、经济、存档、任务的契约。界面 / 主循环 / 机器人只通过 can / run / addCatch / arrive 改状态。
import type { EnvState, GearSlot, MatId, RegionId, SpeciesId, Tech } from '../../core/types';
import type { FightResult, FishInstance, Loadout, Passive } from '../fight/api';
import type { Preset } from '../build/api';
import type { ShipId } from '../../data/ids';
import type { QuestDef } from '../../data/quests/types';

export interface DexEntry { seen: number; n: number; best: number; big: number; gold: number; perfect: number; first?: number /* 游戏日 */; lost?: number }
export interface QuestState { id: string; step: number; prog: number[]; at: number }
export interface Contract { id: string; giver: string; text: string; region: RegionId; want: { sp?: SpeciesId; clan?: string; tierMin?: number; n: number; sizeMin?: number; qualityMin?: number; chainMin?: number; tech?: Tech; techN?: number; mood?: string; noSkill?: boolean }; prog: number; reward: { coin?: number; xp?: number; mats?: Partial<Record<MatId, number>>; bait?: Record<string, number>; pearl?: number }; expire: number; taken: boolean }
export interface Save {
  v: 1; rev: number; seed: number; playtime: number; day: number; time: number;
  lv: number; xp: number; coin: number; pearl: number; token: number /* 天涯令 */;
  region: RegionId; pos: { x: number; z: number; yaw: number }; docked: string | null; unlocked: RegionId[];
  gear: Record<string, { plus: number; forge?: number }>; baits: Record<string, number>; mats: Partial<Record<MatId, number>>;
  ships: ShipId[]; ship: ShipId; shipMods: Record<string, number>; paint?: string;
  presets: Preset[]; preset: number;
  dex: Record<SpeciesId, DexEntry>; hold: (FishInstance & { q: number })[]; pond: (FishInstance & { lv: number; xp: number })[];
  home: Record<string, number>; homeAt: number;
  quests: QuestState[]; done: string[]; flags: Record<string, number>; board: Contract[]; boardDay: number;
  rivals: FishInstance[]; // 老相识，最多 8 条
  checkpoint?: { sp: SpeciesId; phase: number };
  fam: Partial<Record<Tech, number>>; taught: Tech[];
  chains: string[]; records: Record<string, number>;
  expedition: { best: number; runs: number; wins: number; unlocks: string[]; run?: unknown };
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
  | { c: 'flag'; id: string; v: number } | { c: 'rest'; until: number } | { c: 'unlockToken'; id: string };
/** 状态变化的可展示结果，界面按顺序演出 */
export type PEvent =
  | { k: 'coin'; v: number } | { k: 'xp'; v: number } | { k: 'level'; lv: number; unlocks: string[] } | { k: 'pearl'; v: number } | { k: 'token'; v: number }
  | { k: 'mat'; id: MatId; n: number } | { k: 'item'; id: string; n: number }
  | { k: 'dex'; sp: SpeciesId; first: boolean; rank: number; ranked: boolean } | { k: 'record'; sp: SpeciesId; len: number }
  | { k: 'soul'; sp: SpeciesId; rank: 1 | 2 | 3 }
  | { k: 'quest'; id: string; state: 'new' | 'step' | 'ready' | 'done' } | { k: 'contract'; id: string; state: 'step' | 'ready' | 'done' }
  | { k: 'region'; id: RegionId } | { k: 'flag'; id: string; v: number } | { k: 'chain'; name: string; first: boolean } | { k: 'rival'; sp: SpeciesId } | { k: 'full' } | { k: 'dialog'; id: string };
export interface QuestView { def: QuestDef; state: 'open' | 'active' | 'ready' | 'done'; step: number; text: string; prog: [number, number][]; at?: { region: RegionId; x?: number; z?: number; harbor?: string } }
export interface Progress {
  readonly s: Readonly<Save>;
  /** 返回不可执行的原因（中文），可执行为 null */
  can(c: Cmd): string | null;
  run(c: Cmd): PEvent[];
  /** 结算一竿（含断线：每环计精通与半经验，可能留下老相识与检查点） */
  addCatch(r: FightResult, at: { region: RegionId; zone?: string; env: EnvState }): PEvent[];
  /** 时间、位置推进：到港、入海域、秘境、过夜 */
  arrive(e: { kind: 'dock' | 'sea' | 'zone' | 'day' | 'find' | 'giant'; id: string; v?: number }): PEvent[];
  tick(dt: number): void;
  loadout(extra?: { def: Passive; lv: number }[]): Loadout;
  soulRank(sp: SpeciesId): 0 | 1 | 2 | 3;
  /** 精通：0 未见 1 识名 2 看清招式 3 得魄 4 二阶 5 三阶 */
  mastery(sp: SpeciesId): { rank: 0 | 1 | 2 | 3 | 4 | 5; n: number; next: number };
  points(): { total: number; used: number };
  quests(): QuestView[]; tracked(): QuestView | null;
  price(id: string): { coin?: number; mats?: Partial<Record<MatId, number>>; pearl?: number } | null;
  sellValue(f: FishInstance & { q: number }): number;
  holdMax(): number;
  serialize(): string;
}
