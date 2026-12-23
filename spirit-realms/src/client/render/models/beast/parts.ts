/** 通用小件：叶、羽、火舌、毛簇、花、晶簇、云团、铃铛……以及构建上下文 K */
import type { SpeciesDef } from '../../../../shared/types';
import { Builder, C, add, clamp, cross, dot, lerp, mix, mul, norm, rng, sstep, type Col, type LO, type Pt, type Reg, type Sculpt, type Skin, type V3 } from './kit';
import type { Atlas, EyeStyle } from './skin';
import type { AuraDef } from './material';

export interface Pal { main: Col; belly: Col; accent: Col; glow: Col; eye: Col; dark: Col; light: Col; ink: Col }
/** 挂点：由体型建模器提供，特征部件据此安放 */
export interface Anch {
  /** 头：骨名、雕体、中心、半径 */ hb: string; hs: Sculpt; hc: V3; hr: number;
  /** 躯干雕体 */ bs: Sculpt; bb: string;
  /** 背脊 t:0=颈后 1=臀 */ back: (t: number, sideDeg?: number) => Pt;
  neck?: { p: V3; d: V3; r: number; b: string }; tail?: { p: V3; d: V3; b: string }; wing?: { p: V3; b: string };
  ear: [number, number]; horn: [number, number]; mouth?: V3; feet: { p: V3; b: string; r: number }[];
  /** 躯干半径（部件尺寸基准） */ u: number;
}
export interface Style {
  eye?: EyeStyle; eyeR?: number; eyeAt?: [number, number]; eyeH?: number; eyeRot?: number; eyeEm?: number; pupil?: string; white?: string;
  lid?: string; ring?: string; hoof?: string; foot?: string; beak?: string; halo?: number; aura?: Partial<AuraDef>; o?: Record<string, any>;
  /** 附件细分系数(>1 更省面)与雕体最低预算占比 */ coarse?: number; min?: number; bodyEm?: number; /** 头像取景：偏航、俯角、放大、纵移(头半径倍)、振翅相位 */ pic?: { yaw?: number; pitch?: number; k?: number; dy?: number; dx?: number; ph?: number };
  pal?(P: Pal): void; paint?(k: K): void; extra?(k: K): void; bird?(k: K, h: (x: number, y: number, z: number) => V3, r: number): void;
  paintBody?(c: Col, p: V3, n: V3, x: { zc: number; zh: number; yc: number; yh: number; q: any; P: Pal }): void; sculpt?(k: K, S: Sculpt, x: { zc: number; zh: number; yc: number; yh: number; q: any }): void;
}
export interface K { B: Builder; A: Atlas; P: Pal; d: SpeciesDef; pr: Required<NonNullable<SpeciesDef['body']['prop']>>; st: Style; an: Anch; done: Set<string>; lod: 0 | 1; R: () => number }
export const feat = (k: K, pre: string) => { const f = k.d.body.features.find(x => x === pre || x.startsWith(pre + ':')); return f ? f.slice(pre.length + 1) || pre : undefined; };
export const take = (k: K, pre: string) => { const f = k.d.body.features.find(x => x === pre || x.startsWith(pre + ':')); if (!f || k.done.has(f)) return undefined; k.done.add(f); return f.slice(pre.length + 1) || pre; };
export const headPt = (k: K, yaw: number, pitch: number): Pt => { const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180; return k.an.hs.out(k.an.hc, [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], k.an.hr * 4); };
export const lum = (c: Col) => c.r * .3 + c.g * .59 + c.b * .11;
export const shade = (c: Col, k: number) => c.clone().multiplyScalar(k);
const J = (a: V3, r: () => number, k: number): V3 => norm([a[0] + (r() - .5) * k, a[1] + (r() - .5) * k, a[2] + (r() - .5) * k]);
export const jit = J;
/** 弧线路径：从 p 沿 d，逐步向 bend 弯折 */
export const arc = (p: V3, d: V3, L: number, bend: V3, n = 4, pow = 1.6): V3[] => { d = norm(d); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(add(p, d, L * t), bend, L * Math.pow(t, pow)); }); };
type At = { b?: string | string[]; sk?: Skin };
/** 叶片：up=叶面法线 */
export const leaf = (B: Builder, p: V3, d: V3, up: V3, L: number, W: number, o: At & { c: Col; c1?: Col; bend?: number; em?: number; reg?: Reg; mk?: number; fl?: number; n?: number; seg?: number; tip?: number; prof?: number[]; thick?: number }) => {
  const u = norm(add(up, norm(d), -dot(up, norm(d)))), pr = o.prof ?? [.12, .72, 1, .86, .5, 0], c1 = o.c1 ?? o.c; return B.loft({ p: arc(p, d, L, mul(u, -(o.bend ?? .15)), 4), r: pr.map(k => [W * k, W * (o.thick ?? .13) * Math.sqrt(k + .02)] as [number, number]), up: u, n: o.n ?? 5, seg: o.seg ?? 4, c: (t) => mix(o.c, c1, t), b: o.b, sk: o.sk, reg: o.reg, uvm: 'across', mk: o.mk, em: o.em, fl: o.fl ? t => t * o.fl! : undefined, ao: .7 });
};
/** 羽片：较平行、圆尖 */
export const feather = (B: Builder, p: V3, d: V3, up: V3, L: number, W: number, o: At & { c: Col; c1?: Col; bend?: number; em?: number; fl?: number; n?: number; em1?: number; tipAt?: number }) => {
  const u = norm(add(up, norm(d), -dot(up, norm(d)))), k = o.tipAt ?? .62, c1 = o.c1 ?? o.c; return B.loft({ p: arc(p, d, L, mul(u, -(o.bend ?? .1)), 3), r: [.5, .85, 1, .95, 0].map(q => [W * q, W * .13 * (q + .1)] as [number, number]), up: u, n: o.n ?? 4, seg: 4, c: t => t > k ? c1 : o.c, b: o.b, sk: o.sk, em: t => t > k ? o.em1 ?? o.em ?? 0 : o.em ?? 0, fl: o.fl ? t => t * o.fl! : undefined, ao: .6 });
};
/** 火舌/光焰：根部亮、尖端深 */
export const flame = (B: Builder, p: V3, d: V3, L: number, W: number, o: At & { c0: Col; c1: Col; c2?: Col; bend?: V3; em?: number; fl?: number; n?: number; seg?: number; flat?: number }) => {
  const c2 = o.c2 ?? o.c1; return B.loft({ p: arc(p, d, L, o.bend ?? [0, 0, 0], 4), r: [.45, 1, .92, .55, .24, 0].map(q => [W * q, W * q * (o.flat ?? 1)] as [number, number]), n: o.n ?? 6, seg: o.seg ?? 6, c: t => t < .5 ? mix(o.c0, o.c1, t * 2) : mix(o.c1, c2, t * 2 - 1), b: o.b, sk: o.sk, em: t => (o.em ?? 1) * (1 - t * .35), fl: t => (o.fl ?? .1 * L) * t * t, ao: 0 });
};
export const tuft = (B: Builder, p: V3, d: V3, L: number, W: number, o: At & { c: Col; c1?: Col; bend?: V3; seg?: number; n?: number; flat?: number; em?: number; fl?: number }) => B.loft({ p: arc(p, d, L, o.bend ?? [0, 0, 0], 3), r: [.8, 1, .62, 0].map(q => [W * q, W * q * (o.flat ?? .7)] as [number, number]), n: o.n ?? 4, seg: o.seg ?? 5, c: o.c1 ? [o.c, o.c, o.c1] : o.c, b: o.b, sk: o.sk, em: o.em, fl: o.fl ? t => t * o.fl! : undefined, ao: .7 });
export const cone = (B: Builder, p: V3, d: V3, L: number, W: number, o: At & { c: Col; c1?: Col; bend?: V3; seg?: number; n?: number; em?: number; em1?: number; flat?: boolean }) => B.loft({ p: arc(p, d, L, o.bend ?? [0, 0, 0], 3), r: [1, .7, .38, 0].map(q => q * W), n: o.n ?? 3, seg: o.seg ?? 6, c: o.c1 ? [o.c, o.c1] : o.c, b: o.b, sk: o.sk, em: o.em1 !== undefined ? t => lerp(o.em ?? 0, o.em1!, t) : o.em, flat: o.flat, ao: .8 });
/** 晶柱：六棱尖顶，平直着色 */
export const crystal = (B: Builder, p: V3, d: V3, L: number, W: number, o: At & { c: Col; c1: Col; em?: number; seg?: number; g?: 0 | 1; al?: number }) => { d = norm(d); return B.loft({ p: [p, add(p, d, L * .68), add(p, d, L)], r: [W * .72, W, 0], n: 2, seg: o.seg ?? 5, flat: true, c: t => mix(o.c, o.c1, t), b: o.b, sk: o.sk, em: t => (o.em ?? .35) * (.35 + t * .8), g: o.g, al: o.al, ao: .8 }); };
/** 晶簇 */
export const cluster = (B: Builder, q: Pt, L: number, W: number, n: number, R: () => number, o: At & { c: Col; c1: Col; em?: number }) => { crystal(B, add(q.p, q.n, -L * .15), J(q.n, R, .25), L, W, o); for (let i = 1; i < n; i++) { const a = i / (n - 1) * 6.283 + R(), t = norm(cross(q.n, Math.abs(q.n[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), s = cross(q.n, t), dir = norm(add(add(q.n, t, Math.cos(a) * .85), s, Math.sin(a) * .85)), k = .45 + R() * .3; crystal(B, add(q.p, q.n, -L * .1), dir, L * k, W * (.55 + R() * .25), o); } };
/** 多瓣花盘（双面） */
export const rosette = (B: Builder, p: V3, n: V3, r: number, sk: Skin, o: { lobes?: number; c0: Col; c1: Col; ctr?: Col; cup?: number; em?: number; spin?: number; deep?: number }) => {
  const L = o.lobes ?? 5, t = norm(cross(n, Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), s = cross(n, t), N = L * 4;
  for (const side of [0, 1]) { const c0 = B.vtx(0, p, side ? mul(n, -1) : n, o.c0, [.999, .999], [o.em ?? 0, 0, 0, 1], sk, .3), ids: number[] = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 + (o.spin ?? 0), k = 1 - (o.deep ?? .5) * Math.pow(Math.abs(Math.sin(a * L / 2 - (o.spin ?? 0) * L / 2 + Math.PI / 2)), 5), d = add(mul(t, Math.cos(a) * k), s, Math.sin(a) * k); ids.push(B.vtx(0, add(add(p, d, r), n, r * (o.cup ?? .35) * k), norm(add(mul(n, side ? -1 : 1), d, -.4)), mix(o.c0, o.c1, k), [.999, .999], [o.em ?? 0, 0, 0, 1], sk, .3)); } for (let i = 0; i < N; i++) side ? B.tri(0, c0, ids[(i + 1) % N], ids[i]) : B.tri(0, c0, ids[i], ids[(i + 1) % N]); }
  if (o.ctr) B.ball(add(p, n, r * .12), r * .24, { c: o.ctr, sk, seg: 5, rings: 3, em: (o.em ?? 0) + .2 });
};
/** 环（项圈、齿圈、镜框）：axis 为环面法线 */
export const ring = (B: Builder, p: V3, ax: V3, r: number, w: number, o: At & { c: Col; c1?: Col; seg?: number; n?: number; em?: number; teeth?: number; flat?: boolean; rx?: number; h?: number }) => {
  ax = norm(ax); const t = norm(cross(ax, Math.abs(ax[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), s = cross(ax, t), N = o.n ?? 14, S = o.seg ?? 5, sk = o.sk ?? B.one(Array.isArray(o.b) ? o.b[0] : o.b ?? 'root'), v0 = B.pos.length / 3;
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, q = add(mul(t, Math.cos(a) * (o.rx ?? 1)), s, Math.sin(a)), kk = o.teeth && Math.floor(i * o.teeth * 2 / N) % 2 ? 1 + .22 : 1; for (let j = 0; j < S; j++) { const b = j / S * Math.PI * 2 + .3, n: V3 = norm(add(mul(q, Math.cos(b)), ax, Math.sin(b))); B.vtx(0, add(add(p, q, r * kk + Math.cos(b) * w), ax, Math.sin(b) * w * (o.h ?? 1)), n, o.c1 && Math.cos(b) > .3 ? o.c1 : o.c, [.999, .999], [o.em ?? 0, 0, 0, 1], sk, .5); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = v0 + i * S + j, b = v0 + i * S + (j + 1) % S, c = v0 + (i + 1) % N * S + j, d = v0 + (i + 1) % N * S + (j + 1) % S; B.tri(0, a, c, b); B.tri(0, b, c, d); }
};
/** 齿轮：实心盘 + 齿 + 中孔 */
export const gear = (B: Builder, p: V3, ax: V3, r: number, th: number, teeth: number, o: At & { c: Col; c1: Col; em?: number }) => {
  ax = norm(ax); const t = norm(cross(ax, Math.abs(ax[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), s = cross(ax, t), N = teeth * 4, sk = o.sk ?? B.one(Array.isArray(o.b) ? o.b[0] : o.b ?? 'root'), P = (i: number, R: number, h: number) => { const a = i / N * Math.PI * 2; return add(add(add(p, t, Math.cos(a) * R), s, Math.sin(a) * R), ax, h); }, f = (pts: V3[], n: V3, c: Col, em = 0) => { const id = pts.map(q => B.vtx(0, q, n, c, [.999, .999], [em, 0, 0, 1], sk, .6)); for (let i = 1; i < id.length - 1; i++) B.tri(0, id[0], id[i], id[i + 1]); };
  for (let i = 0; i < N; i++) { const R = i % 4 < 2 ? r : r * .8, R2 = (i + 1) % 4 < 2 ? r : r * .8, h = th / 2, a = (i + .5) / N * Math.PI * 2, out = add(mul(t, Math.cos(a)), s, Math.sin(a)), ri = r * .34; f([P(i, ri, h), P(i, R, h), P(i + 1, R2, h), P(i + 1, ri, h)], ax, o.c); f([P(i, ri, -h), P(i + 1, ri, -h), P(i + 1, R2, -h), P(i, R, -h)], mul(ax, -1), o.c); f([P(i, R, -h), P(i + 1, R2, -h), P(i + 1, R2, h), P(i, R, h)], out, o.c1); }
  B.ball(p, [r * .3, th * .8, r * .3], { ax, up: t, c: o.c1, sk, seg: 6, rings: 3, em: o.em });
};
/** 云团：几颗球簇 */
export const puffs = (B: Builder, p: V3, r: number, n: number, R: () => number, o: At & { c: Col; c1?: Col; squash?: number; em?: number; fl?: number; spread?: V3 }) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * .7, k = i ? .55 + R() * .3 : 1, sp = o.spread ?? [.8, .35, .8], q: V3 = i ? add(p, [Math.cos(a) * r * sp[0], (R() - .4) * r * sp[1] * 2, Math.sin(a) * r * sp[2]]) : p; B.ball(q, [r * k, r * k * (o.squash ?? .82), r * k], { c: t => mix(o.c1 ?? o.c, o.c, sstep(.1, .75, t)), b: o.b, sk: o.sk, seg: 7, rings: 4, em: o.em, fl: o.fl, ao: .3 }); } };
/** 铃铛项圈 */
export const bell = (B: Builder, p: V3, r: number, c: Col, b: string) => { B.ball(p, r, { c, b, seg: 8, rings: 5, em: .12 }); ring(B, add(p, [0, -r * .1, 0]), [0, 1, 0], r, r * .14, { c: mix(c, C('#5a3a10'), .45), b, n: 10, seg: 3 }); B.ball(add(p, [0, -r * .72, r * .35]), r * .24, { c: C('#3a2410'), b, seg: 5, rings: 3 }); B.ball(add(p, [0, r * .95, 0]), r * .28, { c, b, seg: 5, rings: 3 }); };
/** 折线闪电（扁） */
export const bolt = (B: Builder, ps: V3[], w: number, up: V3, o: At & { c: Col; c1?: Col; em?: number; fl?: number }) => B.loft({ p: ps, r: ps.map((_, i) => [w * (i === ps.length - 1 ? 0 : 1 - .55 * i / ps.length), w * .32 * (i === ps.length - 1 ? 0 : 1)] as [number, number]), up, n: ps.length - 1, seg: 4, flat: true, c: o.c1 ? [o.c, o.c1] : o.c, b: o.b, sk: o.sk, em: o.em ?? 1, fl: o.fl, ao: 0 });
export const zig = (p: V3, d: V3, side: V3, L: number, n: number, k = .22): V3[] => Array.from({ length: n + 1 }, (_, i) => add(add(p, d, L * i / n), side, i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * L * k * (1 - i / n * .5)));
export type { LO, Pt, Sculpt, Skin, V3 };
export { clamp, rng };
