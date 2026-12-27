// 持续特效：状态附着、航行浪花、出水水帘、气泡、鲸喷、浪尖、光尘。每种只写「一拍」做什么，频率由 rate 给出。
import { U } from '../shared';
import type { C, Kit } from './kit';
import { arcPts, boltPts, line } from './kit';
import { bow, bubbles, crest, drape, drip, spout, WHITE } from './water';
import { flat, glint, haze, HOT, ORI, P0, P1, PAL, pop, rnd, rr, rs, sph, SUN, TEX, toCam, VIO } from './style';
import { SH } from './shards';
import type { C3 } from './core';

/** 句柄的内部状态；vel 由位置差分得到，n 为拍数 */
export interface LoopState { n: number; vx: number; vy: number; vz: number; spd: number; age: number }
export interface LoopDef { rate(v: number, s: LoopState): number; beat(k: Kit, c: C, s: LoopState): void; end?(k: Kit, c: C): void }
/** 鱼身附近一点：横躺的椭球面，长轴沿行进方向 */
const onBody = (c: C, s: LoopState, f = 1): [C3, C3] => { const d = sph(0.1), l = Math.hypot(s.vx, s.vz), hx = l > 0.2 ? s.vx / l : 1, hz = l > 0.2 ? s.vz / l : 0, R = c.S * 0.52 * f, a = d[0] * R, b = d[1] * R * 0.42, e = d[2] * R * 0.4; return [[c.x + hx * a - hz * e, c.y + b, c.z + hz * a + hx * e], d]; };
const SNARE: C3 = [0.1, 0.75, 0.3];

export const LOOPS: Record<string, LoopDef> = {
  // ── 状态 ──
  'status.chill': { rate: (v) => 5 + 9 * v, beat(k, c, s) { const [p] = onBody(c, s, 1.15), S = c.S; k.emit(1, { x: p[0], y: p[1], z: p[2], tex: TEX.frost, glow: 0.7, occl: 0.5, c0: [0.75, 0.95, 1.1], s0: S * 0.02, s1: S * rr(0.07, 0.13), rot: rnd() * 6, spin: rs(), g: 0.25, drag: 1.5, turb: S * 0.1, life: 1.1, fin: 0.15, fout: 0.5, vx: s.vx * 0.7, vy: s.vy * 0.5, vz: s.vz * 0.7 }, undefined, true); if (s.n % 3 === 0) k.emit(1, { x: p[0], y: p[1], z: p[2], tex: TEX.puff, c0: [0.75, 0.88, 0.96], a: 0.2, s0: S * 0.12, s1: S * 0.4, life: 1.2, fin: 0.2, fout: 0.3, rot: rnd() * 6, vx: s.vx * 0.5, vz: s.vz * 0.5, drag: 1, g: 0.12 }, undefined, true); } },
  'status.freeze': { rate: () => 9, beat(k, c, s) { const [p, d] = onBody(c, s), S = c.S; k.shard(1, { x: p[0], y: p[1], z: p[2], vx: s.vx, vy: s.vy, vz: s.vz, kind: s.n % 3 ? SH.crystal : SH.chunk, c: [0.46, 0.86, 1], g: 0, grow: 0.12, hold: 0, life: 0.9, fade: 0.35, seaDie: false, glow: 0.1, len: S * rr(0.16, 0.34), wid: S * rr(0.035, 0.07), ax: d[0], ay: d[1] + 0.2, az: d[2], roll: rnd() * 6 }, undefined, true); if (s.n % 4 === 0) glint(k, p[0], p[1], p[2], S * 0.24, [0.8, 1.2, 1.4], 0, 0.3); } },
  'status.charge': { rate: (v) => 4 + 9 * v, beat(k, c, s) { const [a] = onBody(c, s, 1.1), [b] = onBody(c, s, 1.1), S = c.S, P = boltPts(a, b, 0.22), q = PAL.thunder!; k.ribbon({ sharp: true, w: S * 0.05, tex: -1, c: q.d, core: q.d, occl: 0.9, a: 0.8, life: 0.2, prof: 1, fin: 0, fout: 0.2 }, P); k.ribbon({ sharp: true, w: S * 0.06, tex: -1, c: q.a, core: q.b, occl: 0.4, life: 0.13, prof: 1, fin: 0, fout: 0.3 }, P); if (s.n % 6 === 0) pop(k, TEX.gThunder, a[0], a[1] + S * 0.1, a[2], S * 0.13, flat(q.a), { life: 0.45, vy: S * 0.5 }); } },
  /** Rattled：音符一个个从身上抖落 */
  'status.bleed': { rate: (v) => 2.5 + 5 * v, beat(k, c, s) { const [p] = onBody(c, s, 0.8), S = c.S; k.emit(1, { x: p[0], y: p[1] + S * 0.1, z: p[2], tex: [TEX.note, TEX.gBlood, TEX.notes2][s.n % 3]!, glow: 1, occl: 1, c0: flat([PAL.blood!.a, PAL.blood!.b, PAL.blood!.d][s.n % 3]!), ease: -0.2, s0: 0, s1: S * rr(0.1, 0.16), life: 1, fin: 0.02, fout: 0.8, g: k.under ? 0.6 : 5, drag: k.under ? 1.2 : 0.3, vy: S * rr(0.5, 1.2), vx: s.vx * 0.4 + rs() * S * 0.6, vz: s.vz * 0.4 + rs() * S * 0.6, rot: rs() * 0.5, spin: rs() * 4, sea: k.under ? 0 : 1, drip: 1 }, undefined, true); } },
  'status.snare': { rate: () => 1.7, beat(k, c, s) { const S = c.S, a = rnd() * 6.283, l = Math.hypot(s.vx, s.vz), hx = l > 0.2 ? s.vx / l : 1, hz = l > 0.2 ? s.vz / l : 0, o = rs() * S * 0.36, r = S * 0.24 * Math.sqrt(1 - (o / S) ** 2 * 2), P: number[] = []; for (let j = 0; j < 13; j++) { const u = j / 12, t = a + u * 7, x = o + (u - 0.5) * S * 0.2; P.push(c.x + hx * x - hz * Math.cos(t) * r, c.y + Math.sin(t) * r, c.z + hz * x + hx * Math.cos(t) * r, 1); } k.ribbon({ tex: -2, w: S * 0.026, c: SNARE, core: [0.3, 0.34, 0.2], occl: 1, prof: 1, grow: 0.3, life: 1.15, fout: 0.7 }, P); } },
  /** Dizzy：头顶转星星 */
  'status.drunk': { rate: () => 3.2, beat(k, c, s) { const S = c.S, a = s.n * 2.1, r = S * 0.55; k.emit(1, { tex: s.n % 3 === 2 ? TEX.spiral : TEX.star, glow: 1, occl: 1, c0: s.n % 2 ? SUN : HOT, x: c.x + Math.cos(a) * r, y: c.y + S * 0.62, z: c.z + Math.sin(a) * r, cx: -Math.cos(a) * r, cz: -Math.sin(a) * r, swirl: 3.2, ease: -0.15, s0: 0, s1: S * 0.12, rot: rs(), spin: 2.5, life: 1.7, fin: 0.03, fout: 0.85, vx: 0, vz: 0 }, undefined, true); } },
  /** Stage Fright：冷汗一颗颗甩出来，偶尔一个惊叹号 */
  'status.fear': { rate: () => 4, beat(k, c, s) { const [p, d] = onBody(c, s), S = c.S, b = s.n % 7 === 0; k.emit(1, { x: p[0], y: p[1] + S * 0.2, z: p[2], tex: b ? TEX.bang : TEX.gWater, glow: 1, occl: 1, c0: b ? VIO : [0.45, 0.8, 1], ease: -0.2, s0: 0, s1: S * (b ? 0.2 : rr(0.07, 0.11)), g: k.under ? 0.4 : 4, vy: S * (b ? 0.5 : 1.1), vx: s.vx * 0.6 + d[0] * S * 0.9, vz: s.vz * 0.6 + d[2] * S * 0.9, drag: 1, life: 0.8, fin: 0.02, fout: 0.8, rot: rs() * 0.4 }, undefined, true); } },
  /** 被点名：一圈音波环锁在身上，往里收 */
  'status.mark': { rate: () => 1.6, beat(k, c, s) { const S = c.S; k.decal({ x: c.x, y: c.y + S * 0.05, z: c.z, sea: false, n: toCam(c.x, c.y, c.z), map: 6, rep: 4, r0: S * 1.15, r1: S * 0.8, ease: 0.4, w0: S * 0.1, w1: S * 0.14, life: 0.7, glow: 1, occl: 1, a: 0.95, c: s.n % 2 ? SUN : HOT, core: [1, 1, 1], fin: 0.08, fout: 0.7, rot: s.n * 0.785, spin: 0.8 }); } },
  'status.burn': { rate: (v) => 14 + 14 * v, beat(k, c, s) { const [p] = onBody(c, s, 0.9), S = c.S; if (s.n % 3) k.emit(1, { x: p[0], y: p[1] + S * 0.1, z: p[2], tex: TEX.flame, ori: ORI.up, glow: 1, occl: 0.85, c0: [1.05, 0.13, 0.002], c1: [0.9, 0.03, 0.22], ero: 1, s0: S * 0.1, s1: S * rr(0.18, 0.34), asp: rr(0.5, 0.8) * (rnd() < 0.5 ? -1 : 1), life: rr(0.35, 0.6), fin: 0.08, fout: 0.15, vy: S * 0.5, vx: s.vx * 0.55, vz: s.vz * 0.55, drag: 1, ease: 0.45 }, undefined, true); else k.emit(1, { x: p[0], y: p[1], z: p[2], tex: TEX.soft, glow: 1, occl: 0, c0: [3, 0.9, 0.12], c1: [1.2, 0.1, 0.01], s0: S * 0.03, s1: 0, g: -1.4, drag: 1, turb: S * 0.2, life: 1, fout: 0.5, vx: s.vx * 0.4 + rs() * S * 0.5, vy: S * rnd(), vz: s.vz * 0.4 + rs() * S * 0.5 }, undefined, true); if (s.n % 12 === 0) haze(k, c.x, c.y, c.z, S * 0.8, [0.8, 0.09, 0.005], 0.5, 0.7); if (k.under && s.n % 5 === 0) bubbles(k, c, 3, S * 0.4, 0.8); } },
  'status.weak': { rate: () => 2.4, beat(k, c, s) { const [p] = onBody(c, s), S = c.S; k.emit(1, { x: p[0], y: p[1] + S * 0.15, z: p[2], tex: s.n % 2 ? TEX.gBlood : TEX.cross, c0: [0.4, 0.38, 0.6], glow: 1, occl: 1, ease: -0.2, s0: 0, s1: S * 0.09, rot: rs() * 0.6, spin: rs() * 1.4, g: 0.9, drag: 1.8, turb: S * 0.1, life: 1.4, fin: 0.03, fout: 0.8, vx: s.vx * 0.3, vz: s.vz * 0.3 }, undefined, true); } },
  /** 金鳞：一路抖金片与十字闪，隔一会儿弹出一枚星币 */
  'status.gold': { rate: () => 11, beat(k, c, s) { const [p, d] = onBody(c, s, 1.05), S = c.S; k.emit(1, { x: p[0], y: p[1], z: p[2], tex: s.n % 3 ? TEX.scale : TEX.glint, glow: 1, occl: s.n % 3 ? 0.9 : 0, c0: s.n % 3 ? [1.25, 0.72, 0.08] : [2.6, 1.7, 0.4], s0: S * rr(0.04, 0.08), s1: S * 0.03, vx: d[0] * S * 0.5, vy: d[1] * S * 0.4 + S * 0.15, vz: d[2] * S * 0.5, g: k.under ? 0.3 : 3, drag: 1.4, turb: S * 0.12, life: rr(0.7, 1.3), fin: 0.05, fout: 0.6, rot: rnd() * 6, spin: rs() * 5 }, undefined, true); if (s.n % 16 === 0) pop(k, TEX.gGold, p[0], p[1] + S * 0.25, p[2], S * 0.17, SUN, { life: 0.8, vy: S * 0.7 }); if (s.n % 8 === 0) haze(k, c.x, c.y, c.z, S * 1.3, [0.5, 0.26, 0.03], 0.4, 0.9); } },
  // ── 水 ──（v 为强度；船首 at 放在破水点，方向由位移推出）
  spray: { rate: (v, s) => (s.spd > 0.6 || v > 0 ? 26 * Math.min(1.6, v) : 0), beat(k, c, s) { const l = Math.hypot(s.vx, s.vz), d = c.dir; bow(k, c.x, Math.max(c.y, c.sea), c.z, l > 0.3 ? s.vx / l : d.x || 0, l > 0.3 ? s.vz / l : d.z || 1, c.v, 1); } },
  wake: { rate: (v) => 9 * v, beat(k, c, s) { const l = Math.hypot(s.vx, s.vz) || 1, x = c.x + rs() * 0.3, z = c.z + rs() * 0.3; if (s.n % 3 === 0) { k.sea.foam?.(x, z, 0.5 + 0.5 * c.v, 0.5 * c.v); k.sea.disturb?.(x, z, 0.7, 0.25 * c.v); } const e = s.n % 2 ? 1 : -1; k.emit(1, { x, y: c.sea + 0.03, z, tex: TEX.spray, c0: WHITE, a: 0.6 * Math.min(1, c.v), ero: 0.9, g: 5, vx: (-s.vz / l) * e * 1.1, vz: (s.vx / l) * e * 1.1, vy: rr(0.5, 1.4) * c.v, s0: 0.08, s1: rr(0.2, 0.4), rot: rnd() * 6, life: 0.6, fout: 0.2 }, undefined, true); } },
  breach: { rate: (v, s) => (s.age < 2.6 ? 90 * Math.exp(-s.age * 1.1) : 0), beat(k, c, s) { drape(k, c.x, c.y, c.z, c.v, [s.vx, s.vy, s.vz], 1); } },
  drip: { rate: (v) => 7 * v, beat(k, c) { drip(k, c.x, c.y, c.z, 1, 0.12); } },
  bubbles: { rate: (v) => 9 * v, beat(k, c) { bubbles(k, c, 1, 0.18 + 0.12 * c.v, 0.6 + 0.4 * c.v); } },
  foam: { rate: (v) => 1.6 * v, beat(k, c) { const R = 0.7 + c.v; k.decal({ x: c.x + rs() * R * 0.5, y: c.sea, z: c.z + rs() * R * 0.5, tex: TEX.foam, map: 4, rep: 1.1, r0: R * 0.4, r1: R, w0: R * 0.4, w1: R * 0.8, life: 3, a: 0.7, ero: 1, fin: 0.2, fout: 0.15, c: WHITE, rot: rnd() }); } },
  spout: { rate: () => 0.16, beat(k, c) { spout(k, c, c.v); } },
  /** 浪尖飞沫：在镜头前方找附近的浪峰撒 */
  crest: { rate: (v) => 7 * v, beat(k, c) { let bx = 0, bz = 0, bh = -1e9; for (let i = 0; i < 5; i++) { const a = rnd() * 6.283, r = rr(6, 42), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, h = k.h0(x, z); if (h > bh) { bh = h; bx = x; bz = z; } } if (bh > 0.35) crest(k, bx, bh, bz, c.v); } },
  /** 弦上走光：at 到 to */
  line: { rate: () => 3, beat(k, c) { k.ribbon({ tex: -1, w: 0.02 + 0.02 * c.v, c: c.col ?? [0.1, 0.8, 0.9], core: [1.6, 1.8, 1.8], a: 0.8, life: 0.5, grow: 0.3, tail: 0.12, prof: 1 }, line(P0(c), P1(c), 3)); } },
  dust: { rate: (v) => 12 * v, beat(k, c) { const q = c.col ?? [1.4, 0.8, 0.2], d = sph(); k.emit(1, { x: c.x + d[0] * c.S, y: c.y + d[1] * c.S * 0.6, z: c.z + d[2] * c.S, tex: TEX.soft, glow: 1, occl: 0, c0: [q[0] * 1.5, q[1] * 1.5, q[2] * 1.5], s0: 0.03, s1: 0, turb: 0.3, g: -0.1, life: 1.8, fin: 0.3, fout: 0.5 }, undefined, true); } },
};
/** `<元>.<形>` 循环播放时每拍的间隔 */
export const FORM_T: Record<string, number> = { burst: 1.2, ring: 1.1, beam: 0.5, rain: 0.9, field: 2.1, shield: 1.15, trail: 0.4, mark: 1.5, shatter: 1.2, chain: 0.6 };
void U;
