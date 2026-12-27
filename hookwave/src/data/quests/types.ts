// 任务与对白的数据形状。任务引擎在 sim/progress，内容在 data/quests/*。目标计数的参考实现见 ./goals.ts，对白播放见 ./text.ts
import type { MatId, RegionId, SpeciesId, Tech, TimeSlot, WeatherId } from '../../core/types';
export type NpcId = string;
export interface NpcDef {
  id: NpcId; name: string; title: string;
  /** harbor 一律写 IslandDef.id。归岛有三个化身 home / home_n / home_s，比较用 text.ts 的 sameHarbor() */
  home: { region: RegionId; harbor: string };
  /** 头像与立绘的参数化描述，由界面用 SVG 画，陆地部件据此捏小人 */
  face: { skin?: string; hat?: string; hair?: string; hairColor?: string; cloth: string; age?: 'child' | 'young' | 'mid' | 'old'; extra?: string[]; cat?: boolean; /** 上衣款式 */ top?: string; /** 点缀色：帽圈、领子、镜框 */ accent?: string; /** 手里或身边的东西 */ prop?: string };
  color: string; idle: string[];
  /** 随剧情更换的闲话：取满足条件的最后一组，用 text.ts 的 idleOf() */
  idleBy?: { chapter?: number; flag?: string; lines: string[] }[];
  /** 搬家：取 flag 成立的最后一条；gone 表示不在任何港口。用 npcAt() */
  moves?: { flag: string; region?: RegionId; harbor?: string; gone?: boolean; /** 不在期间，任务簿上写的去向 */ say?: string }[];
  /** 点开人物后能进的面板（ui/api.ts PanelId） */
  panels?: string[];
  /** 只闻其声，港口里没有这个人 */
  voice?: boolean;
}
/** 对「一竿」的附加要求，缺省不限。引擎用 goals.ts 的 countCatch() 判定即可 */
export interface RodCond {
  zone?: string; slot?: TimeSlot; /** 可跨午夜 */ hours?: [number, number]; weather?: WeatherId[];
  sizeMax?: number; big?: boolean; gold?: boolean; /** 老相识 */ scar?: boolean;
  /** 这一竿恰好 / 至少几环（沙丁→鲭 算 2 环） */ rings?: number; ringsMin?: number;
  noMiss?: boolean; /** 一个技能都不放 */ noSkill?: boolean; /** 弦韧最低不低于 0..1 */ hpMin?: number; /** 秒内起鱼 */ within?: number; /** 至少拖这么久 */ atLeast?: number;
  /** 这一竿里某手法至少命中几次 */ tech?: Tech; techN?: number; /** 先机次数 */ early?: number; /** 奏曲次数 */ songs?: number; /** 完整拆下的连段数 */ strings?: number;
}
export type Goal =
  | ({ g: 'catch'; sp?: SpeciesId; clan?: string; region?: RegionId; tierMin?: number; tierMax?: number; n: number; sizeMin?: number; qualityMin?: number; mood?: string; /** 要不同种的 */ kinds?: boolean } & RodCond)
  | { g: 'chain'; n: number; times?: number; end?: SpeciesId; /** 恰好 n 环就收，多一环都不算 */ exact?: boolean; zone?: string } | { g: 'tech'; tech: Tech; n: number; perfect?: boolean; region?: RegionId }
  | { g: 'go'; region: RegionId; zone?: string; harbor?: string; r?: number; hours?: [number, number]; weather?: WeatherId[] } | { g: 'talk'; npc: NpcId } | { g: 'find'; id: string; n?: number }
  | { g: 'have'; item?: string; mat?: MatId; n: number; take?: boolean } | { g: 'coin'; n: number; take?: boolean } | { g: 'level'; n: number }
  | { g: 'build'; id: string; lv: number } | { g: 'ship'; id: string } | { g: 'learn'; n: number } | { g: 'soul'; n: number } | { g: 'sell'; n: number }
  | { g: 'dex'; region?: RegionId; n: number } | { g: 'giant'; sp: SpeciesId } | { g: 'expedition'; tier: number } | { g: 'flag'; id: string; v?: number }
  /** 放走：released = 拉到船边又割线放掉（或在舱里点放生），left = 咬了钩不顿竿、由它去。缺省两者都算 */
  | ({ g: 'free'; how?: 'released' | 'left'; sp?: SpeciesId; clan?: string; region?: RegionId; tierMin?: number; mood?: string; n: number } & RodCond)
  /** 只看不钓：在该钓点停船（航速 <0.6）且不抛竿，累计 sec 秒。主循环每秒调 arrive({kind:'find', id:'watch:<zone>', v:1}) */
  | { g: 'watch'; region: RegionId; zone: string; sec: number; hours?: [number, number]; weather?: WeatherId[] }
  /** 睡过几夜（arrive day） */ | { g: 'rest'; n: number }
  /** 鱼塘里养着几条 */ | { g: 'pond'; n: number; clan?: string; sp?: SpeciesId }
  /** 任一装备淬炼到 +lv */ | { g: 'temper'; lv: number };
export interface Line {
  who?: NpcId | 'you'; text: string; mood?: 'calm' | 'happy' | 'sad' | 'angry' | 'sly' | 'awe';
  /** to：本段对白里的下标，缺省接着往下，-1 结束；flag：选中即置 1（写成 'a=2' 则置 2） */
  choices?: { text: string; to?: number; flag?: string }[];
  /** 说完跳到第几句，-1 结束 */ next?: number;
  /** 旗标成立才说；'!x' 表示不成立才说，多个用空格隔开且须全部满足 */ if?: string;
}
export interface QuestDef {
  id: string; name: string; kind: 'main' | 'side'; chapter: number; giver?: NpcId; region: RegionId;
  need?: { done?: string[]; level?: number; flags?: string[] };
  /** 接取时、完成时对白；每步可有自己的提示与对白（lines 在该步完成时播） */
  intro?: Line[]; outro?: Line[];
  steps: { text: string; goal: Goal; at?: { region: RegionId; zone?: string; harbor?: string }; lines?: Line[] }[];
  reward: { coin?: number; xp?: number; pearl?: number; items?: Record<string, number>; mats?: Partial<Record<MatId, number>>; flags?: string[]; unlock?: RegionId; ship?: string; soul?: SpeciesId };
  /** 主线自动接取 */
  auto?: boolean;
  /** 无交付人：最后一步完成即自动结算 */
  self?: boolean;
  /** 支线分组名，任务簿里归在一起 */
  line?: string;
  /** flag 立起后（天物走了、人搬走了）改用的一版：换交付人、开场、某几步的说明目标与对白。步数不变，进度照旧。取用一律经 text.ts 的 defNow() */
  later?: { flag: string; giver?: NpcId; intro?: Line[]; steps?: Record<number, QuestDef['steps'][number]> };
}
export interface Bottle {
  id: string; region: RegionId; title: string; text: string;
  /** 来历，界面据此换信纸：外婆 陌生人 账单 诗 笑话 遗书 情书 广告 明信片 */
  kind?: 'nana' | 'stranger' | 'bill' | 'poem' | 'joke' | 'will' | 'love' | 'ad' | 'card';
  /** 旗标成立后才会漂来；同类按数组次序递进 */ need?: string;
  /** 捡到后置的旗标，缺省 bottle_<id> */ flag?: string;
}
/** 任务里要找的物件。主循环在该步 at.zone 圆内摆一个（n>1 就散开摆），靠近按「拾取」→ arrive({kind:'find', id}) */
export interface FindDef { id: string; name: string; look: 'bottle' | 'crate' | 'wreck' | 'glow' | 'shell' | 'float' | 'book' | 'bell' | 'rope' | 'stone' | 'feather' | 'person'; text: string }
export interface ChapterDef { n: number; region: RegionId; name: string; sub: string; verse: string }
