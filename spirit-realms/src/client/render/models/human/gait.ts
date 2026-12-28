/**
 * 步态曲线：一条腿一个周期里脚踝的前后、高低与脚掌俯仰，外加骨盆起伏。纯数值、每帧零分配。
 * 相位 0=本脚着地。支撑期脚掌钉在地上、随移速匀速后移(脚跟先落、压平、再以前掌为轴提跟)；摆动期按大腿/膝的角度表折叠前摆。
 * 两段在离地与着地处位置、速度都接得上，膝踝才不会突跳。
 */
import type { Dims } from './rig';

/** 踝高，前掌、脚跟到踝的前后距离 */
const ANK = 0.08, BALL = 0.15, HEEL = -0.075;
/** 摆动期取样点，及各点上脚掌比小腿多压下的角度：跑时放松，走时勾起脚尖免得蹭地 */
const Q = [0.15, 0.35, 0.5, 0.65, 0.8, 0.92], FLEX = [0.2, 0.14, 0.08, 0.04, 0.01, -0.02], HOOK = [0.12, -0.1, -0.24, -0.26, -0.2, -0.16], NQ = [0, ...Q, 1], M = NQ.length;
/** 速度, 周期, 支撑行程, 落点占前几成, 骨盆压低, 起伏, 前倾, 着地勾脚, 离地踮脚, 提跟时机, 大腿角×6, 膝角×6 */
type Row = [v: number, per: number, len: number, front: number, hip: number, bob: number, lean: number, land: number, off: number, rise: number, th: number[], kn: number[]];
const ROWS: Row[] = [
  [0, 1.1, 0, 0.38, 0, 0, 0, -0.1, 0.4, 0.55, [-4, 8, 14, 17, 16, 14], [22, 32, 32, 24, 16, 10]],
  [0.8, 0.98, 0.5, 0.38, -0.016, 0.006, 0.02, -0.2, 0.6, 0.55, [-6, 10, 20, 25, 26, 22], [36, 52, 51, 40, 26, 14]],
  [1.6, 0.84, 0.78, 0.36, -0.03, 0.012, 0.045, -0.28, 0.78, 0.55, [-8, 13, 25, 32, 33, 29], [50, 66, 65, 51, 32, 18]],
  [2.8, 0.7, 0.72, 0.35, -0.038, 0.02, 0.15, -0.16, 0.84, 0.48, [-12, 13, 28, 38, 38, 32], [57, 84, 80, 63, 41, 25]],
  [5, 0.6, 0.78, 0.33, -0.046, 0.028, 0.29, -0.1, 0.9, 0.42, [-15, 15, 36, 49, 48, 39], [62, 102, 101, 83, 55, 33]],
  [8.2, 0.5, 0.82, 0.31, -0.05, 0.031, 0.38, -0.08, 0.95, 0.4, [-15, 16, 45, 61, 58, 44], [72, 118, 113, 91, 60, 34]],
  [12, 0.43, 0.84, 0.3, -0.052, 0.03, 0.41, -0.08, 0.98, 0.4, [-15, 18, 48, 65, 60, 46], [76, 122, 116, 94, 61, 35]],
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, sm = (t: number) => t * t * (3 - 2 * t);
/** 脚掌转 a(正=脚尖朝下)时贴地的那一点不动，踝相对平放时的前移与离地高 */
export const soleZ = (a: number) => (a > 0 ? BALL : HEEL) * (1 - Math.cos(a)) + ANK * Math.sin(a), soleY = (a: number) => ANK * Math.cos(a) + (a > 0 ? BALL : HEEL) * Math.sin(a);

export class Gait {
  /** 周期(秒) */ per = 1; /** 支撑占比 */ b = 0.6; /** 骨盆压低与起伏幅度(米)、最低处的相位 */ hip = 0; bob = 0; low = 0.1; lean = 0;
  /** 左脚从右脚旁边迈过去的相位：摆臂、转肩、转胯都以它为零点 */ cross = 0.8;
  /** foot() 的结果：踝前后、踝高、脚掌俯仰 */ z = 0; y = ANK; a = 0;
  private len = 0; private front = 0; private land = 0; private off = 0; private rise = 0.5;
  private n = [0, 1, 2].map(() => new Float64Array(M)); private m = [0, 1, 2].map(() => new Float64Array(M)); private keys: Float64Array[]; private k: number;
  constructor(d: Dims) {
    this.k = (d.THIGH + d.SHIN) / 0.81;   // 步长、起伏随腿长缩放
    this.keys = ROWS.map(r => { const o = new Float64Array(18), h = d.HIP[1] + r[4] * this.k, D = Math.PI / 180; for (let i = 0; i < 6; i++) { const t = r[10][i] * D, s = (r[10][i] - r[11][i]) * D; o[i] = d.THIGH * Math.sin(t) + d.SHIN * Math.sin(s); o[i + 6] = h - d.THIGH * Math.cos(t) - d.SHIN * Math.cos(s); o[i + 12] = -s + (r[0] < 2.5 ? HOOK : FLEX)[i]; } return o; });
  }
  /** 按移速取这一帧的步态 */
  set(v: number) {
    let i = 0; while (i < ROWS.length - 2 && v > ROWS[i + 1][0]) i++; const A = ROWS[i], B = ROWS[i + 1], t = Math.min(1, Math.max(0, (v - A[0]) / (B[0] - A[0]))), k = this.k, f = (j: number) => lerp(A[j] as number, B[j] as number, t);
    this.per = f(1); const len = this.len = f(2) * k; this.front = f(3); this.hip = f(4) * k; this.bob = f(5) * k; this.lean = f(6); const land = this.land = f(7), off = this.off = f(8), rise = this.rise = f(9), b = this.b = v > 0.05 ? Math.min(0.66, len / (v * this.per)) : 0.58; this.cross = 0.5 + b / 2; this.low = lerp(0.06, b * 0.52, Math.min(1, Math.max(0, (0.58 - b) / 0.2)));
    // 摆动期样条：两端取自支撑期的位置与速度，中间的切线取前后两段斜率按间距加权
    const w = (1 - b) / b, da = 1.1 * off / (1 - rise) * w, a = this.keys[i], c = this.keys[i + 1], [Z, Y, P] = this.n, [z, y, p] = this.m;
    for (let j = 0; j < 6; j++) { Z[j + 1] = lerp(a[j], c[j], t); Y[j + 1] = lerp(a[j + 6], c[j + 6], t); P[j + 1] = lerp(a[j + 12], c[j + 12], t); }
    Z[0] = len * (this.front - 1) + soleZ(off); Y[0] = soleY(off); P[0] = off; Z[M - 1] = len * this.front + soleZ(land); Y[M - 1] = soleY(land); P[M - 1] = land;
    z[0] = -len * w + (BALL * Math.sin(off) + ANK * Math.cos(off)) * da; y[0] = (BALL * Math.cos(off) - ANK * Math.sin(off)) * da; p[0] = da; z[M - 1] = -len * w; y[M - 1] = p[M - 1] = 0;
    for (let j = 1; j < M - 1; j++) { const h0 = NQ[j] - NQ[j - 1], h1 = NQ[j + 1] - NQ[j], s = 1 / (h0 + h1); for (let e = 0; e < 3; e++) { const N = this.n[e]; this.m[e][j] = ((N[j] - N[j - 1]) / h0 * h1 + (N[j + 1] - N[j]) / h1 * h0) * s; } }
  }
  /** 本脚相位 p 处的脚踝位置，写入 z/y/a */
  foot(p: number) {
    p -= Math.floor(p); const b = this.b;
    if (p < b) { const s = p / b, r = this.rise, x = (s - r) / (1 - r), a = this.a = s < r ? this.land * (1 - sm(Math.min(1, s / 0.25))) : this.off * (sm(x) + 1.1 * (x * x * x - x * x)); this.z = this.len * (this.front - s) + soleZ(a); this.y = soleY(a); return; }
    const q = (p - b) / (1 - b); let i = 0; while (i < M - 2 && q > NQ[i + 1]) i++; const h = NQ[i + 1] - NQ[i], x = (q - NQ[i]) / h, x2 = x * x, x3 = x2 * x, a = 2 * x3 - 3 * x2 + 1, c = (x3 - 2 * x2 + x) * h, d = 3 * x2 - 2 * x3, e = (x3 - x2) * h, [Z, Y, P] = this.n, [z, y, s] = this.m;
    this.z = Z[i] * a + z[i] * c + Z[i + 1] * d + z[i + 1] * e; this.y = Y[i] * a + y[i] * c + Y[i + 1] * d + y[i + 1] * e; this.a = P[i] * a + s[i] * c + P[i + 1] * d + s[i + 1] * e;
  }
}
