// 手感常数。调手感只动这里。力的单位取「船的质量为 1」，所以力就是船得到的加速度（米每秒方）。
import type { Kind, Temper } from './api';

export interface FishSpec {
  name: string; /** 真实体长范围 */ len: [number, number]; /** 画面放大几倍 */ big: number; mass: number;
  /** 逃的时候使多大劲、最快多快；闲逛、跟饵、扑咬多快 */ power: number; top: number; roam: number; keen: number; dash: number;
  /** 每秒最多转多少弧度：闲逛与逃、扑咬、冲锋 */ turn: number; lunge: number; rush: number;
  /** 横着拽它，每秒超过 give 的那部分才算数，攒够 firm 就翻 */ give: number; firm: number; /** 正跑着被猛地扽住，超过多少才会栽倒 */ trip: number;
  /** 多远能看见饵 */ eye: number; /** 翻了以后躺几秒 */ belly: number;
}
export const FISH: Record<'mahi' | 'mako', FishSpec> = {
  mahi: { name: '鲯鳅', len: [0.9, 1.5], big: 2.7, mass: 1.1, power: 34, top: 13, roam: 5, keen: 13, dash: 17, turn: 3.2, lunge: 3, rush: 3, give: 60, firm: 30, trip: 999, eye: 28, belly: 9 },
  mako: { name: '鲭鲨', len: [2.4, 3.6], big: 1.75, mass: 2.1, power: 50, top: 16.5, roam: 5.5, keen: 15.5, dash: 19, turn: 1.7, lunge: 1.15, rush: 1.5, give: 10, firm: 3.4, trip: 26, eye: 34, belly: 5 },
};
export const NAME: Record<Kind, string> = { sardine: '沙丁', mahi: FISH.mahi.name, mako: FISH.mako.name };
/** 每种脾气的外号 */
export const NICK: Record<Temper, string> = { plain: '愣头青', double: '回马枪', feint: '滑头', dive: '潜水艇', high: '跳高', skip: '打水漂' };

export const G = {
  /** 天上的重力 */ g: 12,
  boat: { /** 油门多大劲、最快 */ power: 18, top: 14, /** 横着滑多快被水咬住、松油门多快停 */ grip: 2.9, coast: 0.55, /** 每秒最多转多少弧度：慢时、快时 */ turn: 3.6, fast: 2.7, /** 碰撞半径 */ r: 1.25, /** 被撞懵几秒 */ stun: 0.75 },
  rope: { /** 绷紧时的硬度与阻尼 */ k: 72, c: 9, /** 松开大键时，拽到多大劲就开始往外放线 */ drag: 15, /** 最长、最短 */ max: 25, min: 2.4, /** 收线多快：空线、吃着劲时到多大劲就收不动 */ reel: 13, slack: 17, stall: 46, /** 绷到多大劲开始磨绳子、磨几秒断 */ limit: 68, fray: 1.5, /** 每绕一弧度，柱子替你分担多少 */ hug: 0.8, /** 画面上算「到头了」的劲 */ full: 62, /** 鱼在天上时，收线每秒最多把它往船这边拉快多少 */ air: 2.4 },
  bait: { /** 平时拖多远、收到最近 */ out: 12, near: 3.6, pay: 7, reel: 9, /** 水里每秒慢多少 */ water: 1.0, /** 按一下跳多高（竖直速度） */ hop: 6.2, gap: 0.55 },
  /** 浪：每隔几秒一道、多快、多高、多厚；飞起来时把坡度给的速度放大多少，最多多快 */ swell: { every: 6.6, v: 6, h: 2.1, w: 4.2, kick: 1.95, cap: 9.5, /** 坡把船往前推多大劲 */ push: 14, /** 飞出去那一下往前多给多少 */ fling: 3, /** 扫过整片海的那道：头一回在第几秒、之后隔多久、多快、多高、多厚 */ first: 80, again: 110, v2: 8.5, h2: 2.7, w2: 5 },
  /** 线的松紧：太紧会断，太松会脱钩。判定只看真实的拉力和真实多出来的线，不看鱼在干什么 */
  line: {
    /** 竿：弯 x 米时拉力 k x + k3 x^3，最多弯多少米；c 回弹阻尼 */ rod: { k: 7, k3: 5.2, c: 1.1, max: 2.2 },
    /** 拉力到多大算到头（后面几成几成都是比着它说）：鲨鱼、鲯鳅、内湾那条大的 */ full: { mako: 44, mahi: 32, big: 40 },
    /** 几成算太紧、退到几成才算缓过来、要连着多久才作数 */ red: 0.85, cool: 0.7, blink: 0.12,
    /** 太紧撑几秒断：头一条、往后；松开以后几秒清掉 */ snap: [3.2, 2.4] as [number, number], ease: 1,
    /** 多出几米线算太松、收回到几米以内才算不松；太松撑几秒：头一条、往后；最后那下甩头几秒；收紧以后几秒缓过来 */ lax: 0.8, snug: 0.25, shake: [4, 3] as [number, number], last: [0.6, 0.5] as [number, number], calm: 0.5,
    /** 松着手，鱼要多大劲才拉得出线；按着，手越压越紧，几秒压到底、最多咬住多大劲；往外滑时每快一米每秒多要多大劲：松着、按着 */ drag: 9, grip: 2, hold: 46, free: 0.5, thick: 2.2,
    /** 摇轮子每秒几米：空线、吃着劲、它翻了肚皮；多大劲就摇不动；手几秒才摇起来 */ slack: 18, wind: 5, haul: 6, stall: 50, ramp: 0.16,
    /** 线轮上一共多少米 */ max: 30, /** 船在这根线上有多沉 */ hull: 1.9,
    /** 竿往旁边压，竿尖最多探出去几米 */ reach: 3.4, /** 拉力扳鱼头多灵、最快每秒几弧度、偏一点点时也有几分灵（越小越灵）；扳过去的方向它记住几成 */ nose: 0.16, spin: 2, sly: 0.7, keep: 0.9,
    /** 被死死拽住时它越来越疯：几秒疯到头、手没松过时几秒才消、多使几成劲、多快几成；红得越过头断得越快 */ rage: 3, sulk: 8, /** 松手后几秒忘掉刚才压得多紧、几秒消一格气 */ recall: 1.2, soothe: 1, fury: 1.7, mad: 1, bolt: 0.7, deaf: 1.6, over: 1.5,
  },
  /** 一口劲与体力。puff 一口劲：平时每秒、拽着时每秒再多几成、被扳一弧度、冲过去一回、跳一下各用掉多少；rest 喘几秒（不累的时候、快没劲的时候）、喘的时候还剩几成劲、游多快
   * tire 体力：平时每秒、拽着时每秒、被扳一弧度、跳一下、在船边挣扎每秒 */
  wind: { puff: { idle: 0.08, held: 0.06, turn: 0.1, pass: 0.18, leap: 0.24 }, rest: [1.7, 3] as [number, number], limp: 0.12, drift: 2.4, tire: { mako: [0.009, 0.018] as [number, number], mahi: [0.016, 0.02] as [number, number], turn: 0.045, leap: 0.06, side: 0.07 }, spent: 10 },
  /** 各爱哪种引法：静静等着、开船拖着、一下一下蹦 */
  taste: { plain: [0.5, 1, 0.3], double: [0.25, 1, 0.5], feint: [1, 0.5, 0.25], dive: [1, 0.3, 0.5], high: [0.3, 0.5, 1], skip: [0.3, 0.5, 1] } as Record<Temper, [number, number, number]>,
  /** 兴头每秒涨多少：静等、拖着（直着走、横甩出去再加）、蹦在空中；几秒没动静就把最近的一条喊过来、喊多远 */
  lure: { still: 0.36, drag: 0.16, swing: 1.9, hop: 1.05, call: 2.2, far: 95 },
  skiff: { mass: 1.3, /** 多大劲才拽得动、被浪托着时省掉几成、松动得多快 */ hold: 17, lift: 0.55, give: 0.003, /** 拖出来多远他就自己开走 */ clear: 9 },
  /** 鲨鱼：逃几秒掉头、掉头瞪你几秒、撞着你几回就吐钩跑了 */ mako: { flee: [2.6, 4.2] as [number, number], turn: 0.85, /** 冲得多快；还差几秒撞上时就收不住、不再拐弯 */ rush: 20, lock: 0.8, rams: 7, /** 掉头冲之前至少离船多远；不够就先往外窜 */ room: 12, /** 回马枪：回头再冲几下 */ again: 2, /** 头几下、假动作时有多难拽翻 */ guard: 2.6, /** 一门心思往外逃时站得有多稳 */ firm: 5, /** 滑头：冲到离船多近时一拐、绕几秒 */ veer: 9.5, swing: 0.95,
    /** 潜水艇：潜多深、在船底跟几秒、认准了以后几秒顶上来、跟得多快、顶出来的地方多大 */ deep: 4.6, lurk: 1.7, rise: 1.25, under: 15.5, r: 2.7, /** 翻一回能躺几秒：小的久、大的短，每多翻一回多躺一会儿 */ belly: [4.8, 2.5, 1.1] as [number, number, number] },
  /** 鲯鳅：窜几秒跳一下、跳多高（竖直速度）、往前多快；每跳一次累多少 */ mahi: { dart: [1.1, 1.9] as [number, number], up: 10.6, go: 9.2, /** 打水漂的：每下多高、多远、隔多久 */ up2: 6.6, go2: 12, gap: 0.14, tire: 0.05, /** 每落回水里一次，钩子松几成：绳子绷着、松着 */ slip: [0.12, 0.19] as [number, number], slip2: [0.145, 0.23] as [number, number] },
  /** 接住：离船心多远、落到多高以内 */ net: { r: 1.9, /** 从高处掉下来的，看得准就算 */ high: 2.4, top: 2 }, /** 翻着肚皮的，拉到多近就上船 */ board: 3.4,
  sardine: { calm: 2.6, flee: 8.8, /** 躲得多急 */ dodge: 34, /** 怕船：多远开始躲 */ shy: 10.5, up: [4.4, 6.2] as [number, number] },
  /** 一把捞到多少条会把大鱼招来、招几秒、多远的都来 */ frenzy: { n: 16, t: 18, far: 115 }, /** 船上最多养几条活饵 */ keep: 20,
} as const;
