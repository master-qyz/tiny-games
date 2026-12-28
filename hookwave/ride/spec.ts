// 三条样片鱼与手感常数。调手感只动这里和 sim.ts。
import type { FishId, FishSpec } from './api';

export const FISH: Record<FishId, FishSpec> = {
  sardine: { id: 'sardine', name: '沙丁鱼', len: [0.14, 0.2], big: 6.5, speed: 12, power: 0.35, hp: 6.4, rope: 5.6, acts: ['cut', 'leap'], gap: [0.6, 0.9], air: 1.5, high: 3.2, heavy: 0.85, score: 12 },
  mahi: { id: 'mahi', name: '鲯鳅', len: [0.9, 1.4], big: 3.2, speed: 14, power: 1, hp: 26.5, rope: 6.8, acts: ['cut', 'run', 'leap', 'charge', 'dive'], gap: [1.3, 2.1], air: 2.3, high: 6.5, heavy: 1, score: 100 },
  whaleshark: { id: 'whaleshark', name: '鲸鲨', len: [8, 11], big: 1.05, speed: 13, power: 1.05, hp: 51, rope: 12.5, acts: ['cut', 'dive', 'leap', 'charge', 'run'], gap: [1.5, 2.4], air: 3.4, high: 11.5, heavy: 1.45, score: 1500 },
};
export const G = {
  /** 巡航与瞄准时的船速、最快 */ cruise: 12, slow: 9, top: 26, /** 船速的底线：平时、刚磕到礁石那一瞬 */ least: 4.8, graze: 3.4,
  /** 压满时船荡到鱼的侧面多少弧度、横着荡过去最快多少米每秒、追那个位置追得多紧、鱼拐弯时船跟得多紧 */ sway: 1.05, cross: 14, chase: 2.6, follow: 3.5,
  /** 人压过去的快慢、船头追得多紧、每秒最多转多少弧度 */ lean: 16, snap: 11, spin: 6,
  /** 横着的速度多快被水咬住；压满时船头比去向再往里拐多少弧度，两样合起来是甩尾 */ grip: 5, slide: 0.34,
  /** 镜头与操舵的参考方向：看向鱼多少成（其余看向鱼拽的方向）、每秒最多转多少 */ gaze: 0.62, refRate: 2.1,
  /** 压着的时候，鱼每秒被带偏多少弧度、被横着拽开几米 */ lead: 0.8, tug: 2.4,
  /** 线热：张力过了 hot 就涨，低于它就凉 */ hot: 0.72, heatUp: 1.05, heatDown: 0.6,
  /** 一直不拉它，几秒后吐钩（头两条不吐） */ slack: 14, /** 按一下至少算拉多久：一下一下点也拉得动 */ tap: 0.42,
  /** 做对一招，相当于干拉多少秒。whip 是闪光时甩它、拍回水面，flop 是没甩、它自己摔回去；sweet 是最亮那一下松手多给的倍数 */ dmg: { cut: 3.2, run: 3.4, leap: 1.2, charge: 3.6, dive: 3.8, whip: 2, flop: 1.4 }, sweet: 1.35,
  /** 蓄满后这么多秒内松手算满甩；错过了它落下去再涨上来，等下一回 */ full: 0.46,
  /** 两次闹之间干拉一秒磨掉多少，反着压满再多磨多少 */ grind: 0.8, press: 2.4,
  /** 一条鱼耗到多少秒它自己开始没劲、再过多少秒见底；头两条快些，不会玩也不用熬 */ spent: 34, fade: 32, spent0: 7, fade0: 9,
  /** 鱼被抡着、在天上飞时，报出去的速度封顶（米每秒） */ fling: 40,
  /** 天上那段压满时船横着切多快；离圈心每远一米，允许切得多快（越小越早收住） */ strafe: 8, settle: 2.6, /** 过了圈心还压着不放，往外蹭得多快 */ drift: 1,
  /** 巨物砸出来的浪往外推多快。view.ts 里 wave 事件那圈浪直接读它 */ wave: 11,
  /** 鱼影离船多近就锁上（按大键就钓它） */ far: 25,
  /** 能接住的半径 */ reach: { sardine: 3.2, mahi: 2.6, whaleshark: 9 },
} as const;
