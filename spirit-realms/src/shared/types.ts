/**
 * 灵幻万界 —— 全局类型契约。
 * 模拟层(sim)、服务器(server)、客户端(client)、内容数据(shared/data) 都只依赖这里的定义。
 * 约定：长度单位=米，时间单位=秒，角度=弧度；y 轴向上；rot=0 朝 +z，rot 增大朝 +x（即 dir = (sin rot, cos rot)）。
 * 百分比一律用小数（0.1 = 10%）。
 */

// ───────────────────────── 基础枚举 ─────────────────────────
export type Element = 'fire' | 'water' | 'ice' | 'thunder' | 'wind' | 'wood' | 'rock' | 'shadow' | 'light';
export const ELEMENTS: Element[] = ['fire', 'water', 'ice', 'thunder', 'wind', 'wood', 'rock', 'shadow', 'light'];

export type Family = 'beast' | 'bird' | 'scale' | 'bug' | 'plant' | 'aqua' | 'spirit' | 'mech';
export const FAMILIES: Family[] = ['beast', 'bird', 'scale', 'bug', 'plant', 'aqua', 'spirit', 'mech'];

export type WorldId = 'verdant' | 'ember' | 'frost' | 'tide' | 'sky' | 'shade' | 'gear' | 'primal';
export const WORLD_IDS: WorldId[] = ['verdant', 'ember', 'frost', 'tide', 'sky', 'shade', 'gear', 'primal'];
/** 秘境（搜打撤） */
export type RealmId = 'tomb' | 'mirage' | 'maw';
export const REALM_IDS: RealmId[] = ['tomb', 'mirage', 'maw'];

/** 稀有度：1凡 2良 3珍 4极 5神 */
export type Rarity = 1 | 2 | 3 | 4 | 5;

// ───────────────────────── 灵阵（幻化槽位） ─────────────────────────
/** 四个主动幻化位：兵 / 甲 / 遁(wing) / 器 */
export type ActiveSlot = 'weapon' | 'armor' | 'wing' | 'relic';
export const ACTIVE_SLOTS: ActiveSlot[] = ['weapon', 'wing', 'relic', 'armor'];
/**
 * 灵阵是一个环：兵 -r1- 遁 -r2- 器 -r3- 甲 -r4- 兵。
 * 每个纹位(r1..r4)里的灵兽把自己的【灵纹】同时赋予相邻的两个主动幻技。
 */
export type RuneSlot = 'r1' | 'r2' | 'r3' | 'r4';
export const RUNE_SLOTS: RuneSlot[] = ['r1', 'r2', 'r3', 'r4'];
export const RUNE_LINKS: Record<RuneSlot, [ActiveSlot, ActiveSlot]> = {
  r1: ['weapon', 'wing'], r2: ['wing', 'relic'], r3: ['relic', 'armor'], r4: ['armor', 'weapon'],
};
/** core=坐骑位（阵中央） f1,f2=随行出战 */
export type LoadoutSlot = ActiveSlot | RuneSlot | 'core' | 'f1' | 'f2';
export const LOADOUT_SLOTS: LoadoutSlot[] = ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2'];
/** 槽位 -> 灵兽 uid */
export type Loadout = Partial<Record<LoadoutSlot, string>>;
/** 可以释放的技能键：basic=左键普攻 weapon=右键 armor=Q wing=E relic=R combo=Z(合体技) ult=V(变身) */
export type SkillKey = 'basic' | ActiveSlot | 'combo' | 'ult';
/** 自己的装备，与灵阵是两套（docs/MORPH.md 第 5 节）：兵、帽、衣、鞋、腕 */
export type WearSlot = 'hand' | 'head' | 'body' | 'feet' | 'wrist';
export const WEAR_SLOTS: WearSlot[] = ['hand', 'head', 'body', 'feet', 'wrist'];
/** 身上穿的，值为物品 id；plain=衣装不显样子，照捏脸的来 */
export type Wear = Partial<Record<WearSlot, string>> & { plain?: boolean };

// ───────────────────────── 属性 ─────────────────────────
export type StatKey =
  | 'hp' | 'atk' | 'def' | 'spi'            // 百分比加成（对最终面板）
  | 'crit' | 'critDmg' | 'cdr' | 'move' | 'leech'
  | 'regen'                                  // 每秒回复最大生命的比例
  | 'sp' | 'spRegen' | 'stamina'             // 灵力上限% / 灵力回复% / 体力上限%
  | 'harvest' | 'luck' | 'capture' | 'xp'    // 采集效率 / 掉落品质 / 捕捉率 / 经验
  | 'farm' | 'craft' | 'ranch'               // 种植产量 / 制作速度 / 牧养产出
  | 'heatRes' | 'coldRes'                    // 温度抗性（度）
  | 'dmgTaken' | 'dmgDealt' | 'healing'      // 承伤% 造成伤害% 治疗%
  | 'reaction'                               // 元素反应强度%
  | 'companion'                              // 随行灵兽强度%
  | 'ultGain' | 'ultDur'                     // 真气获取% / 变身多几秒
  | `dmg_${Element}` | `res_${Element}`;
export type StatMods = Partial<Record<StatKey, number>>;

/** 单位的最终面板 */
export interface UnitStats {
  maxHp: number; atk: number; def: number; spi: number;
  /** 其余为 StatKey 的累加值 */
  mods: StatMods;
}

// ───────────────────────── 状态 ─────────────────────────
export type StatusId =
  // 减益
  | 'burn' | 'poison' | 'bleed'                      // 持续伤害（stack 叠层）
  | 'slow' | 'root' | 'stun' | 'frozen' | 'sleep' | 'shock' | 'blind' | 'fear' | 'charm' | 'float'
  | 'ultmark' | 'mark' | 'armorBreak' | 'weaken' | 'silence'
  // 增益
  | 'haste' | 'regen' | 'might' | 'fortify' | 'focus' | 'stealth' | 'lucky' | 'warm' | 'cool'
  | 'feather'                                         // 轻身：缓降/可滑翔
  | 'invuln' | 'reflect' | 'rebirth' | 'overclock' | 'farsight'
  // 特殊
  | 'timestop' | 'wounded';                           // wounded=灵伤（灵兽秘境战败后）
export interface StatusApply { id: StatusId; dur: number; stack?: number; chance?: number; power?: number }

// ───────────────────────── 载荷：战斗 + 生活一体 ─────────────────────────
/**
 * 生活侧作用量。任何幻技命中非战斗目标（资源点/作物/设施/水面/掉落物/机关）时按此结算。
 * 数值参考：1 = 徒手一击的量。不写则由元素默认表 ELEMENT_WORLD 推导。
 */
export interface WorldFx {
  chop?: number;    // 伐木
  mine?: number;    // 采矿
  reap?: number;    // 收割作物/草药/灌木/捕鱼
  till?: number;    // 开垦
  water?: number;   // 浇水（0..1 水分量）
  grow?: number;    // 催熟（秒）
  heat?: number;    // 加热：加速熔炉/灶台、融冰、点燃机关、升温
  charge?: number;  // 充能：供电、激活机括、电鱼
  chill?: number;   // 冷却：水面结冰、保鲜、灭火
  light?: number;   // 光照：夜间作物生长、驱影、显隐
  gust?: number;    // 气流：把掉落物吹向施法者、转动风车、传播种子
  mend?: number;    // 修复建筑
  lure?: number;    // 引诱/安抚野兽（提高捕捉率）
  reveal?: number;  // 显现宝藏/隐藏机关
}
export interface Payload {
  /** 伤害倍率（× 攻击力）。0 = 不造成伤害 */
  power: number;
  element?: Element;          // 默认取技能元素
  gauge?: number;             // 元素附着量，默认 1；0=不附着
  /** 额外元素（灌注类灵纹写入，会与主元素/目标附着互相反应） */
  infuse?: { element: Element; gauge: number }[];
  knock?: number;             // 击退距离(m)，负数=拉近
  lift?: number;              // 击飞高度(m)
  status?: StatusApply[];
  /** 对友方单位：治疗倍率（× 灵力 spi） / 护盾倍率（× 灵力 spi） */
  heal?: number;
  shield?: number;
  leech?: number;             // 吸血比例
  crit?: number; critDmg?: number;
  execute?: number;           // 斩杀线（目标生命比例低于此值直接击败；Boss 改为双倍伤害）
  world?: WorldFx;
}

// ───────────────────────── 技能操作 DSL ─────────────────────────
/** 视觉外形。客户端特效按 shape + element 绘制 */
export type FxShape =
  | 'orb' | 'blade' | 'wave' | 'needle' | 'arrow' | 'spear' | 'shard' | 'rock' | 'boulder' | 'snowball'
  | 'leaf' | 'petal' | 'seed' | 'vine' | 'feather' | 'bubble' | 'drop' | 'flame' | 'fireball' | 'meteor'
  | 'bolt' | 'spark' | 'star' | 'moon' | 'sun' | 'prism' | 'coin' | 'gear' | 'missile' | 'bullet' | 'drone'
  | 'skull' | 'soul' | 'ink' | 'tentacle' | 'claw' | 'fang' | 'fist' | 'hammer' | 'sword' | 'scythe' | 'ring'
  | 'note' | 'web' | 'spore' | 'mushroom' | 'lantern' | 'clock' | 'mirror' | 'portal' | 'tornado' | 'cloud'
  | 'dragon' | 'wolf' | 'bird' | 'fish' | 'butterfly' | 'bat' | 'totem' | 'pillar' | 'crystal' | 'sand' | 'smoke';

interface OpBase {
  delay?: number;             // 相对施放时刻的延迟
  /** 作用点：self=施法者 aim=瞄准点(默认，受 range 限制) target=锁定/命中目标 origin=触发位置(proc/onHit 内默认) */
  at?: 'self' | 'aim' | 'target' | 'origin';
  range?: number;             // aim 点最大距离
  shape?: FxShape;
  element?: Element;          // 覆盖视觉/附着元素
  /** 编译产物：施放方向相对瞄准方向的水平偏转（弧度，π=反向）。瞄准点绕施法者(或 origin)同步旋转。镜影/多重光束/并列领域使用 */
  yaw?: number;
}
/** 近战扇形 */
export interface MeleeOp extends OpBase { op: 'melee'; reach: number; angle: number; hits?: number; interval?: number; payload: Payload; onHit?: SkillOp[] }
/** 投射物。pattern: fan=扇形 ring=环形 rain=从天而降落在目标区(radius=散布 area) burst=连射(interval) */
export interface ProjOp extends OpBase {
  op: 'proj'; pattern?: 'fan' | 'ring' | 'rain' | 'burst'; count: number; spread?: number; interval?: number; area?: number;
  speed: number; radius: number; dist: number; gravity?: number; pierce?: number; bounce?: number; homing?: number; boomerang?: boolean;
  /** 每飞行 1 米半径与威力的增长比例（滚雪球） */
  grow?: number;
  payload: Payload; onHit?: SkillOp[]; onEnd?: SkillOp[];
  trail?: { radius: number; dur: number; tick: number; payload: Payload };
}
/** 光束。follow=跟随施法者朝向 */
export interface BeamOp extends OpBase { op: 'beam'; length: number; width: number; dur: number; tick: number; follow?: boolean; payload: Payload; onHit?: SkillOp[] }
/** 瞬时圆形范围 */
export interface NovaOp extends OpBase { op: 'nova'; radius: number; payload: Payload; onHit?: SkillOp[] }
/** 持续区域。follow=跟随施法者 pull=每 tick 向中心拉拽(m) drift=以该速度沿瞄准方向移动 */
export interface ZoneOp extends OpBase { op: 'zone'; radius: number; dur: number; tick: number; follow?: boolean; pull?: number; drift?: number; payload: Payload; onEnd?: SkillOp[]; onTick?: SkillOp[] }
/** 墙：阻挡敌人与投射物 */
export interface WallOp extends OpBase { op: 'wall'; length: number; height: number; dur: number; payload?: Payload }
/** 位移。dir: aim=瞄准方向 move=移动方向 back=后撤 */
export interface DashOp extends OpBase { op: 'dash'; dist: number; time: number; width?: number; dir?: 'aim' | 'move' | 'back'; invuln?: boolean; payload?: Payload; onHit?: SkillOp[]; onEnd?: SkillOp[]; trail?: { radius: number; dur: number; tick: number; payload: Payload } }
/** 瞬移 */
export interface BlinkOp extends OpBase { op: 'blink'; dist: number; payload?: Payload; onEnd?: SkillOp[] }
/** 腾空 up=高度(m)，glide=赋予滑翔秒数 */
export interface LaunchOp extends OpBase { op: 'launch'; up: number; forward?: number; glide?: number; allies?: number }
/** 增益（自身/半径内友方/随行灵兽），可携带触发器 */
export interface BuffOp extends OpBase {
  op: 'buff'; who: 'self' | 'allies' | 'companions'; radius?: number; dur: number; id?: string; name?: string;
  stats?: StatMods; status?: StatusApply[]; shield?: number; heal?: number;
  procs?: Proc[];
}
/** 召唤物。kind: totem=固定炮台/图腾 spirit=跟随的灵体 beast=召唤灵兽外形的战斗单位 */
export interface SummonOp extends OpBase { op: 'summon'; kind: 'totem' | 'spirit' | 'beast'; count: number; dur: number; hp?: number; interval: number; reach: number; ops: SkillOp[]; species?: string; scale?: number; taunt?: boolean; /** 以施法者外形出现的分身（SummonEnt.form='clone'） */ clone?: boolean }
/** 环绕物 */
export interface OrbitOp extends OpBase { op: 'orbit'; count: number; radius: number; dur: number; speed: number; payload: Payload; release?: SkillOp[]; onHit?: SkillOp[] }
/** 弹跳链 */
export interface ChainOp extends OpBase { op: 'chain'; jumps: number; jumpRange: number; payload: Payload; falloff?: number }
/** 陷阱：arm 秒后激活，踩中触发 */
export interface TrapOp extends OpBase { op: 'trap'; count: number; spread?: number; radius: number; arm: number; dur: number; ops: SkillOp[] }
/** 可站立平台（冰面/云朵/藤桥/光桥）。count>1 时沿瞄准方向铺成桥 */
export interface PlatformOp extends OpBase { op: 'platform'; kind: 'ice' | 'cloud' | 'vine' | 'light' | 'rock'; radius: number; dur: number; count?: number; up?: number }
/** 需要专门代码的特殊效果，见 SpecialId */
export interface SpecialOp extends OpBase { op: 'special'; id: SpecialId; radius?: number; dur?: number; power?: number; count?: number; ops?: SkillOp[]; arg?: string; regrow?: boolean }
export type SkillOp = MeleeOp | ProjOp | BeamOp | NovaOp | ZoneOp | WallOp | DashOp | BlinkOp | LaunchOp | BuffOp | SummonOp | OrbitOp | ChainOp | TrapOp | PlatformOp | SpecialOp;
export type SkillOpKind = SkillOp['op'];

/** 特殊效果清单（战斗引擎逐一实现；括号内为参数含义） */
export type SpecialId =
  | 'rewind'      // 时间回溯：回到 dur 秒前的位置与生命；radius 内已采空的资源点恢复 count 个
  | 'mimic'       // 拟态：以 power 倍率依次施放相邻两个幻技的 ops
  | 'devour'      // 吞噬：吞掉 radius 内最近的低血(power 为生命比例阈值)敌人或矿石/树木，回血并叠攻击
  | 'rebirth'     // 涅槃：dur 秒内受到致命伤时以 power 比例生命重生并施放 ops
  | 'parry'       // 弹反：dur 秒内的下一次受击免伤并对攻击者施放 ops（power 倍率）
  | 'decoy'       // 蜃影：count 个幻象，存在 dur 秒，嘲讽敌人，消失时施放 ops
  | 'timestop'    // 时停：radius 内敌人与敌方投射物静止 dur 秒
  | 'bubble'      // 泡牢：困住目标 dur 秒并使其漂浮，期间捕捉率 +power；掉落物也会被裹走
  | 'magnet'      // 磁吸：radius 内掉落物飞向自己，矿脉额外产出，敌人被拉拽
  | 'soulreap'    // 收魂：把 radius 内 dur 秒内阵亡者的魂火收集为层数，每层使 ops 威力 +power
  | 'overclock'   // 超频：dur 秒内自身冷却流速 ×(1+power)，radius 内设施同享
  | 'dream'       // 入梦：radius 内敌人沉睡 dur 秒，沉睡单位捕捉率 +power
  | 'portal'      // 裂隙：在瞄准点与自身间开一对传送门，存在 dur 秒，队友可用
  | 'cleanse'     // 净化：移除 radius 内友方减益，净化被侵蚀的机关
  | 'reset'       // 以 power 概率重置其他幻技冷却
  | 'taunt'       // 嘲讽 radius 内敌人 dur 秒
  | 'scan'        // 洞察：显示 radius 内宝箱/稀有灵兽/矿脉 dur 秒
  | 'sow'         // 播种：把背包中的种子自动种到 radius 内已开垦空地
  | 'revive'      // 救起 radius 内倒地队友，回复 power 比例生命
  | 'sprout'      // 在作用点长出 count 个临时资源点(arg=资源点 id)；regrow=true 时先让范围内采尽的草木复生，名额有余才另长新的
  | 'weather'     // 改变天气(arg=天气 id) dur 秒
  | 'capture'     // 对 radius 内虚弱野兽自动结契一次（成功率 +power）
  | 'coinrain'    // 掷出灵玉：消耗灵玉造成伤害，击杀返还并提升掉落
  | 'burrow'      // 遁地 dur 秒：不可选中、移速提升，结束时施放 ops
  | 'swap'        // 与目标交换位置
  | 'absorb'      // 吸收 radius 内敌方投射物，每枚回复灵力并强化下一次幻技 power
  | 'link';       // 灵链：dur 秒内与随行灵兽/队友共享治疗与伤害

/** 触发器：在某事件发生时施放 ops */
export type ProcEvent = 'cast' | 'hit' | 'crit' | 'kill' | 'hurt' | 'dash' | 'harvest' | 'reaction' | 'basic';
export interface Proc { on: ProcEvent; chance?: number; icd?: number; ops: SkillOp[]; desc?: string; /** 仅 on:'harvest'：幻技每次采伐命中即触发，不必等到采尽 */ stroke?: boolean }

export type SkillTag = 'melee' | 'proj' | 'beam' | 'area' | 'zone' | 'summon' | 'buff' | 'heal' | 'move' | 'trap' | 'control' | 'guard' | 'terrain' | 'life';
export interface SkillDef {
  id: string;                 // `${speciesId}.${slot}`
  name: string;
  desc: string;               // 战斗效果，中文，具体
  life: string;               // 生活玩法用途，中文，具体
  element: Element;
  tags: SkillTag[];
  cd: number;                 // 冷却
  cost: number;               // 灵力消耗
  cast?: number;              // 前摇(秒) 默认 0.15
  anim?: CastAnim;
  ops: SkillOp[];
}
export type CastAnim = 'slash' | 'thrust' | 'smash' | 'shoot' | 'cast' | 'raise' | 'spin' | 'leap' | 'guard' | 'throw' | 'dash' | 'channel';

// ───────────────────────── 灵纹（修饰词） ─────────────────────────
/**
 * 灵纹由若干 SkillMod 组成，对任何技能都必须有意义（compile.ts 负责对不适用的 op 做等价转换）。
 * 前半为编译期变换，后半会转成运行时 Proc。
 */
export type SkillMod =
  | { k: 'power'; mul: number } | { k: 'area'; mul: number } | { k: 'dur'; mul: number } | { k: 'range'; mul: number }
  | { k: 'cdr'; mul: number }                       // 冷却 ×mul
  | { k: 'cost'; mul: number }
  | { k: 'multi'; add: number }                     // 额外 投射物/召唤物/环绕物/陷阱/弹跳；近战与范围 -> 额外段数(各 45% 威力)
  | { k: 'pierce'; add: number }
  | { k: 'bounce'; add: number }
  | { k: 'homing'; v: number }                      // 追踪；非投射技 -> 自动吸附最近目标
  | { k: 'boomerang' }                              // 去而复返；非投射技 -> 结束时在原地再触发 40%
  | { k: 'grow'; v: number }                        // 滚雪球；非投射技 -> 连续命中同一目标递增
  | { k: 'echo'; times: number; delay: number; power: number }   // 延迟重复施放
  | { k: 'mirror'; power: number }                  // 反方向同时施放
  | { k: 'infuse'; element: Element; gauge: number }             // 灌注第二元素 -> 自触发反应
  | { k: 'prism' }                                  // 每次施放轮换元素
  | { k: 'status'; s: StatusApply }                 // 命中附加状态
  | { k: 'knock'; v: number }                       // 负数=聚拢
  | { k: 'leech'; v: number }
  | { k: 'crit'; rate: number; dmg: number }
  | { k: 'execute'; v: number }
  | { k: 'guard'; shield: number }                  // 施放时获得护盾（×spi）
  | { k: 'haste'; dur: number; v: number }          // 施放时加速
  | { k: 'trail'; element: Element; dur: number; power: number }   // 位移/投射路径留下元素带；其他 -> 作用点留下区域
  | { k: 'world'; mul: number; add?: WorldFx }      // 强化/追加生活作用量
  | { k: 'chain'; jumps: number; power: number }    // 命中后弹向附近目标（含资源点/作物）
  | { k: 'split'; count: number; power: number }    // 命中后分裂
  | { k: 'blast'; radius: number; power: number }   // 命中后爆裂
  | { k: 'gravity'; radius: number; force: number } // 命中点产生引力
  | { k: 'orbit'; count: number; dur: number; power: number }     // 施放后获得环绕物
  | { k: 'totem'; dur: number; interval: number; power: number }  // 施放点留下图腾，持续替你施放该技能
  | { k: 'mine'; count: number; power: number }     // 施放时撒下陷阱，触发该技能的弱化版
  | { k: 'skyfall'; count: number; power: number }  // 命中时从天而降的追加打击
  | { k: 'clone'; power: number; dur: number }      // 分身同步施放
  | { k: 'overcharge'; mul: number; hpCost: number }// 以生命为代价强化
  | { k: 'ramp'; per: number; max: number }         // 每次施放叠层强化
  | { k: 'refund'; chance: number }                 // 概率返还冷却与灵力
  | { k: 'proc'; proc: Proc };                      // 通用触发器

export interface RuneDef {
  id: string;                 // = species id
  name: string;               // 二字灵纹名，如「追风」
  desc: string;               // 对幻技的作用
  life: string;               // 在生活玩法 & 灵枢柱上的作用
  mods: SkillMod[];
}

// ───────────────────────── 幻化形态 ─────────────────────────
export type WeaponType = 'sword' | 'greatsword' | 'dagger' | 'spear' | 'hammer' | 'scythe' | 'bow' | 'gun' | 'staff' | 'fist' | 'whip' | 'fan' | 'ring' | 'umbrella' | 'lute' | 'cannon';
export type ArmorType = 'plate' | 'robe' | 'shell' | 'cloak' | 'exo' | 'scale' | 'bark' | 'crystal';
export type WingType = 'feather' | 'bat' | 'butterfly' | 'dragon' | 'crystal' | 'jet' | 'cloud' | 'fin' | 'leaf' | 'spirit' | 'board' | 'tails';
export type RelicType = 'lantern' | 'bell' | 'orb' | 'mirror' | 'gourd' | 'tome' | 'totem' | 'mask' | 'hourglass' | 'drum' | 'compass' | 'chest' | 'brush' | 'seal' | 'flute' | 'mortar';

export interface FormDef {
  kind: string;               // WeaponType | ArmorType | WingType | RelicType（按槽位）
  name: string;               // 幻化后的装备名，如「青叶·千旋剑」
  desc: string;               // 外观与来历一句话
  stats: StatMods;            // 装备时的被动属性（可含生活属性）
  passive?: { desc: string; procs?: Proc[] };
  skill: SkillDef;
  /** 觉醒：熟练度达到 2/3 阶时附加的修饰（作用于本技能） */
  awaken: [{ desc: string; mods: SkillMod[] }, { desc: string; mods: SkillMod[] }];
}
/** 变身时这只灵兽带来的东西（docs/MORPH.md 第 3 节）。持续时间与普攻人人一样，见 constants 的 MORPH */
export interface UltDef {
  name: string; desc: string;
  /** 每只主位灵兽各给三成（MORPH.share） */
  stats: StatMods;
  /** 由它领头时的开场一击 */
  start: SkillOp[];
  /** 变身期间它自己那一位的幻技获得的修饰；兵位那份另减半加在普攻上 */
  mods?: SkillMod[];
}

// ───────────────────────── 灵兽 ─────────────────────────
export type BodyPlan =
  | 'quad' | 'biped' | 'bird' | 'bat' | 'serpent' | 'dragon' | 'fish' | 'whale' | 'manta' | 'turtle' | 'crab' | 'octopus' | 'clam'
  | 'moth' | 'beetle' | 'mantis' | 'toad' | 'blob' | 'mushroom' | 'pinwheel' | 'ghost' | 'golem' | 'drone' | 'chest' | 'swords';
export interface BodySpec {
  plan: BodyPlan;
  size: number;               // 站立高度(m)，普通灵兽 0.6~2，Boss 4~8
  colors: { main: string; belly: string; accent: string; glow: string; eye: string };
  /** 体型比例 0.5~2，默认 1 */
  prop?: { head?: number; body?: number; legs?: number; neck?: number; tail?: number; ears?: number; wings?: number; plump?: number };
  /** 特征部件，自由组合：见 docs/DESIGN.md「灵兽特征部件表」 */
  features: string[];
  hover?: number;             // 离地悬浮高度
}
/** AI 可用招式（野生/随行/Boss 共用） */
export interface BeastAttack {
  id: string; name: string; ops: SkillOp[]; element?: Element;
  min?: number; range: number;   // 使用距离
  cd: number; windup: number;    // 前摇（会显示预警）
  /** 预警形状 */
  tele?: { kind: 'circle' | 'cone' | 'line' | 'none'; size: number; angle?: number; at?: 'self' | 'target' };
  phase?: number;                // Boss：从第几阶段开始可用（1/2/3）
  weight?: number;
}
export type WorkKind = 'heat' | 'water' | 'grow' | 'chop' | 'mine' | 'reap' | 'power' | 'cool' | 'craft' | 'ranch' | 'light' | 'guard' | 'haul';
export type FeedTag = 'grass' | 'meat' | 'fish' | 'fruit' | 'mineral' | 'spirit';
export interface SpeciesDef {
  id: string; no: number; name: string; title: string; desc: string;
  element: Element; element2?: Element; family: Family; rarity: Rarity;
  world: WorldId | RealmId; boss?: boolean;
  base: { hp: number; atk: number; def: number; spi: number; spd: number };  // 见 formulas.ts，基准 100；spd=移动速度 m/s
  body: BodySpec;
  signature: ActiveSlot;      // 本命位：该位幻技威力 +25%
  forms: Record<ActiveSlot, FormDef>;
  rune: RuneDef;
  ult: UltDef;
  attacks: BeastAttack[];     // 普通 2~3 个；Boss 5~7 个
  companion: { role: 'assault' | 'guard' | 'support' | 'gather'; aura: StatMods; desc: string };
  work: Partial<Record<WorkKind, number>>;   // 1~5
  ranch: { product: string; every: number; feed: FeedTag[]; likes: string[] };
  temper: 'timid' | 'neutral' | 'aggressive' | 'territorial';
  active: 'day' | 'night' | 'any';
  capture: { base: number; hint: string };   // base 0.02~0.6；hint 给图鉴看的捕捉提示
  drops: { item: string; n: [number, number]; chance: number }[];
}

/** 资质 0~100 */
export interface Talents { hp: number; atk: number; def: number; spi: number }
/** 玩家拥有的一只灵兽 */
export interface BeastInst {
  uid: string; sp: string; nick?: string;
  lv: number; xp: number; sex: 0 | 1; shiny: boolean;
  tal: Talents;
  traits: string[];           // 特性 id，见 data/traits.ts
  mut?: string;               // 秘境异变 id，见 data/traits.ts
  /** 传承灵纹：繁育继承 / 灵纹刻印得到的第二灵纹（species id） */
  rune2?: string;
  bond: number;               // 亲密 0~100
  mastery: number;            // 幻化熟练经验；阶位见 formulas.masteryRank
  hunger: number; mood: number;   // 0~100
  hp: number;                 // 0~1 比例
  wound?: number;             // 灵伤剩余秒数
  gen: number;                // 繁育代数
  /** 因灵伤/驻守暂离的阵位 [阵谱序号, 槽位]，恢复后自动归位 */
  back?: [number, LoadoutSlot][];
  /** 位置：box=灵兽囊 party 由 loadout 推导 bld:<entId>=驻守/放养 */
  at: string;
}

// ───────────────────────── 羁绊共鸣 ─────────────────────────
export interface ResonanceDef {
  id: string; name: string; desc: string; life?: string;
  kind: 'element' | 'family' | 'bond';
  need: { element?: Element; family?: Family; count?: number; species?: string[] };
  stats?: StatMods;
  mods?: SkillMod[];                                      // 作用于全部幻技
  slotMods?: Partial<Record<ActiveSlot, SkillMod[]>>;
  procs?: Proc[];
  combo?: SkillDef;                                       // 合体技（Z 键）
}

/** 编译结果：灵阵 -> 实际可释放技能。sim 执行、UI 展示用同一份 */
export interface CompiledSkill {
  key: SkillKey; name: string; element: Element; tags: SkillTag[];
  cd: number; cost: number; cast: number; anim: CastAnim;
  ops: SkillOp[];
  procs: Proc[];
  atk: number;                // 该技能使用的攻击力（玩家基础 + 幻化灵兽）
  spi: number;
  baseSpi?: number;          // 普攻借用兵位灵力，不能把附身对幻技的修正也借走
  hpCost?: number; refund?: number; ramp?: { per: number; max: number }; prism?: boolean;
  /** UI 说明：[来源, 描述] */
  lines: { from: string; text: string }[];
  species?: string;
}
export interface CompiledLoadout {
  basic: { type: WeaponType; element: Element; combo: { ops: SkillOp[]; dur: number; anim: CastAnim }[]; atk: number; procs: Proc[] };
  skills: Partial<Record<ActiveSlot, CompiledSkill>>;
  combo?: CompiledSkill;
  /** 变身：四主位灵兽不足两只时没有。lead=放开场一击的那只，slot=它在哪一位；stats 是各位已乘三成后的总和；dur 是底数，另加面板上的 ultDur */
  ult?: { lead: string; slot: ActiveSlot; name: string; desc: string; start: SkillOp[]; atk: number; spi: number; dur: number; stats: StatMods };
  resonances: { id: string; name: string; desc: string; tier?: number }[];
  stats: StatMods;
  procs: Proc[];              // 被动触发器
  flat: { hp: number; atk: number; def: number; spi: number };
}

// ───────────────────────── 元素反应 ─────────────────────────
export interface ReactionDef {
  id: string; name: string; pair: [Element, Element];
  desc: string; life: string;
  color: string;
  ops: SkillOp[];             // 在反应点施放（origin）
  world?: WorldFx; worldRadius?: number;
}

// ───────────────────────── 物品 / 配方 ─────────────────────────
export type ItemCat = 'mat' | 'food' | 'seed' | 'tool' | 'talisman' | 'potion' | 'fert' | 'feed' | 'seal' | 'key' | 'loot' | 'special' | 'wear';
/** 程序化图标外形（客户端用 canvas 绘制） */
export type IconShape =
  | 'log' | 'stone' | 'ore' | 'bar' | 'crystal' | 'gem' | 'leaf' | 'fiber' | 'berry' | 'fruit' | 'grain' | 'root' | 'flower' | 'mushroom' | 'seed' | 'herb'
  | 'meat' | 'fish' | 'egg' | 'milk' | 'honey' | 'wool' | 'silk' | 'hide' | 'bone' | 'feather' | 'shell' | 'pearl' | 'coral' | 'tooth' | 'claw'
  | 'bowl' | 'plate' | 'bread' | 'skewer' | 'soup' | 'cake' | 'drink' | 'bottle' | 'pill' | 'powder' | 'sack' | 'talisman' | 'scroll' | 'book' | 'key' | 'coin' | 'jade' | 'seal' | 'core' | 'orb'
  | 'gear' | 'circuit' | 'cell' | 'plank' | 'brick' | 'cloth' | 'rope' | 'lantern' | 'axe' | 'pick' | 'hoe' | 'can' | 'sickle' | 'hammer' | 'rod' | 'mask' | 'sword' | 'relic' | 'heart' | 'eye' | 'star' | 'dust'
  | `arm_${WeaponType}` | 'hat' | 'coat' | 'boot' | 'cuff';   // 自己的装备：十六种兵器与四件衣装
export interface ItemDef {
  id: string; name: string; desc: string; cat: ItemCat; rarity: Rarity;
  stack: number; value: number;                 // value=灵玉售价
  icon: { shape: IconShape; c1: string; c2: string };
  food?: { hunger: number; hp?: number; sp?: number; buff?: { name: string; dur: number; stats: StatMods; status?: StatusApply[] } };
  feed?: { tag: FeedTag; value: number };       // 喂养灵兽：饱食值
  seed?: { crop: string };
  tool?: { fx: WorldFx; tier: number; swing: number };
  talisman?: { bonus: number };                 // 契符：捕捉倍率
  fert?: { quality: number; grow: number };
  seal?: { species: string };                   // 灵纹刻印
  learn?: { insight?: number; xp?: number };    // use='learn'：研读后获得悟性/经验
  use?: 'eat' | 'plant' | 'throw' | 'tool' | 'seal' | 'fert' | 'learn' | 'revive' | 'heal' | 'recall';
  /** 穿戴品：tier 0~8 见 docs/MORPH.md 第 5 节；flat 为面板点数，stats 为百分比与特色；weapon 只有兵器有 */
  wear?: { slot: WearSlot; tier: number; lv: number; flat?: { hp?: number; atk?: number; def?: number; spi?: number }; stats?: StatMods; weapon?: WeaponType };
}
export interface ItemStack { id: string; n: number; q?: Rarity }   // q=作物/料理品质
export interface RecipeDef {
  id: string; out: { id: string; n: number }; in: { id: string; n: number }[];
  station: 'hand' | string;                     // 'hand' 或 StationKind
  time: number; tech?: string; cat: 'basic' | 'material' | 'tool' | 'food' | 'potion' | 'talisman' | 'farm' | 'special' | 'wear';
}
export type StationKind = 'workbench' | 'furnace' | 'cookpot' | 'alchemy' | 'loom' | 'forge' | 'assembler' | 'research';

// ───────────────────────── 建筑 ─────────────────────────
export type BuildFunc =
  | { t: 'struct' }                              // 纯结构
  | { t: 'door' } | { t: 'chest'; slots: number } | { t: 'bed' } | { t: 'sign' }
  | { t: 'station'; kind: StationKind; speed: number }
  | { t: 'plot'; slots: number }                 // 种植床（不依赖地形开垦）
  | { t: 'pillar' }                              // 灵枢柱：灵兽驻入后按其 work 发挥作用
  | { t: 'runepillar' }                          // 纹柱：把灵纹赋予附近灵枢柱
  | { t: 'ranch'; slots: number; radius: number }
  | { t: 'nest' }                                // 育灵巢：繁育/孵化
  | { t: 'gate' }                                // 星门：世界传送
  | { t: 'altar' }                               // 共鸣祭坛
  | { t: 'riftgate' }                            // 秘境裂门
  | { t: 'light'; radius: number } | { t: 'heater'; radius: number; temp: number }
  | { t: 'market' } | { t: 'healer' } | { t: 'trough'; slots: number } | { t: 'decor'; comfort: number };
export interface BuildingDef {
  id: string; name: string; desc: string;
  cat: 'struct' | 'station' | 'farm' | 'ranch' | 'spirit' | 'portal' | 'decor';
  size: [number, number, number];                // 宽(x) 高(y) 深(z)，rot=0 时
  snap: 'grid' | 'edge' | 'top' | 'free';        // grid=2m 网格 edge=网格边(墙/门/栏) top=只能放在结构顶上或地面 free=自由
  solid: boolean; walkTop?: boolean;             // 是否阻挡 / 顶面可站立
  cost: { id: string; n: number }[]; tech?: string; hp: number;
  func: BuildFunc; power?: number;               // 正=耗电 负=发电
  model: string;                                 // 客户端模型 id（默认同 id）
  limit?: number;
  /** 附带的照明半径 / 取暖 [半径, 升温]，供灶火之类兼具灯与炉的建筑使用（专职灯具与暖炉用 func） */
  glow?: number; warm?: [number, number];
}

// ───────────────────────── 作物 / 科技 / 任务 ─────────────────────────
export interface CropDef {
  id: string; name: string; desc: string; out: { id: string; n: [number, number] }; seed: string;
  grow: number;                                  // 总成长秒数（湿润状态）
  thirst: number;                                // 每秒耗水 0..1
  regrow?: number;                               // 收割后回到该成长比例
  climate?: WorldId[];                           // 适宜世界（+50% 速度）
  likes?: Element;                               // 受该元素作用时额外催长且品质提升
  mutate?: { element: Element; into: string; chance: number }[];   // 元素变异
  look: { shape: 'grain' | 'leafy' | 'root' | 'vine' | 'bush' | 'flower' | 'mushroom' | 'tree' | 'crystal'; c1: string; c2: string; h: number };
}
export interface TechDef {
  id: string; name: string; desc: string; branch: 'survive' | 'farm' | 'spirit' | 'build' | 'realm' | 'mech';
  tier: number; col: number;                     // UI 坐标
  cost: { id: string; n: number }[]; insight: number; req: string[];
  unlock?: { slot?: LoadoutSlot[]; world?: WorldId; stats?: StatMods; preset?: number };
}
export type QuestGoal =
  | { t: 'capture'; sp?: string; element?: Element; n: number } | { t: 'kill'; sp?: string; n: number } | { t: 'boss'; sp: string }
  | { t: 'gather'; item: string; n: number }     // 累计获得
  | { t: 'have'; item: string; n: number }       // 提交物品
  | { t: 'craft'; item: string; n: number } | { t: 'build'; bld: string; n: number }
  | { t: 'equip'; slot: LoadoutSlot; n?: number } | { t: 'cast'; key: SkillKey; n: number }
  | { t: 'reaction'; id?: string; n: number } | { t: 'harvest'; crop?: string; n: number }
  | { t: 'breed'; n: number } | { t: 'station'; n: number }  // station=驻守灵枢柱
  | { t: 'tech'; id: string } | { t: 'visit'; world: WorldId } | { t: 'extract'; realm?: RealmId; tier?: number; n: number }
  | { t: 'talk'; npc: string } | { t: 'resonance'; id?: string; n: number } | { t: 'codex'; n: number } | { t: 'level'; lv: number }
  | { t: 'wear'; slot: WearSlot; /** 至少第几代；不写则穿着就算 */ tier?: number }                // 那一处穿戴着装备（hand=手里拿着自己的兵器）
  | { t: 'ride'; n: number };                    // 骑上坐骑的次数
export interface QuestDef {
  id: string; name: string; chapter: 'main' | 'side' | 'world'; desc: string; npc?: string;
  goals: { g: QuestGoal; text: string }[];
  rewards: { items?: { id: string; n: number }[]; xp?: number; insight?: number; jade?: number; beast?: { sp: string; lv: number } };
  req?: string[]; tip?: string;
}
export interface NpcDef { id: string; name: string; title: string; world: WorldId; look: { hue: number; hat: string; robe: string }; lines: string[]; shop?: { sell: { id: string; price: number }[] } }

// ───────────────────────── 世界 ─────────────────────────
export type WeatherId = 'clear' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'sand' | 'ash' | 'fog' | 'wind' | 'aurora' | 'spiritrain';
export type UnlockCond =
  | { t: 'boss'; sp: string; text: string } | { t: 'tech'; id: string; text: string }
  | { t: 'offer'; items: { id: string; n: number }[]; text: string }           // 在星门献上物品
  | { t: 'quest'; id: string; text: string }
  | { t: 'resonance'; element: Element; count: number; text: string }          // 在共鸣祭坛以共鸣开启
  | { t: 'codex'; n: number; text: string } | { t: 'extract'; realm: RealmId; tier: number; text: string }
  | { t: 'cores'; n: number; text: string };                                   // 集齐界核
export interface NodeDef {
  id: string; name: string; kind: 'tree' | 'rock' | 'ore' | 'bush' | 'herb' | 'fish' | 'crystal' | 'lock';
  hp: number; tier: number; need: (keyof WorldFx)[];   // 可作用的方式
  drops: { item: string; n: [number, number]; chance: number }[];
  respawn: number; radius: number; height: number;
  /** 元素加成：受到该元素作用时产出翻倍 */
  bonus?: Element;
  /** lock 类（元素机关）：满足 need 后开启奖励 */
  model: string; c1: string; c2: string;
}
export interface TerrainSpec {
  style: 'hills' | 'dunes' | 'glacier' | 'archipelago' | 'skyisles' | 'chasm' | 'terraces' | 'primal' | 'ruins' | 'mirage' | 'maw';
  amp: number; scale: number; water: number | null;    // 水面高度，null=无水
  void?: number;                                       // 低于此高度视为虚空（浮空岛）
  core?: number;                                       // 旧图边长：主世界先按它原样生成岛的核心，再往外续写到 size
}
export interface WorldTheme {
  sky: { top: string; horizon: string; sun: string }; night: { top: string; horizon: string };
  fog: { color: string; near: number; far: number };
  ground: { low: string; mid: string; high: string; cliff: string; path: string };
  water?: { shallow: string; deep: string; glow?: number };
  flora: string[];                                     // 装饰植被 id（客户端绘制）
  particles?: string;                                  // 环境粒子 id
  light: { sun: string; intensity: number; ambient: string; ambientIntensity: number };
  music: string;                                       // 音乐主题 id
}
export interface WorldDef {
  id: WorldId | RealmId; name: string; title: string; desc: string;
  lv: [number, number]; size: number;                  // 边长(m)，中心为原点
  terrain: TerrainSpec; theme: WorldTheme;
  temp: number;                                        // 基础体感温度(℃) 舒适区 10~32
  weather: { id: WeatherId; w: number }[];
  nodes: { id: string; n: number }[];                  // 旧图（核心）范围内的数量；写进老存档的布置指纹，不可改动
  outer?: { id: string; n: number }[];                 // 扩岛新添的地面上另加的数量（机关由地形生成放置，编号接在旧的之后；其余见 progress/nodes.ts 的 wilds）
  spawns: { sp: string; w: number; time?: 'day' | 'night'; near?: 'water' | 'forest' | 'high' | 'any' }[];
  boss?: { sp: string; lv: number };
  npcs: string[];
  /** 任一组条件满足即可解锁（组内需全部满足） */
  unlock: UnlockCond[][];
  core?: string;                                       // 界核物品 id
  gravity?: number;                                    // 默认 1
}
export interface RealmDef extends WorldDef {
  id: RealmId; realm: true;
  dur: number;                                         // 总时长（秒）
  containers: { id: string; n: number }[];
  mutators: string[];                                  // 可能出现的词缀 id
  exclusive: string[];                                 // 独占灵兽
  loot: { item: string; w: number; minTier?: number }[];
}
export interface ContainerDef { id: string; name: string; search: number; rolls: [number, number]; bias: number; model: string; lock?: Element }
export interface RealmMutator { id: string; name: string; desc: string; good: boolean }
export interface TraitDef { id: string; name: string; desc: string; stats?: StatMods; mods?: SkillMod[]; work?: number; rarity: Rarity }

// ───────────────────────── 玩家存档 ─────────────────────────
export interface QuestState { id: string; prog: number[]; done?: boolean }
export interface PlayerSave {
  pid: string; name: string; look: { hue: number; hair: number; skin: number; robe: number; av?: import('./avatar').Avatar };
  lv: number; xp: number; jade: number; insight: number;
  bag: (ItemStack | null)[];                          // 背包格
  hot: (string | null)[];                             // 快捷栏 0..7：物品 id
  beasts: BeastInst[];
  presets: Loadout[]; preset: number;                 // 多套阵谱
  quests: QuestState[]; questsDone: string[];
  codex: Record<string, { seen: boolean; caught: number; forms: ActiveSlot[] }>;
  reactions: string[]; resonances: string[];          // 已发现
  hp: number; hunger: number; world: string; x: number; y: number; z: number;
  bedWorld?: string; bed?: [number, number, number];
  buffs: { name: string; left: number; stats: StatMods; food?: boolean }[];   // 料理/丹药增益（food=料理，同时只能有一种）
  stats: Record<string, number>;                      // 统计
  safe: number;                                       // 秘境保险格数
  tutorial: number;
  /** 做过的工具，数值为最高阶位 1~3：永久生效，不占行囊（见 shared/kit.ts） */
  kit?: { axe?: number; pick?: number; sickle?: number; hoe?: number; can?: number };
  marks?: Record<string, number>;                     // 进度标记（任务回溯/图鉴首次，不同步）
  /** 身上穿的自己的装备 */
  wear?: Wear; /** 每套阵谱各记各的兵器种类：切过来时行囊里有同种的就换上最好的那把 */ arms?: (WeaponType | null)[];
  /** 代为收着、等行囊腾出格子就送到的东西（老屋退料），不同步 */
  owed?: ItemStack[];
}
export interface GameSave {
  v: number; id: string; name: string; seed: number; created: number; played: number;
  day: number; time: number;                          // time 0..1，0.25=日出 0.75=日落
  tech: string[]; worlds: WorldId[]; offered: Record<string, number>;
  bossKills: Record<string, number>;
  players: Record<string, PlayerSave>;
  worldState: Record<string, unknown>;                // 各系统按 `${worldId}:${system}` 存
  rules: { pvp: boolean; difficulty: 1 | 2 | 3 };
}
