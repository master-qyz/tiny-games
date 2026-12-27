// 有名字的鱼（通关之后）。设计见 docs/POSTGAME.md。这里只有数据的形状；规矩的实现在 sim/named。
import type { BaitTag, FishLook, MatId, MoveRef, RegionId, SchoolId, Species, SpeciesId, Tier, TimeSlot, WeatherId } from '../../core/types';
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
  /** nm_<海域>_<1|2|3>；Headliner 的 (Deluxe) 版为 yx_<Headliner id> */ id: string;
  /** 名号，像歌名或梗，14 个字母以内最好（再长通行证上换小字），不与鱼种重名 */ name: string;
  /** 一句俏皮话，与 Species.epithet 同风格 */ epithet: string;
  /** 起名的人、说起它的人（data/npcs 的 id） */ by: string;
  region: RegionId; /** 钓点 id */ spot: string;
  /** 底子 */ sp: SpeciesId;
  /** 体长（米），可以远超本种上限 */ len: number;
  /** 体型级，缺省同本种。决定游速、拖船的劲、失手多疼 */ tier?: Tier;
  mood?: Mood;
  /** 覆写本种的外形、性子、招式；look 逐项合并，其余整项替换 */
  over?: { look?: Partial<FishLook>; stat?: Species['stat']; moves?: MoveRef[]; strings?: Species['strings']; tactic?: string; motif?: Species['motif'] };
  /** 比你当前的装备高几阶：Legends 0.4~1.9，Deluxe 0.8。不写死绝对值，因为通关后各人装备不齐 */ d: number;
  /** 中等手的目标时长（秒）：Legends  70~200，Deluxe 210~300 */ sec: number;
  /** 校准用：精力再乘这个数，由 tools/namedlab.ts 跑出来 */ stam?: number;
  /** 校准用：失手伤害再乘这个数。超过 2 就别再往上加了，改 pace：一两下要命的鱼不好玩 */ hurt?: number;
  /** 校准用：规矩的时窗与宽限乘这个数，小于 1 更紧 */ pace?: number;
  /** 校准用：你领先时它急起来有多快（出招更密、时窗更紧），乘在通用值上。规矩太温和、怎么罚都赢的鱼抬它 */ rush?: number;
  /** 校准用：对某一派额外难几倍（失手多疼、急起来多快一起乘），小于 1 是照顾。只给规矩正好克死或正好放过的那几派写 */ bias?: Partial<Record<SchoolId, number>>;
  when?: NamedWhen; call: NamedCall;
  /** 名册上的线索：一行，照着做就能办到 */ clue: string;
  /** 开打时出的一行字：这一条的规矩，一句话说清机制，≤ 82 字符 */ rule: string;
  /** 输过一次之后补的一句，≤ 100 字符 */ tip: string;
  /** 咬钩前的字幕，一到三句，每句 ≤ 90 字符 */ meet: string[];
  /** 送它走的时候，二到四句 */ after: string[];
  /** Dr. Quill 书里的那一页，≤ 110 字符，有一处笑点。(Deluxe) 写 Headliner 后来的样子 */ page: string;
  /** 旧版小印上的字，已不用 */ seal?: string;
  reward?: { pearl?: number; mats?: Partial<Record<MatId, number>> };
}
