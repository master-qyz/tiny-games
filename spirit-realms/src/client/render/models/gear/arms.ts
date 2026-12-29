/**
 * 自己的兵器：十六种实物底子(握柄、护手、枪杆、弓身……)按代数换材质与小装饰，刃那一段分两种：
 * 兵位没有灵兽是普通实物刃；有灵兽就换成灵体刃，形状随兵器种类，边缘造型随灵兽的元素(soul-edge.ts)；这只灵兽化不了这种兵器时，用普通刃镀一层元素光。
 * 坐标同旧兵器：握把在原点，+y 指向刃尖，+z 为刃口，x 为扁平面；拿法、挂点、挥动沿用 weapon.ts 的 WMETA 与骨骼名。
 */
import { TAU } from '../../../../shared/math';
import type { WeaponType } from '../../../../shared/types';
import { Rig, box, cyl, ext, lathe, leafG, mix, oct, sheet, sph, tor, tube, type V3 } from './mesh';
import { tassel, type Pal } from './motif';
import type { Mount } from './weapon';
import { Spine, cloud, line, strip, dangle, type Row } from './parts-kit';
import { soulEdge } from './soul-edge';

const PI = Math.PI;
/** 杖头的扁平面朝持杖人的前后：镜头总在身后，侧棱对着人就只剩一根柱子 */
const FACE: V3 = [0, PI / 2, 0];
// ───────── 刃长在哪、多大 ─────────
export const EDGE: Partial<Record<WeaponType, () => Spine>> = {
  sword: () => new Spine([[0, 0.14], [0, 1.12]], 0.088, 0.017),
  greatsword: () => new Spine([[0, 0.24], [0, 1.94]], 0.195, 0.032),
  dagger: () => new Spine([[0, 0.09], [0.018, 0.3], [-0.006, 0.55]], 0.055, 0.012),
  spear: () => new Spine([[0, 0.74], [0, 1.42]], 0.104, 0.02),
  scythe: () => new Spine([[-0.02, 0.9], [0.3, 1.04], [0.64, 0.93], [0.88, 0.56]], 0.115, 0.018, 0.8),
};
export const DRUM = { y: 0.78, r: 0.155, l: 0.25 }, ORB = { y: 0.64, r: 0.2 }, LIMB = () => new Spine([[0.07, 0.07], [0.1, 0.2], [0.045, 0.43], [-0.1, 0.63], [-0.105, 0.74]], 0.066, 0.017);

// ───────── 代数：0 木 1 赤铜 2 精铁 3 炎铜 4 霜银 5 天浮金 6 冥铁 7 秘银 8 混沌 ─────────
export interface Mat { hilt: string; cord: string; metal: string; edge: string; trim: string; gem: string; glow: number }
export const TIERS: Mat[] = [
  { hilt: '#8a5c38', cord: '#93a067', metal: '#a5794e', edge: '#d9b98a', trim: '#6b4830', gem: '#9ed07a', glow: 0 },
  { hilt: '#6e4534', cord: '#4f8f7c', metal: '#a5532f', edge: '#eaa06a', trim: '#c9793f', gem: '#54c0a0', glow: 0 },
  { hilt: '#5b3530', cord: '#c9443a', metal: '#5b728c', edge: '#cbdae8', trim: '#aebccb', gem: '#4fa3d8', glow: 0 },
  { hilt: '#3f2a2c', cord: '#f0662c', metal: '#8e2f26', edge: '#ffa04a', trim: '#f0b04a', gem: '#ff6a2a', glow: 0.06 },
  { hilt: '#3a5478', cord: '#7fb4e0', metal: '#9fbcd8', edge: '#f4fbff', trim: '#dbe9f6', gem: '#7fe0ff', glow: 0.05 },
  { hilt: '#f1ece0', cord: '#e58a3c', metal: '#dba63a', edge: '#fff0b0', trim: '#f9dc82', gem: '#6fe0c0', glow: 0.06 },
  { hilt: '#241f33', cord: '#7a4fb8', metal: '#38344e', edge: '#9a8fce', trim: '#6d5f9c', gem: '#b06aff', glow: 0.1 },
  { hilt: '#26506a', cord: '#3fc8bc', metal: '#6fc2cc', edge: '#f0ffff', trim: '#c4f4ee', gem: '#5affe0', glow: 0.14 },
  { hilt: '#17121f', cord: '#e0428a', metal: '#2c1d45', edge: '#ff86d8', trim: '#ffd24a', gem: '#ff5fd0', glow: 0.26 },
];
export const matOf = (tier: number) => TIERS[Math.max(0, Math.min(TIERS.length - 1, tier | 0))];

// ───────── 底子 ─────────
const fake = (M: Mat) => ({ glow: M.gem, deep: '#2c1a22', accent: M.cord }) as Pal;
const lit = (c: string, k = 0.25) => mix(c, '#ffffff', k), dim = (c: string, k = 0.3) => mix(c, '#20182c', k);
/** 缠绳握柄 */
const hilt = (b: Rig, M: Mat, y0: number, y1: number, r: number, gap = 0.044) => { b.put(cyl(r, r * 1.1, y1 - y0, 8), [dim(M.hilt), M.hilt], { p: [0, y0, 0] }); const n = Math.max(3, Math.round((y1 - y0) / gap)); for (let i = 0; i < n; i++) b.put(tor(r * 1.12, r * 0.26, 3, 7), i % 2 ? M.cord : lit(M.cord, 0.18), { p: [0, y0 + ((i + 0.5) / n) * (y1 - y0), 0], r: [PI / 2 + (i % 2 ? 0.42 : -0.42), 0, 0] }); };
/** 长杆：漆身、缠绳握段、箍 */
const pole = (b: Rig, M: Mat, y0: number, y1: number, r: number, hoops: number[]) => { b.put(tube([[0, y0, 0], [0, (y0 + y1) / 2, 0], [0, y1, 0]], k => r * (1.06 - k * 0.12), 8, 4), [dim(M.hilt), M.hilt, lit(M.hilt, 0.08)]); for (const y of hoops) b.put(lathe([[r * 1.05, -0.018], [r * 1.5, -0.01], [r * 1.5, 0.01], [r * 1.05, 0.018]], 8), [M.trim, lit(M.trim)], { p: [0, y, 0] }); hilt(b, M, -0.1, 0.1, r * 1.12); };
/** 素金属刃：亮钢打底露一圈刃口，深色刃身叠在上面，边界干净；cut 为刃身收尾处 */
const steel = (b: Rig, M: Mat, S: Spine, rows: Row[], k = 0.62, cut = 0.9, bev = 0.55) => { strip(b, S, rows, [mix(M.edge, M.metal, 0.25), M.edge, lit(M.edge, 0.5)], { bev: 0.9, glow: M.glow }); const n = rows.length - 1; strip(b, S, [...rows.slice(0, n).map(([t, f, q, h = 1]) => [t, f * k, q * k, h * 1.55] as Row), [cut, rows[n - 1][1] * k * 0.12, rows[n - 1][2] * k * 0.12, 1.2]], [dim(M.metal, 0.15), M.metal, lit(M.metal, 0.22)], { bev, rim: dim(M.metal, 0.2), glow: M.glow * 0.6 }); };
/** 双层云头：金底嵌色芯 */
const badge = (b: Rig, M: Mat, w: number, h: number, d: number, c: string, o: { p?: V3; r?: V3 } = {}) => { b.put(ext(cloud(w, h), d, d * 0.28), [dim(M.trim, 0.2), M.trim, lit(M.trim, 0.3)], o); b.put(ext(cloud(w * 0.7, h * 0.66), d * 1.3, d * 0.2), [dim(c, 0.12), c], o); };
/** 云头护手 */
const ruyi = (b: Rig, M: Mat, y: number, w: number, h: number, d: number) => { badge(b, M, w, h, d, M.cord, { p: [0, y, 0], r: [0, -PI / 2, 0] }); b.pair(() => b.put(oct(d * 0.3, h * 0.24, h * 0.24), [M.gem, lit(M.gem, 0.5)], { p: [d * 0.7, y + h * 0.1, 0], glow: 0.35 })); };
/** 附灵后的护手：一道窄的素金属横档，把颜色让给上面的兽首 */
const bar = (b: Rig, M: Mat, y: number, w: number, h: number, d: number) => b.put(ext([[-w, h * 0.75], [-w * 0.92, -h * 0.1], [-w * 0.3, -h * 0.5], [w * 0.3, -h * 0.5], [w * 0.92, -h * 0.1], [w, h * 0.75], [w * 0.8, h * 0.5], [w * 0.3, h * 0.42], [-w * 0.3, h * 0.42], [-w * 0.8, h * 0.5]], d, d * 0.28), [dim(M.trim, 0.25), M.trim, lit(M.trim, 0.25)], { p: [0, y, 0], r: [0, -PI / 2, 0] });
const pommel = (b: Rig, M: Mat, y: number, r: number, l: number) => { b.put(lathe([[0, -r * 1.1], [r * 0.7, -r * 0.8], [r, -r * 0.1], [r * 0.6, r * 0.6]], 8), [dim(M.trim, 0.2), M.trim, lit(M.trim)], { p: [0, y, 0] }); if (l) dangle(b, [0, y - r, 0], () => tassel(b, fake(M), l, M.cord)); };
const butt = (b: Rig, M: Mat, y: number, r: number) => b.put(lathe([[0, -r * 3.4], [r * 1.1, -r * 1.2], [r * 1.5, 0], [r * 1.1, r * 0.9]], 8), [M.trim, lit(M.trim)], { p: [0, y, 0] });
/** 弓弦与箭：沿用现有骨骼名，动画照常 */
const strings = (b: Rig, c: string) => { for (const s of [-1, 1]) b.bone('str' + (s > 0 ? 'U' : 'D'), [0, s * 0.68, -0.125], undefined, () => b.put(cyl(0.0042, 0.0042, 0.68, 4), c, { r: [s > 0 ? PI : 0, 0, 0], glow: 1.2 })); b.bone('arrow', [0, 0.052, -0.125], undefined, () => { b.put(cyl(0.007, 0.007, 0.72, 5), [c, '#ffffff'], { r: [PI / 2, 0, 0], glow: 1.4 }); b.put(cyl(0, 0.024, 0.09, 4), ['#ffffff', c], { p: [0, 0, 0.7], r: [PI / 2, 0, 0], glow: 1.6 }); }); };

interface FrameOpt { /** 刃换成灵体：不画实物刃 */ soul?: boolean; str?: string }
/** 第几代：只给少数几处小装饰用(第六代起护手两翼、混沌代尖角) */ let age = 0;
/** 高代护手外侧的一对小翼，混沌代再加一对上挑的尖角 */
const wings = (b: Rig, M: Mat, y: number, w: number, d: number) => { if (age < 5) return; for (const s of [-1, 1]) { b.put(ext([[0, -0.012], [0.2 * w + 0.03, 0.012 + w * 0.22], [0.02, 0.03]], d, d * 0.25), [M.trim, lit(M.trim, 0.3)], { p: [0, y, s * w], r: [0, s > 0 ? -PI / 2 : PI / 2, 0] }); if (age >= 8) b.put(ext([[-0.012, 0], [0.05 * w + 0.012, 0], [0.12 * w + 0.03, w * 0.62]], d * 0.7, d * 0.18), [M.metal, M.gem, M.edge], { p: [0, y + 0.01, s * w * 0.72], r: [0, s > 0 ? -PI / 2 : PI / 2, 0], glow: 0.35 }); } };
/** 握把与扳机护圈(枪、炮) */
const stock = (b: Rig, M: Mat) => { b.put(box(0.036, 0.15, 0.052, 0.01), [dim(M.hilt), M.hilt], { p: [0, -0.015, -0.01], r: [0.22, 0, 0] }); for (let i = 0; i < 3; i++) b.put(box(0.039, 0.012, 0.055, 0.003), M.cord, { p: [0, -0.055 + i * 0.035, -0.018 + i * 0.008], r: [0.22, 0, 0] }); };
/** 底子：握柄与接刃的地方；没有灵兽时连实物刃一起画 */
export const FRAME: Record<WeaponType, (b: Rig, M: Mat, o: FrameOpt) => void> = {
  sword(b, M, o) {
    hilt(b, M, o.soul ? -0.092 : -0.14, 0.07, 0.0175); o.soul ? b.bone('guard#', [0, 0, 0], undefined, () => bar(b, M, 0.083, 0.115, 0.036, 0.04)) : ruyi(b, M, 0.095, 0.13, 0.085, 0.044); wings(b, M, 0.1, 0.1, 0.03); if (o.soul) { b.bone('guard#p', [0, 0, 0], undefined, () => pommel(b, M, -0.098, 0.024, 0.2)); return; } pommel(b, M, -0.15, 0.032, 0.24);
    const S = EDGE.sword!(); steel(b, M, S, [[0, 0.62, 0.62], [0.06, 0.82, 0.82], [0.82, 0.7, 0.7], [0.87, 0.68, 0.68], [1, 0.01, 0.01]]); line(b, S, [[0.1, 0], [0.72, 0]], 0.012, [M.trim, lit(M.trim, 0.3)], { h: 0.044, taper: 0.7 });
  },
  greatsword(b, M, o) {
    hilt(b, M, -0.27, 0.11, 0.029); o.soul ? bar(b, M, 0.145, 0.2, 0.06, 0.058) : ruyi(b, M, 0.16, 0.23, 0.13, 0.064); wings(b, M, 0.17, 0.17, 0.04); b.put(lathe([[0, -0.05], [0.03, -0.04], [0.036, -0.012], [0.026, 0.012]], 8), [M.trim, lit(M.trim)], { p: [0, -0.275, 0] }); dangle(b, [0, 0.14, -0.19], () => tassel(b, fake(M), 0.24, M.cord)); if (o.soul) return;
    const S = EDGE.greatsword!(); steel(b, M, S, [[0, 0.5, 0.5], [0.05, 0.8, 0.74], [0.66, 0.92, 0.84], [0.86, 1.02, 0.9], [1, 0.62, -0.5]], 0.7, 0.93, 0.36); line(b, S, [[0.2, 0], [0.8, 0]], 0.018, [M.trim, lit(M.trim, 0.3)], { h: 0.082, taper: 0.7 }); b.put(ext(cloud(0.09, 0.09), 0.112, 0.01), [M.trim, lit(M.trim, 0.3)], { p: [0, 0.5, 0], r: [0, -PI / 2, 0] });
  },
  dagger(b, M, o) {
    hilt(b, M, -0.08, 0.055, 0.019, 0.05); o.soul ? bar(b, M, 0.066, 0.062, 0.022, 0.03) : ruyi(b, M, 0.07, 0.066, 0.045, 0.034); wings(b, M, 0.072, 0.05, 0.02); b.put(tor(0.026, 0.008, 5, 11), [M.trim, lit(M.trim)], { p: [0, -0.115, 0], r: [0, PI / 2, 0] }); if (o.soul) return;
    const S = EDGE.dagger!(); steel(b, M, S, [[0, 0.6, 0.45], [0.2, 0.85, 0.55], [0.6, 0.95, 0.4], [1, 0.01, 0.01]], 0.6, 0.86);
  },
  spear(b, M, o) {
    pole(b, M, -0.88, 0.7, 0.021, [-0.45, 0.32, 0.5]); butt(b, M, -0.88, 0.022); wings(b, M, 0.7, 0.05, 0.022);
    { b.put(lathe([[0.022, 0], [0.042, 0.02], [0.036, 0.06], [0.026, 0.09]], 8), [M.trim, lit(M.trim)], { p: [0, 0.66, 0] }); dangle(b, [0, 0.685, 0], () => { const k = o.soul ? 0.8 : 1; b.put(lathe([[0.02, 0], [0.05 * k, 0.045], [0.052 * k, 0.12]], 8), [lit(M.cord, 0.1), M.cord], {}); for (let i = 0; i < 9; i++) b.put(leafG(0.25 * k, 0.045, 0.3, -0.06, 0.6, 3), i % 2 ? [M.cord, dim(M.cord, 0.25)] : [lit(M.cord, 0.18), M.cord], { p: [0, 0.03, 0], r: [0.24, i * TAU / 9, 0] as V3, sway: 0.004 }); }); } if (o.soul) return;
    const S = EDGE.spear!(); steel(b, M, S, [[0, 0.24, 0.24, 1.9], [0.1, 0.28, 0.28, 1.7], [0.22, 0.86, 0.86], [0.34, 0.92, 0.92], [0.7, 0.56, 0.56], [1, 0.01, 0.01]], 0.62, 0.9, 0.7); line(b, S, [[0.14, 0], [0.7, 0]], 0.011, [M.trim, lit(M.trim, 0.3)], { h: 0.05, taper: 0.7 });
  },
  hammer(b, M, o) {
    pole(b, M, -0.32, 0.66, 0.026, [-0.27, 0.3, 0.46]); b.put(lathe([[0, -0.03], [0.034, -0.022], [0.04, 0.004], [0.028, 0.022]], 8), [M.trim, lit(M.trim)], { p: [0, -0.32, 0] }); dangle(b, [0, 0.5, -0.05], () => tassel(b, fake(M), 0.2, M.cord)); b.put(lathe([[0.028, 0], [0.06, 0.03], [0.05, 0.08], [0.03, 0.1]], 8), [M.trim, lit(M.trim)], { p: [0, 0.53, 0] }); wings(b, M, 0.56, 0.055, 0.026); if (o.soul) return;
    const { y, r, l } = DRUM; b.at([0, y, 0], [PI / 2, 0, 0], undefined, () => { b.put(cyl(r * 0.78, r * 0.78, l * 1.5, 8), [dim(M.metal, 0.2), M.metal, dim(M.metal, 0.2)], { p: [0, -l * 0.75, 0], r: [0, PI / 8, 0], flat: true, glow: M.glow }); for (const s of [-1, 1]) { b.put(lathe([[0, -0.05], [r * 0.98, -0.05], [r * 1.06, -0.025], [r * 1.06, 0.03], [r * 0.9, 0.055], [0, 0.055]], 8), [M.metal, M.edge], { p: [0, s * l * 0.82, 0], r: [s > 0 ? 0 : PI, PI / 8, 0], flat: true, glow: M.glow }); b.put(tor(r * 0.8, 0.014, 4, 8), [M.trim, lit(M.trim)], { p: [0, s * l * 0.5, 0], r: [PI / 2, 0, PI / 8] }); } });
    b.pair(() => badge(b, M, 0.1, 0.095, 0.022, M.cord, { p: [r * 0.75, y, 0], r: [0, PI / 2, 0] })); b.put(lathe([[0.05, 0], [0.055, 0.02], [0.02, 0.06], [0, 0.07]], 8), [M.trim, lit(M.trim)], { p: [0, y + r * 0.72, 0] });
  },
  scythe(b, M, o) {
    pole(b, M, -0.82, 0.84, 0.021, [-0.45, 0.4, 0.62]); butt(b, M, -0.82, 0.022); dangle(b, [0, 0.62, -0.02], () => tassel(b, fake(M), 0.22, M.cord)); b.put(lathe([[0.024, 0], [0.046, 0.03], [0.04, 0.09], [0.026, 0.12]], 8), [M.trim, lit(M.trim)], { p: [0, 0.76, 0] }); wings(b, M, 0.8, 0.05, 0.022); if (o.soul) return;
    const S = EDGE.scythe!(); b.put(box(0.06, 0.13, 0.12, 0.02), [M.trim, lit(M.trim)], { p: [0, 0.91, 0.0] }); steel(b, M, S, [[0, 0.36, 0.5, 1.2], [0.1, 0.6, 0.56], [0.4, 0.98, 0.5], [0.75, 0.8, 0.26], [1, 0.01, 0.01]], 0.64, 0.92); line(b, S, [0.12, 0.25, 0.38, 0.51, 0.64, 0.76].map(t => [t, 0.12] as [number, number]), 0.011, [M.trim, lit(M.trim, 0.3)], { h: 0.046, taper: 0.7 }); b.put(cyl(0, 0.035, 0.15, 5), [M.metal, M.edge], { p: [0, 0.92, -0.05], r: [-PI / 2 + 0.2, 0, 0], flat: true });
  },
  bow(b, M, o) {
    b.at([0, -0.1, 0.066], undefined, undefined, () => hilt(b, M, 0, 0.2, 0.024)); strings(b, o.str ?? '#ffffff'); if (!o.soul) b.put(ext(cloud(0.05, 0.05), 0.03, 0.009), [M.trim, lit(M.trim)], { p: [0, 0, 0.09], r: [PI / 2, 0, PI / 2] }); if (o.soul) return;
    const S = LIMB(); for (const s of [1, -1]) b.at([0, 0, 0], undefined, [1, s, 1], () => { strip(b, S, [[0, 0.52, 0.46, 1.4], [0.12, 0.62, 0.54, 1.3], [0.5, 0.5, 0.42, 1.1], [0.85, 0.32, 0.3], [1, 0.16, 0.16]], [dim(M.hilt, 0.1), M.hilt, lit(M.hilt, 0.15), M.metal], { rim: M.trim, bev: 0.5 }); for (const t of [0.05, 0.36, 0.7]) S.at(b, t, 0, () => b.put(box(0.056 - t * 0.02, 0.03, 0.092 - t * 0.04, 0.007), t < 0.5 ? M.trim : M.cord)); S.at(b, 1, 0, () => b.put(ext([[-0.018, -0.03], [0.018, -0.03], [0.05, 0.035], [0.01, 0.03], [-0.01, 0.07]], 0.024, 0.006), [M.trim, lit(M.trim)], { r: [0, -PI / 2, 0] })); });
  },
  staff(b, M, o) {
    pole(b, M, -0.82, 0.62, 0.02, [-0.45, 0.36, 0.52]); butt(b, M, -0.82, 0.021); b.put(lathe([[0.022, 0], [0.05, 0.03], [0.035, 0.07], [0.022, 0.09]], 8), [M.trim, lit(M.trim)], { p: [0, 0.57, 0] }); b.at([0, 0, 0], FACE, undefined, () => wings(b, M, 0.6, 0.05, 0.022)); if (o.soul) return; b.at([0, 0, 0], FACE, undefined, () => {
    for (const [w, h, d, c] of [[0.2, 0.225, 0.044, [M.trim, lit(M.trim, 0.3)]], [0.165, 0.185, 0.058, [dim(M.metal, 0.12), M.metal, lit(M.metal, 0.3)]]] as [number, number, number, string[]][]) b.put(ext(cloud(w, h), d, d * 0.24, [Array.from({ length: 10 }, (_, i) => [Math.cos(-i * TAU / 10) * 0.066, 0.018 + Math.sin(-i * TAU / 10) * 0.066] as [number, number])]), c, { p: [0, 0.755, 0], r: [0, -PI / 2, 0], glow: M.glow }); b.put(tor(0.068, 0.012, 5, 16), [M.trim, lit(M.trim, 0.3)], { p: [0, 0.773, 0], r: [0, PI / 2, 0], s: [1, 1, 2.6] }); b.bone('bob#g', [0, 0.773, 0], undefined, () => b.put(sph(0.046, 0.046, 0.046, 9, 7), [M.gem, lit(M.gem, 0.45)], { glow: 0.4 })); dangle(b, [0, 0.67, 0.15], () => tassel(b, fake(M), 0.2, M.cord)); dangle(b, [0, 0.67, -0.15], () => tassel(b, fake(M), 0.2, M.cord)); });
  },
  // ── 以下八种暂不能打造，只作补发与掉落 ──
  gun(b, M, o) {
    stock(b, M); b.put(tor(0.028, 0.006, 4, 9, PI * 1.1), M.trim, { p: [0, 0.03, 0.045], r: [0, PI / 2, PI * 0.95] }); b.put(box(0.05, 0.065, 0.2, 0.014), [M.metal, lit(M.metal, 0.15)], { p: [0, 0.09, 0.03], glow: M.glow }); b.put(ext(cloud(0.034, 0.03), 0.058, 0.008), [M.trim, lit(M.trim)], { p: [0, 0.092, 0.0], r: [0, -PI / 2, 0] }); dangle(b, [0, -0.09, -0.02], () => tassel(b, fake(M), 0.13, M.cord));
    b.put(cyl(0.02, 0.022, o.soul ? 0.08 : 0.28, 8), [M.metal, M.edge], { p: [0, 0.11, 0.12], r: [PI / 2, 0, 0], glow: M.glow }); if (o.soul) return; for (const z of [0.16, 0.38]) b.put(cyl(0.029, 0.029, 0.03, 8), [M.trim, lit(M.trim)], { p: [0, 0.11, z], r: [PI / 2, 0, 0] }); b.put(box(0.008, 0.02, 0.02, 0.002), M.gem, { p: [0, 0.142, 0.37], glow: 0.5 });
  },
  cannon(b, M, o) {
    stock(b, M); b.put(box(0.07, 0.05, 0.4, 0.015), [M.trim, lit(M.trim)], { p: [0, 0.075, 0.1] }); b.put(tube([[0, 0.07, 0.36], [0, 0.0, 0.36]], 0.018, 6, 2), M.hilt); b.put(sph(0.03), M.trim, { p: [0, -0.01, 0.36] }); b.put(sph(0.12, 0.05, 0.13), dim(M.hilt), { p: [0, 0.075, -0.08] }); dangle(b, [0, 0.05, 0.3], () => tassel(b, fake(M), 0.16, M.cord));
    b.put(lathe([[0, -0.02], [0.1, 0], [0.13, 0.05], [0.108, 0.13], [0.112, o.soul ? 0.3 : 0.45], ...(o.soul ? [[0.08, 0.32], [0, 0.3]] : [[0.15, 0.62], [0.16, 0.69], [0.12, 0.69], [0.1, 0.5], [0, 0.48]]) as [number, number][]], 10), [M.metal, lit(M.metal, 0.12), M.edge], { p: [0, 0.18, -0.12], r: [PI / 2, 0, 0], flat: true, glow: M.glow }); for (const z of [-0.02, 0.14]) b.put(tor(0.122, 0.014, 4, 12), [M.trim, lit(M.trim)], { p: [0, 0.18, z] });
    b.pair(() => badge(b, M, 0.055, 0.055, 0.02, M.cord, { p: [0.115, 0.18, 0.06], r: [0, PI / 2, 0] })); if (!o.soul) b.put(cyl(0.095, 0.095, 0.02, 10), M.gem, { p: [0, 0.18, 0.38], r: [PI / 2, 0, 0], glow: 0.8 });
  },
  fist(b, M, o) { // 握拳中心为原点，拳面朝 +z
    b.put(cyl(0.062, 0.072, 0.1, 9), [dim(M.hilt), M.hilt], { p: [0, 0, -0.17], r: [PI / 2, 0, 0] }); b.put(tor(0.07, 0.012, 4, 11), [M.cord, lit(M.cord)], { p: [0, 0, -0.15] }); b.put(box(0.12, 0.1, 0.12, 0.028), [dim(M.metal, 0.12), M.metal, lit(M.metal, 0.2)], { p: [0, 0.012, -0.015], glow: M.glow }); badge(b, M, 0.038, 0.036, 0.018, M.gem, { p: [0, 0.062, -0.015], r: [-PI / 2, 0, 0] });
    if (o.soul) return; b.put(box(0.13, 0.05, 0.05, 0.012), [M.metal, M.edge], { p: [0, 0.01, 0.055], glow: M.glow }); for (const x of [-0.045, 0, 0.045]) b.put(cyl(0, 0.019, 0.05, 5), [M.edge, lit(M.edge, 0.4)], { p: [x, 0.012, 0.076], r: [PI / 2, 0, 0], flat: true, glow: M.glow });
  },
  whip(b, M, o) {
    hilt(b, M, -0.13, 0.08, 0.02); b.put(lathe([[0.022, 0], [0.042, 0.02], [0.034, 0.06], [0.02, 0.09]], 8), [M.trim, lit(M.trim)], { p: [0, 0.07, 0] }); wings(b, M, 0.1, 0.04, 0.02); pommel(b, M, -0.14, 0.026, 0.16);
    const n = 11, L = 0.105; for (let i = 0; i < n; i++) b.bone('whip' + i, [0, 0.17 + i * L, 0], undefined, () => { const k = 1.15 - i * 0.055; if (o.soul) { soulEdge.link(b, i, n, k); return; } b.put(lathe([[0.004, -0.055], [0.02 * k, -0.045], [0.024 * k, 0], [0.018 * k, 0.045], [0.004, 0.055]], 6), i % 2 ? [M.hilt, lit(M.hilt, 0.15)] : [M.metal, M.edge], { flat: true, glow: i % 2 ? 0 : M.glow }); if (i === n - 1) b.put(oct(0.012, 0.09, 0.026), [M.metal, M.edge], { p: [0, 0.12, 0], glow: M.glow }); });
  },
  fan(b, M, o) {
    const n = 9; b.put(cyl(0.014, 0.014, 0.035, 8), [M.trim, lit(M.trim)], { p: [-0.0175, 0, 0], r: [0, 0, -PI / 2] }); dangle(b, [0, -0.02, 0], () => tassel(b, fake(M), 0.2, M.cord));
    for (let i = 0; i < n; i++) b.bone('rib' + i, [0, 0, 0], undefined, () => { const x = (i - n / 2) * 0.0035, side = i === 0 || i === n - 1; b.put(box(0.005, 0.34, 0.014, 0.002), side ? [M.metal, M.trim] : [M.hilt, lit(M.hilt, 0.2)], { p: [x * 0.5, 0.15, 0], glow: side ? M.glow : 0 }); if (o.soul) return soulEdge.leaf(b, i, x); b.put(sheet((u, v) => { const a = (u - 0.5) * 0.3, R = 0.12 + v * 0.31; return [x + Math.sin(u * PI) * 0.005, Math.cos(a) * R, Math.sin(a) * R]; }, 2, 3), i % 2 ? [M.cord, lit(M.cord, 0.25), M.trim] : [dim(M.cord, 0.12), M.cord, M.trim]); if (side) b.put(oct(0.008, 0.05, 0.016), [M.metal, M.edge], { p: [x, 0.42, 0], glow: M.glow }); });
  },
  ring(b, M, o) {
    b.put(tube([[0, -0.055, 0], [0, 0, 0.004], [0, 0.055, 0]], 0.016, 6, 3), M.cord); for (const s of [-1, 1]) b.put(tube([[0, s * 0.055, 0], [0, s * 0.1, 0.03], [0, s * 0.14, 0.07]], 0.012, 5, 4), [M.trim, lit(M.trim)]);
    b.bone('spinX0.8#r', [0, 0, 0.13], undefined, () => b.at([0, 0, 0], [0, PI / 2, 0], undefined, () => { b.put(tor(0.15, 0.013, 5, 22), [M.trim, lit(M.trim)]); if (o.soul) return soulEdge.hoop(b, 0.17); b.put(tor(0.185, 0.024, 4, 22), [M.metal, M.edge, M.metal], { s: [1, 1, 0.42], glow: M.glow }); for (let i = 0; i < 6; i++) b.put(oct(0.018, 0.05, 0.007), [M.edge, lit(M.edge, 0.4)], { p: [Math.cos(i * TAU / 6) * 0.215, Math.sin(i * TAU / 6) * 0.215, 0], r: [0, 0, i * TAU / 6 - PI / 2 + 0.5], glow: M.glow }); }));
  },
  umbrella(b, M, o) {
    const R = 0.56; b.put(tube([[0, -0.2, 0.06], [0, -0.24, 0.0], [0, -0.16, -0.01], [0, 0.2, 0], [0, 0.92, 0]], 0.014, 6, 12), [M.hilt, M.hilt, M.trim]); b.put(cyl(0.022, 0.022, 0.05, 7), M.trim, { p: [0, 0.5, 0] }); dangle(b, [0, -0.2, 0.06], () => tassel(b, fake(M), 0.18, M.cord));
    b.bone('canopy', [0, 0.92, 0], undefined, () => { b.put(lathe([[0.03, -0.02], [0.034, 0.02], [0.016, 0.05], [0.02, 0.08], [0, 0.13]], 8), [M.trim, lit(M.trim), M.edge], { glow: M.glow }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.put(tube([[0, -0.03, 0], [Math.sin(a) * R * 0.55, -0.2 * R, Math.cos(a) * R * 0.55], [Math.sin(a) * R * 1.03, -0.48 * R, Math.cos(a) * R * 1.03]], 0.0065, 4, 4), M.trim); } if (o.soul) return soulEdge.canopy(b, R);
      b.put(sheet((u, v) => { const a = u * TAU, q = v * R * (1 + 0.045 * Math.cos(a * 8) * v); return [Math.sin(a) * q, -0.45 * R * v ** 1.7, Math.cos(a) * q]; }, 16, 4), [lit(M.cord, 0.18), M.cord, M.trim]); b.put(tor(R * 0.62, 0.008, 4, 24), M.trim, { p: [0, -0.2 * R, 0], r: [PI / 2, 0, 0] }); });
  },
  lute(b, M, o) { // 左手扶颈：琴身在 -y 方向，面板朝 +z
    b.at([0, -0.42, 0], undefined, undefined, () => {
      b.put(lathe([[0, -0.34], [0.1, -0.31], [0.175, -0.2], [0.185, -0.08], [0.13, 0.08], [0.06, 0.2], [0.03, 0.26]], 12), [dim(M.hilt), M.hilt, lit(M.hilt, 0.15)], { s: [1, 1, 0.34] }); b.put(ext(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.sin(a) * 0.16 * (1 - 0.35 * Math.max(0, Math.cos(a))), -0.13 + Math.cos(a) * 0.19] as [number, number]; }), 0.012, 0.004), [lit(M.hilt, 0.45), lit(M.hilt, 0.62)], { p: [0, 0, 0.058] }); badge(b, M, 0.06, 0.055, 0.012, M.cord, { p: [0, -0.1, 0.066] });
      b.put(box(0.05, 0.42, 0.035, 0.01), [M.hilt, M.metal], { p: [0, 0.39, 0.02], glow: M.glow * 0.5 }); b.put(ext(cloud(0.06, 0.07), 0.03, 0.008), [M.trim, lit(M.trim)], { p: [0, 0.64, 0.01] }); b.pair(() => { for (let i = 0; i < 2; i++) b.put(cyl(0.007, 0.011, 0.07, 5), M.trim, { p: [0.025, 0.55 - i * 0.06, 0.01], r: [0, 0, -PI / 2] }); }); b.put(box(0.085, 0.022, 0.03, 0.006), M.trim, { p: [0, -0.25, 0.072] });
      for (let i = 0; i < 4; i++) b.put(cyl(0.0024, 0.0024, 0.86, 3), o.str ?? M.edge, { p: [(i - 1.5) * 0.013, -0.27, 0.085], r: [-0.03, 0, 0], glow: o.soul ? 1.4 : 0.2 }); if (o.soul) soulEdge.lute(b); dangle(b, [0, 0.58, -0.02], () => tassel(b, fake(M), 0.2, M.cord));
    });
  },
};
/** 双持的兵器两手各一件；弓与琴在左手 */
export const handsOf = (t: WeaponType): Mount[] => t === 'dagger' || t === 'fist' || t === 'ring' ? ['handR', 'handL'] : [t === 'bow' || t === 'lute' ? 'handL' : 'handR'];
/** 造一件。P 给了就把刃换成那只灵兽的灵体刃；bare=空手(只有灵体拳套，没有底子) */
export function buildArm(mk: { piece(m: Mount, f: (b: Rig) => void): void }, type: WeaponType, tier: number, P: Pal | null, o: { bare?: boolean; /** 实物刃镀一层这种颜色的光 */ coat?: string; /** 刃另有专属的，底子只留握柄 */ hollow?: boolean } = {}) {
  let M = matOf(tier); if (o.coat) M = { ...M, edge: mix(M.edge, o.coat, 0.62), gem: o.coat, glow: Math.max(M.glow, 0.5) }; const soul = !!P || !!o.hollow;
  for (const h of handsOf(type)) mk.piece(h, b => b.at([0, 0, type === 'bow' ? -0.04 : 0], undefined, undefined, () => { // 弓把往掌心收 4 厘米；再收，拉满时弦会从背上露出来
    age = tier; if (P) soulEdge.begin(P, h === 'handL' ? 1 : 0); if (!o.bare) FRAME[type](b, M, { soul, str: P?.glow ?? o.coat }); if (!P || o.hollow) return;
    const e = EDGE[type]?.(); if (e) soulEdge.blade(b, type, e); else if (type === 'hammer') soulEdge.drum(b, DRUM); else if (type === 'staff') b.at([0, 0, 0], FACE, undefined, () => soulEdge.core(b, ORB)); else if (type === 'bow') { const L = LIMB(); for (const s of [1, -1]) b.at([0, 0, 0], undefined, [1, s, 1], () => soulEdge.limb(b, L)); } else if (type === 'fist') soulEdge.fist(b); else if (type === 'gun') soulEdge.barrel(b, 0.11, 0.2, 0.24, 0.026); else if (type === 'cannon') soulEdge.barrel(b, 0.18, 0.2, 0.42, 0.115);
  }));
}
