// 天涯远航的公共契约。纯逻辑：可存档、可续、同种子可复现。
//
// ── 主循环怎么接（全部就这些）──
//   import { expeditionOf } from '../sim/expedition';
//   ui.onAct('expedition:fight')：
//     const x = expeditionOf(progress)!, f = x.fightSetup();          // f 里什么都有，见 ExpFight
//     先 travel 到 f.scene.region，把天气时辰设成 f.scene 的，再开打；setup 可整个交给 createFight，
//     也可以只取 fish loadout env moves carry predators hints 自己拼（船、鱼钩、水深换成真地形的）。
//   搏鱼结束：x.afterFight(sim.result()); ui.open('expedition');       // 三选一、海市、奇遇、结算都由面板接着走
//   ui.onAct('expedition:home')：远航结束或暂离，回归岛渡口。
//   这一局的存取由模块自己写进 progress.s.expedition.run；主循环只管在 afterFight 之后照常 save()。
// 重开页面时 expeditionOf 会从存档续上：停在搏鱼前的，从这场头上重打（种子不变，对手不变）。
import type { EnvState, MoveRef, RegionId, SchoolId, SpeciesId, WeatherId } from '../../core/types';
import type { FightResult, FightSetup, FishInstance, Loadout, Passive, SongDef } from '../fight/api';

/** 节点：钓点、精英、海市、奇遇、修整、海主、天物之影 */
export type NodeKind = 'fish' | 'elite' | 'shop' | 'event' | 'rest' | 'lord' | 'giant';
/** 彩头：这一站赢了偏给哪一类灵机。pu 谱 bian 变招与精进 po 魄 qi 奇物 xian 顺带补弦 qian 顺带得钱 */
export type Gift = 'pu' | 'bian' | 'po' | 'qi' | 'xian' | 'qian';
export interface MapNode { id: string; row: number; col: number; /** 星图上的位置抖动 -1..1 */ jx: number; jy: number; kind: NodeKind; next: string[]; /** 要打的那条 */ foe?: Foe; gift?: Gift; done?: boolean }
export interface Foe { sp: SpeciesId; kind: 'fish' | 'elite' | 'lord' | 'giant'; fish: FishInstance; moves: MoveRef[]; /** 影有多虚：你的伤害倍率 */ thin: number; weather: WeatherId; time: number; zone: string; /** 起雾：手法字不显 */ fog?: boolean; seed: number }

export type Phase = 'map' | 'fight' | 'pick' | 'shop' | 'event' | 'rest' | 'over';
/** 灵机种类：谱节点、变招、魄、奇物、双修、役鱼、杂货、晦气 */
export type BoonKind = 'node' | 'form' | 'soul' | 'relic' | 'bond' | 'mate' | 'goods' | 'curse';
export interface Owned { id: string; lv: number }
/** 摆在面前的一张。lv 为拿到之后的等级 */
export interface Card { id: string; lv: number }
export interface Ware extends Card { price: number; sold?: boolean }
/** 界面画一张灵机要用的全部字 */
export interface BoonView {
  id: string; lv: number; from: number; max: number; name: string; /** 一行副题：主动 / 被动 / 心法 / 三阶魄…… */ type: string; desc: string; /** 升级前的说明 */ was?: string; /** 奇物、晦气的代价 */ cost?: string;
  rarity: 1 | 2 | 3 | 4 | 5; kind: BoonKind; school?: SchoolId; /** 魄与役鱼的鱼种 */ sp?: SpeciesId; ch: string; /** 与手上哪些东西相应，空数组为不搭 */ syn: string[]; /** 秃笔：只看得见花色 */ blind?: boolean;
}

export interface RunState {
  v: 1; seed: number; /** 已做过的随机决定数 */ n: number;
  school: SchoolId; /** 旁门：这一局会遇上的另外两派 */ side: SchoolId[]; tier: number; rod: string;
  layer: number; regions: RegionId[]; map: MapNode[]; at: string | null; path: string[];
  phase: Phase; hp: number; coin: number; deck: Owned[]; /** 上场的主动技，最多 4 */ slots: string[]; /** 永久加减的弦韧上限 */ hpAdd: number;
  jin: number; res: Record<string, number>; store: Record<string, Record<string, number>>;
  /** 本局入池的魄与天涯令换来的奇物 */ souls: SpeciesId[]; extra: string[];
  /** 等着打的那条（奇遇里约的架也放这儿） */ foe?: Foe; foeGift?: Gift; /** 同一位海主或影子跑了几回 */ retry?: number;
  /** 三选一的队列，先看第一份 */ offers: Offer[];
  shop?: { wares: Ware[]; mend: number; swap: number; wash: number; mended?: boolean; ticket?: boolean };
  event?: { id: string; /** 选过之后的结果文字 */ out?: string; got?: string[]; /** 与 got 对齐：这一条是坏事。界面据此上色，别去认文字 */ bad?: boolean[] };
  rest?: { used?: string };
  rerolls: number; /** 下一份三选一的加成（哼一段） */ hum: number; noMercy?: boolean;
  tally: { fights: number; elites: number; lords: number; sec: number; perfects: number; misses: number; chain: number; big: number; coin: number; picks: number; events: string[]; lost: number };
  /** 航海日志，结算页用 */ log: LogLine[];
  over?: Verdict; /** 归岛带来的天涯令倍率 */ mul?: number; /** 已结算入账 */ paid?: boolean;
}
export interface LogLine { layer: number; kind: NodeKind; text: string; sp?: SpeciesId; sec?: number; hp?: number }
export interface Offer { cards: Card[]; /** 还能挑几张 */ left: number; title: string; from: 'win' | 'event' | 'start'; rar: number; gift?: Gift; rerolled?: number }
/** 结算。token 为已乘完各项加成的天涯令 */
export interface Verdict { win: boolean; why: 'win' | 'snapped' | 'quit'; token: number; layer: number; steps: number; lines: { name: string; n: number }[]; killer?: SpeciesId }

/** 场景：在哪片海、什么天气时辰、离哪个钓点不远。at 是建议的船位（世界坐标，水够深） */
export interface Scene { region: RegionId; weather: WeatherId; time: number; zone: string; at: { x: number; z: number }; depth: number }
/** 一场搏鱼要的一切。setup 可直接 createFight(setup) */
export interface ExpFight { setup: FightSetup; scene: Scene; kind: Foe['kind']; /** 界面角标：第二重 · 精英 */ note: string; music: 'expedition' | 'lord' | 'giant' }

/** 开局选择。souls 为玩家已得鱼魄；deps 都给缺省值，测试不用管 */
export interface StartOpt {
  school: SchoolId; /** 第二派：渡口五级可带 */ second?: SchoolId; tier?: number; rod?: string; seed: number;
  souls?: SpeciesId[]; /** 归岛与天涯令带来的 */ rerolls?: number; startBoons?: number; extra?: string[]; tokenMul?: number; /** 已解锁海域，决定北冥会不会出现 */ unlocked?: RegionId[];
}
export interface Expedition {
  readonly s: Readonly<RunState>;
  /** 每变一次 +1 */ readonly rev: number;
  /** 眼下能去的节点 */ choices(): MapNode[];
  /** 眼前这一份三选一（已配好文字） */ current(): BoonView[];
  view(c: Card): BoonView;
  /** 去这个节点；非法则抛错 */ choose(id: string): void;
  fightSetup(): ExpFight;
  /** 交回战果：起获则发潮钱与三选一，弦断即归航，跑鱼则空手过站（海主与影子原地再战，连跑三回就散了，影子散了即归航） */ afterFight(r: FightResult): void;
  /** 三选一：第 i 张；skip 换成一点潮钱；reroll 重掷 */
  pick(i: number): void; skip(): void; reroll(): string | null;
  /** 海市：货架第 i 件 / 补弦 / 把手上一张换成同等的另一张（换曲）/ 洗掉一件晦气。返回不能的原因 */
  buy(i: number): string | null; mend(): string | null; swap(id: string): string | null; wash(id: string): string | null;
  /** 奇遇选第 i 项 */ answer(i: number): string | null;
  /** 修整：mend 补弦 / hone 精修一张 / hum 哼一段 / wash 洗晦气 */ rest(what: 'mend' | 'hone' | 'hum' | 'wash', id?: string): string | null;
  /** 离开海市、奇遇、修整，回到星图 */ leave(): void;
  /** 换上场的技能：把 id 放到第 slot 格 */ equip(slot: number, id: string): void;
  /** 半路归航 */ end(): void;
  /** 当前构筑；不传即平常面板 */ loadout(): Loadout;
  readonly hpMax: number; readonly gear: number;
  serialize(): RunState;
}
export type { Passive, SongDef, EnvState };
