/**
 * 附身：灵兽附在什么上，什么就有它的本事。规矩见 docs/ATTACH.md。
 * 数值、每只附在招上的变化、附在家里每样东西上干什么，全在这张表里；加灵兽、加家具只加条目。
 */
import type { ActiveSlot, Element, SkillMod } from '../types';

export const ATTACH = {
  /** 打下来的最多带四只，第五只顶掉最早的 */ loose: 4,
  /** 一样东西最多附两只：第三只顶掉第二只 */ host: 2,
  /** 刚放完招的那只亮多少秒；亮着时打它，一下顶几下 */ lit: 2, litMul: 3,
  /** 吃掉夺宝者几成血量的伤害才掉一只；一次施放最多敲掉一只的几成(招式能打几十下，不封顶就一招清空) */ crack: .22, castCap: .5,
  /** 剩三只、两只、一只时，隔几秒必放一招 */ beat: [2.6, 3.2, 4],
  /** 试玩守卫共用底子，免得随机到三只甲厚的拖慢整局 */
  introHp: 1750, guardHp: 13300, guardDef: 65, skillMul: .7, basicMul: 1,
  /** 雷火连环命中沿用界主的爆发保护，按最大气血计算 */
  burst: .065, rate: .019, mercy: .42,
  /** 最后一只的攻守补偿。多段雷火、治疗和厚甲按实战折算 */
  finish: {
    leafox: [2.7, .94], pebblehog: [1.4, 1.1], dewmoth: [.85, 1.28],
    voltel: [.41, .85], cindercub: [.91, .94], magnetoad: [.8, 1.12],
  } as Record<string, [out: number, taken: number]>,
  /** 站多近能附、能敲 */ reach: 3.4,
  /** 敲过之后歇几秒；连着动时每件隔几秒；平时自己干活隔几秒 */ knock: 1.6, hop: .3, idle: 8,
  /** 收到 knock 事件后隔几秒才真起作用，画面照这个对上 */ delay: .35,
  /** 掉落被吸到离箱子几米内就自己跳进去 */ chest: 3, echo: .15,
  /** 相对出生平地中心的院界，整件都要放得下 */
  yard: { left: -9.5, right: 12.5, back: -8, front: 8 },
} as const;

/** 能附的家什：建筑 id，或一块地 */
export type Perch = 'well' | 'scarecrow' | 'lamp_paper' | 'lamp_stone' | 'plot';
export const PERCHES: Record<Perch, string> = { well: '青石灵井', scarecrow: '稻草人', lamp_paper: '竹骨灯笼', lamp_stone: '石灯笼', plot: '金瓜地' };

/**
 * 摆阵：灵兽决定干什么，家什决定怎么铺开，碰到的东西自己起反应。
 * 只写规矩，不写配方：代码里不许出现「这只加这样东西才如何」。
 */
/** 一只一个动作，对谁都一样。el=先把哪种元素沾上去；吸不沾 */
export type Verb = 'rain' | 'zap' | 'heat' | 'slam' | 'reap' | 'pull';
export const VERBS: Record<Verb, { name: string; el?: Element; /** 一句话，直接给玩家看 */ does: string }> = {
  rain: { name: '下雨', el: 'water', does: '碰到的都淋湿，地喝饱水' },
  zap: { name: '放电', el: 'thunder', does: '碰到的都带电，活的麻一下' },
  heat: { name: '发热', el: 'fire', does: '碰到的都烤热，灯会亮，人暖和' },
  slam: { name: '砸', el: 'rock', does: '震一下，矿石碎开，野兽弹飞' },
  reap: { name: '割', el: 'wood', does: '熟的割下来，树砍倒' },
  pull: { name: '吸', does: '掉在地上的、碎开的矿石都拽过来' },
};
/** 一样家什一种铺法。r=够多远；pick=只挑最近几样挨个点(力道各自十足)；focus=只对准一处，那一处周围几米都算，力道翻几倍 */
export interface Spread { say: string; r: number; pick?: number; focus?: { r: number; k: number } }
export const SPREADS: Record<Perch, Spread> = {
  well: { say: '铺一大圈', r: 6 },
  scarecrow: { say: '扫身边一圈', r: 4 },
  lamp_paper: { say: '挨个点最近三样', r: 8, pick: 3 },
  lamp_stone: { say: '对准一处使劲', r: 9, focus: { r: 2.6, k: 2.5 } },
  plot: { say: '就在这片地里', r: 1.2 },
};
export const perchOf = (def?: string, plot = false): Perch | undefined => plot ? 'plot' : def && def !== 'plot' && def in PERCHES ? def as Perch : undefined;

/** 住进一样东西之后的本事。hint 一句话说清会看到什么，名字与 hint 直接给玩家看 */
export interface Knack { name: string; hint: string }
export interface AttachDef {
  /** 在家干的那一件事 */ verb: Verb;
  /** 附在招上：一个词说清变化，接在招名后面 */ word: string; mods: SkillMod[];
  on: Record<Perch, Knack>;
}
export const ATTACH_BEASTS: Record<string, AttachDef> = {
  leafox: {
    verb: 'reap', word: '一变三', mods: [{ k: 'multi', add: 2 }, { k: 'power', mul: .88 }],
    on: {
      well: { name: '旋叶井', hint: '井口卷出一圈叶刃，一大片熟庄稼齐齐割下' },
      scarecrow: { name: '旋叶手', hint: '两臂转出叶刃，熟了的庄稼一圈割下来' },
      lamp_paper: { name: '飞叶灯', hint: '三片叶子飞出去，割最近的三丛' },
      lamp_stone: { name: '镰影灯', hint: '一道大镰影落在一处，熟的割光，树也砍倒' },
      plot: { name: '一藤三瓜', hint: '一根藤上结三个' },
    },
  },
  pebblehog: {
    verb: 'slam', word: '变大', mods: [{ k: 'area', mul: 1.7 }],
    on: {
      well: { name: '地动井', hint: '井里轰地顶出石柱，整片地跟着一震' },
      scarecrow: { name: '夯地', hint: '蹦起来砸一下，身边的矿石碎开，野兽弹飞' },
      lamp_paper: { name: '落石灯', hint: '扔三块石头，砸最近的三样' },
      lamp_stone: { name: '山印灯', hint: '一方大印砸在一处，再硬的矿也开' },
      plot: { name: '山君瓜', hint: '瓜长得比人还高' },
    },
  },
  dewmoth: {
    verb: 'rain', word: '一路下雨', mods: [{ k: 'trail', element: 'water', dur: 5, power: .05 }],
    on: {
      well: { name: '甘霖井', hint: '井上聚起一朵云，把旁边的地都浇透' },
      scarecrow: { name: '洒露手', hint: '两手甩出露珠，身边一圈全湿' },
      lamp_paper: { name: '滴露灯', hint: '三颗大水珠飞出去，浇最干的三块' },
      lamp_stone: { name: '瀑布灯', hint: '一帘瀑布冲在一处，积成水洼' },
      plot: { name: '露珠瓜', hint: '瓜皮挂满露水，自己往旁边滴，邻田不用浇' },
    },
  },
  voltel: {
    verb: 'zap', word: '连着劈', mods: [{ k: 'chain', jumps: 4, power: .5 }],
    on: {
      well: { name: '雷泉', hint: '一道雷冲上天再散开劈下，一大圈都带上电' },
      scarecrow: { name: '抖电', hint: '浑身一抖，电网铺开，踩进来的野兽全麻住' },
      lamp_paper: { name: '放电灯', hint: '挨个劈最近的三样，湿的先劈' },
      lamp_stone: { name: '惊雷灯', hint: '攒一下，一道粗雷劈在一处' },
      plot: { name: '响雷瓜', hint: '熟了噼啪作响，一碰就炸开，瓜掉一地' },
    },
  },
  cindercub: {
    verb: 'heat', word: '一路留火', mods: [{ k: 'trail', element: 'fire', dur: 4, power: .05 }],
    on: {
      well: { name: '温泉井', hint: '冒热气的泉水漫开一圈，站进去回血' },
      scarecrow: { name: '火拳手', hint: '左右开弓打出火拳，身边一圈烤热' },
      lamp_paper: { name: '火苗灯', hint: '三朵火苗飘出去，点着最近的三样' },
      lamp_stone: { name: '熔炉灯', hint: '一束火光烤着一处，矿石烤到发红' },
      plot: { name: '灯笼瓜', hint: '瓜瓤自己发光，夜里照亮一片' },
    },
  },
  magnetoad: {
    verb: 'pull', word: '吸成一团', mods: [{ k: 'gravity', radius: 5, force: 3 }],
    on: {
      well: { name: '聚宝井', hint: '一大圈掉在地上的，转着圈被吸到井口' },
      scarecrow: { name: '甩磁锤', hint: '甩出一把大锤又收回来，沿路的全带回' },
      lamp_paper: { name: '引磁灯', hint: '把最近的三样拽到灯下' },
      lamp_stone: { name: '吸铁灯', hint: '对准一处猛吸，一堆全飞过来' },
      plot: { name: '浮空瓜', hint: '瓜离了地，牵着藤飘在半空' },
    },
  },
};
// 大范围会多吃几枚冰刺，异元素痕迹会反复引出反应。连同灵力一起折算。
export const ATTACH_POWER: Record<string, Partial<Record<ActiveSlot, number | [atk: number, spi: number]>>> = {
  leafox: { weapon: .94 },
  pebblehog: { weapon: .9, armor: .64 },
  dewmoth: { armor: .88, relic: .8 },
  cindercub: { weapon: [1, .4], wing: .93, armor: .45, relic: .58 },
};
export const attachable = (sp?: string) => !!sp && sp in ATTACH_BEASTS;

// ───────── 给界面看的状态 ─────────
export interface Rider { uid: string; sp: string; /** 未结算的战利品 */ loose?: boolean }
export interface AttachView {
  tour?: import('./attach-tour').BeatId; point?: number; /** 领着做头一样时，该拿哪只放到 point 上 */ need?: keyof typeof import('./attach-tour').RICE; site?: { x: number; y: number; z: number }; inRing?: boolean; flying?: ActiveSlot;
  /** 摆出目标时立即点亮，发现册还要等收割、入箱 */ earned?: string[];
  /** 交战后五秒内延后弹发现卡 */ fighting?: boolean;
  /** 手上托着的那只 */ palm?: string;
  /** 能拿到手上的：打下来的在前，家里养的在后 */ hand: Rider[];
  /** 等待可用招式或玩家指定冷却中的招式 */ primed?: boolean;
  /** 附在四位幻技上的 */ on: Partial<Record<ActiveSlot, Rider[]>>;
  /** 住在家什里的：uid -> 实体 id */ home: Record<string, number>;
  /** 眼下对准的敌人与部位；auto=没点过，跟着亮的走 */ aim?: { id: number; uid: string; auto: boolean };
}
/** 敌人身上附着的一只。crack=裂到几成；last=最后一只，打不下来，跟它一起倒 */
export interface PartView { uid: string; sp: string; slot: ActiveSlot; crack: number; last?: boolean }
/** 家里头一回起某种反应、出某种产物。steps 按实际先后：谁先沾上、谁后沾上、谁收下、谁送走，没有的不写 */
export interface ArrayView { steps: { sp: string; perch: Perch }[]; /** 反应 id */ react?: string; /** 产物的物品 id */ item?: string }
