/** 灵部件的挂点、十六种兵器的长度要点，以及几件灵兽外观共用的小零件。坐标：握把在原点，+y 指向刃尖，+z 为刃口/正面，x 为扁平面 */
import { Color } from 'three';
import type { WeaponType } from '../../../../shared/types';
import { col, mix, sheet, sph, tube, type Rig, type V3 } from './mesh';
import type { Pal } from './motif';

export type Mount = 'handR' | 'handL' | 'back' | 'hips' | 'head' | 'footR' | 'footL' | 'relic' | 'body';
export interface Mk { piece(m: Mount, f: (b: Rig) => void): void }
/** 兵器几何要点：长度(拖尾/双手握点/出手点) */
export interface WMeta { tip: number; base: number; two?: V3; muzzle?: V3 }
export const WMETA: Record<WeaponType, WMeta> = {
  sword: { tip: 1.02, base: 0.2 }, greatsword: { tip: 1.55, base: 0.3, two: [0, -0.2, 0] }, dagger: { tip: 0.42, base: 0.06 }, spear: { tip: 1.25, base: 0.75, two: [0, 0.36, 0] }, hammer: { tip: 0.98, base: 0.7, two: [0, -0.24, 0] }, scythe: { tip: 1.05, base: 0.8, two: [0, -0.4, 0] },
  bow: { tip: 0.7, base: 0.4 }, gun: { tip: 0.2, base: 0, muzzle: [0, 0.08, 0.42] }, staff: { tip: 0.95, base: 0.7, two: [0, -0.35, 0] }, fist: { tip: 0.12, base: -0.05 }, whip: { tip: 1.4, base: 0.5 }, fan: { tip: 0.46, base: 0.15 }, ring: { tip: 0.34, base: 0.1 }, umbrella: { tip: 1.05, base: 0.4 }, lute: { tip: 0.5, base: 0, two: [0, 0.4, 0] }, cannon: { tip: 0.4, base: 0, two: [0, 0.02, 0.36], muzzle: [0, 0.16, 0.72] },
};

const PI = Math.PI, tc = new Color();
export const colr2 = (a: string, b: string, c: string, t: number) => t < 0.5 ? tc.lerpColors(col(a), col(b), Math.max(0, t) * 2) : tc.lerpColors(col(b), col(c), Math.min(1, t) * 2 - 1);
export function batWing(b: Rig, P: Pal, l: number, n = 4, c = P.main) { // xy 平面，沿 +y 展开，n 指
  const tip = (i: number): V3 => { const a = -0.1 + i * (1.75 / n); return [Math.sin(a) * l * (1 - i * 0.1), Math.cos(a) * l * (1 - i * 0.12), Math.sin(i) * l * 0.03]; };
  for (let i = 0; i < n; i++) { const A = tip(i), B = tip(i + 1); b.put(sheet((u, v) => { const x = A[0] + (B[0] - A[0]) * u, y = A[1] + (B[1] - A[1]) * u, s = 1 - 0.28 * Math.sin(PI * u); return [x * v * s, y * v * s, (A[2] + (B[2] - A[2]) * u) * v + Math.sin(PI * u) * v * l * 0.06]; }, 4, 3), [mix(c, P.accent, 0.35), c, mix(c, P.deep, 0.35)]); }
  for (let i = 0; i <= n; i++) b.put(tube([[0, 0, 0], tip(i).map(x => x * 0.55) as V3, tip(i)], k => l * 0.028 * (1.25 - k), 4, 4), i ? P.dark : [P.dark, P.accent]);
}
export function flyWing(b: Rig, P: Pal, l: number, c: string[] = [P.main, P.glow, P.belly], al = 0.72) { // 蝶翼上瓣：沿 +y，xy 平面
  b.put(sheet((u, v) => { const x = (u - 0.3) * l * 0.85 * Math.sin(PI * Math.min(1, 0.12 + v * 0.8)) ** 0.8 * (0.6 + v * 0.6); return [x, l * v * (1 - 0.18 * (u - 0.3) ** 2), Math.sin(v * 2) * l * 0.06]; }, 5, 6), c, { glass: true, alpha: al, glow: 0.3 });
  b.put(tube([[0, 0, 0.002], [-l * 0.1, l * 0.5, l * 0.05], [-l * 0.16, l * 0.97, l * 0.055]], k => l * 0.018 * (1.2 - k), 4, 6), P.accent); for (let i = 0; i < 3; i++) b.put(sph(l * (0.075 - i * 0.016), l * (0.075 - i * 0.016), l * 0.012, 8, 4), [P.accent, P.glow], { p: [l * (0.02 + i * 0.13), l * (0.7 - i * 0.17), l * 0.06], glow: 0.7 });
}
