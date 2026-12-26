// 有名字的鱼（通关之后）。设计见 docs/POSTGAME.md。这里只有数据的形状；规矩的实现在 sim/named。
import type { BaitTag, FishLook, MatId, MoveRef, RegionId, Species, SpeciesId, Tier, TimeSlot, WeatherId } from '../../core/types';
import type { Mood } from '../../sim/fight/api';

/** 怎么请它来：写了的都要满足；全满足时下一竿必来，不掷骰子 */
export interface NamedCall {
  /** 挂的饵：带这个标签的都行，或指定某一种饵的 id */ bait?: BaitTag | string;
  /** 放钩的深度（米） */ depth?: [number, number];
  /** 下竿之前先停船守着几秒（航速 < 0.6） */ still?: number;
  /** 舱里有这种鱼做活饵；来的时候吃掉一条 */ prey?: SpeciesId;
  /** 今天放生过这种鱼（任意一条） */ freed?: SpeciesId;
  /** 空钩：不挂饵 */ bare?: true;
}
export interface NamedWhen { /** 任一时段 */ slot?: TimeSlot[]; /** 可跨午夜 */ hours?: [number, number]; /** 任一天气 */ weather?: WeatherId[] }
export interface NamedFish {
  /** nm_<海域>_<1|2|3>；海主异相为 yx_<海主 id> */ id: string;
  /** 名号，二到六字，不与鱼种重名 */ name: string;
  /** 一句俏皮话，与 Species.epithet 同风格 */ epithet: string;
  /** 起名的人、说起它的人（data/npcs 的 id） */ by: string;
  region: RegionId; /** 钓点 id */ spot: string;
  /** 底子 */ sp: SpeciesId;
  /** 体长（米），可以远超本种上限 */ len: number;
  /** 体型级，缺省同本种。决定游速、拖船的劲、失手多疼 */ tier?: Tier;
  mood?: Mood;
  /** 覆写本种的外形、性子、招式；look 逐项合并，其余整项替换 */
  over?: { look?: Partial<FishLook>; stat?: Species['stat']; moves?: MoveRef[]; strings?: Species['strings']; tactic?: string; motif?: Species['motif'] };
  /** 比你当前的装备高几阶：名鱼 0.2~0.8，异相 0.6~1.0。不写死绝对值，因为通关后各人装备不齐 */ d: number;
  /** 中等手的目标时长（秒）：名鱼 70~200，异相 210~300 */ sec: number;
  /** 校准用：精力再乘这个数，由 tools/namedlab.ts 跑出来 */ stam?: number;
  /** 校准用：失手伤害再乘这个数 */ hurt?: number;
  when?: NamedWhen; call: NamedCall;
  /** 名册上的线索：一行，照着做就能办到 */ clue: string;
  /** 开打时出的一行字：这一条的规矩，≤ 26 字 */ rule: string;
  /** 输过一次之后补的一句，≤ 30 字 */ tip: string;
  /** 咬钩前的字幕，一到三句 */ meet: string[];
  /** 送它走的时候，二到四句 */ after: string[];
  /** 庄先生书里的那一页，40~90 字。异相写海主后来的样子 */ page: string;
  /** 小印上的字，一到四字，缺省取名号 */ seal?: string;
  reward?: { pearl?: number; mats?: Partial<Record<MatId, number>> };
}
