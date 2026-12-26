// 小船三条：舢板、乌篷、不系舟。大船见 ships2.ts。坐标：原点在水线中心，船头 -z，单位米。
import * as THREE from 'three';
import type { RGB } from '../../core/types';
import { Hull, prof, round } from './hull';
import { K, Mesher, circ, curve, lerp3, mulc, paint, rect, xf, type Paint, type V3 } from './mesh';
import { COL, MT, PK, RP, WD, anchor, basket, bitt, coil, jar, oar } from './parts';
import { leafSail, pennant, type SailDef } from './sails';

export type RopeEnd = V3 | { s: number; u: number; v: number };
export interface Rope { a: RopeEnd; b: RopeEnd; sag?: number; r?: number; c?: RGB }
export interface Mover { kind: 'rudder' | 'oarL' | 'oarR' | 'scull'; m: Mesher; /** 转轴 */ p: V3; /** 手握处（局部坐标） */ grip?: V3 }
export interface ShipModel {
  hull: Hull; m: Mesher; sails: SailDef[]; ropes: Rope[]; movers: Mover[];
  /** 灯笼挂点；w 为照明权重，0 表示只发光不照亮甲板 */
  lamps: { p: V3; s: number; w: number; /** 有则自此处立一根铁钩灯杆 */ post?: V3 }[]; lampShape: 0 | 1 | 2; lampCol?: RGB;
  helm: { p: V3; kind: 'oars' | 'scull' | 'tiller' | 'none' }; rack: { p: V3; d: V3 };
  /** 改装件的安装位：撞角（船首水线）、鱼叉炮、集鱼灯、两舷绑鱼点 */
  fix: { ram: V3; gun: V3; lamp: V3; tie: V3 }; ao: { cell: number; dist: number; yMax: number };
  /** 船尾彩绘：贴在尾板上 */
  stern?: { s0: number; s1: number };
  /** 换漆时被替换的本色 */
  accent: RGB[];
}
/** 在外板上钉一块补丁 */
export const patchOn = (m: Mesher, h: Hull, t0: number, t1: number, s0: number, s1: number, p: Paint, off = 0.014, side = 1) => { m.use(p); m.with(new THREE.Matrix4().makeScale(side, 1, 1), () => { m.grid(6, 2, (u, v) => { const q = h.P(t0 + (t1 - t0) * u, s0 + (s1 - s0) * v); return [q[0] + off, q[1], q[2]]; }, { flip: true, uv: (u, v) => [u * 1.3, v * 2] }); }); };

export function skiff(det: number): ShipModel {
  const h = new Hull({
    len: 5, th: 0.034, planks: 8, nt: Math.round(30 * det),
    beam: prof([[0, 0.27], [0.12, 0.46], [0.3, 0.665], [0.55, 0.75], [0.8, 0.68], [1, 0.5]]), sheer: prof([[0, 1.0], [0.12, 0.8], [0.3, 0.61], [0.55, 0.52], [0.8, 0.58], [1, 0.78]]), keel: prof([[0, 0.64], [0.08, 0.33], [0.2, 0.0], [0.35, -0.16], [0.55, -0.2], [0.75, -0.14], [0.9, 0.12], [1, 0.36]]),
    sec: (s) => (s < 0.375 ? [(s / 0.375) * 0.76, (s / 0.375) * 0.05] : [0.76 + ((s - 0.375) / 0.625) * 0.24, 0.05 + ((s - 0.375) / 0.625) * 0.95]),
  });
  const m = new Mesher('skiff'), c = COL.honey; const warm: RGB = [0.225, 0.13, 0.064];
  h.shell(m, (j) => (j === 7 ? PK(COL.teal, 0, 0.62, 0.8) : PK(j < 3 ? mulc(c, 0.62) : j % 2 ? warm : mulc(c, 0.95), 0, 0.8)), PK(mulc(c, 0.92), 0, 0.84));
  h.rail(m, 0.072, 0.05, WD([0.115, 0.066, 0.036], 0.6)); patchOn(m, h, 0.62, 0.74, 0.56, 0.83, PK([0.3, 0.2, 0.11], 0.2, 0.8)); patchOn(m, h, 0.27, 0.35, 0.64, 0.86, PK([0.09, 0.13, 0.12], 0.2, 0.75, 0.6), 0.014, -1);
  for (const [t, e] of [[0, 0.1], [1, 0.07]] as const) { const y = h.h.sheer(t) + 0.02, b = h.h.beam(t) + e, z = h.z(t) + (t ? -0.03 : 0.04); m.use(WD(COL.dark, 0.55)); m.beam([-b, y, z], [b, y, z], 0.1, 0.085); m.use(paint(K.PLAIN, COL.cinnabar, 0.55)); for (const s of [-1, 1]) m.beam([s * b, y, z], [s * (b + 0.035), y, z], 0.104, 0.089); }
  // 前舱盖板（钓位）与舱壁
  h.deck(m, () => 0.35, 0.1, 0.43, PK([0.235, 0.155, 0.088], 0.135, 0.74), 0.008, Math.round(12 * det)); h.wall(m, 0.43, -0.12, 0.345, PK(mulc(c, 0.8), 0.14)); m.use(WD(COL.dark)); { const x = h.xAt(0.43, 0.33) - 0.02; m.beam([-x, 0.325, h.z(0.43) + 0.01], [x, 0.325, h.z(0.43) + 0.01], 0.05, 0.06); }
  for (const x of [-0.19, 0.19]) { m.use(WD(mulc(c, 0.55))); m.with(xf(x, 0.366, -1.62), () => m.box(0.035, 0.016, 0.42)); }
  // 活舱：舱里养着水，盖板掀开一半
  { const z0 = -0.27, z1 = 0.33, x = 0.4, y = 0.31; m.use(WD(mulc(c, 0.78))); for (const s of [-1, 1]) { m.beam([s * x, y - 0.17, z0], [s * x, y - 0.17, z1], 0.035, 0.34); } for (const z of [z0, z1]) m.beam([-x, y - 0.17, z], [x, y - 0.17, z], 0.035, 0.34); m.use(paint(K.PLAIN, [0.012, 0.045, 0.045], 0.05)); m.grid(2, 2, (u, v) => [(v - 0.5) * 2 * (x - 0.02), y - 0.09, z0 + (z1 - z0) * u], { tint: () => 1 }); m.use(PK([0.2, 0.13, 0.075], 0.12)); m.with(xf(0, y + 0.012, z0 + 0.15), () => m.grid(4, 6, (u, v) => [(v - 0.5) * 0.84, 0.012, (u - 0.5) * 0.28], { uv: (u, v) => [v * 0.8, u * 2.2 + 3] })); m.use(WD(mulc(c, 0.7))); m.with(xf(0, y + 0.006, z0 + 0.15), () => m.box(0.84, 0.022, 0.28)); m.with(xf(0, y + 0.035, z0 + 0.15), () => m.box(0.2, 0.03, 0.035)); }
  h.deck(m, () => -0.045, 0.44, 0.9, PK(mulc(c, 0.75), 0.15, 0.88), 0, Math.round(14 * det)); h.ribs(m, [0.475, 0.55, 0.63, 0.71, 0.79, 0.87], 0.042, 0.04, WD(mulc(c, 0.62)), -0.04);
  h.deck(m, () => 0.44, 0.885, 0.97, PK([0.2, 0.13, 0.072], 0.12), 0.004, 4, 5); h.wall(m, 0.885, 0.05, 0.43, PK(mulc(c, 0.75), 0.14));
  { const t = h.tz(0.7), x = h.xAt(t, 0.33) - 0.03; m.use(WD(mulc(c, 0.9))); m.beam([-x, 0.33, 0.7], [x, 0.33, 0.7], 0.2, 0.036); }
  // 桨桩、船灯竿
  m.both(() => { m.use(WD(COL.dark)); m.spar([[0.7, 0.42, 0.86], [0.725, 0.86, 0.86]], (t) => 0.03 - 0.008 * t, 7); m.use(RP); m.with(xf(0.722, 0.79, 0.86), () => m.lathe([[0.026, 0], [0.036, 0.02], [0.028, 0.04], [0.036, 0.06], [0.024, 0.08]], 8)); });
  m.use(WD(COL.bamboo, 0.5)); const pole = curve([[0.33, 0.45, 2.28], [0.35, 1.25, 2.36], [0.3, 1.9, 2.42], [0.16, 2.2, 2.56]], 10); m.spar(pole, (t) => 0.021 - 0.01 * t, 7); m.use(RP); m.with(xf(0.335, 0.72, 2.31), () => m.lathe([[0.022, 0], [0.032, 0.02], [0.024, 0.04], [0.032, 0.06], [0.022, 0.08]], 7));
  // 家当
  m.with(xf(0.36, 0.355, -1.38, 0, 0.6), () => basket(m, 0.16, 0.3, true)); m.with(xf(-0.02, 0.37, -1.78), () => coil(m, 0.15, 0.013, 4)); m.with(xf(-0.33, -0.03, 1.02, 0, 0.4), () => jar(m, 0.13, 0.27)); m.with(xf(0.0, 0.62, -2.05, 1.15, 0.5), () => anchor(m, 0.34));
  m.use(paint(K.STRAW, mulc(COL.straw, 0.8), 0.95)); m.with(xf(-0.12, 0.47, 2.0, 0, 0.3), () => m.ball(0.24, 0.07, 0.16, 12, 6, (d) => 1 + 0.12 * Math.sin(d[0] * 9 + d[2] * 7))); m.use(paint(K.PLAIN, [0.32, 0.17, 0.055], 0.38)); m.with(xf(0.55, 0.42, 1.52, 0, 0, 0.12), () => { m.lathe([[0, 0], [0.06, 0.012], [0.078, 0.06], [0.055, 0.115], [0.032, 0.135], [0.044, 0.17], [0.03, 0.205], [0.012, 0.23], [0, 0.235]], 12); m.use(paint(K.CLOTH, COL.cinnabar, 0.9)); m.with(xf(0, 0.127, 0), () => m.lathe([[0.03, 0], [0.04, 0.01], [0.03, 0.02]], 10)); });
  const mk = (l: number) => { const o = new Mesher('oar'); if (l < 0) o.with(new THREE.Matrix4().makeScale(-1, 1, 1), () => oar(o, 0.86, 2.05)); else oar(o, 0.86, 2.05); return o; };
  return {
    hull: h, m, sails: [pennant({ at: [0.3, 1.78, 2.42], len: 0.42, h: 0.2, tail: 0.95, col: COL.cinnabar })], movers: [{ kind: 'oarR', m: mk(1), p: [0.735, 0.85, 0.86], grip: [-0.84, 0, 0] }, { kind: 'oarL', m: mk(-1), p: [-0.735, 0.85, 0.86], grip: [0.84, 0, 0] }],
    ropes: [{ a: [0.2, 0.42, -1.72], b: [0.0, 0.7, -2.05], sag: 0.06, r: 0.012 }, { a: [0.33, 0.62, 2.29], b: [0.62, 0.52, 1.5], sag: 0.08, r: 0.007 }],
    lamps: [{ p: [0.14, 2.19, 2.57], s: 0.95, w: 1.5 }], lampShape: 1, helm: { p: [0, -0.03, 1.62], kind: 'oars' }, rack: { p: [-0.52, 0.42, -0.42], d: [-0.12, 0.9, -0.42] },
    fix: { ram: [0, 0.35, -2.35], gun: [0, 0.75, -2.1], lamp: [-0.45, 0.6, 1.9], tie: [0.78, 0.45, 0.2] }, ao: { cell: 0.05, dist: 0.6, yMax: 1.3 }, accent: [COL.teal],
  };
}

export function sunrunner(det: number): ShipModel {
  const h = new Hull({
    len: 8, th: 0.04, planks: 9, nt: Math.round(36 * det),
    beam: prof([[0, 0.15], [0.1, 0.44], [0.25, 0.82], [0.5, 1.1], [0.75, 1.0], [0.92, 0.62], [1, 0.34]]), sheer: prof([[0, 1.42], [0.08, 1.06], [0.2, 0.8], [0.5, 0.64], [0.8, 0.76], [0.93, 1.06], [1, 1.3]]), keel: prof([[0, 1.16], [0.06, 0.64], [0.15, 0.1], [0.3, -0.3], [0.5, -0.38], [0.7, -0.32], [0.86, 0.02], [0.95, 0.6], [1, 1.0]]),
    sec: round(() => 0.62, (t) => 0.95 + 0.4 * Math.abs(t - 0.5)),
  });
  const m = new Mesher('sunrunner'), blk: RGB = [0.03, 0.026, 0.023], wood: RGB = [0.105, 0.064, 0.038];
  h.shell(m, (j) => PK(j === 7 ? [0.034, 0.03, 0.027] : blk, 0, 0.44, 0.62), PK(wood, 0, 0.75)); h.rail(m, 0.085, 0.055, WD([0.05, 0.03, 0.02], 0.42, 0.4)); h.rail(m, 0.03, 0.035, paint(K.PLAIN, COL.cinnabar, 0.5), { s: 0.93, out: 0.008, dy: 0 });
  for (const t of [0, 1]) { const y = h.h.sheer(t), b = h.h.beam(t) + 0.05, z = h.z(t) + (t ? -0.03 : 0.03); m.use(WD(COL.dark, 0.5)); m.beam([-b, y, z], [b, y, z], 0.11, 0.1); m.use(MT(COL.gold, 0.35)); for (const s of [-1, 1]) m.beam([s * b, y, z], [s * (b + 0.02), y, z], 0.115, 0.105); }
  const dk = PK([0.17, 0.108, 0.064], 0.13, 0.7); h.deck(m, () => 0.55, 0.125, 0.355, dk, 0.012, Math.round(10 * det)); h.wall(m, 0.355, -0.1, 0.545, PK(wood, 0.14)); h.deck(m, () => 0.05, 0.355, 0.77, PK(mulc(COL.honey, 0.8), 0.16), 0, Math.round(12 * det)); h.wall(m, 0.77, 0.05, 0.595, PK(wood, 0.14)); h.deck(m, () => 0.6, 0.77, 0.945, dk, 0.01, 7); h.ribs(m, [0.4, 0.47, 0.54, 0.61, 0.68, 0.74], 0.045, 0.04, WD(mulc(wood, 0.8)), 0.06, 0.96);
  for (const t of [0.3, 0.355, 0.77]) { const y = t > 0.5 ? 0.615 : 0.565, x = h.xAt(t, y) - 0.03; m.use(WD(COL.dark)); m.beam([-x, y, h.z(t)], [x, y, h.z(t)], 0.06, 0.05); }
  // 活舱口（钓位后侧）
  m.use(WD(COL.dark)); for (const [x, z] of [[-0.31, -1.72], [0.31, -1.72]] as const) m.with(xf(x, 0.585, z), () => m.box(0.03, 0.05, 0.4)); m.use(paint(K.PLAIN, [0.01, 0.04, 0.042], 0.05)); m.with(xf(0, 0.572, -1.72), () => m.grid(1, 1, (u, v) => [(v - 0.5) * 0.6, 0, (u - 0.5) * 0.38])); m.use(WD(mulc(COL.honey, 0.7))); m.with(xf(0.02, 0.6, -1.56, 0.06), () => m.box(0.66, 0.025, 0.2));
  // 篾篷三段，中段压着前后两段
  const canopy = (z0: number, z1: number, H: number, w: number, col: RGB) => {
    const n = Math.round(14 * det), f = (off: number) => (u: number, v: number): V3 => { const z = z0 + (z1 - z0) * u, a = v * Math.PI, t = h.tz(z), R = Math.min(w, h.h.beam(t) - 0.02) - off, y0 = h.h.sheer(t) + 0.03; return [R * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.82), y0 + (H - off) * Math.pow(Math.sin(a), 0.78), z]; };
    m.use(paint(K.WEAVE, col, 0.42)); m.grid(4, n, f(0), { flip: true, uv: (u, v) => [u * (z1 - z0), v * 3.1], tint: (_, v) => 0.72 + 0.45 * Math.sin(v * Math.PI) }); m.use(paint(K.WEAVE, [0.15, 0.105, 0.05], 0.75)); m.grid(4, n, f(0.035), { uv: (u, v) => [u * (z1 - z0), v * 3.1], tint: () => 0.75 });
    m.use(WD(mulc(COL.bamboo, 0.52), 0.5)); for (const u of [0, 1]) m.sweep(Array.from({ length: n + 1 }, (_, i) => f(0.015)(u, i / n)), rect(0.05, 0.06), { up: [0, 0, 1] }); m.use(WD(mulc(COL.bamboo, 0.42), 0.5)); for (const v of [0.16, 0.33, 0.5, 0.67, 0.84]) m.spar([f(-0.012)(0, v), f(-0.012)(1, v)], 0.014, 5); m.use(paint(K.ROPE, [0.09, 0.06, 0.035], 0.9)); for (const v of [0.16, 0.33, 0.5, 0.67, 0.84]) for (const u of [0.06, 0.94]) { const p = f(-0.012)(u, v); m.with(xf(...p), () => m.box(0.042, 0.042, 0.05, 0.012)); }
  };
  canopy(-1.28, -0.1, 0.98, 0.96, [0.034, 0.03, 0.026]); canopy(1.12, 2.12, 0.98, 0.94, [0.038, 0.032, 0.026]); canopy(-0.24, 1.26, 1.07, 1.02, [0.045, 0.037, 0.029]);
  // 舱里：草席、矮几、红泥小火炉、被褥
  m.use(paint(K.STRAW, [0.3, 0.24, 0.1], 0.9)); m.with(xf(0, 0.075, 0.55), () => m.box(1.1, 0.03, 1.7)); m.use(WD(COL.dark, 0.4, 0.3)); m.with(xf(0, 0.3, -0.35), () => { m.box(0.52, 0.03, 0.36); for (const x of [-0.2, 0.2]) for (const z of [-0.13, 0.13]) m.beam([x, -0.2, z], [x, 0, z], 0.035, 0.035); }); m.use(paint(K.CLOTH, COL.teal, 0.92)); m.with(xf(0.1, 0.17, 1.2), () => m.ball(0.42, 0.11, 0.3, 12, 6)); m.use(paint(K.PLAIN, COL.clay, 0.75)); m.with(xf(-0.46, 0.07, -0.75), () => { m.lathe([[0.1, 0], [0.13, 0.02], [0.14, 0.16], [0.125, 0.18], [0.1, 0.17], [0.09, 0.1]], 12); m.use(paint(K.GLOW, [0.9, 0.22, 0.04], 1, 1, 0.12)); m.with(xf(0, 0.12, 0), () => m.lathe([[0.1, 0], [0, 0.02]], 8)); m.use(paint(K.PLAIN, [0.05, 0.05, 0.052], 0.5)); m.with(xf(0, 0.18, 0), () => m.lathe([[0.06, 0], [0.1, 0.04], [0.095, 0.1], [0.04, 0.13], [0.02, 0.15], [0, 0.155]], 12)); });
  // 篷侧挂竹篙，船头船尾的杂物
  m.use(WD(COL.bamboo, 0.48)); const px = -(h.h.beam(0.45) + 0.04); m.spar([[px, 1.02, -2.9], [px - 0.02, 0.98, 0], [px, 1.0, 3.0]], (t) => 0.026 - 0.008 * t, 7); m.use(RP); for (const z of [-1.1, 1.6]) m.with(xf(px, 0.99, z), () => m.box(0.07, 0.07, 0.035, 0.015));
  m.with(xf(0.4, 0.57, -2.92, 0, 0.8), () => basket(m, 0.17, 0.32, true)); m.with(xf(-0.36, 0.575, -2.95), () => coil(m, 0.17, 0.015, 4)); m.with(xf(-0.42, 0.62, 2.45, 0, 0.3), () => jar(m, 0.17, 0.36)); m.with(xf(-0.6, 0.62, 2.95), () => basket(m, 0.12, 0.2)); m.with(xf(0, 0.59, -3.12), () => bitt(m, 0.24, 0.07)); m.with(xf(0, 1.28, -3.86, 0.2), () => anchor(m, 0.42));
  m.use(WD(COL.dark)); m.spar([[0, 0.8, 3.7], [0, 1.24, 3.7]], 0.035, 7); m.use(MT(COL.iron, 0.5)); m.with(xf(0, 1.24, 3.7), () => m.ball(0.032, 0.032, 0.032, 8, 6));
  const sc = new Mesher('scull'); sc.use(WD([0.15, 0.09, 0.05], 0.6)); sc.spar(curve([[0, 0.12, -1.25], [0, 0.02, 0], [0, -0.16, 2.0]], 8), (t) => 0.034 - 0.004 * t, 8); sc.grid(6, 8, (u, v) => { const a = v * 6.2832, w = 0.095 * Math.min(1, 0.35 + u * 1.6); return [Math.cos(a) * w, -0.12 - 0.34 * u + Math.sin(a) * 0.022, 1.7 + 1.9 * u]; }, { wrapV: true, uv: (u, v) => [u * 2, v * 0.3] }); sc.use(RP); sc.rope([[0, 0.028, -0.06], [0, 0.012, 0.06]], 0.047, 7);
  return {
    hull: h, m, sails: [], movers: [{ kind: 'scull', m: sc, p: [0, 1.3, 3.7], grip: [0, 0.12, -1.18] }], ropes: [{ a: [0, 1.4, 2.56], b: [0.12, 0.62, 2.9], sag: 0.05, r: 0.01 }, { a: [0, 0.75, -3.12], b: [0, 1.3, -3.86], sag: 0.05, r: 0.013 }],
    lamps: [{ p: [0, 1.67, -1.32], s: 0.95, w: 1.6 }, { p: [0.0, 1.68, 0.1], s: 0.7, w: 0.9 }, { p: [0.3, 1.72, 2.2], s: 0.8, w: 1 }], lampShape: 0, helm: { p: [0.42, 0.61, 2.62], kind: 'scull' }, rack: { p: [-0.68, 0.62, -1.6], d: [-0.12, 0.9, -0.42] },
    fix: { ram: [0, 0.4, -3.75], gun: [0, 0.86, -3.45], lamp: [0.75, 0.75, 2.4], tie: [1.14, 0.55, 0.3] }, ao: { cell: 0.06, dist: 0.85, yMax: 3 }, accent: [COL.cinnabar],
  };
}

/** 不系舟：一片叶，一弯月 */
export function weightless(det: number): ShipModel {
  const h = new Hull({
    len: 9, th: 0.026, planks: 6, nt: Math.round(48 * det), ends: [false, false],
    beam: prof([[0, 0.012], [0.06, 0.2], [0.18, 0.6], [0.36, 0.93], [0.52, 1], [0.7, 0.86], [0.86, 0.5], [0.96, 0.16], [1, 0.012]]), sheer: prof([[0, 2.05], [0.06, 1.42], [0.15, 0.98], [0.3, 0.74], [0.5, 0.66], [0.72, 0.78], [0.87, 1.12], [0.95, 1.52], [1, 1.95]]), keel: prof([[0, 2.02], [0.045, 1.3], [0.1, 0.66], [0.18, 0.18], [0.3, -0.16], [0.5, -0.32], [0.7, -0.16], [0.82, 0.24], [0.9, 0.74], [0.96, 1.36], [1, 1.92]]),
    sec: round((t) => 0.85 + 0.35 * Math.abs(t * 2 - 1), () => 1.25), rake: (t, y) => (1 - y) * 0.25 * (Math.exp(-t * 14) - Math.exp(-(1 - t) * 14)),
  });
  const m = new Mesher('buxi'), pale: RGB = [0.42, 0.4, 0.335], vein: RGB = [0.24, 0.72, 0.68]; const skin = paint(K.WOOD, pale, 0.34, 0.35);
  const tu = (u: number) => u - 0.075 * Math.sin(u * Math.PI * 2);
  m.both(() => { m.use(skin); m.grid(h.h.nt, Math.round(12 * det), (u, v) => h.P(tu(u), v), { flip: true, uv: (u, v) => [u * 9, v * 1.4], tint: (u, v) => 0.62 + 0.42 * v }); m.use(paint(K.WOOD, [0.34, 0.3, 0.22], 0.5)); m.grid(h.h.nt, 5, (u, v) => h.P(tu(u), 0.25 + 0.75 * v, h.h.th), { uv: (u, v) => [u * 9, v] }); });
  const dy = prof([[0, 1.85], [0.07, 1.12], [0.189, 0.6], [0.36, 0.49], [0.55, 0.46], [0.75, 0.58], [0.88, 0.98], [1, 1.8]]); h.deck(m, dy, 0.035, 0.965, PK([0.36, 0.31, 0.22], 0.12, 0.5), 0.02, Math.round(34 * det), 8, 0.01);
  h.rail(m, 0.034, 0.05, WD([0.44, 0.41, 0.33], 0.3, 0.3), { n: 60 });
  // 叶脉：甲板上一道中脉、斜出侧脉，外壳上也有
  const g = paint(K.GLOW, vein, 0.6, 1, 0.105), g2 = paint(K.GLOW, vein, 0.6, 1, 0.06), rib = (a: V3, b: V3, w: number, n: number, lift: (p: V3) => V3) => m.sweep(Array.from({ length: n + 1 }, (_, i) => lift(lerp3(a, b, i / n))), rect(w, 0.008), { caps: false, tint: (t) => 1 - 0.75 * t, scale: (t) => [1 - 0.7 * t, 1] });
  const on = (p: V3): V3 => { const t = h.tz(p[2]), Y = dy(t), x = Math.max(0.01, h.xAt(t, Y) - 0.01), q = p[0] / x; return [p[0], Y + 0.02 * (1 - q * q) + 0.007, p[2]]; };
  m.use(g); m.sweep(Array.from({ length: 41 }, (_, i) => on([0, 0, h.z(0.05 + 0.9 * (i / 40))])), rect(0.026, 0.01), { caps: false, tint: (t) => 0.35 + 0.65 * Math.sin(t * Math.PI) }); m.use(g2);
  m.both(() => { for (let i = 0; i < 9; i++) { const t0 = 0.82 - i * 0.082, z0 = h.z(t0), t1 = t0 - 0.085, x1 = h.xAt(t1, dy(t1)) * 0.93; rib([0.01, 0, z0], [x1, 0, h.z(t1)], 0.015, 7, (p) => { const u = p[0] / x1; return on([p[0], 0, p[2] - 0.1 * Math.sin(u * Math.PI)]); }); }
    for (let i = 0; i < 9; i++) { const t0 = 0.86 - i * 0.085; m.sweep(Array.from({ length: 9 }, (_, k) => { const v = k / 8, p = h.P(t0 - 0.075 * v - 0.02 * Math.sin(v * 3), 0.42 + 0.56 * v); return [p[0] + 0.006, p[1], p[2]] as V3; }), rect(0.008, 0.014), { up: [0, 1, 0], caps: false, tint: (t) => 0.25 + 0.75 * t }); }
    m.sweep(h.line(0.995, 0.012, -0.05, 60, 0.02, 0.98), rect(0.008, 0.012), { caps: false, tint: (t) => 0.4 + 0.6 * Math.sin(t * Math.PI) }); });
  // 弧光：自船尾升起、向前弯到头顶上方的月牙
  const arc = (t: number, q: THREE.Vector3) => { const a = 0.42 + t * 2.32, R = 2.35; return q.set(0, 2.62 + 0.35 * t - Math.cos(a) * R * 1.06, 1.35 + Math.sin(a) * R * 1.05 - 0.2 * t); }, q = new THREE.Vector3();
  const ap = Array.from({ length: 33 }, (_, i) => arc(i / 32, q).toArray() as V3), th = (t: number) => 0.012 + 0.085 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)), 1.1); m.use(paint(K.WOOD, [0.45, 0.42, 0.34], 0.26, 0.4)); m.sweep(ap, circ(1, 9), { up: [1, 0, 0], scale: (t) => [th(t) * 1.55, th(t) * 0.55], uvs: [1, 0.3] }); m.use(paint(K.GLOW, [0.75, 0.9, 0.85], 0.5, 1, 0.13)); m.sweep(ap.map((p) => [p[0], p[1], p[2]] as V3), rect(1, 1, 0.3), { up: [1, 0, 0], scale: (t) => [0.02, th(t) * 1.16], caps: false, tint: (t) => 0.25 + 1.1 * Math.sin(t * Math.PI) });
  m.use(paint(K.WOOD, [0.36, 0.33, 0.26], 0.35, 0.3)); m.sweep(curve([[0, 0.55, 2.7], [0, 0.62, 2.55], [0, 0.75, 2.42], ap[1]!, ap[3]!], 8), circ(1, 8), { up: [1, 0, 0], scale: (t) => [0.075 - 0.02 * t, 0.12 - 0.07 * t], uvs: [1, 0.3] });
  m.with(xf(0.34, 0.6, -1.55, 0, 0.5), () => basket(m, 0.14, 0.26, true)); m.use(paint(K.PLAIN, [0.4, 0.42, 0.38], 0.2)); m.with(xf(-0.36, 0.55, -1.35), () => m.lathe([[0, 0], [0.09, 0], [0.13, 0.05], [0.12, 0.11], [0.05, 0.16], [0.035, 0.2], [0.05, 0.215]], 12));
  return {
    hull: h, m, sails: [leafSail({ arc, w: 2.6, col: [0.4, 0.42, 0.37] })], movers: [], ropes: [], lamps: [{ p: [0, ap[32]![1] + 0.02, ap[32]![2]], s: 0.9, w: 1.7 }], lampShape: 2, lampCol: [0.75, 0.72, 0.55],
    helm: { p: [0, 0.605, -2.5], kind: 'none' }, rack: { p: [-0.42, 0.56, -1.9], d: [-0.12, 0.9, -0.42] }, fix: { ram: [0, 0.6, -4.2], gun: [0, 1.2, -3.7], lamp: [0.4, 0.7, 2.2], tie: [1.04, 0.5, 0.2] }, ao: { cell: 0.06, dist: 0.7, yMax: 2.2 }, accent: [vein],
  };
}
