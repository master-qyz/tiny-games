/** 灵兽特征移植：耳/角/尾/鬃/背饰/纹样/眼睛。每个部件从原点沿 +y 生长、正面朝 +z，由调用者摆放 */
import { Color, Vector3 } from 'three';
import type { SpeciesDef } from '../../../../shared/types';
import { hueMatrix } from '../beast/material';
import { shinyOf } from '../beast/variant';
import { mustSpecies } from '../../../../shared/data';
import { TAU } from '../../../../shared/math';
import { box, blade, cone, crystalG, cyl, detail, dome, disc, ext, featherG, flameG, gearG, gx, hsl, hslHex, ico, leafG, lum, mix, oct, ringPts, rockG, sheet, slab, sph, tor, tube, type MoteKind, type Rig, type V3 } from './mesh';

export interface Pal { id: string; sp: SpeciesDef; plan: string; main: string; belly: string; accent: string; glow: string; eye: string; dark: string; deep: string; pale: string; metal: string; trim: string; wood: string; f: Record<string, string>; seed: number }
/** 异色：与灵兽本体同一套色相矩阵与补色(beast/variant 的 shinyOf)，眼色不变 */
export const shinyColors = (d: SpeciesDef): SpeciesDef['body']['colors'] => {
  const s = shinyOf(d), M = hueMatrix(s.hue, s.sat), t = new Color(s.tint), V = new Vector3(), out = { ...d.body.colors };
  for (const k of ['main', 'belly', 'accent', 'glow'] as const) { const c = new Color(d.body.colors[k]); V.set(c.r, c.g, c.b).applyMatrix3(M); const r = clamp01(V.x), g = clamp01(V.y), b = clamp01(V.z), mx = Math.max(r, g, b), mn = Math.min(r, g, b), q = Math.min(1, Math.max(0, ((mx - mn) / (mx + 0.02) - 0.12) / 0.5)), w = s.k * (1 - q * q * (3 - 2 * q)), l = mx * 0.96 + 0.02; c.setRGB(r + (t.r * l - r) * w, g + (t.g * l - g) * w, b + (t.b * l - b) * w); out[k] = '#' + c.getHexString(); }
  return out;
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function palette(sp: string, shiny = false): Pal {
  const s = mustSpecies(sp), c = shiny ? shinyColors(s) : s.body.colors, f: Record<string, string> = {}; for (const x of s.body.features) { const [k, v] = x.split(':'); f[k] = v ?? '1'; } if (f.back && s.body.features.filter(x => x.startsWith('back:')).length > 1) f.back2 = s.body.features.filter(x => x.startsWith('back:'))[0].split(':')[1];
  const cool = lum(c.main) > 0.08 ? c.main : c.accent; return { id: sp, sp: s, plan: s.body.plan, ...c, dark: mix(c.main, '#1c1626', 0.45), deep: mix(c.main, '#120d1c', 0.72), pale: mix(c.belly, '#ffffff', 0.35), metal: mix('#cfd9e4', cool, 0.16), trim: s.family === 'mech' ? '#d8a24a' : mix('#e9c56a', c.accent, 0.14), wood: mix('#6d4a30', c.main, 0.18), f, seed: s.no };
}
const INK = '#1a1420', GOLD = '#e9c56a';
/** 眼睑张开时的后仰角 */
export const LID = 1.5;
/** 会眨、会转动的眼睛：朝 +z，半径 r。slit=竖瞳，lid=眼睑色，brow=怒目倾角 */
export function eye(b: Rig, P: Pal, r: number, o: { slit?: boolean | 'h'; lid?: string; brow?: number; one?: boolean; c?: string; s?: 1 | -1 } = {}) {
  const n = b.bones.length, c = o.c ?? P.eye, dark = lum(c) < 0.13, slit = o.slit ?? SLIT.has(P.plan + ':' + (P.f.ears ?? '')) ?? false, lid = o.lid ?? P.main;
  b.put(sph(r * 1.13, r * 1.13, r * 0.5, 12, 6), P.deep, { p: [0, 0, -r * 0.18] });
  b.bone('eye' + n, [0, 0, 0], undefined, () => {
    b.put(sph(r, r, r * 0.78, 12, 8), dark ? [mix(c, P.glow, 0.45), c, INK] : [mix(c, '#fff', 0.45), c, mix(c, P.deep, 0.35)], { glow: dark ? 0.12 : 0.42 });
    if (!dark) b.put(sph(slit === 'h' ? r * 0.6 : slit ? r * 0.24 : r * 0.5, slit === 'h' ? r * 0.2 : slit ? r * 0.72 : r * 0.54, r * 0.2, 9, 6), INK, { p: [0, 0, r * 0.66] });
    b.put(sph(r * 0.22, r * 0.26, r * 0.1, 6, 4), '#ffffff', { p: [-r * 0.3, r * 0.36, r * 0.76], glow: 0.9 }); if (dark) b.put(sph(r * 0.11, r * 0.12, r * 0.08, 6, 4), '#ffffff', { p: [r * 0.32, -r * 0.3, r * 0.7], glow: 0.8 });
  });
  b.at([0, 0, 0], [0, 0, (o.brow ?? 0) * (o.s ?? 1)], undefined, () => b.bone('lid' + n, [0, 0, 0], [-LID, 0, 0], () => b.put(dome(r * 1.12, r * 1.12, r * 1.02, 1.22, 12, 4), mix(lid, P.deep, 0.12), { r: [Math.PI / 2, 0, 0] })));
}
const SLIT = new Set(['quad:fox', 'quad:cat', 'serpent:', 'dragon:', 'bat:long', 'chest:', 'octopus:', 'manta:']);

// ───────── 耳 / 角 ─────────
export function ear(b: Rig, P: Pal, h: number, t = P.f.ears) {
  const w = h * 0.5; switch (t) {
    case 'long': b.set({ sway: 0.004 }, () => { b.put(tube([[0, 0, 0], [h * 0.08, h * 0.5, -h * 0.05], [h * 0.1, h * 0.85, h * 0.02], [h * 0.22, h * 1.15, h * 0.12]], k => { const q = Math.sin(Math.PI * (0.16 + k * 0.8)) ** 0.7; return [h * 0.05, w * 0.42 * q]; }, 6, 7, { up: [0, 0, 1] }), [P.main, P.main, P.belly]); b.put(leafG(h * 0.95, w * 0.5, 0.05, -0.04), [mix(P.accent, P.belly, 0.2), P.accent], { p: [h * 0.03, h * 0.07, h * 0.055] }); }); break;
    case 'cat': case 'fox': { const k = t === 'fox' ? 1.15 : 0.95; b.put(cone(w * 0.56, h * k, 5), [P.main, P.main, t === 'fox' ? P.accent : P.dark], { s: [1, 1, 0.55], flat: true }); b.put(cone(w * 0.36, h * 0.72 * k, 4), [mix(P.belly, P.accent, 0.35), P.belly], { p: [0, h * 0.05, w * 0.15], s: [1, 1, 0.35], r: [0.06, 0, 0] }); break; }
    case 'round': b.put(sph(w * 0.62, w * 0.66, w * 0.26, 10, 6), P.main, { p: [0, w * 0.52, 0] }); b.put(sph(w * 0.42, w * 0.44, w * 0.2, 9, 5), mix(P.belly, P.accent, 0.45), { p: [0, w * 0.5, w * 0.12] }); break;
    case 'feather': for (const [a, l] of [[-0.32, 0.8], [0.32, 0.72], [0, 1.1]] as const) b.put(featherG(h * l, w * 0.42, 0.3), [P.main, P.accent, mix(P.accent, P.glow, 0.5)], { r: [-0.25, 0, a], sway: 0.003 }); break;
    case 'leaf': b.put(leafG(h, w * 0.9, 0.3, -0.2), [P.accent, P.main], { sway: 0.003 }); break;
    case 'droop': b.put(tube([[0, 0, 0], [h * 0.35, h * 0.02, 0], [h * 0.55, -h * 0.4, h * 0.05], [h * 0.52, -h * 0.72, h * 0.08]], k => [h * 0.07, w * 0.42 * Math.sin(Math.PI * (0.14 + k * 0.72))], 6, 7), [P.belly, P.main], { sway: 0.003 }); break;
  }
}
export function horn(b: Rig, P: Pal, h: number, t = P.f.horns) {   // 右侧角（对称件由 pair 镜像）；single 居中
  const g = t === 'qilin' || t === 'dragon' ? [GOLD, mix(GOLD, P.glow, 0.35), P.glow] : t === 'tree' ? [P.wood, mix(P.wood, P.accent, 0.3)] : [mix(P.belly, P.dark, 0.35), P.belly, mix(P.belly, P.glow, 0.5)], tp = (r: number, e = 1) => (k: number) => r * (1 - k * 0.9) ** e;
  switch (t) {
    case 'stag': case 'tree': b.put(tube([[0, 0, 0], [h * 0.22, h * 0.35, -h * 0.05], [h * 0.3, h * 0.75, 0], [h * 0.18, h * 1.1, h * 0.08]], tp(h * 0.065), 5, 7, { flat: true }), g); for (const [x, y, dx, dy, dz] of [[0.2, 0.34, 0.26, 0.2, 0.12], [0.29, 0.62, 0.3, 0.22, -0.08], [0.29, 0.72, -0.12, 0.3, 0.18]]) { b.put(tube([[x * h, y * h, 0], [(x + dx * 0.6) * h, (y + dy * 0.45) * h, dz * h * 0.5], [(x + dx) * h, (y + dy) * h, dz * h]], tp(h * 0.042), 4, 4, { flat: true }), g); if (t === 'tree') for (let i = 0; i < 3; i++) b.put(leafG(h * 0.24, h * 0.15, 0.3, 0.3), [P.accent, P.glow], { p: [(x + dx) * h, (y + dy) * h, dz * h], r: [i * 0.7 - 0.5, i * 2.1, 0.5 - i * 0.6], sway: 0.004 }); }
      if (t === 'tree') for (let i = 0; i < 4; i++) b.put(leafG(h * 0.28, h * 0.17, 0.3, 0.3), [P.accent, P.glow], { p: [h * 0.18, h * 1.05, h * 0.08], r: [0.5 * Math.cos(i * 1.6), i, 0.6 * Math.sin(i * 1.6)], sway: 0.004 }); break;
    case 'ram': b.put(tube([[0, 0, 0], [h * 0.26, h * 0.3, -h * 0.12], [h * 0.52, h * 0.12, -h * 0.2], [h * 0.5, -h * 0.24, 0], [h * 0.3, -h * 0.26, h * 0.18], [h * 0.3, -0.02 * h, h * 0.24]], k => h * 0.15 * (1 - k * 0.8) * (1 + 0.1 * Math.sin(k * 60)), 6, 16, { flat: true }), g); break;
    case 'single': b.put(tube([[0, 0, 0], [0, h * 0.45, h * 0.12], [0, h, h * 0.42]], tp(h * 0.16, 0.9), 6, 6, { flat: true }), [mix(P.accent, P.belly, 0.4), P.belly, P.glow]); break;
    case 'dragon': b.put(tube([[0, 0, 0], [h * 0.16, h * 0.4, -h * 0.25], [h * 0.3, h * 0.72, -h * 0.6], [h * 0.22, h * 1.05, -h * 0.85]], tp(h * 0.075), 5, 8, { flat: true }), g, { glow: 0.12 }); b.put(tube([[h * 0.15, h * 0.42, -h * 0.26], [h * 0.36, h * 0.62, -h * 0.2], [h * 0.42, h * 0.86, -h * 0.28]], tp(h * 0.045), 4, 4, { flat: true }), g, { glow: 0.12 }); break;
    case 'crystal': for (const [a, l, x] of [[0.15, 1, 0], [0.55, 0.62, 0.08], [-0.2, 0.5, -0.05]]) b.put(crystalG(h * l, h * 0.12 * (0.6 + l * 0.4), 5), [P.main, P.glow], { p: [x * h, 0, 0], r: [-0.1, 0, -a], glow: 0.3 }); break;
    case 'qilin': b.put(tube([[0, 0, 0], [h * 0.08, h * 0.35, -h * 0.16], [h * 0.04, h * 0.7, -h * 0.42], [h * 0.12, h * 1.05, -h * 0.5]], tp(h * 0.08), 5, 8, { flat: true }), g, { glow: 0.2 }); b.put(tube([[h * 0.07, h * 0.4, -h * 0.18], [h * 0.12, h * 0.62, 0], [h * 0.1, h * 0.78, h * 0.1]], tp(h * 0.045), 4, 4, { flat: true }), g, { glow: 0.2 }); break;
    case 'bull': b.put(tube([[0, 0, 0], [h * 0.38, h * 0.06, 0], [h * 0.66, h * 0.36, 0.02], [h * 0.6, h * 0.82, h * 0.1]], tp(h * 0.13, 0.8), 6, 8, { flat: true }), P.sp.family === 'mech' ? [mix('#e04038', P.accent, 0.5), mix('#e04038', P.accent, 0.5), '#e8edf0'] : g); break;
  }
}
/** 双角 / 单角统一摆放：头半径 r 的头顶 */
export function horns(b: Rig, P: Pal, r: number, h = r * 1.5) { const t = P.f.horns; if (!t) return; if (t === 'single') b.at([0, r * 0.82, r * 0.3], [0.35, 0, 0], undefined, () => horn(b, P, h * 0.8)); else b.pair(() => b.at([t === 'bull' ? r * 0.55 : t === 'ram' ? r * 0.5 : r * 0.36, t === 'bull' ? r * 0.55 : r * 0.78, 0], [0, 0, t === 'ram' ? 0 : -0.12], undefined, () => horn(b, P, h * (t === 'bull' ? 0.95 : t === 'tree' || t === 'stag' ? 1.25 : t === 'ram' ? 0.95 : 1)))); }
export function ears(b: Rig, P: Pal, r: number, h = r * 1.15) { const t = P.f.ears; if (!t) return; const [x, y, a] = ({ long: [0.4, 0.78, -0.12], cat: [0.56, 0.62, -0.32], fox: [0.55, 0.6, -0.35], round: [0.66, 0.5, -0.65], feather: [0.42, 0.72, -0.5], leaf: [0.5, 0.7, -0.5], droop: [0.62, 0.55, 0] } as Record<string, V3>)[t]; b.pair(() => b.at([x * r, y * r, -r * 0.08], [t === 'feather' ? -0.35 : -0.08, 0, a], undefined, () => ear(b, P, h * (t === 'long' ? 1.5 : t === 'feather' ? 1.15 : 1)))); }

// ───────── 簇毛 / 鬃 / 尾 ─────────
/** 单簇：叶/焰/云/冰/绒/雷/羽，沿 +y 长 l */
export function tuft(b: Rig, P: Pal, t: string, l: number, w = l * 0.45) {
  switch (t) {
    case 'leaf': b.put(leafG(l, w * 1.1, 0.28, 0.35), [P.accent, P.main, P.glow], { sway: 0.004 }); break;
    case 'flame': b.put(flameG(l, w * 0.45), [P.accent, P.glow, mix(P.glow, '#fff', 0.5)], { glow: 0.85, sway: -0.006 }); break;
    case 'cloud': b.put(sph(w * 0.62, w * 0.55, w * 0.55, 8, 6), [P.main, P.pale], { p: [0, l * 0.4, 0] }); b.put(sph(w * 0.4, w * 0.36, w * 0.36, 7, 5), P.pale, { p: [w * 0.3, l * 0.7, 0] }); break;
    case 'ice': b.put(crystalG(l, w * 0.3, 5), [mix(P.main, P.glow, 0.35), P.glow, '#ffffff'], { glow: 0.3 }); break;
    case 'lightning': { const p: [number, number][] = [[-w * 0.16, 0], [w * 0.2, 0], [w * 0.05, l * 0.36], [w * 0.3, l * 0.36], [0, l], [w * 0.04, l * 0.52], [-w * 0.24, l * 0.52]]; b.put(ext(p, w * 0.12, 0), [P.accent, P.glow, '#ffffff'], { glow: 1, sway: -0.003 }); break; }
    case 'feather': b.put(featherG(l, w * 0.9), [P.main, P.main, P.accent], { sway: 0.003 }); break;
    default: b.put(tube([[0, 0, 0], [0, l * 0.5, l * 0.08], [0, l, l * 0.3]], k => w * 0.36 * Math.sin(Math.PI * (0.22 + k * 0.76)) ** 0.8, 5, 4), [P.main, mix(P.main, P.belly, 0.4), P.belly], { sway: 0.002 });
  }
}
/** 环形鬃：绕 z 轴半径 R，外翻 out */
export function maneRing(b: Rig, P: Pal, R: number, n = 9, l = R * 0.8, t = P.f.mane, a0 = 0, arc = TAU, out = 0.55) { if (!t) return; for (let i = 0; i < n; i++) { const a = a0 + (i / (arc >= TAU ? n : n - 1)) * arc; b.at([Math.sin(a) * R, Math.cos(a) * R, 0], [0, 0, -a], undefined, () => b.at([0, 0, 0], [-out, 0, 0], undefined, () => tuft(b, P, t, l * (0.85 + 0.3 * ((i * 7) % 3) / 2), l * 0.62))); } }
/** 尾：沿 +y 长 l */
export function tail(b: Rig, P: Pal, l: number, t = P.f.tail) {
  const S: V3[] = [[0, 0, 0], [0, l * 0.35, l * 0.16], [0, l * 0.7, l * 0.02], [0, l, l * 0.22]];
  switch (t) {
    case 'fluffy': b.put(tube(S, k => l * 0.2 * Math.sin(Math.PI * Math.min(1, 0.08 + k * 0.92)) ** 0.7, 7, 9), [P.main, P.main, P.belly], { sway: 0.005 }); break;
    case 'leaf': b.put(leafG(l * 1.05, l * 0.5, 0.25, 0.35, 0.85, 7), [P.accent, P.main, P.glow], { sway: 0.006 }); b.put(tube([[0, 0, 0], [0, l * 0.5, l * 0.05], [0, l * 0.95, l * 0.26]], k => l * 0.018 * (1.2 - k), 4, 5), P.glow, { p: [0, 0, -0.002], glow: 0.7, sway: 0.006 }); break;
    case 'flame': b.put(tube(S, k => l * 0.17 * Math.sin(Math.PI * (0.1 + k * 0.6)), 6, 6), [P.main, P.accent], { sway: 0.004 }); for (const [a, k] of [[0, 1], [0.5, 0.7], [-0.5, 0.66]]) b.put(flameG(l * 0.75 * k, l * 0.17 * k), [P.glow, mix(P.glow, '#fff', 0.55)], { p: [a * l * 0.1, l * 0.55, l * 0.05], r: [0.1, 0, -a * 0.8], glow: 1, sway: -0.01 }); break;
    case 'lizard': b.put(tube(S, k => l * 0.12 * (1 - k * 0.93), 6, 8, { flat: true }), [P.main, P.accent]); break;
    case 'fish': b.put(tube([[0, 0, 0], [0, l * 0.5, 0]], k => l * 0.1 * (1 - k * 0.6), 6, 3), P.main); b.pair(() => b.put(sheet((u, v) => { const a = 0.15 + u * 0.75, R = l * (0.42 + 0.34 * Math.sin(u * 2.6)) * v; return [Math.sin(a) * R, l * 0.4 + Math.cos(a) * R, Math.sin(v * 3 + u * 2) * l * 0.04]; }, 4, 4), [P.main, P.accent, P.belly], { sway: 0.006 })); break;
    case 'scorpion': for (let i = 0; i < 5; i++) { const a = i * 0.42, y = l * (Math.sin(a) * 0.62), z = l * ((1 - Math.cos(a)) * 0.55); b.put(sph(l * (0.12 - i * 0.012), l * 0.1, l * (0.12 - i * 0.012), 7, 5), i % 2 ? P.main : P.belly, { p: [0, y, z], r: [a, 0, 0] }); } b.put(cone(l * 0.07, l * 0.34, 5), [P.dark, P.glow], { p: [0, l * 0.6, l * 0.68], r: [2.1, 0, 0], glow: 0.4 }); break;
    case 'lantern': b.put(tube(S, k => l * 0.06 * (1 - k * 0.55), 6, 8), [P.main, P.dark], { sway: 0.003 }); b.at([0, l * 0.98, l * 0.24], undefined, undefined, () => lamp(b, P, l * 0.24)); break;
    case 'nine': for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.27, k = 1 - Math.abs(i - 4) * 0.05; b.at([0, 0, -Math.abs(i - 4) * l * 0.02], [0, 0, a], undefined, () => b.put(tube([[0, 0, 0], [0, l * 0.4 * k, l * 0.1], [0, l * 0.75 * k, 0], [0, l * k, l * 0.16]], q => l * 0.075 * Math.sin(Math.PI * Math.min(1, 0.1 + q * 0.9)) ** 0.7, 5, 7), [P.main, P.accent, P.glow], { glow: 0.25, sway: 0.006 })); } break;
    case 'feather': for (let i = -2; i <= 2; i++) b.put(featherG(l * (1 - Math.abs(i) * 0.09), l * 0.2, 0.12), [P.main, P.main, P.accent], { p: [0, 0, -Math.abs(i) * 0.004], r: [0, 0, -i * 0.24], sway: 0.003 }); break;
    case 'long': for (let i = -1; i <= 1; i++) { b.put(sheet((u, v) => [(u - 0.5) * l * 0.1 * Math.sin(0.3 + v * 2.6) + i * v * l * 0.22, l * v * 1.1, Math.sin(v * 3) * l * 0.12], 2, 8), [P.main, P.accent, P.glow], { sway: 0.008 }); b.put(sph(l * 0.075, l * 0.11, l * 0.02, 8, 5), [P.glow, P.accent], { p: [i * l * 0.22, l * 1.08, Math.sin(3) * l * 0.12], glow: 0.7, sway: 0.008 }); } break;
    case 'cloud': for (const [x, y, z, r] of [[0, 0.18, 0, 0.17], [0.1, 0.38, 0.05, 0.2], [-0.09, 0.52, 0.02, 0.19], [0.04, 0.74, 0.08, 0.16], [0, 0.93, 0.16, 0.1]]) b.put(sph(r * l, r * l * 0.92, r * l, 8, 6), [mix(P.main, P.accent, 0.25), P.pale], { p: [x * l, y * l, z * l], sway: 0.003 }); break;
    case 'spike': b.put(tube(S, k => l * 0.11 * (1 - k * 0.9), 6, 8, { flat: true }), [P.main, P.dark]); for (let i = 0; i < 4; i++) b.put(cone(l * 0.045, l * 0.2, 4), [P.belly, P.glow], { p: [0, l * (0.22 + i * 0.2), l * (0.02 + 0.03 * i)], r: [-1.1, 0, 0] }); break;
    case 'ribbon': for (const s of [-1, 1]) b.put(sheet((u, v) => [(u - 0.5) * l * 0.13 * (1.1 - v * 0.6) + s * l * 0.12 * Math.sin(v * 2.2), l * v * 1.1, Math.sin(v * 5 + s) * l * 0.09], 2, 9), [P.main, P.accent, P.glow], { sway: 0.008 }); break;
    default: tassel(b, P, l);
  }
}
/** 剑穗/流苏：沿 +y */
export function tassel(b: Rig, P: Pal, l: number, c = P.accent) { b.put(tube([[0, 0, 0], [0, l * 0.35, 0]], l * 0.02, 4, 2), GOLD); b.put(sph(l * 0.075, l * 0.075, l * 0.075, 7, 5), P.glow, { p: [0, l * 0.36, 0], glow: 0.4 }); b.put(cyl(l * 0.1, l * 0.05, l * 0.58, 7), [c, mix(c, P.deep, 0.35)], { p: [0, l * 0.42, 0], sway: 0.005 }); }
export function lamp(b: Rig, P: Pal, r: number) { b.put(sph(r * 0.72, r * 0.8, r * 0.72, 10, 7), [P.glow, mix(P.glow, '#fff', 0.45), P.glow], { glow: 1 }); for (const s of [-1, 1]) b.put(cyl(r * 0.42, r * 0.42, r * 0.16, 8), GOLD, { p: [0, s * r * 0.74 - r * 0.08, 0] }); for (let i = 0; i < 6; i++) b.put(tor(r * 0.78, r * 0.03, 3, 10, Math.PI), P.dark, { r: [0, i * TAU / 6, Math.PI / 2 * 3] }); }
export function bell(b: Rig, P: Pal, r: number) { b.put(sph(r, r * 0.95, r, 10, 7), [mix(GOLD, '#8a5a20', 0.35), GOLD, '#fff0b8']); b.put(box(r * 0.22, r * 0.9, r * 0.2, 0.001), INK, { p: [0, -r * 0.55, r * 0.72], r: [0.65, 0, 0] }); b.put(tor(r * 1.0, r * 0.1, 4, 14), mix(GOLD, '#8a5a20', 0.3), { r: [Math.PI / 2, 0, 0] }); b.put(tor(r * 0.26, r * 0.08, 4, 8), GOLD, { p: [0, r * 1.05, 0] }); }

// ───────── 背饰 ─────────
export function back(b: Rig, P: Pal, r: number, t = P.f.back, seed = P.seed) {
  const rnd = (i: number) => { const x = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return x - Math.floor(x); };
  switch (t) {
    case 'moss': for (let i = 0; i < 6; i++) { const a = i * 1.05, k = i ? 0.55 : 0; b.put(sph(r * (0.34 + rnd(i) * 0.2), r * 0.24, r * (0.34 + rnd(i) * 0.2), 7, 4), [mix(P.main, '#2f5a2a', 0.45), mix(P.main, P.glow, 0.4)], { p: [Math.cos(a) * r * k, r * 0.05, Math.sin(a) * r * k] }); } for (let i = 0; i < 3; i++) b.at([Math.cos(i * 2.2) * r * 0.4, r * 0.24, Math.sin(i * 2.2) * r * 0.4], [0.3 * Math.sin(i), i, 0.2], undefined, () => flower(b, P, r * 0.24)); break;
    case 'flowers': for (let i = 0; i < 4; i++) b.at([Math.cos(i * 1.7) * r * 0.45 * (i ? 1 : 0), r * 0.08, Math.sin(i * 1.7) * r * 0.45 * (i ? 1 : 0)], [0.5 * Math.cos(i * 2.6), i, 0.4 * Math.sin(i * 2)], undefined, () => flower(b, P, r * (0.44 - i * 0.05))); break;
    case 'spikes': for (let i = 0; i < 3; i++) b.put(cone(r * 0.2, r * (1.1 - i * 0.22), 5), [P.main, P.belly], { p: [0, 0, (i - 1) * r * 0.5], r: [-0.4, 0, 0], flat: true }); break;
    case 'crystal': case 'ice': for (let i = 0; i < 5; i++) { const a = i * 1.32; b.put(crystalG(r * (i ? 0.6 + rnd(i) * 0.45 : 1.25), r * 0.2, 5), t === 'ice' ? [mix(P.main, P.glow, 0.4), P.glow, '#ffffff'] : [P.main, P.glow, '#ffffff'], { p: [Math.cos(a) * r * 0.3 * (i ? 1 : 0), -r * 0.08, Math.sin(a) * r * 0.3 * (i ? 1 : 0)], r: [Math.sin(a) * 0.55 * (i ? 1 : 0), 0, -Math.cos(a) * 0.55 * (i ? 1 : 0)], glow: 0.35 }); } break;
    case 'volcano': b.put(cyl(r * 0.36, r * 0.85, r * 0.85, 8), [P.dark, mix(P.dark, P.accent, 0.4)], { flat: true }); b.put(cyl(r * 0.3, r * 0.34, r * 0.06, 8), P.glow, { p: [0, r * 0.83, 0], glow: 1.3 }); for (let i = 0; i < 3; i++) b.put(tube([[Math.cos(i * 2.1) * r * 0.36, r * 0.84, Math.sin(i * 2.1) * r * 0.36], [Math.cos(i * 2.1 + 0.2) * r * 0.62, r * 0.42, Math.sin(i * 2.1 + 0.2) * r * 0.62], [Math.cos(i * 2.1) * r * 0.86, r * 0.02, Math.sin(i * 2.1) * r * 0.86]], k => r * 0.07 * (1.2 - k), 4, 4), P.glow, { glow: 1.1 }); b.mote({ kind: 'flame', n: 5, at: [0, r * 0.95, 0], ext: [r * 0.15, 0.01, r * 0.15], size: r * 2.6 + 0.4, c: P.accent, c2: P.glow }); break;
    case 'coral': for (let i = 0; i < 4; i++) { const a = i * 1.7, c = i % 2 ? P.accent : mix(P.accent, P.glow, 0.45), k = 0.9 - i * 0.12; b.put(tube([[0, 0, 0], [Math.cos(a) * r * 0.22, r * 0.45 * k, Math.sin(a) * r * 0.22], [Math.cos(a) * r * 0.5, r * 1.1 * k, Math.sin(a) * r * 0.5]], q => r * 0.12 * (1.15 - q * 0.5), 5, 4), [mix(c, P.deep, 0.3), c]); b.put(tube([[Math.cos(a) * r * 0.25, r * 0.5 * k, Math.sin(a) * r * 0.25], [Math.cos(a + 0.9) * r * 0.5, r * 0.85 * k, Math.sin(a + 0.9) * r * 0.5]], r * 0.075, 5, 2), c); b.put(sph(r * 0.1), mix(c, '#fff', 0.4), { p: [Math.cos(a) * r * 0.5, r * 1.1 * k, Math.sin(a) * r * 0.5], glow: 0.3 }); } break;
    case 'gear': b.bone('spinY1#' + b.bones.length, [0, r * 0.25, 0], undefined, () => { b.put(gearG(r * 0.95, 9, r * 0.28), [mix(P.trim, '#6b4a20', 0.4), P.trim], { r: [Math.PI / 2, 0, 0], flat: true }); b.put(oct(r * 0.26), P.glow, { glow: 0.9 }); }); break;
    case 'shell': b.put(dome(r, r * 0.62, r, Math.PI / 2, 10, 4), [P.dark, P.main, mix(P.main, P.belly, 0.4)], { flat: true }); for (let i = 0; i < 6; i++) b.put(tube([[Math.cos(i * TAU / 6) * r * 1.0, r * 0.03, Math.sin(i * TAU / 6) * r * 1.0], [Math.cos(i * TAU / 6) * r * 0.75, r * 0.45, Math.sin(i * TAU / 6) * r * 0.75], [0, r * 0.64, 0]], r * 0.045, 4, 4), P.accent); break;
    case 'stone': for (let i = 0; i < 4; i++) b.put(rockG(r * (0.62 - i * 0.09), i + seed, 1), [mix(P.accent, '#30303a', 0.35), mix(P.accent, '#ffffff', 0.18)], { p: [Math.cos(i * 1.9) * r * 0.42, r * 0.12, Math.sin(i * 1.9) * r * 0.42], flat: true, s: [1, 0.75, 1] }); break;
    case 'mushroom': for (let i = 0; i < 3; i++) b.at([Math.cos(i * 2.1) * r * 0.42, 0, Math.sin(i * 2.1) * r * 0.42], [Math.sin(i * 2) * 0.35, 0, -Math.cos(i * 2) * 0.35], undefined, () => shroom(b, P, r * (0.95 - i * 0.2))); break;
    case 'stars': for (let i = 0; i < 4; i++) b.put(starG(r * (0.42 - i * 0.06), r * 0.12), [P.accent, P.glow], { p: [Math.cos(i * 1.6) * r * 0.55 * (i ? 1 : 0), r * 0.2 + i * r * 0.1, Math.sin(i * 1.6) * r * 0.55 * (i ? 1 : 0)], r: [-Math.PI / 2 + 0.3, 0, i], glow: 0.9 }); break;
    default: break;
  }
}
export function flower(b: Rig, P: Pal, r: number, c = P.sp.element === 'wood' && P.id !== 'mossbun' ? mix(P.glow, '#ffffff', 0.35) : P.id === 'leafox' ? P.glow : P.accent) { for (let i = 0; i < 5; i++) b.put(leafG(r, r * 0.8, 0.05, 0.5, 0.85, 3), [mix(c, P.glow, 0.3), c, mix(c, '#fff', 0.4)], { r: [1.05, i * TAU / 5, 0, ] as V3, sway: 0.002 }); b.put(sph(r * 0.24, r * 0.18, r * 0.24, 7, 5), '#ffd65a', { p: [0, r * 0.14, 0], glow: 0.35 }); }
export function shroom(b: Rig, P: Pal, h: number, cap = P.accent) { b.put(tube([[0, 0, 0], [0, h * 0.35, h * 0.04], [0, h * 0.65, 0]], k => h * (0.14 - k * 0.04), 7, 4), [P.belly, mix(P.belly, P.glow, 0.3)]); b.put(dome(h * 0.46, h * 0.36, h * 0.46, 1.75, 10, 5), [mix(cap, P.deep, 0.2), cap, mix(cap, P.glow, 0.3)], { p: [0, h * 0.58, 0] }); b.put(cyl(h * 0.4, h * 0.12, h * 0.05, 10), P.glow, { p: [0, h * 0.55, 0], glow: 0.8 }); for (let i = 0; i < 5; i++) { const a = i * 1.35, e = 0.5 + (i % 2) * 0.4; b.put(sph(h * 0.07, h * 0.03, h * 0.07, 6, 4), P.glow, { p: [Math.sin(e) * Math.cos(a) * h * 0.45, h * 0.58 + Math.cos(e) * h * 0.36, Math.sin(e) * Math.sin(a) * h * 0.45], r: [Math.sin(a) * e, 0, -Math.cos(a) * e], glow: 0.8 }); } }
export const starG = (r: number, d: number, n = 5, k = 0.5) => ext(Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU + Math.PI / 2, q = i % 2 ? r * k : r; return [Math.cos(a) * q, Math.sin(a) * q] as [number, number]; }), d, d * 0.4);

// ───────── 纹样（xy 平面，朝 +z，w×h 区域居中） ─────────
export function mark(b: Rig, P: Pal, w: number, h: number, t = P.f.mark ?? 'rune', c = P.glow, glow = 0.8) {
  const line = (pts: [number, number][], th = 0.05) => b.put(tube(pts.map(p => [p[0] * w, p[1] * h, 0] as V3), Math.min(w, h) * th, 4, (pts.length - 1) * 2), c, { glow, s: [1, 1, 0.5] });
  const seg = (x0: number, y0: number, x1: number, y1: number, th = 0.045) => { const a = Math.atan2((y1 - y0) * h, (x1 - x0) * w), l = Math.hypot((x1 - x0) * w, (y1 - y0) * h), q = Math.min(w, h) * th * 2; b.put(slab(l + q, q, q * 0.5), c, { p: [(x0 + x1) / 2 * w, (y0 + y1) / 2 * h, 0], r: [0, 0, a], glow }); };
  switch (t) {
    case 'stripes': for (let i = 0; i < 3; i++) b.put(leafG(w * 0.95, h * 0.2, 0, 0, 0.8, 3), c, { p: [-w * 0.48, (i - 1) * h * 0.32 - h * 0.05, 0], r: [0, 0, -Math.PI / 2 + 0.25], glow }); break;
    case 'spots': for (let i = 0; i < 6; i++) b.put(disc(Math.min(w, h) * (0.16 - i * 0.015), 9), c, { p: [Math.cos(i * 2.4) * w * 0.32 * Math.sqrt(i / 5), Math.sin(i * 2.4) * h * 0.42 * Math.sqrt(i / 5), 0.0005], glow }); break;
    case 'stars': { const p: [number, number][] = [[-0.38, -0.42], [-0.1, -0.2], [0.24, -0.3], [0.36, 0.06], [0.04, 0.2], [-0.22, 0.42]]; for (let i = 0; i < 5; i++) seg(...p[i], ...p[i + 1], 0.014); for (const q of p) b.put(starG(Math.min(w, h) * 0.12, 0.002, 4, 0.4), c, { p: [q[0] * w, q[1] * h, 0.001], glow: glow * 1.2 }); break; }
    case 'circuit': seg(-0.4, -0.5, -0.4, 0.1); seg(-0.4, 0.1, 0, 0.3); seg(0, 0.3, 0, 0.5); seg(0.35, -0.5, 0.35, -0.1); seg(0.35, -0.1, 0.1, 0.05); seg(-0.05, -0.5, -0.05, -0.15); for (const q of [[0, 0.5], [0.1, 0.05], [-0.05, -0.15]]) b.put(disc(Math.min(w, h) * 0.1, 8), c, { p: [q[0] * w, q[1] * h, 0.001], glow }); break;
    case 'swirl': line(Array.from({ length: 11 }, (_, i) => { const a = i * 0.85, r = 0.46 * (1 - i / 12.5); return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; }), 0.06); break;
    case 'taotie': b.pair(() => { seg(0.05, 0.4, 0.42, 0.4, 0.05); seg(0.42, 0.4, 0.42, 0.1, 0.05); seg(0.42, 0.1, 0.2, 0.1, 0.05); seg(0.2, 0.1, 0.2, 0.24, 0.05); seg(0.08, -0.1, 0.4, -0.1, 0.05); seg(0.4, -0.1, 0.4, -0.42, 0.05); seg(0.4, -0.42, 0.18, -0.42, 0.05); seg(0.18, -0.42, 0.18, -0.26, 0.05); }); break;
    default: seg(0, -0.5, 0, 0.5); seg(-0.36, 0.28, 0.36, 0.28); seg(-0.36, 0.28, -0.36, -0.05); seg(0.36, 0.28, 0.36, -0.05); seg(-0.36, -0.05, 0.36, -0.05); seg(-0.28, -0.34, 0.28, -0.34);
  }
}
/** 镶座眼：金圈 + 眼 */
export function crestEye(b: Rig, P: Pal, r: number, o: { lid?: string; c?: string; brow?: number } = {}) { b.put(tor(r * 1.2, r * 0.2, 5, 14), P.trim); eye(b, P, r, { brow: 0, ...o }); }
/** 光环粒子：features aura -> 粒子 */
export const AURA: Record<string, MoteKind> = { flame: 'flame', leaves: 'leaves', snow: 'snow', sparks: 'sparks', bubbles: 'bubbles', souls: 'souls', dust: 'dust', petals: 'petals', stars: 'stars', shadow: 'shadow', gears: 'gears', water: 'water' };
export const EL: Record<string, MoteKind> = { fire: 'flame', water: 'water', ice: 'snow', thunder: 'sparks', wind: 'glow', wood: 'leaves', rock: 'dust', shadow: 'shadow', light: 'stars' };
export function aura(b: Rig, P: Pal, at: V3, e: V3, n = 7, size = 1) { const k = AURA[P.f.aura] ?? EL[P.sp.element]; b.mote({ kind: k, n: k === 'shadow' || k === 'dust' ? Math.ceil(n * 0.6) : k === 'gears' || k === 'souls' ? Math.ceil(n * 0.5) : n, at, ext: e, size, c: k === 'flame' ? P.accent : k === 'shadow' ? mix(P.main, P.accent, 0.3) : k === 'dust' ? mix(P.main, P.belly, 0.6) : k === 'leaves' ? P.main : k === 'gears' ? P.trim : k === 'petals' ? P.main : undefined, c2: k === 'leaves' ? P.glow : k === 'petals' ? P.belly : undefined }); }
export { INK, GOLD, gx, blade, hslHex, ico, ringPts };
