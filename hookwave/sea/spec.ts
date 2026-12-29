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
  /** 拉扯。snap 它使劲时硬按着几秒断线（头一条鲨鱼慢些）；ease 松开后几秒缓过来；slip 硬按着时绳劲到多大也得往外放；run 松着手时它要多大劲才拉得出线（也就是拖着船跑的劲）；haul 它没劲时每秒收几米：鲨鱼、鲯鳅；side 拉到离最短线还差几米就算到船边 */
  tug: { snap: 1.05, first: 1.2, ease: 1.15, /** 一直按着不松手，绷出来的劲缓得慢 */ hang: 3.6, /** 冲之前憋多久：滑头憋得短 */ brew: 0.5, sly: 0.28, /** 顺着它追时绷得轻几成、背着它开时重几成 */ chase: 0.5, against: 0.45, /** 绕着柱子也不是一直不磨 */ rub: 0.14, /** 往下扎的时候劲最大，断得快几倍 */ dive: 1.7, slip: 40, /** 它正冲着时按下去那一下，先磨掉几成 */ jerk: 0.14, run: 24, haul: [6.2, 7.5] as [number, number], side: 1.1,
    /** 每种脾气：一回合冲几阵、每阵冲几秒、喘几秒 */
    beat: { plain: { n: 2, surge: [1.5, 2.1], rest: [1.9, 2.3] }, double: { n: 3, surge: [0.65, 0.9], rest: [0.85, 1.1] }, feint: { n: 3, surge: [0.9, 1.5], rest: [0.8, 2.2] }, dive: { n: 1, surge: [1.2, 1.7], rest: [1.5, 1.9] }, high: { n: 1, surge: [0.45, 0.6], rest: [1, 1.4] }, skip: { n: 1, surge: [0.35, 0.5], rest: [1.1, 1.5] } } as Record<Temper, { n: number; surge: [number, number]; rest: [number, number] }>,
    /** 刚冲过头、站不稳的那一会儿有几秒；潜水艇在船底下时，按住几秒能把它硬拽上来 */ over: 1.5, up: 1.15 },
  bait: { /** 平时拖多远、收到最近 */ out: 12, near: 3.6, pay: 7, reel: 9, /** 水里每秒慢多少 */ water: 1.0, /** 按一下跳多高（竖直速度） */ hop: 6.2, gap: 0.55 },
  /** 浪：每隔几秒一道、多快、多高、多厚；飞起来时把坡度给的速度放大多少，最多多快 */ swell: { every: 6.6, v: 6, h: 2.1, w: 4.2, kick: 1.95, cap: 9.5, /** 坡把船往前推多大劲 */ push: 14, /** 飞出去那一下往前多给多少 */ fling: 3, /** 扫过整片海的那道：头一回在第几秒、之后隔多久、多快、多高、多厚 */ first: 80, again: 110, v2: 8.5, h2: 2.7, w2: 5 },
  skiff: { mass: 1.3, /** 多大劲才拽得动、被浪托着时省掉几成、松动得多快 */ hold: 17, lift: 0.55, give: 0.003, /** 拖出来多远他就自己开走 */ clear: 9 },
  /** 鲨鱼：逃几秒掉头、掉头瞪你几秒、撞着你几回就吐钩跑了 */ mako: { flee: [2.6, 4.2] as [number, number], turn: 0.85, /** 冲得多快；还差几秒撞上时就收不住、不再拐弯 */ rush: 20, lock: 0.8, rams: 4, /** 掉头冲之前至少离船多远；不够就先往外窜 */ room: 12, /** 回马枪：回头再冲几下 */ again: 2, /** 头几下、假动作时有多难拽翻 */ guard: 2.6, /** 滑头：冲到离船多近时一拐、绕几秒 */ veer: 9.5, swing: 0.95,
    /** 潜水艇：潜多深、在船底跟几秒、认准了以后几秒顶上来、跟得多快、顶出来的地方多大 */ deep: 4.6, lurk: 1.7, rise: 1.25, under: 15.5, r: 2.7, /** 翻一回能躺几秒：小的久、大的短，每多翻一回多躺一会儿 */ belly: [4.8, 2.5, 1.1] as [number, number, number] },
  /** 鲯鳅：窜几秒跳一下、跳多高（竖直速度）、往前多快；每跳一次累多少 */ mahi: { dart: [1.1, 1.9] as [number, number], up: 10.6, go: 9.2, /** 打水漂的：每下多高、多远、隔多久 */ up2: 6.6, go2: 12, gap: 0.14, tire: 0.05, /** 每落回水里一次，钩子松几成：绳子绷着、松着 */ slip: [0.1, 0.24] as [number, number], slip2: [0.11, 0.26] as [number, number], /** 落水后几秒内按住才算接住了劲；跳着时还硬按着，每秒松几成 */ catch: 0.85, hold: 0.4 },
  /** 接住：离船心多远、落到多高以内 */ net: { r: 1.9, /** 从高处掉下来的，看得准就算 */ high: 2.4, top: 2 }, /** 翻着肚皮的，拉到多近就上船 */ board: 3.1,
  sardine: { calm: 2.6, flee: 8.8, /** 躲得多急 */ dodge: 34, /** 怕船：多远开始躲 */ shy: 10.5, up: [4.4, 6.2] as [number, number] },
  /** 一把捞到多少条会把大鱼招来、招几秒、多远的都来 */ frenzy: { n: 16, t: 18, far: 115 }, /** 船上最多养几条活饵 */ keep: 20,
} as const;
