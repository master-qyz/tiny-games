// 搏鱼模拟的公共契约。sim/fight 实现；sim/build、sim/giants、render、ui、audio 依赖它。
// 纯逻辑：不碰 DOM / three，不用 Math.random / Date。
//
// 时间：外层每真实 1/60 秒调用一次 step()；慢动作由模拟自己处理，内部 dt = STEP * timeScale，招式、钩子、模块收到的都是缩放后的 dt。
//       ctx.time(scale, dur) 的 dur 是真实秒；多个重叠取最小 scale。外层不得再缩放步数。
// 事件：同一步内按发生次序；外层在本帧所有步之后 drain() 一次。
// 方向：need / path / spin 都是「玩家应做的方向」，界面照画；spin=+1 为屏幕上顺时针。招式进入 act 时锁定，不随镜头重算。
//       只有 move.tech==='steer' 且 phase==='act' 时 lean.x 才是舵（>0 右舵）；其余时间船自动转向鱼。
// 单位：tier 是体型级（决定体长、钓法、标准时长），pow 是强度阶（决定精力、推力、失手伤害、经验与售价）。与装备阶 loadout.gear 比较一律用 pow。
import type { BaitTag, Clan, EnvState, Motif, MoveId, RegionId, SchoolId, Species, SpeciesId, Tech, Tier, MoveRef } from '../../core/types';
import type { Rng } from '../../core/rng';
import { t } from '../../i18n';

// ───────────── 鱼个体 ─────────────
export interface FishInstance {
  uid: string; sp: SpeciesId; len: number; mass: number; tier: Tier;
  /** 强度阶（可小数）。普通鱼 = clamp(tier, G-2, G+1)，G=REGION_G[海域]；海主 G+0.5，天物 G+1 */
  pow: number;
  big?: boolean;   // 巨物：体长前 5%，多一个斗志阶段
  gold?: boolean;  // 金鳞
  seed: number;
  /** 脾气：烈 惊 沉 傲 倦（约一半的鱼有） */
  mood?: Mood;
  /** 老相识：跑掉过几次，嘴边挂着你的旧钩 */
  scar?: number;
}
export type Mood = 'lie' | 'jing' | 'chen' | 'ao' | 'juan';
export const MOOD_INFO: Record<Mood, { ch: string; tip: string }> = {
  lie: { ch: t('Wild|~mood'), tip: 'Moves fast and often. Also sells for more.' }, jing: { ch: t('Jumpy|~mood'), tip: 'Runs far the second you hook it. Runs again if you scare it.' }, chen: { ch: t('Heavy|~mood'), tip: 'Always heading for the bottom, and it weighs more too.' },
  ao: { ch: t('Proud|~mood'), tip: "Hits harder. But after a BREAK, it takes ages to get over it." }, juan: { ch: t('Sleepy|~mood'), tip: "Not much fight in it. Doesn't sell for much either." },
};

// ───────────── 数值 ─────────────
/** 全部可被装备、被动、buff 修改的属性。mul 类基准 1，add 类基准见 BASE_STATS */
export interface Stats {
  power: number;     // 精力伤害倍率
  reel: number;      // 收线速度倍率
  strength: number;  // 弦强：同样的鱼产生的张力更低（倍率）
  lineHp: number;    // 弦韧上限（基准 100）
  lineLen: number;   // 弦长上限 m（基准 120）
  elastic: number;   // 竿的缓冲，削张力尖峰（倍率）
  control: number;   // 倾竿对鱼走向的影响（倍率）
  strike: number;    // 顿竿的架势伤害倍率
  posture: number;   // 所有架势伤害倍率
  window: number;    // 判定窗口倍率
  sweetLo: number;   // 正区下界（基准 0.40）
  sweetHi: number;   // 正区上界（基准 0.80）
  redMul: number;    // 满区伤害倍率（基准 1.5）
  redCost: number;   // 满区弦韧消耗倍率
  jinGain: number; jinMax: number; // 劲获取倍率、上限（基准 100）
  cdr: number;       // 冷却速度倍率
  crit: number; critDmg: number;   // 暴击率（基准 0.05）、暴伤（基准 1.8）
  status: number;    // 状态强度倍率
  companion: number; // 役鱼强度倍率
  hook: number;      // 钩力：脱钩累积速度的除数
  breakDur: number;  // 破势时长倍率
  breakDmg: number;  // 破势伤害倍率（基准 2.2）
  resShock: number; resHeat: number; resCold: number; // 抗性 0..1（基准 0）
  tow: number;       // 船的稳性：被拖行时的操控与减速（倍率）
  luck: number; big: number; gold: number; // 掉落、巨物率、金鳞率倍率
  quality: number;   // 品相获取倍率
  xp: number; coin: number;
  bite: number;      // 咬钩速度倍率
  chain: number;     // 连钓倍率加成（加到每环 0.35 上，基准 0）
  chainGuard: number;// 每环弦韧上限惩罚的减免 0..1
  cost: number; gadget: number; boat: number;
}
export type StatKey = keyof Stats;
export type StatMods = { [K in StatKey]?: { add?: number; mul?: number; more?: number } };
export const BASE_STATS: Stats = {
  power: 1, reel: 1, strength: 1, lineHp: 100, lineLen: 120, elastic: 1, control: 1, strike: 1, posture: 1, window: 1,
  sweetLo: 0.4, sweetHi: 0.8, redMul: 1.5, redCost: 1, jinGain: 1, jinMax: 100, cdr: 1, crit: 0.05, critDmg: 1.8, status: 1, companion: 1,
  hook: 1, breakDur: 1, breakDmg: 2.2, resShock: 0, resHeat: 0, resCold: 0, tow: 1, luck: 1, big: 1, gold: 1, quality: 1, xp: 1, coin: 1, bite: 1, chain: 0, chainGuard: 0, cost: 1, gadget: 1, boat: 1,
};
/**
 * 属性叠加的唯一实现，构筑与搏鱼共用：最终 = (基准 + Σadd) × max(0.1, 1 + Σ(mul-1)) × Πmore，再按 STAT_CAP 截断。
 * n 为 buff 层数：add×n、(mul-1)×n、more^n。more 只许心法、绝技、共鸣、传说器性、远航奇物使用。基准为 0 的属性只能写 add。
 */
export function foldStats(base: Stats, list: { m: StatMods; n?: number }[], uncapped = false): Stats {
  const o = { ...base };
  for (const k in o) {
    const key = k as StatKey; let a = 0, x = 0, p = 1;
    for (const { m, n = 1 } of list) { const e = m[key]; if (!e) continue; a += (e.add ?? 0) * n; x += ((e.mul ?? 1) - 1) * n; if (e.more !== undefined) p *= Math.pow(e.more, n); }
    o[key] = (base[key] + a) * Math.max(0.1, 1 + x) * p;
  }
  if (!uncapped) { if (o.crit > 1) { o.critDmg += o.crit - 1; } for (const k in STAT_CAP) { const key = k as StatKey, c = STAT_CAP[key]!; o[key] = Math.min(c[1], Math.max(c[0], o[key])); } }
  return o;
}
export const STAT_CAP: Partial<Record<StatKey, [number, number]>> = {
  window: [0.5, 1.8], sweetLo: [0.15, 0.6], sweetHi: [0.6, 0.95], cdr: [0.3, 2.5], crit: [0, 1], critDmg: [1, 4], breakDmg: [1, 5], breakDur: [0.3, 2],
  resShock: [0, 0.85], resHeat: [0, 0.85], resCold: [0, 0.85], strength: [0.4, 3], lineHp: [30, 300], chainGuard: [0, 0.75], cost: [0.4, 2], redCost: [0.1, 4], reel: [0.2, 3.5],
};
/** 装备阶 g 的正区基础消耗（每秒）；ctx.damage(1) = 1 秒的标准消耗 */
export const powerAt = (g: number) => 10 * Math.pow(1.45, g - 1);
/** 各体型级的标准击败时长（秒）；海主、天物含演出，可操作时间不低于 75% */
export const TTK = [0, 10, 18, 30, 45, 65, 95, 140, 200, 330, 600];
/** 成型构筑的预期增伤，按强度阶 */
export const BUILD_EXPECT = [0, 1, 1.07, 1.14, 1.4, 1.71, 2.14, 2.3, 2.54, 2.95, 3.27];
const at = (a: number[], x: number) => { const i = Math.max(1, Math.min(a.length - 1, x)), f = Math.floor(i); return a[f]! + ((a[f + 1] ?? a[f]!) - a[f]!) * (i - f); };
export const staminaAt = (tier: number, pow: number) => at(TTK, tier) * powerAt(pow) * at(BUILD_EXPECT, pow);
/** 完美拆招露出的破绽：秒数与消耗倍率 */
export const OPEN = { dur: 2, mul: 3.8 };
/** 失手弦伤按体型级加码：小鱼教人，大鱼要命。同级鱼一次失手约 10~20（三级）到 20~35（八级） */
export const HURT = [1, 0.75, 0.85, 0.95, 1.1, 1.25, 1.55, 1.8, 1.9, 1.4, 1.1];
/**
 * 离船越近越磨得动：far 米外不加成，near 米内满加成。sweet 为正区满区的加成，loose 为柔区系数从 0.35 往上添的量，按着收线（提着它贴舷压住）则添 held。
 * 没有它，缚、冻、弦强、拉近这些「制住它」的本事反而会让弦变松、越打越慢。
 */
export const CLOSE = { near: 5, far: 16, sweet: 0.35, loose: 0.3, held: 0.75 };
/** 弦韧自己缓过来的速度：破势时、正区稳住三秒后（每秒）；wound：失手后多少秒内正区不回——弦上带着伤，光稳着是养不回来的 */
export const REGEN = { broken: 2.5, sweet: 0.5, wound: 8 };
/** 各体型级的架势上限 */
export const POSTURE = [0, 35, 50, 75, 100, 100, 110, 120, 130, 150, 160];
/** 劲的收支。sweet red loose 为每秒 */
export const JIN = { sweet: 3, red: 4.5, loose: 0.5, perfect: 14, good: 8, brk: 15 };
/**
 * 技能预算：每 10 劲 ≈ damage(1) ≈ posture(5) ≈ heal(2) ≈ pull(4) ≈ 控制 0.4 秒。小技 20 劲/8 秒，中技 35/14，大技 50/22，绝技 80/45。
 * 被动预算（占总输出）：流派被动每级 6%，三阶魄 10%，器性 8%（传说 15%），心法 35%，共鸣 15%；带限制条件的可上浮到 1.6 倍。
 */
export const BUDGET = { jin: 10, passive: 0.06, soul: 0.1, trait: 0.08, heart: 0.35, bond: 0.15 };
/** 各海域的强度阶 */
export const REGION_G: Record<RegionId, number> = { sunny: 2.5, stacks: 4, ember: 5, rustwater: 6, voltage: 7, neon: 8, aurora: 9, hush: 10, skysea: 10 };

// ───────────── 状态 ─────────────
/** 鱼身上的状态。寒 10 层→冻；电荷由惊雷派引爆 */
export type StatusId = 'chill' | 'freeze' | 'charge' | 'bleed' | 'snare' | 'drunk' | 'fear' | 'mark' | 'burn' | 'weak';
export interface StatusInst { id: StatusId; stacks: number; t: number; dur: number }
/** 玩家身上的 buff（可叠层，带属性修正）。招式失手的负面用固定 id（见 data/statuses.ts）：heat burrowed snarl ice numb weed */
export interface BuffInst { id: string; name: string; stacks: number; max: number; t: number; dur: number; mods?: StatMods; bad?: boolean; icon?: string }
/** 流派资源（崩劲、潮、风势、曲谱……），HUD 会画成小量表 */
export interface ResourceInst { id: string; name: string; v: number; max: number; color: string; school?: SchoolId }

export type Zone = 'slack' | 'loose' | 'sweet' | 'red' | 'over';
export type Grade = 'perfect' | 'good' | 'miss';
/** 五音：宫收 商放 角倾 徵顿 羽静 */
export type Note = 0 | 1 | 2 | 3 | 4;

/** bite 等口与咬钩；fight 游弋与出招；broken 破势；landing 起鱼演出与最后判定；baiting 留饵等大鱼；done 结束 */
export type FightPhase = 'bite' | 'fight' | 'broken' | 'landing' | 'baiting' | 'done';
export type Outcome = 'landed' | 'released' | 'snapped' | 'unhooked' | 'spooked' | 'left' | 'fled';

export interface FightInput {
  /** x>0 屏幕右；y>0 抬竿 */
  lean: [number, number];
  /** 两者同真时按 give 处理；都松开 = 锁线，弦长不变 */
  reel: boolean; give: boolean;
  /** 收或放的力度 0..1，缺省 1（触屏轮柄可细调） */
  amt?: number;
  /** 边沿触发：这一步按下 */
  strike: boolean;
  /** 实际按下时刻距本步的秒数（≤0.1），判定时扣除 */
  strikeAge?: number;
  /** 1..4 主动技、5 绝技；边沿触发 */
  skill: 0 | 1 | 2 | 3 | 4 | 5;
  /** 按住留饵 / 换环 */
  bait: boolean;
  /** 起鱼或放弃：主动割线 */
  cut?: boolean;
}
export const NO_INPUT: FightInput = { lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false };

// ───────────── 招式 ─────────────
/** 鱼的身体姿态提示，渲染层据此播动作 */
export type FishAnim = 'swim' | 'dash' | 'turn' | 'dive' | 'rise' | 'leap' | 'shake' | 'roll' | 'limp' | 'coil' | 'charge' | 'puff' | 'cling' | 'glow' | 'open' | 'vanish' | 'sing' | 'breathe' | 'spin' | 'slam';
export interface MoveDef {
  id: MoveId; name: string; tech: Tech; anim: FishAnim;
  desc: string;       // 给图鉴：它会做什么
  answer: string;     // 给图鉴：怎么拆
  tell: number;       // 前兆秒数
  dur: number;        // 发动到判定结束的标准秒数
  cd: number;         // 同招冷却
  minStage?: 1 | 2 | 3;
  /** 招式可调参数的默认值（MoveRef.p 覆写） */
  p?: Record<string, number>;
  /** 失手的惩罚强度：弦韧伤害、拉出的线（米）、脱钩 */
  fail: { hurt: number; run?: number; hook?: number; status?: string };
  /** 完美 / 化解 的架势伤害 */
  posture: [perfect: number, good: number];
  tags?: ('air' | 'deep' | 'lateral' | 'electric' | 'heat' | 'cold' | 'tow' | 'fake' | 'music' | 'heavy')[];
}
/** 正在进行的招式。UI 与渲染据此画提示 */
export interface ActiveMove {
  id: MoveId; def: MoveDef; tech: Tech;
  phase: 'tell' | 'act' | 'end';
  t: number;            // 当前 phase 已过秒数
  tell: number; dur: number;
  /** 需要玩家倾竿 / 绕圈的方向（屏幕系）。绕圈用 spin=±1 */
  need?: [number, number]; spin?: 1 | -1;
  /** 完成度 0..1（逆压累计、绕圈角度、抽提高度……） */
  progress: number;
  /** 节拍类：相对 act 开始的秒数与结果 */
  beats?: { at: number; hit?: Grade }[];
  /** 定音类：目标张力与容差 */
  target?: number; tol?: number;
  /** 辨真：候选方位角（相对船）与真身下标 */
  decoys?: { /** 从船指向目标的世界 yaw */ bearing: number; dist: number; real: boolean; /** 玩家应指的方向（五格：左、左上、上、右上、右） */ dir: [number, number] }[];
  /** 引弧：依次需要指向的方向 */
  path?: [number, number][]; pathAt?: number;
  /** 应息：当前是否呼气 */
  exhale?: boolean;
  /** 真正的判定时刻（顿竿类），相对 act 开始 */
  hitAt?: number; window: number;
  /** UI 应显示的手法；fake 招式会显示一个假的 */
  shown: Tech; fake?: boolean;
  /** 前兆开始后多少秒才显示手法字；之前只给来势（身体动作、动机音、朝向箭头） */
  reveal: number;
  /** 先机截止：前兆开始后多少秒之前摆好架势才算抢先。缺省同 reveal；全示、地听只让字早露面，不动它 */
  lead?: number;
  /** 先机：手法字出现前就做出了对应起手 */
  early?: boolean;
  /** 属于哪个连段的第几招 */
  string?: { i: number; n: number };
  grade?: Grade;
  /**
   * 替代解，被动在 move 钩子里追加：hold=发动段张力 ≥ 满区下沿累计过半；parry=发动那一刻顿（只认一次）；其余手法名=发动段保持该手法的姿势。
   * 替代解化解线 60%、完美线 85%（hold 为 50% / 80%），都除以 ease。
   */
  alts?: (Tech | 'parry' | 'hold')[]; ease?: number;
  /** 合：鱼在前兆里先唱的示范，at 为相对前兆开始的秒数，note 为五声音级（同 Motif.notes） */
  demo?: { at: number; note: number }[];
  /** 驭：船头应对准的世界 yaw（拖舟=鱼的航向，推浪=浪来的方向），随时更新 */
  heading?: number;
}

// ───────────── 状态快照（渲染 / UI / 音频只读） ─────────────
export interface FishBody {
  inst: FishInstance; sp: Species;
  /** 世界坐标；y 为相对海面高度（水下为负，跃起为正） */
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; roll: number;
  /** animT：当前动作已播秒数（慢动作下随之变慢），换动作归零。有蓄势的动作（见 kit.ts 的 WIND）在前兆里只播到蓄满，发动那一刻正好放开 */
  anim: FishAnim; animT: number;
  stamina: number; staminaMax: number;
  posture: number; postureMax: number;  // 剩余架势，归零破势
  stage: 1 | 2 | 3; stages: 2 | 3;       // 斗志阶段
  statuses: StatusInst[];
  /** 咬钩阶段：试探中 / 已咬 */
  hooked: boolean;
  /** 破绽剩余秒数：完美拆招后它会愣一下，其间消耗 ×OPEN.mul */
  open?: number;
}
export interface ChainLink { inst: FishInstance; quality: number }
export interface PredatorShadow { inst: FishInstance; sp: Species; x: number; y: number; z: number; interest: number; /** 0..1 张口进度，>0 时可顿竿 */ gape: number; pest?: boolean; /** 胜算：0 从容 1 相当 2 吃力 3 搏命 4 送死 */ odds: 0 | 1 | 2 | 3 | 4 }
export interface Obstacle { x: number; z: number; r: number; kind: 'rock' | 'ice' | 'wreck' | 'lava' | 'whirl' | 'reef'; hit?: boolean }
export interface CompanionState { clan: Clan; ghost?: boolean; dur?: number; sp: SpeciesId; uid: string; lv: number; x: number; y: number; z: number; act: 'orbit' | 'bite' | 'guard' | 'sing' | 'rest'; cd: number; hp: number }
/** 天工派放置物、浮桶、冰面等场上物件 */
export interface PropHooks { r?: number; near?(c: FightCtx, p: Prop): void; every?: number; pulse?(c: FightCtx, p: Prop): void; end?(c: FightCtx, p: Prop): void; follow?: 'fish' | 'boat' }
export interface SongDef { id: string; name: string; seq: Note[]; desc(lv: number): string; play(c: FightCtx, power: number): void }
export interface BotHint { tension?: [number, number]; strikeEvery?: number; give?: number; notes?: Note[][]; wind?: boolean }
export interface Prop { id: number; kind: string; x: number; y: number; z: number; t: number; dur: number; v?: number }

export interface FightState {
  t: number; phase: FightPhase; outcome?: Outcome;
  region: RegionId;
  /** 镜头朝向（弧度，指向鱼，带阻尼）。lean.x 与 move.need 均相对它 */
  viewYaw: number;
  fish: FishBody;
  boat: { x: number; z: number; yaw: number; speed: number; roll: number; towed: boolean; steer: number };
  line: {
    out: number; dist: number; max: number;
    tension: number;  // 1 = 弦强极限
    zone: Zone; hp: number; hpMax: number;
    hook: number;     // 脱钩 0..100
    vib: number;      // 振动幅度 0..1（听弦、绘制）
    note: number;     // 当前弦音，相对主音的半音数（连续）
    heat: number; ice: number; shock: number; // 0..1 环境负面
    reelSpeed: number; // m/s，负为放线
  };
  rod: { lean: [number, number]; bend: number };
  jin: number; jinMax: number;
  cds: { t: number; dur: number; charges?: number; maxCharges?: number }[]; // 与 loadout.actives 对齐，末位是绝技
  buffs: BuffInst[]; resources: ResourceInst[];
  combo: number;       // 连续不失手的拆招数
  quality: number;     // 品相 0..100
  notes: Note[];       // 最近的五音序列（知音派与 HUD）
  move?: ActiveMove;
  chain: { n: number; links: ChainLink[]; predators: PredatorShadow[]; hold: number; ready: boolean };
  bite?: { t: number; state: 'wait' | 'nibble' | 'take' | 'miss'; nibbles: number; takeAt: number; motif: Motif };
  /** t 走到 dur 的那一刻顿；可为负（还没开始收圈）。hits===need 后是出水上船的收尾 */
  landing?: { t: number; dur: number; hits: number; need: number; window?: number };
  /** 破势剩余；spent 表示精力已尽，翻白不再醒 */
  broken?: { t: number; dur: number; spent?: boolean };
  obstacles: Obstacle[]; companions: CompanionState[]; props: Prop[];
  /** 游弋时鱼最可能出的下一招（精通 3 尾后由界面显示） */
  hint?: { move: MoveId; p: number };
  /** 时间缩放（教学、破势特写），模拟内部已处理；外层只用它缩放海、天、鱼、特效的 dt */
  timeScale: number;
  /** 天物 / 海主脚本写入的自定义状态，对应视图读取 */
  giant?: { id: string; phase: number; t: number; parts: Record<string, { hp: number; max: number; x: number; y: number; z: number; r: number; on: boolean }>; d: Record<string, number>; say?: string };
  /** 有名字的鱼：规矩写给画面、界面与机器人看的东西，见 sim/named/kit.ts */
  named?: import('../named/kit').NamedState;
}

// ───────────── 事件（每步产生，外层 drain） ─────────────
export type FightEvent =
  | { k: 'bite'; state: 'nibble' | 'take' | 'early' | 'late' | 'hooked' | 'perfect' | 'gone' }
  | { k: 'tell'; move: MoveId; tech: Tech; fake?: boolean }
  | { k: 'act'; move: MoveId; tech: Tech }
  | { k: 'beat'; i: number; grade: Grade }
  | { k: 'counter'; move: MoveId; tech: Tech; grade: Grade; combo: number }
  | { k: 'strike'; hit: boolean; power: number }
  | { k: 'dmg'; v: number; crit?: boolean; src: string; tags?: string[] }
  | { k: 'posture'; v: number }
  | { k: 'break' } | { k: 'breakEnd' }
  | { k: 'stage'; stage: 1 | 2 | 3 }
  | { k: 'hurt'; v: number; src: string } | { k: 'heal'; v: number }
  | { k: 'zone'; from: Zone; to: Zone }
  | { k: 'note'; n: Note }                 // 玩家动作落在五音
  | { k: 'song'; id: string; name: string } // 知音派曲成
  | { k: 'jump'; size: number } | { k: 'splash'; size: number; x: number; z: number }
  | { k: 'skill'; id: string; slot: number } | { k: 'nojin'; slot: number }
  | { k: 'status'; id: StatusId; stacks: number; on: boolean }
  | { k: 'buff'; id: string; on: boolean }
  /** 具名特效，表现层自行演绎；坐标缺省为鱼的位置 */
  | { k: 'fx'; id: string; x?: number; y?: number; z?: number; v?: number }
  | { k: 'crash'; who: 'boat' | 'fish'; obstacle: Obstacle['kind']; v: number }
  | { k: 'early'; move: MoveId }            // 先机
  | { k: 'string'; ok: boolean }            // 连段结束
  | { k: 'mood'; mood: Mood }
  | { k: 'baitStart' } | { k: 'predator'; sp: SpeciesId } | { k: 'chain'; n: number; name?: string } | { k: 'baitStolen' }
  | { k: 'landing' } | { k: 'landed'; perfect: boolean }
  | { k: 'end'; outcome: Outcome }
  | { k: 'giant'; id: string; what: string; v?: number }
  | { k: 'teach'; tech: Tech }
  /** 鱼唱出一个音（合的示范与应和、定的目标音）。note 为五声音级；demo 表示示范，听着就好 */
  | { k: 'sing'; i: number; note: number; demo?: boolean };

// ───────────── 构筑接口 ─────────────
export interface DamageInfo { readonly amount: number; src: string; tags: string[]; crit: boolean; inc: number; more: number }
/** 弦伤来源固定几种，招式 id 放在 tags。cost / debt 不可被免疫 */
export type HurtSrc = 'over' | 'red' | 'miss' | 'crash' | 'env' | 'debt' | 'cost' | 'pest';
export interface HurtInfo { amount: number; src: HurtSrc; tags: string[] }
/** 被动与技能能调用的一切。所有量与等阶无关：damage(1)=一秒标准消耗，架势/弦韧以 100 为满 */
/**
 * 钩子执行规则（搏鱼实现，内容作者须知）：
 * 1. 每个被动 / 技能拿到自己的 ctx 视图，mem store 互不相干；after 与 prop 回调沿用注册者的视图。
 * 2. depth：玩家动作直接引发为 0，钩子里再触发 +1；≥3 不再派发；同一被动的同一钩子不可重入。depth≥1 的伤害不能暴击。
 * 3. modDamage / modHurt / modTension 里禁止调用 damage hurt cast status 等会再派发的方法。
 * 4. snap 每场总共最多挡下 2 次；heal 每 10 秒内超过 14 的部分按三成计（full 除外）。
 * 5. interrupt('cancel') 后同一招 10 秒内不可再被取消；场上一直横着的东西（冰面、连桶）用 'wall'，次次都拦得住，收益由调用者自己递减。pull 同时缩短弦长与鱼距。
 * 6. 换环（连钓）：start 不重跑，只派发 chain；弦韧、劲、冷却、mem、役鱼保留，流派资源留 50%，正面 buff 续存，负面与鱼身状态清空。
 * 7. 伤害 = v × powerAt(g) × power × (1+inc) × more × 暴击 × 破势；raw 只乘 powerAt(g)。
 */
export interface FightCtx {
  readonly s: Readonly<FightState>; readonly stats: Readonly<Stats>; readonly rng: Rng; readonly env: Readonly<EnvState>; readonly loadout: Readonly<Loadout>;
  damage(v: number, src: string, opt?: { tags?: string[]; crit?: boolean | 'roll'; raw?: boolean }): number;
  posture(v: number, src: string): number;
  hurt(v: number, src: HurtSrc, tags?: string[]): void;
  /** full：不走「10 秒内超过 14 点按三成计」，也不占那份额度。只给每场屈指可数的保命与换段回弦用 */
  heal(v: number, full?: boolean): void;
  jin(v: number): void;
  /** 正数让钩更松，负数修复 */
  unhook(v: number): void;
  status(id: StatusId, stacks: number, dur?: number): void;
  stacks(id: StatusId): number;
  /** 移除层数并返回实际移除数；n 缺省为全部 */
  consume(id: StatusId, n?: number): number;
  buff(id: string, name: string, dur: number, opt?: { mods?: StatMods; stacks?: number; max?: number; bad?: boolean; icon?: string }): void;
  buffStacks(id: string): number; unbuff(id: string): void;
  /** 资源：首次使用自动创建 */
  res(id: string, opt?: { name: string; max: number; color: string; school?: SchoolId }): number;
  addRes(id: string, v: number): number; // 返回加完后的值
  /** 把鱼拉近（正）或推远（负）若干米 */
  pull(m: number): void;
  /** 打断当前招式。kind='counter' 时按 grade 结算为拆招；'wall' 同 cancel 但不受 10 秒限制 */
  interrupt(kind: 'cancel' | 'counter' | 'wall', grade?: Grade): boolean;
  /** 让鱼强制出一招（钓法用） */
  provoke(move?: MoveId): void;
  quality(v: number): void;
  cooldown(slot: number | 'all', sec: number): void;
  cast(skillId: string, free: true): void;
  after(sec: number, f: (c: FightCtx) => void): void;
  /** 场上物件，最多 12 个。kind 固定：buoy net cannon mine sonar autoreel icefield ice totem spirit anchor lantern */
  prop(kind: string, dur: number, at?: { x: number; y: number; z: number }, v?: number, on?: PropHooks): Prop;
  note(n: Note): void;
  /** 具名特效，语法 `<元>.<形>`，元：thunder ice water fire wind blood ink gold spirit sound iron wood；形：burst ring beam rain field shield trail mark shatter chain */
  fx(id: string, v?: number, at?: { x: number; y: number; z: number }): void;
  /** 弦上的热、冰、电（0..1，加减） */
  lineFx(k: 'heat' | 'ice' | 'shock', v: number): void;
  time(scale: number, dur: number): void;
  readonly input: Readonly<FightInput>; readonly depth: number;
  /** 跨场带走（carry.store）；mem 只活一场 */
  store: Record<string, number>;
  summon(o: { sp: SpeciesId; dur: number; lv?: number; ghost?: boolean }): CompanionState | null;
  order(who: string | 'all' | Clan, act: 'bite' | 'guard' | 'sing', n?: number): number;
  charge(slot: number | 'gadget', n: number): number;
  song(id: string, power?: number): void;
  boat(o: { thrust?: number; turn?: number; anchor?: number }): void;
  /** 每个被动实例独立的记忆 */
  mem: Record<string, number>;
}
export interface Hooks {
  start?(c: FightCtx, lv: number): void;
  tick?(c: FightCtx, dt: number, lv: number): void;
  hooked?(c: FightCtx, e: { grade: Grade }, lv: number): void;
  move?(c: FightCtx, m: ActiveMove, lv: number): void;
  judge?(c: FightCtx, e: { m: ActiveMove; grade: Grade; via: Tech | 'parry' | 'hold' | 'song' | 'gadget' }, lv: number): void;
  crit?(c: FightCtx, d: Readonly<DamageInfo>, lv: number): void;
  song?(c: FightCtx, e: { id: string; n: number; echo: boolean }, lv: number): void;
  companion?(c: FightCtx, e: { who: CompanionState; clan: Clan; act: 'bite' | 'guard' | 'sing' }, lv: number): void;
  crash?(c: FightCtx, e: { who: 'boat' | 'fish'; kind: Obstacle['kind']; v: number }, lv: number): void;
  counter?(c: FightCtx, e: { move: MoveDef; tech: Tech; grade: 'perfect' | 'good' }, lv: number): void;
  fail?(c: FightCtx, e: { move: MoveDef; tech: Tech }, lv: number): void;
  strike?(c: FightCtx, e: { hit: boolean; broken: boolean }, lv: number): void;
  break?(c: FightCtx, lv: number): void;
  breakEnd?(c: FightCtx, lv: number): void;
  zone?(c: FightCtx, e: { from: Zone; to: Zone }, lv: number): void;
  note?(c: FightCtx, n: Note, lv: number): void;
  skill?(c: FightCtx, e: { id: string; school?: SchoolId; tags: string[] }, lv: number): void;
  status?(c: FightCtx, e: { id: StatusId; stacks: number }, lv: number): void;
  frozen?(c: FightCtx, lv: number): void;
  jump?(c: FightCtx, lv: number): void;
  splash?(c: FightCtx, lv: number): void;
  stage?(c: FightCtx, e: { stage: number }, lv: number): void;
  chain?(c: FightCtx, e: { n: number; eaten: Species }, lv: number): void;
  /** 弦韧首次低于 30% */
  low?(c: FightCtx, lv: number): void;
  /** 弦韧归零前的最后机会，返回 true 表示挡下 */
  snap?(c: FightCtx, lv: number): boolean | void;
  landing?(c: FightCtx, lv: number): void;
  modDamage?(c: FightCtx, d: DamageInfo, lv: number): void;
  modHurt?(c: FightCtx, d: HurtInfo, lv: number): void;
  modTension?(c: FightCtx, t: number, lv: number): number;
}
/** 被动：流派被动、心法、双修、鱼魄、器性、灵机，全部用这一种形状 */
/** sig：鱼魄必填，(触发, 动词) 去重用 */
export interface Passive {
  sig?: { on: string; verb: string; for: SchoolId | 'any' };
  id: string; name: string; school?: SchoolId | SchoolId[]; max?: number; // 最高等级，缺省 1
  tags?: string[]; icon?: string;
  desc(lv: number): string;
  mods?: StatMods | ((lv: number) => StatMods);
  hooks?: Hooks; bot?: BotHint;
}
export interface ActiveSkill {
  id: string; name: string; school: SchoolId; icon?: string; ult?: boolean; max?: number;
  /** 第三级甲、乙两种变招的名字（nodes 记 3 / 4） */
  forms?: [string, string];
  cost: number; cd: number; charges?: number; tags: string[];
  desc(lv: number): string;
  /** 返回 false 表示当前不可用（不扣劲、不进冷却） */
  cast(c: FightCtx, lv: number): boolean | void;
  /** 机器人的使用时机打分 0..1 */
  ai(c: FightCtx): number;
  /** 机关：按场次数，不耗劲、不随时间恢复；auto 为心法自动触发条件 */
  perFight?: boolean; auto?(c: FightCtx): boolean;
  /** 施放特效，缺省为本派的元 + .burst */
  fx?: string;
}
/** 心法、共鸣、器性、灵机等归类 */
export type PassiveKind = 'school' | 'alt' | 'heart' | 'bond' | 'soul' | 'trait' | 'boon' | 'ship';
export interface CompanionInst { uid: string; sp: SpeciesId; clan: Clan; tier: Tier; lv: number }
export interface Loadout {
  gear: number;             // 装备阶 g（可为小数）
  /** 未含战斗内 buff 的面板；战斗内以 mods + buff 重算 */
  stats: Stats; mods: StatMods[]; uncapped?: boolean;
  songs: SongDef[];
  /** 与 mods 逐项对齐的来源名，界面用 explain(loadout) 列出「这点属性从哪来」 */
  srcs?: { id: string; name: string; kind: 'gear' | 'temper' | 'bait' | PassiveKind }[];
  actives: { def: ActiveSkill; lv: number }[]; // ≤4
  ult?: { def: ActiveSkill; lv: number };
  passives: { def: Passive; lv: number }[];
  schools: Partial<Record<SchoolId, number>>;  // 各派投入点数
  companions: CompanionInst[];
  bait?: { id: string; tags: BaitTag[]; mods?: StatMods };
  look: { rod: string; reel: string; line: string };
}

// ───────────── 搭建与扩展 ─────────────
export interface FightSetup {
  fish: FishInstance; loadout: Loadout; env: EnvState; region: RegionId; seed: number;
  boat: { x: number; z: number; yaw: number };
  /** 咬钩位置（世界坐标） */
  hook: { x: number; z: number; depth: number };
  /** 当地水深 */
  floor: number;
  /** 跳过咬钩直接开打（测试、天物） */
  skipBite?: boolean;
  /** 连钓：根据当前链给出候选掠食者。缺省则不能留饵 */
  predators?: (chain: ChainLink[], rng: Rng) => FishInstance[];
  /** 拖舟时的障碍来源（世界陆地/礁石）。返回该点附近障碍 */
  obstacles?: (x: number, z: number, r: number) => Obstacle[];
  depthAt?: (x: number, z: number) => number;
  /** 判定宽松度：慢弦 1.4，触屏默认 1.2 */
  assist?: number;
  /** 音频输出延迟秒数，节拍类判定扣除 */
  latency?: number;
  /** 手法字显示：full 立即 / half 半示（默认） / none 不示（品相 +15%） */
  hints?: 'full' | 'half' | 'none';
  /** 各手法累计成功次数，决定半示时的 reveal */
  fam?: Partial<Record<Tech, number>>;
  /** 该鱼种精通尾数，影响 hint */
  known?: number;
  /** 额外招式（天阶、无名） */
  moves?: MoveRef[];
  /** 跨场携带（远航；日常连竿只带一半劲与资源） */
  carry?: { hp?: number; hpMax?: number; jin?: number; res?: Record<string, number>; store?: Record<string, Record<string, number>> };
  /** 从检查点再战 */
  resume?: { phase: number; /** 弦韧倍率，缺省 0.85 */ hp?: number };
  /** 首见手法时触发教学慢动作 */
  taught?: Set<Tech>;
  /** 天物 / 海主 / 剧情脚本 */
  modules?: FightModule[];
}
/** 可插拔脚本：天物的分阶段机制都写在这里 */
export interface FightModule {
  id: string;
  /** 旁听的（教学、免扣）：不接管这一场，留饵、检查点、急性子照旧。缺省的模块都算接管 */ light?: boolean;
  init?(sim: FightSimApi): void;
  /** 在基础 AI 之前运行；返回 true 表示接管本步的鱼行为（基础走位与选招跳过） */
  drive?(sim: FightSimApi, dt: number, input: FightInput): boolean | void;
  tick?(sim: FightSimApi, dt: number, input: FightInput): void;
  event?(sim: FightSimApi, e: FightEvent): void;
  /** 精力归零时调用；返回 true 表示未结束（进入下一阶段） */
  exhausted?(sim: FightSimApi): boolean;
}
/** 模块接管（drive 返回 true）时可写的驱动量；每步先复位成温和的默认值。模块也可以直接改 fish.x/y/z，此时位置以模块为准，张力只由 pull 与收放决定 */
export interface FishDrive {
  /** 锁线时的稳态张力（1 = 弦强极限，未除弦强） */ pull: number;
  /** 每 m/s 径向相对速度产生的张力；越小冲得越快，自由游速 = pull / drag */ drag: number;
  /** 横向速度（>0 屏幕右）、竖向速度 m/s */ lat: number; vert: number;
  /** 钉在原地不被拉动，张力只看线长 */ hold: boolean;
  anim: FishAnim;
}
export interface FightSimApi {
  drive: FishDrive;
  readonly state: FightState; readonly ctx: FightCtx; readonly setup: FightSetup; readonly rng: Rng; readonly loadout: Loadout;
  step(input: FightInput): void; // 固定 1/60 秒
  drain(): FightEvent[];
  emit(e: FightEvent): void;
  /** 立即开始一招；custom 可覆写参数 */
  startMove(id: MoveId, p?: Record<string, number>): boolean;
  end(outcome: Outcome): void;
  result(): FightResult;
}
export interface FightResult {
  outcome: Outcome; time: number;
  /** 起获的整条链，最后一个是末环 */
  links: ChainLink[];
  quality: number; perfects: number; goods: number; misses: number; maxCombo: number;
  techs: Partial<Record<Tech, { perfect: number; good: number; miss: number }>>;
  minLineHp: number; damageBySrc: Record<string, number>; postureBySrc: Record<string, number>; healBySrc: Record<string, number>;
  /** 各被动触发次数、各技能施放次数，平衡工具用 */
  procs: Record<string, number>; casts: Record<string, number>;
  songs: number; crashes: number; breaks: number; earlies: number; strings: number; stageTimes: number[];
  /** 断线时到达的阶段（海主、天物再战用） */
  phase?: number;
  /** 没留住的那条（断线、脱钩、惊走），老相识用 */
  lost?: FishInstance;
  /** 打完时已经教过的手法（开局给了 taught 才有）。假字背后的真手法不算教过 */ taught?: Tech[];
  end: { hp: number; hpMax: number; jin: number; res: Record<string, number>; store: Record<string, Record<string, number>> };
}
export const STEP = 1 / 60;
