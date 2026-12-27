// 体型谱：把 FishLook（可缺省、可夸张）解析成一条鱼的全部造型数字。体长 = 1，s 从吻端 0 到尾尖 1，z = s - 0.5。
import type { BodyPlan, FishLook, LookExtra, RGB } from '../../core/types';
import { clamp, lerp } from '../../core/math';
import { hash } from '../../core/rng';
import { ANAT } from './anatomy';
export type Pts = [number, number][];
export type Curve = (x: number) => number;
/** 单调三次插值：不过冲，轮廓控制点写什么就是什么 */
export function curve(p: Pts): Curve {
  const n = p.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
/** cod：三片背鳍 */
export type DorsalShape = NonNullable<FishLook['dorsal']>['shape'] | 'cod';
export type TailShape = NonNullable<FishLook['tail']>;
export type PecShape = 'round' | 'pointed' | 'sickle' | 'wing' | 'flipper' | 'veil';
export type SwimMode = 'carangi' | 'thunni' | 'angui' | 'ostra' | 'raji' | 'whale' | 'jet' | 'bell' | 'crab' | 'paddle' | 'horse' | 'ribbon' | 'flat' | 'shell' | 'sun';
export interface Plan {
  h: number; w: number; end: number; sn: number; gill: number;
  T: Pts; B: Pts; W: Pts; C?: Pts; px?: number; py?: number;
  eye: [s: number, phi: number, r: number];
  mouth: [sj: number, jc: number, f0: number, f1: number, open: number]; lip?: number; teeth?: [size: number, n: number];
  dorsal: [DorsalShape, at: number, len: number, size: number]; anal?: [at: number, len: number, size: number, shape?: DorsalShape]; /** 平时嘴就张着多少 */ gape?: number; pec?: [ds: number, phi: number, size: number, PecShape]; pelv?: [s: number, size: number];
  tail: TailShape; ts: number; ped?: number;
  tile: ['scale' | 'skin' | 'plate' | 'hex', rows: number, amt: number];
  swim: [SwimMode, k: number, a0: number, a1: number, freq: number];
}
const F = (p: Partial<Plan> & Pick<Plan, 'h' | 'w' | 'T' | 'B' | 'W'>): Plan => ({ end: 0.84, sn: 0.05, gill: 0.24, eye: [0.08, 1.2, 0.018], mouth: [0, 0.075, 1.7, 1.95, 0.55], dorsal: ['triangle', 0.4, 0.14, 0.1], tail: 'fork', ts: 0.17, tile: ['scale', 40, 0.6], swim: ['carangi', 1, 0.012, 0.085, 1], ...p });
export const PLANS: Partial<Record<BodyPlan, Plan>> & { fusiform: Plan } = {
  fusiform: F({ h: 0.2, w: 0.125, end: 0.85, gill: 0.235, T: [[0, 0.1], [0.05, 0.2], [0.13, 0.34], [0.25, 0.45], [0.38, 0.49], [0.52, 0.42], [0.7, 0.21], [0.8, 0.09], [0.85, 0.075]], B: [[0, 0.1], [0.05, 0.22], [0.13, 0.36], [0.25, 0.48], [0.4, 0.51], [0.55, 0.42], [0.7, 0.21], [0.8, 0.09], [0.85, 0.075]], W: [[0, 0.16], [0.05, 0.45], [0.14, 0.78], [0.28, 0.98], [0.4, 1], [0.6, 0.7], [0.78, 0.22], [0.85, 0.1]], px: 1.1, anal: [0.6, 0.12, 0.055], pec: [0.012, 1.85, 0.12, 'pointed'], pelv: [0.4, 0.055] }),
  slab: F({ h: 0.36, w: 0.17, end: 0.8, sn: 0.06, gill: 0.31, T: [[0, 0.13], [0.06, 0.25], [0.15, 0.4], [0.28, 0.51], [0.4, 0.51], [0.55, 0.43], [0.7, 0.24], [0.8, 0.165]], B: [[0, 0.13], [0.06, 0.24], [0.15, 0.36], [0.3, 0.47], [0.42, 0.48], [0.56, 0.4], [0.7, 0.21], [0.8, 0.155]], W: [[0, 0.24], [0.06, 0.55], [0.16, 0.88], [0.28, 1], [0.42, 0.92], [0.6, 0.6], [0.72, 0.3], [0.8, 0.13]], px: 1.1, eye: [0.105, 1.02, 0.026], mouth: [0, 0.1, 1.55, 1.95, 0.6], lip: 1.2, dorsal: ['spiny', 0.27, 0.47, 0.12], anal: [0.56, 0.19, 0.11], pec: [0.015, 1.85, 0.17, 'round'], pelv: [0.33, 0.13], tail: 'round', ts: 0.2, tile: ['scale', 48, 0.7] }),
  disc: F({ h: 0.62, w: 0.13, end: 0.81, sn: 0.035, gill: 0.26, T: [[0, 0.05], [0.05, 0.1], [0.11, 0.21], [0.2, 0.38], [0.34, 0.5], [0.5, 0.5], [0.64, 0.38], [0.74, 0.16], [0.81, 0.09]], B: [[0, 0.05], [0.05, 0.1], [0.12, 0.22], [0.22, 0.39], [0.36, 0.5], [0.52, 0.48], [0.65, 0.34], [0.74, 0.15], [0.81, 0.09]], W: [[0, 0.2], [0.06, 0.45], [0.16, 0.85], [0.3, 1], [0.5, 0.85], [0.7, 0.4], [0.81, 0.13]], px: 1.35, eye: [0.13, 1.12, 0.024], mouth: [0, 0.035, 1.6, 1.85, 0.5], lip: 1.1, dorsal: ['long', 0.26, 0.5, 0.13], anal: [0.42, 0.34, 0.13], pec: [0.015, 1.7, 0.14, 'round'], pelv: [0.32, 0.15], tail: 'fan', ts: 0.19, tile: ['scale', 56, 0.55], swim: ['carangi', 0.7, 0.006, 0.05, 1.1] }),
  eel: F({ h: 0.08, w: 0.062, end: 0.985, sn: 0.03, gill: 0.13, T: [[0, 0.16], [0.03, 0.34], [0.07, 0.46], [0.14, 0.52], [0.3, 0.5], [0.6, 0.44], [0.85, 0.27], [0.985, 0.03]], B: [[0, 0.14], [0.03, 0.3], [0.07, 0.42], [0.14, 0.48], [0.3, 0.5], [0.6, 0.4], [0.85, 0.22], [0.985, 0.03]], W: [[0, 0.3], [0.03, 0.6], [0.08, 0.85], [0.2, 1], [0.55, 0.82], [0.85, 0.38], [0.985, 0.04]], eye: [0.038, 1.05, 0.0085], mouth: [0, 0.068, 1.6, 1.85, 0.6], teeth: [0.006, 9], dorsal: ['long', 0.14, 0.845, 0.032], anal: [0.42, 0.565, 0.024], pec: [0.006, 1.7, 0.035, 'round'], tail: 'pointed', ts: 0.05, tile: ['skin', 24, 0.5], swim: ['angui', 1.6, 0.022, 0.075, 0.8] }),
  ray: F({ h: 0.105, w: 0.82, end: 0.985, sn: 0.05, gill: 0.2, T: [[0, 0.08], [0.06, 0.3], [0.14, 0.55], [0.24, 0.62], [0.36, 0.48], [0.48, 0.2], [0.56, 0.11], [0.8, 0.055], [0.985, 0.02]], B: [[0, 0.06], [0.06, 0.2], [0.14, 0.34], [0.26, 0.38], [0.4, 0.28], [0.5, 0.13], [0.56, 0.09], [0.8, 0.045], [0.985, 0.02]], W: [[0, 0.1], [0.05, 0.28], [0.12, 0.6], [0.2, 0.92], [0.26, 1], [0.32, 0.88], [0.4, 0.56], [0.47, 0.24], [0.52, 0.07], [0.58, 0.022], [0.985, 0.004]], py: 2.3, eye: [0.115, 0.2, 0.012], mouth: [0.075, 0.115, Math.PI, 2.9, 0.4], dorsal: ['none', 0.6, 0.05, 0.03], pelv: [0.47, 0.09], tail: 'none', ts: 0, tile: ['skin', 32, 0.55], swim: ['raji', 0.9, 0, 0.0, 0.75] }),
  flat: F({ h: 0.5, w: 0.075, end: 0.82, sn: 0.05, gill: 0.24, T: [[0, 0.07], [0.05, 0.18], [0.14, 0.36], [0.3, 0.5], [0.48, 0.48], [0.64, 0.32], [0.76, 0.13], [0.82, 0.1]], B: [[0, 0.07], [0.05, 0.18], [0.14, 0.36], [0.3, 0.5], [0.48, 0.48], [0.64, 0.32], [0.76, 0.13], [0.82, 0.1]], W: [[0, 0.3], [0.08, 0.8], [0.25, 1], [0.5, 0.85], [0.7, 0.45], [0.82, 0.2]], px: 0.8, eye: [0.1, 1.05, 0.02], mouth: [0, 0.06, 1.6, 1.85, 0.5], dorsal: ['long', 0.07, 0.72, 0.075], anal: [0.24, 0.55, 0.075], pec: [0.015, 1.6, 0.1, 'round'], pelv: [0.21, 0.05], tail: 'round', ts: 0.18, tile: ['scale', 56, 0.45], swim: ['flat', 1.1, 0.01, 0.05, 0.8] }),
  shark: F({ h: 0.17, w: 0.15, end: 0.79, sn: 0.05, gill: 0.235, T: [[0, 0.1], [0.05, 0.22], [0.13, 0.36], [0.25, 0.49], [0.36, 0.53], [0.5, 0.43], [0.65, 0.24], [0.79, 0.125]], B: [[0, 0.08], [0.05, 0.2], [0.13, 0.36], [0.25, 0.47], [0.4, 0.47], [0.55, 0.36], [0.68, 0.2], [0.79, 0.1]], W: [[0, 0.22], [0.05, 0.55], [0.14, 0.86], [0.28, 1], [0.42, 0.92], [0.6, 0.55], [0.72, 0.28], [0.79, 0.14]], eye: [0.088, 1.25, 0.0095], mouth: [0.05, 0.125, Math.PI, 2.05, 0.6], lip: 0.4, teeth: [0.011, 13], dorsal: ['triangle', 0.33, 0.13, 0.115], anal: [0.66, 0.045, 0.028], pec: [0.012, 2.15, 0.21, 'sickle'], pelv: [0.56, 0.06], tail: 'hetero', ts: 0.25, tile: ['skin', 48, 0.4], swim: ['carangi', 0.95, 0.014, 0.085, 0.7] }),
  bill: F({ h: 0.17, w: 0.095, end: 0.87, sn: 0.012, gill: 0.36, T: [[0, 0.018], [0.1, 0.035], [0.18, 0.09], [0.235, 0.24], [0.3, 0.44], [0.38, 0.52], [0.5, 0.45], [0.68, 0.25], [0.8, 0.1], [0.87, 0.075]], B: [[0, 0.018], [0.1, 0.035], [0.17, 0.07], [0.235, 0.22], [0.32, 0.42], [0.42, 0.48], [0.56, 0.4], [0.72, 0.2], [0.82, 0.08], [0.87, 0.07]], W: [[0, 0.04], [0.1, 0.09], [0.18, 0.22], [0.25, 0.55], [0.34, 0.92], [0.45, 1], [0.65, 0.62], [0.8, 0.24], [0.87, 0.14]], eye: [0.243, 1.25, 0.013], mouth: [0.105, 0.245, 2.2, 1.95, 0.4], lip: 0.3, dorsal: ['sail', 0.29, 0.42, 0.2], anal: [0.62, 0.1, 0.065], pec: [0.008, 2.0, 0.14, 'sickle'], pelv: [0.4, 0.13], tail: 'lunate', ts: 0.22, tile: ['skin', 48, 0.35], swim: ['thunni', 0.85, 0.004, 0.07, 1.15] }),
  angler: F({ h: 0.5, w: 0.44, end: 0.79, sn: 0.07, gill: 0.4, T: [[0, 0.1], [0.04, 0.27], [0.09, 0.36], [0.15, 0.5], [0.22, 0.54], [0.3, 0.5], [0.42, 0.41], [0.56, 0.26], [0.68, 0.14], [0.79, 0.1]], B: [[0, 0.4], [0.05, 0.47], [0.14, 0.5], [0.3, 0.48], [0.44, 0.39], [0.58, 0.23], [0.7, 0.13], [0.79, 0.095]], W: [[0, 0.62], [0.05, 0.84], [0.15, 1], [0.28, 0.98], [0.42, 0.74], [0.58, 0.38], [0.79, 0.1]], px: 0.9, eye: [0.15, 0.82, 0.036], mouth: [0, 0.19, 1.42, 1.95, 0.8], lip: 1.7, teeth: [0.062, 10], dorsal: ['low', 0.56, 0.15, 0.13], anal: [0.58, 0.12, 0.1], pec: [0.02, 1.9, 0.17, 'round'], tail: 'round', ts: 0.23, tile: ['skin', 32, 1], swim: ['carangi', 0.6, 0.004, 0.05, 0.7] }),
  puffer: F({ h: 0.36, w: 0.33, end: 0.83, sn: 0.06, gill: 0.29, T: [[0, 0.14], [0.06, 0.28], [0.16, 0.42], [0.32, 0.49], [0.48, 0.44], [0.62, 0.28], [0.74, 0.16], [0.83, 0.12]], B: [[0, 0.14], [0.06, 0.28], [0.16, 0.43], [0.34, 0.51], [0.5, 0.46], [0.63, 0.28], [0.74, 0.14], [0.83, 0.11]], W: [[0, 0.25], [0.06, 0.55], [0.16, 0.9], [0.32, 1], [0.48, 0.88], [0.64, 0.48], [0.76, 0.2], [0.83, 0.11]], eye: [0.125, 0.95, 0.032], mouth: [0, 0.032, 1.55, 1.75, 0.45], lip: 1.6, teeth: [0.02, 1], dorsal: ['low', 0.66, 0.07, 0.11], anal: [0.68, 0.06, 0.09], pec: [0.01, 1.65, 0.12, 'round'], tail: 'round', ts: 0.17, tile: ['skin', 32, 0.8], swim: ['ostra', 0.5, 0, 0.05, 1.1] }),
  box: F({ h: 0.34, w: 0.28, end: 0.76, sn: 0.05, gill: 0.27, T: [[0, 0.12], [0.05, 0.22], [0.12, 0.4], [0.2, 0.49], [0.4, 0.51], [0.56, 0.44], [0.64, 0.24], [0.69, 0.14], [0.76, 0.12]], B: [[0, 0.16], [0.05, 0.3], [0.12, 0.42], [0.22, 0.48], [0.42, 0.49], [0.57, 0.42], [0.65, 0.22], [0.69, 0.13], [0.76, 0.11]], W: [[0, 0.24], [0.05, 0.42], [0.13, 0.74], [0.24, 0.94], [0.42, 1], [0.56, 0.82], [0.65, 0.4], [0.7, 0.15], [0.76, 0.1]], px: 0.62, py: 0.62, eye: [0.145, 0.95, 0.03], mouth: [0, 0.026, 1.9, 2.05, 0.4], lip: 1.8, dorsal: ['low', 0.55, 0.06, 0.1], anal: [0.57, 0.06, 0.09], pec: [0.01, 1.75, 0.12, 'round'], tail: 'fan', ts: 0.25, tile: ['hex', 24, 1], swim: ['ostra', 0.5, 0, 0.06, 1.3] }),
  whale: F({ h: 0.2, w: 0.2, end: 0.85, sn: 0.07, gill: 0.26, T: [[0, 0.12], [0.06, 0.22], [0.15, 0.36], [0.28, 0.46], [0.42, 0.48], [0.58, 0.38], [0.72, 0.22], [0.85, 0.11]], B: [[0, 0.12], [0.06, 0.32], [0.15, 0.47], [0.28, 0.52], [0.42, 0.46], [0.58, 0.32], [0.72, 0.17], [0.85, 0.09]], W: [[0, 0.3], [0.06, 0.66], [0.16, 0.92], [0.3, 1], [0.45, 0.92], [0.62, 0.6], [0.75, 0.3], [0.85, 0.1]], eye: [0.205, 1.85, 0.0055], mouth: [0, 0.2, 1.35, 1.95, 0.45], lip: 0.7, dorsal: ['triangle', 0.6, 0.07, 0.035], pec: [0.015, 2.15, 0.2, 'flipper'], tail: 'lunate', ts: 0.2, tile: ['skin', 64, 0.6], swim: ['whale', 0.65, 0.008, 0.075, 0.5] }),
  ribbon: F({ h: 0.075, w: 0.02, end: 0.985, sn: 0.012, gill: 0.075, T: [[0, 0.3], [0.015, 0.45], [0.04, 0.55], [0.12, 0.56], [0.5, 0.5], [0.8, 0.32], [0.985, 0.05]], B: [[0, 0.25], [0.015, 0.36], [0.05, 0.44], [0.12, 0.44], [0.5, 0.4], [0.8, 0.24], [0.985, 0.04]], W: [[0, 0.55], [0.02, 0.95], [0.06, 1], [0.3, 0.85], [0.8, 0.5], [0.985, 0.1]], px: 0.85, eye: [0.024, 1.25, 0.0095], mouth: [0, 0.018, 1.7, 2.0, 0.7], dorsal: ['long', 0.02, 0.965, 0.045], pec: [0.004, 1.8, 0.028, 'round'], pelv: [0.085, 0.22], tail: 'pointed', ts: 0.04, tile: ['skin', 24, 0.5], swim: ['ribbon', 2.1, 0.008, 0.045, 0.7] }),
  sunfish: F({ h: 0.64, w: 0.22, end: 0.88, sn: 0.06, gill: 0.25, T: [[0, 0.09], [0.06, 0.2], [0.16, 0.36], [0.34, 0.49], [0.55, 0.5], [0.74, 0.43], [0.88, 0.32]], B: [[0, 0.09], [0.06, 0.2], [0.16, 0.36], [0.34, 0.49], [0.55, 0.5], [0.74, 0.43], [0.88, 0.32]], W: [[0, 0.24], [0.08, 0.6], [0.22, 0.95], [0.38, 1], [0.6, 0.72], [0.78, 0.34], [0.88, 0.12]], eye: [0.14, 1.3, 0.021], mouth: [0, 0.03, 1.55, 1.7, 0.4], lip: 1.5, dorsal: ['triangle', 0.63, 0.17, 0.42], anal: [0.65, 0.16, 0.4], pec: [0.03, 1.55, 0.09, 'round'], tail: 'round', ts: 0.1, ped: 1, tile: ['skin', 40, 1], swim: ['sun', 0.4, 0, 0.02, 0.6] }),
  catfish: F({ h: 0.17, w: 0.21, end: 0.84, sn: 0.05, gill: 0.24, T: [[0, 0.14], [0.05, 0.24], [0.13, 0.38], [0.25, 0.52], [0.36, 0.5], [0.55, 0.4], [0.72, 0.26], [0.84, 0.18]], B: [[0, 0.16], [0.05, 0.28], [0.13, 0.4], [0.28, 0.48], [0.42, 0.44], [0.6, 0.31], [0.74, 0.2], [0.84, 0.15]], W: [[0, 0.5], [0.04, 0.8], [0.12, 0.98], [0.2, 1], [0.35, 0.75], [0.55, 0.45], [0.75, 0.22], [0.84, 0.1]], px: 0.85, eye: [0.095, 0.95, 0.0095], mouth: [0, 0.055, 1.55, 1.75, 0.55], lip: 1.4, dorsal: ['triangle', 0.27, 0.09, 0.12], anal: [0.46, 0.34, 0.065], pec: [0.006, 2.0, 0.12, 'pointed'], pelv: [0.42, 0.06], tail: 'fork', ts: 0.18, tile: ['skin', 40, 0.5], swim: ['angui', 1.05, 0.016, 0.075, 0.8] }),
  flying: F({ h: 0.13, w: 0.115, end: 0.84, gill: 0.22, T: [[0, 0.12], [0.05, 0.27], [0.13, 0.42], [0.25, 0.5], [0.42, 0.49], [0.6, 0.38], [0.75, 0.2], [0.84, 0.13]], B: [[0, 0.12], [0.05, 0.26], [0.13, 0.42], [0.25, 0.5], [0.42, 0.49], [0.6, 0.36], [0.75, 0.18], [0.84, 0.13]], W: [[0, 0.24], [0.05, 0.58], [0.14, 0.88], [0.27, 1], [0.45, 0.95], [0.65, 0.6], [0.78, 0.25], [0.84, 0.12]], px: 0.9, eye: [0.075, 1.2, 0.021], mouth: [0, 0.045, 1.5, 1.75, 0.5], dorsal: ['low', 0.64, 0.13, 0.05], anal: [0.68, 0.09, 0.04], pec: [0.01, 1.2, 0.5, 'wing'], pelv: [0.58, 0.2], tail: 'fork', ts: 0.2, tile: ['scale', 40, 0.7], swim: ['carangi', 1, 0.01, 0.08, 1.4] }),
  gar: F({ h: 0.1, w: 0.085, end: 0.88, sn: 0.012, gill: 0.29, T: [[0, 0.1], [0.05, 0.14], [0.12, 0.17], [0.17, 0.28], [0.22, 0.42], [0.32, 0.5], [0.6, 0.5], [0.76, 0.36], [0.88, 0.22]], B: [[0, 0.08], [0.05, 0.11], [0.12, 0.15], [0.17, 0.26], [0.23, 0.42], [0.33, 0.5], [0.62, 0.48], [0.76, 0.32], [0.88, 0.2]], W: [[0, 0.24], [0.05, 0.24], [0.12, 0.3], [0.18, 0.56], [0.26, 0.9], [0.38, 1], [0.62, 0.92], [0.78, 0.5], [0.88, 0.2]], eye: [0.185, 1.2, 0.0095], mouth: [0, 0.165, 1.6, 1.75, 0.35], lip: 0.4, teeth: [0.0085, 22], dorsal: ['low', 0.74, 0.08, 0.065], anal: [0.71, 0.08, 0.065], pec: [0.008, 2.1, 0.075, 'round'], pelv: [0.52, 0.06], tail: 'round', ts: 0.14, tile: ['plate', 24, 1], swim: ['carangi', 1.1, 0.008, 0.07, 0.8] }),
  // 以下几种身体另有建模（odd.ts），这里只给出尺寸、皮肤与泳姿；horse 仍走放样，姿态由脊柱基准曲线给出
  horse: F({ h: 0.17, w: 0.1, end: 0.985, sn: 0.012, gill: 0.21, T: [[0, 0.13], [0.02, 0.11], [0.085, 0.1], [0.115, 0.27], [0.16, 0.38], [0.2, 0.33], [0.26, 0.27], [0.34, 0.36], [0.42, 0.4], [0.5, 0.3], [0.57, 0.16], [0.7, 0.1], [0.985, 0.02]], B: [[0, 0.13], [0.02, 0.1], [0.085, 0.09], [0.115, 0.17], [0.16, 0.24], [0.2, 0.22], [0.26, 0.25], [0.34, 0.46], [0.42, 0.55], [0.5, 0.38], [0.57, 0.16], [0.7, 0.1], [0.985, 0.02]], W: [[0, 0.2], [0.02, 0.16], [0.085, 0.17], [0.115, 0.42], [0.16, 0.62], [0.21, 0.5], [0.28, 0.62], [0.4, 1], [0.5, 0.75], [0.58, 0.32], [0.7, 0.2], [0.985, 0.04]], px: 0.8, eye: [0.135, 1.05, 0.0135], mouth: [0, 0.012, 1.5, 1.7, 0.4], dorsal: ['low', 0.44, 0.09, 0.1], pec: [-0.02, 1.4, 0.05, 'round'], tail: 'none', ts: 0, tile: ['skin', 24, 0.8], swim: ['horse', 0.5, 0, 0.02, 1.2] }),
  squid: F({ h: 0.17, w: 0.17, T: [[0, 0.5], [1, 0.5]], B: [[0, 0.5], [1, 0.5]], W: [[0, 1], [1, 1]], eye: [0.5, 1.57, 0.03], tail: 'none', ts: 0, dorsal: ['none', 0, 0, 0], tile: ['skin', 32, 0.4], swim: ['jet', 0.6, 0.004, 0.03, 0.7] }),
  octo: F({ h: 0.24, w: 0.26, T: [[0, 0.5], [1, 0.5]], B: [[0, 0.5], [1, 0.5]], W: [[0, 1], [1, 1]], eye: [0.36, 1, 0.022], tail: 'none', ts: 0, dorsal: ['none', 0, 0, 0], tile: ['skin', 24, 1], swim: ['jet', 0.6, 0.004, 0.02, 0.55] }),
  jelly: F({ h: 0.5, w: 0.5, T: [[0, 0.5], [1, 0.5]], B: [[0, 0.5], [1, 0.5]], W: [[0, 1], [1, 1]], eye: [0, 0, 0], tail: 'none', ts: 0, dorsal: ['none', 0, 0, 0], tile: ['skin', 24, 0.15], swim: ['bell', 0.6, 0, 0.02, 0.5] }),
  crab: F({ h: 0.26, w: 0.82, T: [[0, 0.5], [1, 0.5]], B: [[0, 0.5], [1, 0.5]], W: [[0, 1], [1, 1]], eye: [0, 0, 0.022], tail: 'none', ts: 0, dorsal: ['none', 0, 0, 0], tile: ['skin', 32, 1], swim: ['crab', 0.5, 0, 0, 1] }),
  turtle: F({ h: 0.27, w: 0.62, T: [[0, 0.5], [1, 0.5]], B: [[0, 0.5], [1, 0.5]], W: [[0, 1], [1, 1]], eye: [0.07, 1.1, 0.014], tail: 'none', ts: 0, dorsal: ['none', 0, 0, 0], tile: ['hex', 32, 0.8], swim: ['paddle', 0.5, 0, 0.0, 0.5] }),
  nautilus: F({ h: 0.78, w: 0.4, T: [[0, 0.5], [1, 0.5]], B: [[0, 0.5], [1, 0.5]], W: [[0, 1], [1, 1]], eye: [0.28, 1.2, 0.04], tail: 'none', ts: 0, dorsal: ['none', 0, 0, 0], tile: ['skin', 40, 0.4], swim: ['shell', 0.5, 0, 0.0, 0.7] }),
};
/** 抹香鲸型：方头窄颌 */
const SPERM: Partial<Plan> = { sn: 0.028, gill: 0.33, T: [[0, 0.36], [0.02, 0.45], [0.1, 0.5], [0.26, 0.48], [0.4, 0.47], [0.56, 0.37], [0.72, 0.21], [0.85, 0.11]], B: [[0, 0.16], [0.02, 0.24], [0.08, 0.33], [0.2, 0.43], [0.33, 0.5], [0.46, 0.45], [0.6, 0.31], [0.74, 0.16], [0.85, 0.09]], W: [[0, 0.5], [0.03, 0.72], [0.14, 0.82], [0.28, 0.95], [0.4, 1], [0.6, 0.65], [0.75, 0.32], [0.85, 0.1]], eye: [0.245, 1.95, 0.005], mouth: [0.055, 0.225, 2.75, 2.3, 0.5], lip: 0.5, teeth: [0.008, 16], dorsal: ['low', 0.62, 0.14, 0.018], pec: [0.01, 2.2, 0.1, 'flipper'] };
/** 齿鲸（虎鲸、海豚）型：短吻、高背鳍 */
const ORCA: Partial<Plan> = { h: 0.23, w: 0.2, gill: 0.22, T: [[0, 0.12], [0.045, 0.24], [0.1, 0.4], [0.22, 0.49], [0.38, 0.52], [0.55, 0.4], [0.72, 0.21], [0.85, 0.1]], B: [[0, 0.12], [0.045, 0.24], [0.12, 0.38], [0.28, 0.48], [0.42, 0.46], [0.58, 0.32], [0.73, 0.16], [0.85, 0.08]], eye: [0.115, 1.5, 0.0065], mouth: [0, 0.095, 1.65, 1.85, 0.5], teeth: [0.008, 11], dorsal: ['triangle', 0.36, 0.13, 0.15], pec: [0.01, 2.1, 0.15, 'flipper'] };

export interface Spec {
  id: string; look: FishLook; plan: BodyPlan; P: Plan; len: number; detail: 0 | 1 | 2; seed: number;
  h: number; w: number; end: number; sn: number; gill: number; px: number; py: number;
  T: Curve; B: Curve; W: Curve; C: Curve;
  eye: { s: number; phi: number; r: number }; mouth: { sj: number; jc: number; f0: number; f1: number; open: number }; lip: number; jaw: number;
  dorsal: { shape: DorsalShape; at: number; len: number; size: number }; anal?: { at: number; len: number; size: number; shape?: DorsalShape }; pec?: { s: number; phi: number; size: number; shape: PecShape }; pelv?: { s: number; size: number };
  tail: TailShape; ts: number; ex: Set<LookExtra>; tile: Plan['tile']; rows: number; swim: { mode: SwimMode; k: number; a0: number; a1: number; freq: number; amp: number };
  accent: RGB; big: number;
  /** 运行时发光花纹：0 无 1 均衡器条 2 波形 */ neon: 0 | 1 | 2;
}
const G = (x: number, c: number, w: number) => Math.exp(-((x - c) * (x - c)) / (w * w));
export function resolve(look: FishLook, len: number, detail: 0 | 1 | 2, id = ''): Spec {
  let P = PLANS[look.body] ?? PLANS.fusiform; const ex = new Set(look.extras ?? []);
  if (look.body === 'whale') { if ((look.jaw ?? 0) < -0.25) P = { ...P, ...SPERM }; else if (look.dorsal?.shape === 'triangle' && (look.dorsal.size ?? 1) >= 1) P = { ...P, ...ORCA }; }
  const own_ = ANAT[id]; if (own_) P = { ...P, ...own_ };
  const h = look.h ?? P.h, w = look.w ?? P.w, mul = (v: number | undefined, d = 1) => v ?? d;
  // 头长：把控制点沿 s 分段缩放，鳃盖落到指定位置
  const g0 = P.gill, g1 = look.head ? clamp(look.head, g0 * 0.45, Math.min(0.5, g0 * 1.9)) : g0, e = P.end;
  const sno = clamp(look.snout ?? 0, 0, 1), snz = look.body === 'horse' || look.body === 'bill' || look.body === 'gar' ? 0 : sno; // 自带长吻的体型用 snout 微调长度，见下
  const own = look.body === 'horse' || look.body === 'bill' || look.body === 'gar' ? lerp(0.8, 1.25, look.snout === undefined ? 0.45 : sno) : 1;
  const es = P.eye[0];
  const M = (s: number): number => { // 谱坐标 → 实际坐标
    if (own !== 1 && s < es) return s; const t = s <= g0 ? (s / g0) * g1 : g1 + ((s - g0) / (e - g0)) * (e - g1);
    return snz > 0 && s < g0 ? t + snz * 0.35 * g1 * (1 - s / g0) * Math.min(1, s / 0.02) : t;
  };
  const inv = (p: Pts): Pts => { const q = p.map(([s, v]) => [M(s), v] as [number, number]).sort((a, b) => a[0] - b[0]); return q.filter((x, i) => i === 0 || x[0] - q[i - 1][0] > 1e-4); };
  const T0 = curve(inv(P.T)), B0 = curve(inv(P.B)), W0 = curve(inv(P.W)), C0 = P.C ? curve(inv(P.C)) : () => 0;
  const hump = look.hump ?? 0, belly = look.belly ?? 0, se = M(es), thin = (s: number) => (snz > 0 && s < se ? 1 - snz * 0.55 * Math.sin(clamp(s / se) * Math.PI * 0.8 + 0.3) : 1);
  const humpK = hump * 0.42 * clamp(0.36 / Math.max(0.12, h), 0.6, 1.6);
  const ham = ex.has('hammer') && look.body !== 'crab';
  const sn = P.sn, nf = (s: number) => { const x = clamp(s / sn); return Math.sqrt(Math.max(0, 1 - (1 - x) * (1 - x))); };
  const T: Curve = (s) => (T0(s) * thin(s) + humpK * T0(g1) * G(s, g1 * 0.72, g1 * 0.55)) * h * nf(s) * (ham ? lerp(0.42, 1, clamp((s - 0.05) / 0.09)) : 1);
  const B: Curve = (s) => (B0(s) * thin(s) * (1 + (look.jaw ?? 0) * 0.12 * G(s, 0.02, g1 * 0.4)) + belly * 0.32 * B0(0.45) * G(s, lerp(g1, 0.62, 0.45), 0.2)) * h * nf(s) * (ham ? lerp(0.4, 1, clamp((s - 0.05) / 0.09)) : 1);
  const W: Curve = (s) => { const b = W0(s) * (1 + belly * 0.22 * G(s, 0.4, 0.2)) * (w / 2) * nf(s) * (snz ? 1 - snz * 0.3 * clamp(1 - s / se) : 1); if (!ham) return b; const f = Math.sqrt(clamp(s / 0.018)) * (1 - clamp((s - 0.06) / 0.03) ** 2 * (3 - 2 * clamp((s - 0.06) / 0.03))); return Math.max(b, 0.165 * f * (0.94 + 0.06 * Math.cos(s * 90))); };
  const eyeV = look.body === 'angler' ? Math.max(0.62, look.eye ?? 1) : look.eye ?? 1, eyeK = eyeV < 0.25 ? clamp(eyeV / 0.05, 0.4, 2.2) : clamp(eyeV, 0.3, 3); // 有人按体长比例写眼径，也认
  const cute = lerp(1.34, 1, clamp((len - 1.5) / 8)); // 小鱼大眼睛；越大的鱼眼越按真比例，才显得大
  const jaw = clamp(look.jaw ?? 0, -1, 1), mth = P.mouth, big = clamp((len - 4) / 16);
  const d = look.dorsal, dD = P.dorsal, shape = ex.has('sail') && look.body !== 'ribbon' && look.body !== 'eel' ? 'sail' : own_?.dorsal ? own_.dorsal[0] : d?.shape ?? dD[0];
  const dl = { sail: 0.46, spiny: 0.46, triangle: 0.13, long: 0.5, low: 0.12, split: 0.42, cod: 0.5, none: 0 }[shape], same = shape === dD[0];
  const dsz = same ? dD[3] : { sail: 0.24, spiny: 0.11, triangle: 0.1, long: 0.08, low: 0.05, split: 0.1, cod: 0.1, none: 0 }[shape] * clamp(h / 0.22, 0.45, 1.6) ** 0.5;
  const at = clamp(d?.at ?? (same ? M(dD[1]) : shape === 'triangle' ? 0.38 : shape === 'low' ? 0.5 : g1 + 0.02), 0.01, 0.93), dlen = Math.min(d?.len ?? (same ? dD[2] : dl), P.end - at - 0.01);
  const pec = P.pec && look.pectoral !== 0 ? { s: M(g0) + P.pec[0] + 0.012, phi: P.pec[1], size: P.pec[2] * mul(look.pectoral), shape: P.pec[3] } : undefined;
  const tail = own_?.tail && look.tail !== 'veil' ? own_.tail : look.tail ?? P.tail, tK = (a: TailShape) => ({ fork: 1, lunate: 1.05, round: 0.92, fan: 1.05, pointed: 1.15, hetero: 1.1, veil: 1.9, none: 0 })[a];
  // 鳞的行数随体长增加：大鱼鳞更密，看上去才是「大」不是「放大」。取 8 的倍数保证腹线无缝
  const rows = Math.max(16, Math.round((P.tile[1] * (1 + 0.55 * Math.max(0, Math.log2(Math.max(0.05, len) / 0.6)) * (len > 0.6 ? 1 : 0))) / 8) * 8);
  return {
    id, look, plan: look.body, P, len, detail, seed: hash(id || JSON.stringify(look.col)), h, w, end: P.end, sn, gill: g1, px: P.px ?? 1, py: P.py ?? 1, T, B, W, C: (s) => C0(s) * h,
    eye: ham ? { s: 0.035, phi: 1.5, r: P.eye[2] * eyeK * cute } : { s: se, phi: P.eye[1], r: P.eye[2] * eyeK * cute * (P.eye[2] > 0.018 ? 1 : clamp((h / P.h) ** 0.35, 0.8, 1.2)) },
    mouth: { sj: mth[0] > 0 ? M(mth[0]) : jaw < -0.15 ? -jaw * 0.05 : 0, jc: M(mth[1]) * (own !== 1 ? 1 : 1 + jaw * 0.12), f0: jaw < -0.15 && mth[0] === 0 ? Math.PI : mth[2] - Math.max(0, jaw) * (look.body === 'angler' ? 0.12 : 0.35), f1: mth[3], open: mth[4] }, lip: P.lip ?? 0.8, jaw,
    dorsal: { shape, at, len: Math.max(0.02, dlen), size: dsz * (d?.size ?? 1) },
    anal: P.anal && look.anal !== 0 ? { at: M(P.anal[0]), len: P.anal[1], size: P.anal[2] * mul(look.anal), shape: P.anal[3] } : undefined, pec, pelv: P.pelv && look.pelvic !== 0 ? { s: M(P.pelv[0]), size: P.pelv[1] * mul(look.pelvic) } : undefined,
    tail, ts: P.ts * (tail !== P.tail && P.tail !== 'none' ? tK(tail) / tK(P.tail) : 1) * (look.tailSize ?? 1) || (tail !== 'none' ? 0.14 * tK(tail) * (look.tailSize ?? 1) : 0), ex, tile: P.tile, rows,
    swim: { mode: P.swim[0], k: P.swim[1], a0: P.swim[2], a1: P.swim[3], freq: P.swim[4] * (look.swim?.freq ?? 1), amp: look.swim?.amp ?? 1 },
    accent: look.col.accent ?? look.col.fin, big, neon: ['crab', 'turtle', 'nautilus', 'jelly'].includes(look.body) ? 0 : look.pat?.kind === 'eq' ? 1 : look.pat?.kind === 'waveform' ? 2 : 0,
  };
}
