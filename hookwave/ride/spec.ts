// 三条样片鱼与手感常数。调手感只动这里和 sim.ts。
import type { FishId, FishSpec } from './api';

export const FISH: Record<FishId, FishSpec> = {
  sardine: { id: 'sardine', name: '沙丁鱼', len: [0.14, 0.2], big: 6.5, speed: 12, power: 0.35, hp: 7, rope: 5.6, acts: ['cut'], gap: [0.9, 1.4], air: 1.5, high: 3.2, heavy: 0.85, score: 12 },
  mahi: { id: 'mahi', name: '鲯鳅', len: [0.9, 1.4], big: 2.9, speed: 14, power: 1, hp: 26, rope: 6.8, acts: ['cut', 'run', 'leap', 'charge', 'dive'], gap: [1.0, 1.7], air: 2.3, high: 6.5, heavy: 1, score: 100 },
  whaleshark: { id: 'whaleshark', name: '鲸鲨', len: [8, 11], big: 1.05, speed: 13, power: 1.25, hp: 46, rope: 12.5, acts: ['cut', 'dive', 'leap', 'charge', 'run'], gap: [1.2, 2.0], air: 4, high: 19, heavy: 1.45, score: 1500 },
};
export const G = {
  /** 巡航与拉扯时船速的下限、上限 */ cruise: 12, slow: 7.5, top: 26,
  /** 压满时船头与线的夹角 */ carve: 1.0,
  /** 参考方向（镜头与操舵）每秒最多转多少 */ refRate: 2.1,
  /** 线热：张力过了 hot 就涨，低于它就凉 */ hot: 0.72, heatUp: 1.05, heatDown: 0.55,
  /** 做对一招，相当于干拉多少秒 */ dmg: { cut: 3.2, run: 3.2, leap: 1.2, charge: 3.6, dive: 4.2, whip: 3.4 },
  /** 甩饵的近与远 */ near: 8, far: 26, lock: 7.5,
  /** 能接住的半径 */ reach: { sardine: 3.2, mahi: 2.6, whaleshark: 9 },
} as const;
