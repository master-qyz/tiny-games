// 天色倍率表：物理散射算出来的天 × 这里的倍率 = ART §3 的目标色。数字由 dev/sky.cal.ts 反解生成，不要手改；
// 要换颜色先改那边的十六进制目标再重跑。倍率按「天顶 / 中天 / 日侧天边 / 背日天边」四个结点给，中间平滑过渡，日落的层次就来自结点之间的色差。
import { lerp, smooth } from '../../core/math';
import type { RegionId } from '../../core/types';
import type { V3 } from './model';
import { TABLE } from './palette.table';

export interface Knots { z: V3; m: V3; h: V3; b: V3 }
export interface RegionTone { /** 白昼、黄昏、清晨 */ day: Knots; gold: Knots; dawn: Knots; /** 夜里的底光（天顶、天边），加在月光散射之上：城市光穹、熔岩映红、星光 */ nz: V3; nh: V3 }
/** 各海正午的太阳高度（度，ART §3）。世界模拟按纬度给的正午更高，这里等比压低：低日角的长影与斜光是那几片海的脸 */
export const NOON: Partial<Record<RegionId, number>> = { sunny: 62, stacks: 38, ember: 24, rustwater: 14, voltage: 44, aurora: 18 };
/** 结点所在的仰角正弦：中天 7°，天顶自 42° 起。常用机位只看得到 35° 以下，结点放高了画面里永远只有天边那几种淡色 */
export const KM = 0.122, KZ = 0.67;
/** 晴天里天穹自己的霾只取地面雾的几成：照足了算，七度以下全是一层白，蓝天只剩头顶一小块。海平线处仍收到同一个颜色 */
export const CLEAR_HAZE = 0.32;
export const knots = (): Knots => ({ z: [1, 1, 1], m: [1, 1, 1], h: [1, 1, 1], b: [1, 1, 1] });
const KEYS = ['z', 'm', 'h', 'b'] as const;
export const mixKnots = (o: Knots, a: Knots, b: Knots, k: number): Knots => { for (const q of KEYS) for (let i = 0; i < 3; i++) o[q][i] = lerp(a[q][i]!, b[q][i]!, k); return o; };
const ONE = knots();
/** 日高 el（度）、是否上午 → 当前倍率。日落之后倍率退回 1，由夜的底光接手 */
export function toneAt(id: RegionId, el: number, rising: number, lock: boolean, o: Knots): Knots {
  const t = TABLE[id], n = NOON[id] ?? 60; if (lock) return mixKnots(o, t.day, t.day, 0);
  const lo = Math.min(6, n * 0.38), hi = Math.min(20, n * 0.8); mixKnots(o, t.gold, t.dawn, rising); mixKnots(o, o, t.day, smooth(lo, hi, el)); return mixKnots(o, ONE, o, smooth(-9, -2.5, el));
}
/** 倍率随方向的取值，与天空表着色器里的 toneK 同式。y 仰角正弦，c 与日向的方位余弦 */
export function toneK(k: Knots, y: number, c: number, o: V3): V3 {
  const s = Math.pow(c * 0.5 + 0.5, 1.5), a = smooth(0, KM, y), b = smooth(KM, KZ, y);
  for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(k.b[i]!, k.h[i]!, s), k.m[i]!, a), k.z[i]!, b); return o;
}
export const GLSL_TONEK = /* glsl */ `uniform vec3 uKz, uKm, uKh, uKb;
vec3 toneK(float y, float c) { return mix(mix(mix(uKb, uKh, pow(c * 0.5 + 0.5, 1.5)), uKm, smoothstep(0.0, ${KM}, y)), uKz, smoothstep(${KM}, ${KZ}, y)); }`;
/** '#RRGGBB' → 线性 */
export const dec3 = (h: string): V3 => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v < 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }) as V3;
