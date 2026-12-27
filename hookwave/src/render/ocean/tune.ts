// 每片海的水色标定。regions.pal 给的是屏幕目标色，这里存的是反解色调映射后的线性辐亮度：
//   shal 约 3 米深、白沙底时水体自己的颜色；deep 看不见底时的颜色；lit 标定时那片海的水下受光（seaLight 的亮度），换时刻后按实际受光等比缩放。
// absorb 决定「底色随水深怎么变」：红光先死，留下绿松石。
import type { RegionId } from '../../core/types';
type V = readonly [number, number, number];
export interface Tune { shal: V; deep: V; lit: number; absorb: V; /** 从 shal 过渡到 deep 的水深（米） */ ramp: readonly [number, number]; /** 浪尖透光的颜色 */ sss: V; /** 倒影强度 */ refl: number; /** 潟湖：离岸百米内收浪的幅度，兼管压掉反光、让人看见底 */ lagoon: number; /** 几十厘米以下细浪的幅度：低太阳的海里它全变成噪点 */ fine: number; /** 水下：雾的浓淡、亮度、光柱强弱，往上看与往下看各乘的颜色。上下两头色相要错开，不然满屏一块匀色 */ under: Under }
interface Under { fog: number; lum: number; rays: number; zen: V; nad: V }
const UNDER: Record<RegionId, Under> = {
  sunny: { fog: 0.8, lum: 0.92, rays: 0.82, zen: [1.0, 1.18, 1.02], nad: [0.30, 0.44, 0.76] },
  stacks: { fog: 0.55, lum: 0.62, rays: 0.55, zen: [1.2, 1.14, 1.12], nad: [0.4, 0.34, 1.0] },
  ember: { fog: 0.95, lum: 0.9, rays: 1.1, zen: [1.3, 1.12, 0.9], nad: [0.5, 0.36, 0.78] },
  rustwater: { fog: 0.9, lum: 0.9, rays: 1.1, zen: [1.5, 1.14, 0.8], nad: [0.4, 0.42, 0.72] },
  voltage: { fog: 0.8, lum: 0.86, rays: 1.1, zen: [1.0, 1.12, 1.06], nad: [0.9, 0.30, 0.92] },
  neon: { fog: 0.85, lum: 0.8, rays: 1, zen: [1.0, 1.1, 1.05], nad: [0.7, 0.34, 0.8] },
  aurora: { fog: 0.58, lum: 0.38, rays: 0.7, zen: [0.8, 3.0, 1.2], nad: [3.0, 0.16, 0.34] },
  hush: { fog: 0.8, lum: 1, rays: 1.2, zen: [0.8, 1.2, 1.1], nad: [1.0, 0.36, 0.8] },
  skysea: { fog: 1, lum: 1, rays: 1, zen: [1, 1, 1], nad: [1, 1, 1] },
};
const t = (shal: V, deep: V, lit: number, absorb: V, ramp: readonly [number, number], sss: V, refl = 1, lagoon = 0, fine = 1): Omit<Tune, 'under'> => ({ shal, deep, lit, absorb, ramp, sss, refl, lagoon, fine });
const ALL: Record<RegionId, Omit<Tune, 'under'>> = {
  sunny: t([0.025, 0.66, 0.68], [0.004, 0.17, 0.43], 1.15, [0.35, 0.036, 0.022], [2.5, 20], [0.05, 0.95, 0.8], 0.74, 0.62, 0.7),
  stacks: t([0.006, 0.5, 0.27], [0.004, 0.18, 0.21], 0.85, [0.3, 0.045, 0.075], [2.5, 22], [0.05, 0.95, 0.5], 1, 0, 0.72),
  ember: t([0.01, 0.46, 0.42], [0.004, 0.085, 0.16], 0.7, [0.32, 0.07, 0.06], [2, 14], [0.05, 0.75, 0.7]),
  rustwater: t([0.012, 0.42, 0.39], [0.006, 0.14, 0.19], 0.55, [0.28, 0.075, 0.075], [2, 16], [0.1, 0.8, 0.6]),
  voltage: t([0.016, 0.21, 0.27], [0.012, 0.066, 0.125], 0.4, [0.3, 0.09, 0.07], [2, 14], [0.06, 0.92, 1.0]),
  neon: t([0.004, 0.09, 0.2], [0.006, 0.007, 0.045], 0.1, [0.24, 0.08, 0.05], [2, 12], [0.02, 0.6, 1]),
  aurora: t([0.05, 0.62, 0.85], [0.003, 0.06, 0.31], 0.7, [0.42, 0.075, 0.035], [2, 9], [0.12, 0.8, 1], 0.9, 0, 0.35),
  hush: t([0.012, 0.024, 0.034], [0.005, 0.013, 0.021], 0.05, [0.2, 0.1, 0.07], [2, 10], [0.3, 0.7, 1]),
  skysea: t([0.75, 0.78, 0.86], [0.5, 0.6, 0.95], 1, [0.05, 0.04, 0.03], [2, 20], [1, 0.8, 0.8]),
};
export const TUNE = Object.fromEntries(Object.entries(ALL).map(([k, v]) => [k, { ...v, under: UNDER[k as RegionId] }])) as Record<RegionId, Tune>;
