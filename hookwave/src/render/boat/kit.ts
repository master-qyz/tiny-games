// 船用配件铺：音箱、舷外机、灯串、三角旗、航箱、救生圈、栏杆、桁架……每件都按「离远了也认得出」做。正面一律朝局部 +z。
import * as THREE from 'three';
import type { QualityLevel, RGB } from '../../core/types';
import { GM, K, Mesher, circ, curve, hex, mixc, mulc, paint, rect, xf, type Paint, type V3 } from './geo';
import { cell } from './art';

export const C = {
  coral: hex('#FF4D5E'), sun: hex('#FFC21F'), aqua: hex('#12D6C8'), volt: hex('#D4FF3A'), grape: hex('#6B49FF'), pink: hex('#FF3DA5'), sky: hex('#1C9BFF'), orange: hex('#FF7A1F'), mint: hex('#7CF0C4'),
  cream: hex('#FFF1D6'), foam: hex('#F5FBFF', 0.82), navy: hex('#12264A'), ink: hex('#0B1626'), tar: hex('#191D26'), grey: hex('#8C97A6'), steel: [0.56, 0.58, 0.6] as RGB, chrome: [0.72, 0.74, 0.76] as RGB, warm: [1, 0.62, 0.24] as RGB, bulb: [1, 0.72, 0.36] as RGB,
};
export const PT = (c: RGB, r = 0.16, flake = 0): Paint => paint(K.PAINT, c, r, flake);
export const PL = (c: RGB, r = 0.45, coat = 0): Paint => paint(K.PLAIN, c, r, 0, coat);
export const MT = (c: RGB = C.steel, r = 0.3): Paint => paint(K.METAL, c, r, 1);
export const RB = (c: RGB = C.tar, r = 0.75): Paint => paint(K.RUBBER, c, r);
export const GL = (c: RGB, x: number, mode: number = GM.LAMP): Paint => paint(K.GLOW, c, 0.3, mode, x);
export const FM = (c: RGB, w = 0.09, pale = 0): Paint => paint(K.DECK, c, 0.72, pale, w);
export const FB = (c: RGB, r = 0.8, refl = 0): Paint => paint(K.FABRIC, c, r, 0, refl);

export interface Halo { p: V3; c: RGB; s: number; /** 随灯串摆的权重 */ w?: number; /** 0 常亮，2~5 跟四个频段 */ b?: number }
export interface Lamp { p: V3; r: number; c: RGB; k: number; beat?: 0 | 1 | 2 | 3 | 4; prio?: number; /** 白天也亮的比例 */ day?: number }

/** 造型细分按画质 */
export const DET: Record<QualityLevel, number> = { low: 0.62, mid: 0.82, high: 1, ultra: 1 };
/** 造船台 + 灯位登记 */
export class Kit {
  m: Mesher; halos: Halo[] = []; lamps: Lamp[] = []; det: number;
  constructor(seed: string, det = 1) { this.m = new Mesher(seed); this.det = det; }
  n(x: number, lo = 4) { return Math.max(lo, Math.round(x * this.det)); }
  /** 当前变换下的船身坐标 */
  at(x = 0, y = 0, z = 0): V3 { return new THREE.Vector3(x, y, z).applyMatrix4(this.m.M).toArray() as V3; }
  halo(p: V3, c: RGB, s: number, o: Partial<Halo> = {}) { this.halos.push({ p: this.at(...p), c, s, ...o }); }
  lamp(p: V3, c: RGB, r: number, k: number, o: Partial<Lamp> = {}) { this.lamps.push({ p: this.at(...p), c, r, k, ...o }); }
  go(x: number, y: number, z: number, f: () => void, ry = 0, rx = 0, rz = 0, s: number | V3 = 1) { this.m.with(xf(x, y, z, rx, ry, rz, s), f); }

  /** 喇叭单元：折环、纸盆、防尘帽；随底鼓前后动 */
  cone(R: number, cc: RGB = C.tar, cap: RGB = C.cream, o: { ring?: RGB; disp?: number; mode?: 'kick' } = {}) {
    const m = this.m, yaw = m.yaw, D = (o.disp ?? 0.16) * R, S = this.n(R > 0.18 ? 25 : R > 0.12 ? 12 : 10, 7), drop = R > 0.18 ? [] : R > 0.16 ? [2, 4, 8] : [1, 2, 4, 7, 8];
    m.use(MT(o.ring ?? C.steel, 0.3)); const F = R * 0.2; m.grid(S, 2, (u, v) => { const a = u * Math.PI * 2, r = R * (v > 0.75 ? 1 : 1.09), z = v < 0.25 ? 0 : F; return [Math.cos(a) * r, Math.sin(a) * r, z]; }, { wrapU: true, flip: true }); // 盆架高出面板，纸盆就不会陷进箱体里被挡住
    const pr: [number, number, number, RGB][] = [[1, 0, 0, C.tar], [0.95, 0.055, 0.45, C.tar], [0.88, 0.01, 0.95, C.tar], [0.87, -0.01, 1, cc], [0.6, -0.1, 1, mulc(cc, 0.86)], [0.36, -0.18, 1, mulc(cc, 0.6)], [0.35, -0.17, 1, cap], [0.24, -0.08, 1, cap], [0.1, -0.04, 1, cap], [0, -0.03, 1, cap]], q = pr.filter((_, i) => !drop.includes(i)), n = q.length - 1;
    m.use(paint(K.CONE, cc, 0.62)); m.grid(S, n, (u, v) => { const p = q[Math.round(v * n)], a = u * Math.PI * 2; return [Math.cos(a) * p[0] * R, Math.sin(a) * p[0] * R, F * 0.96 + p[1] * R]; }, { wrapU: true, uv: (_, v) => [yaw, q[Math.round(v * n)][2] * D], col: (_, v) => q[Math.round(v * n)][3], tint: (_, v) => (q[Math.round(v * n)][0] === 0.36 ? 0.45 : 1) });
  }
  /** 号角高音 */
  horn(w: number, h: number, c: RGB = C.ink) { const m = this.m; m.use(PL(c, 0.4)); m.grid(4, 4, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, k = Math.max(Math.abs(a), Math.abs(b)); return [(a * w) / 2, (b * h) / 2, -0.09 * (1 - k * k)]; }, { tint: (u, v) => { const k = Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)); return 0.25 + 0.75 * k * k; } }); }
  /** 音箱：漆面箱体、内凹面板、单元、角铁、旋钮条。units 为单元半径表，自下而上 */
  amp(w: number, h: number, d: number, o: { body?: RGB; face?: RGB; cone?: RGB; cap?: RGB; grid?: [number, number]; horn?: boolean; panel?: boolean; grill?: boolean; feet?: boolean; led?: RGB; sticker?: string[]; r?: number } = {}) {
    const m = this.m, B = o.body ?? C.ink, e = Math.min(w, h) * 0.055; m.use(PT(B, 0.3)); m.rbox(w, h, d, Math.min(w, h) * 0.07, { skip: '' });
    const y0 = -h / 2 + e * 1.5, top = h / 2 - e * 1.5 - (o.panel === false ? 0 : h * 0.16), z = d / 2 + 0.002; m.use(PL(o.face ?? mulc(B, 1.7), 0.6)); this.go(0, (y0 + top) / 2, z, () => m.rbox(w - e * 2.4, top - y0, 0.012, 0.005));
    if (o.panel !== false) { const c = cell('amp'); m.use(paint(K.DECAL, C.ink, 0.35)); this.go(0, h / 2 - h * 0.1, z + 0.006, () => m.grid(1, 1, (u, v) => [(u - 0.5) * (w - e * 3), (v - 0.5) * Math.min(h * 0.13, (w - e * 3) * 0.14), 0], { uv: (u, v) => [c[0] + (c[2] - c[0]) * u, c[1] + (c[3] - c[1]) * v] })); }
    const [gx, gy] = o.grid ?? [1, 1], hh = o.horn ? (top - y0) * 0.22 : 0, cw = (w - e * 2.6) / gx, ch = (top - y0 - hh) / gy, R = o.r ?? Math.min(cw, ch) * 0.43;
    for (let i = 0; i < gx; i++) for (let j = 0; j < gy; j++) this.go(-w / 2 + e * 1.3 + cw * (i + 0.5), y0 + ch * (j + 0.5), z + 0.01, () => this.cone(R, o.cone, o.cap)); if (o.horn) this.go(0, top - hh * 0.5, z + 0.013, () => this.horn(w * 0.62, hh * 0.7));
    if (o.led) { m.use(GL(o.led, 0.42, GM.KICK)); this.go(0, (y0 + top) / 2, z + 0.008, () => { const x = w / 2 - e * 1.5, a = (top - y0) / 2 - e * 0.4; m.sweep([[-x, -a, 0], [x, -a, 0], [x, a, 0], [-x, a, 0], [-x, -a, 0]], rect(0.012, 0.008), { closed: true, up: [0, 0, 1] }); }); }
    m.use(MT(C.chrome, 0.25)); for (const a of [-1, 1]) for (const b of [-1, 1]) this.go((a * w) / 2, (b * h) / 2, d / 2, () => m.ball(e * 0.72, e * 0.72, e * 0.72, 5, 3));
    m.use(RB()); this.go(0, h / 2 + 0.012, 0, () => m.tube([[-w * 0.17, 0, 0], [-w * 0.13, 0.028, 0], [w * 0.13, 0.028, 0], [w * 0.17, 0, 0]], 0.011, 6)); if (o.feet !== false) for (const a of [-1, 1]) this.go(a * w * 0.36, -h / 2 - 0.012, 0, () => m.rbox(0.05, 0.03, d * 0.8));
    o.sticker?.forEach((s, i) => { this.go(w / 2 + 0.004, h * (0.2 - i * 0.34), (i % 2 ? -1 : 1) * d * 0.12, () => this.sticker(s, Math.min(d, h) * 0.24, B), Math.PI / 2, 0, i % 2 ? 0.3 : -0.2); this.go(-w / 2 - 0.004, h * (0.2 - i * 0.34), (i % 2 ? 1 : -1) * d * 0.12, () => this.sticker(s, Math.min(d, h) * 0.24, B), -Math.PI / 2, 0, i % 2 ? -0.3 : 0.2); });
  }
  /** 贴纸：底色要与所贴的面一致 */
  sticker(name: string, r: number, base: RGB, glow = 0, h = r, k: number = K.DECAL) { const c = cell(name), m = this.m; m.use(paint(k, base, k === K.DECAL ? 0.3 : 0.8, 0, glow)); m.grid(1, 1, (u, v) => [(u * 2 - 1) * r, (v * 2 - 1) * h, 0], { uv: (u, v) => [c[0] + (c[2] - c[0]) * u, c[1] + (c[3] - c[1]) * v] }); }
  /** 灯串：两端固定的垂线，灯泡随船晃 */
  bulbs(a: V3, b: V3, o: { n?: number; sag?: number; r?: number; cols?: RGB[]; x?: number; lit?: number } = {}) {
    const m = this.m, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = o.n ?? Math.max(3, Math.round(L / 0.42)), sg = o.sag ?? L * 0.07, cs = o.cols ?? [C.bulb, C.bulb, C.coral, C.bulb, C.aqua, C.bulb, C.sun], r = o.r ?? 0.042, P = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sg * t * (1 - t), a[2] + (b[2] - a[2]) * t], A = this.at(...a), B = this.at(...b), ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], l2 = ax * ax + ay * ay + az * az;
    const old = m.soft; m.soft = (x, y, z) => { const t = Math.max(0, Math.min(1, ((x - A[0]) * ax + (y - A[1]) * ay + (z - A[2]) * az) / l2)), line = A[1] + ay * t - 4 * sg * t * (1 - t); return [4 * t * (1 - t) * sg * 1.6 + Math.max(0, line - y) * 1.2, 0, 0]; };
    const k = Math.max(5, Math.round(n * 0.9)); m.use(PL(C.tar, 0.6)); m.tube(Array.from({ length: k + 1 }, (_, i) => P(i / k)), 0.0065, 4, { caps: false });
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = P(t), c = cs[i % cs.length]; m.use(PL(C.tar, 0.5)); this.go(p[0], p[1] - r * 0.35, p[2], () => m.lathe([[r * 0.42, -r * 0.5], [r * 0.42, r * 0.3], [0, r * 0.45]], 6)); m.use(GL(c, 0.62)); this.go(p[0], p[1] - r * 1.45, p[2], () => m.ball(r, r * 1.1, r, this.n(7, 6), 4)); this.halo([p[0], p[1] - r * 1.4, p[2]], c, (o.lit ?? 0.2) * (r / 0.042), { w: 4 * t * (1 - t) * sg * 1.6 }); }
    m.soft = old;
  }
  /** 三角旗串 */
  bunting(a: V3, b: V3, o: { n?: number; sag?: number; h?: number; cols?: RGB[] } = {}) {
    const m = this.m, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = o.h ?? 0.24, n = o.n ?? Math.round(L / (h * 1.05)), sg = o.sag ?? L * 0.06, cs = o.cols ?? [C.coral, C.sun, C.aqua, C.foam, C.pink, C.grape], P = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sg * t * (1 - t), a[2] + (b[2] - a[2]) * t], A = this.at(...a), B = this.at(...b), d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, old = m.soft;
    m.soft = (x, y, z) => { const t = Math.max(0, Math.min(1, ((x - A[0]) * d[0] + (y - A[1]) * d[1] + (z - A[2]) * d[2]) / l2)), dn = Math.max(0, A[1] + d[1] * t - 4 * sg * t * (1 - t) - y); return [4 * t * (1 - t) * sg * 1.2, dn * 1.5, (t * 7.3) % 1]; };
    m.use(PL(C.foam, 0.6)); m.tube(Array.from({ length: 9 }, (_, i) => P(i / 8)), 0.005, 3, { caps: false });
    for (let i = 0; i < n; i++) { const p = P((i + 0.12) / n), q = P((i + 0.88) / n); for (const f of [false, true]) { m.use(paint(K.CLOTH, cs[i % cs.length], 0.75, 0, 0.8)); m.grid(2, 2, (u, v) => { const w = 1 - v, x = 0.5 + (u - 0.5) * w; return [p[0] + (q[0] - p[0]) * x, p[1] + (q[1] - p[1]) * x - v * h, p[2] + (q[2] - p[2]) * x]; }, { flip: f }); } } m.soft = old;
  }
  /** 旗：杆在原点，往局部 +z（下风处由着色器转）飘 */
  flag(w: number, h: number, name: string | null, c: RGB, o: { c2?: RGB; tail?: number } = {}) {
    const m = this.m, R = name ? cell(name) : null, A = this.at(0, 0, 0), old = m.soft; m.soft = (x, _y, z) => [0, Math.hypot(x - A[0], z - A[2]), 0.3];
    for (const f of [false, true]) { m.use(R ? paint(K.PRINT, c, 0.75) : paint(K.CLOTH, c, 0.75, 0, 0.8)); m.grid(this.n(9, 6), 3, (u, v) => { const k = 1 - (o.tail ?? 0) * u; return [0, (v - 0.5) * h * k, u * w]; }, { flip: f, uv: R ? (u, v) => [f ? R[2] - (R[2] - R[0]) * u : R[0] + (R[2] - R[0]) * u, R[1] + (R[3] - R[1]) * v] : undefined, col: o.c2 ? (_, v) => (Math.round(v * 3) % 2 ? c : o.c2!) : undefined }); } m.soft = old;
  }
  /** 舷外机。y=0 是夹在尾板上缘的高度，整流罩在上、螺旋桨在水里 */
  outboard(s: number, c: RGB, o: { c2?: RGB; tiller?: boolean; sticker?: string; leg?: number } = {}) {
    const m = this.m, L = (o.leg ?? 0.62) / s; this.go(0, 0, 0, () => {
      m.use(PT(C.tar, 0.4)); this.go(0, -0.04, 0.02, () => m.rbox(0.2, 0.22, 0.1)); this.go(0, 0.02, 0.17, () => m.rbox(0.17, 0.14, 0.26, 0.05));
      m.use(PT(c, 0.12)); this.go(0, 0.33, 0.21, () => { const pr: [number, number, number][] = [[0, 0.92, -0.2], [0.05, 1, -0.2], [0.24, 1, -0.17], [0.4, 0.9, -0.12], [0.47, 0.66, -0.05], [0.485, 0.02, 0.02]]; m.grid(this.n(18, 12), 5, (u, v) => { const a = u * Math.PI * 2, p = pr[Math.round(v * 5)], sq = 0.78, cx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), sq), cz = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), sq); return [cx * 0.158 * p[1], p[0] - 0.24, -cz * 0.225 * p[1] - (p[2] + 0.2) * 0.22]; }, { wrapU: true, col: (_, v) => (v < 0.15 ? C.tar : v > 0.5 && o.c2 ? o.c2 : c) }); });
      this.go(0, 0.12, 0.21, () => { m.use(PL(C.foam, 0.4)); m.rbox(0.31, 0.03, 0.44, 0.01); });
      for (const a of [-1, 1]) { if (o.sticker) this.go(a * 0.161, 0.26, 0.23, () => this.sticker(o.sticker!, 0.075, c), (a * Math.PI) / 2); this.go(a * 0.15, 0.4, 0.21, () => { m.use(PL(C.ink, 0.5)); for (let i = 0; i < 3; i++) this.go(0, -i * 0.025, 0.02 * i, () => m.rbox(0.012, 0.01, 0.14)); }); }
      m.use(PT(mixc(C.tar, C.grey, 0.4), 0.3)); this.go(0, 0, 0.2, () => { m.sweep([[0, 0.0, 0], [0, -L * 0.5, 0.01], [0, -L, 0.02]], [[0.045, -0.09], [0.05, 0], [0.03, 0.09], [0, 0.12], [-0.03, 0.09], [-0.05, 0], [-0.045, -0.09], [0, -0.12]], { up: [0, 0, -1], scale: (t) => 1 - 0.25 * t }); this.go(0, -L * 0.72, 0.03, () => m.rbox(0.2, 0.016, 0.3, 0.007)); this.go(0, -L, 0.02, () => { m.ball(0.055, 0.055, 0.17, 9, 7); m.use(MT(C.sun, 0.3)); for (let i = 0; i < 3; i++) m.with(xf(0, 0, 0.16, 0, 0, (i * Math.PI * 2) / 3), () => m.with(xf(0, 0.075, 0, 0.1, 0.6), () => m.ball(0.05, 0.075, 0.012, 7, 5))); }); });
      if (o.tiller) { m.use(MT(C.steel, 0.35)); m.tube([[0, 0.12, 0.02], [0, 0.16, -0.14], [0, 0.2, -0.5]], 0.016, 7); m.use(RB(C.coral, 0.6)); m.pill([0, 0.2, -0.48], [0, 0.222, -0.68], 0.024, 8); }
    }, 0, 0, 0, s);
  }
  /** 栏杆：立柱 + 横管 */
  railing(path: V3[], h: number, o: { posts?: number; c?: Paint; mid?: number; r?: number } = {}) {
    const m = this.m, r = o.r ?? 0.018; m.use(o.c ?? MT(C.chrome, 0.2)); const up = path.map((p): V3 => [p[0], p[1] + h, p[2]]); m.tube(up, r, 7); for (let i = 1; i <= (o.mid ?? 0); i++) m.tube(path.map((p): V3 => [p[0], p[1] + (h * i) / ((o.mid ?? 0) + 1), p[2]]), r * 0.6, 5);
    const cv = path.length > 1 ? new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal') : null, n = o.posts ?? 4; if (cv) for (let i = 0; i <= n; i++) { const p = cv.getPoint(i / n); m.tube([[p.x, p.y, p.z], [p.x, p.y + h, p.z]], r * 0.9, 6); }
  }
  ring(R: number, c: RGB = C.coral, c2: RGB = C.foam) { const m = this.m, n = this.n(24, 16); m.use(PL(c, 0.4, 0.4)); m.tube(Array.from({ length: n + 1 }, (_, i): V3 => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * R, Math.sin(a) * R, 0]; }), R * 0.24, 8, { closed: true, up: [0, 0, 1], col: (t) => (Math.floor(t * 8 + 0.5) % 2 ? c2 : c) }); }
  /** 充气护舷球 / 筒 */
  fender(L: number, r: number, c: RGB, c2 = C.foam) { const m = this.m; m.use(PL(c, 0.35, 0.5)); m.lathe([[0.01, -L / 2 - r * 0.6], [r * 0.7, -L / 2 - r * 0.3], [r, -L / 2 + r * 0.3], [r, L / 2 - r * 0.3], [r * 0.7, L / 2 + r * 0.3], [r * 0.2, L / 2 + r * 0.7], [0.01, L / 2 + r * 0.8]], this.n(12, 8), { col: (_, v) => (v > 0.7 || v < 0.3 ? c2 : c) }); m.use(paint(K.ROPE, C.foam, 0.8)); m.rope([[0, L / 2 + r * 0.7, 0], [0, L / 2 + r + 0.3, 0]], 0.011, 5); }
  /** 冰桶 */
  cooler(w: number, h: number, d: number, c: RGB, lid: RGB = C.foam, st?: string) { const m = this.m; m.use(PL(c, 0.35, 0.3)); this.go(0, h * 0.4, 0, () => m.rbox(w, h * 0.8, d, 0.03)); m.use(PL(lid, 0.35, 0.3)); this.go(0, h * 0.88, 0, () => m.rbox(w * 1.04, h * 0.2, d * 1.06, 0.03)); m.use(MT()); m.tube([[-w * 0.53, h * 0.55, 0], [-w * 0.6, h * 0.62, 0.0], [-w * 0.6, h * 0.62, d * 0.2], [-w * 0.53, h * 0.55, d * 0.2]], 0.008, 5); if (st) for (const s of [1, -1]) this.go(0, h * 0.42, s * (d / 2 + 0.004), () => this.sticker(st, h * 0.28, c), s > 0 ? 0 : Math.PI); }
  /** 巡演航箱：铝边、蝶扣、贴纸 */
  roadcase(w: number, h: number, d: number, c: RGB, st?: string) { const m = this.m; this.go(0, h / 2, 0, () => { m.use(PL(c, 0.55)); m.rbox(w * 0.985, h * 0.985, d * 0.985, 0.012); m.use(MT(C.steel, 0.35)); const e = 0.03; for (const a of [-1, 1]) for (const b of [-1, 1]) { this.go((a * w) / 2, (b * h) / 2, 0, () => m.rbox(e, e, d)); this.go(0, (b * h) / 2, (a * d) / 2, () => m.rbox(w, e, e)); this.go((a * w) / 2, 0, (b * d) / 2, () => m.rbox(e, h, e)); } for (const s of [1, -1]) for (const x of [-0.28, 0.28]) this.go(x * w, h * 0.12, (s * d) / 2, () => m.rbox(0.07, 0.09, 0.014)); if (st) for (const s of [1, -1]) this.go(0, -h * 0.12, s * (d / 2 + 0.002), () => this.sticker(st, h * 0.26, c), s > 0 ? 0 : Math.PI); }); }
  solar(w: number, d: number, nx: number, nz: number) { const m = this.m; m.use(MT(C.chrome, 0.3)); m.rbox(w, 0.026, d, 0.008); m.use(paint(K.SOLAR, [0.008, 0.022, 0.09], 0.15)); this.go(0, 0.0145, 0, () => m.grid(1, 1, (u, v) => [(v - 0.5) * (w - 0.03), 0, (u - 0.5) * (d - 0.03)], { uv: (u, v) => [u * nz, v * nx] })); }
  /** 桁架灯：灯筒 + 发光镜片，朝局部 +z */
  par(r: number, c: RGB, x = 0.7, mode: number = GM.LAMP, s = 1.2) { const m = this.m; m.use(PL(C.tar, 0.4)); m.with(xf(0, 0, 0, Math.PI / 2), () => m.lathe([[0.02, -r * 2.2], [r * 0.7, -r * 2.1], [r * 0.8, -r * 0.9], [r, -r * 0.7], [r, r * 0.25], [r * 0.9, r * 0.25], [r * 0.88, 0]], this.n(12, 8))); m.use(GL(c, x, mode)); m.grid(this.n(12, 8), 1, (u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * r * 0.9 * (1 - v), Math.sin(a) * r * 0.9 * (1 - v), 0.02 * r]; }); this.halo([0, 0, r * 0.4], c, r * 3.2 * s, { b: Math.round(mode * 255) }); }
  /** 方桁架：四根主管 + 斜撑 */
  truss(a: V3, b: V3, w: number, o: { n?: number; r?: number; c?: RGB } = {}) {
    const m = this.m, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), n = o.n ?? Math.max(2, Math.round(L / w)), r = o.r ?? w * 0.075, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), B.clone().sub(A).normalize()); m.use(MT(o.c ?? C.chrome, 0.32));
    m.with(new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1)), () => { const h = w / 2; for (const x of [-h, h]) for (const y of [-h, h]) m.tube([[x, y, 0], [x, y, L]], r, 5, { caps: false }); for (let i = 0; i < n; i++) { const z0 = (L * i) / n, z1 = (L * (i + 1)) / n, f = i % 2 ? 1 : -1; for (const s of [-h, h]) { m.tube([[s, -h * f, z0], [s, h * f, z1]], r * 0.55, 4, { caps: false }); m.tube([[-h * f, s, z0], [h * f, s, z1]], r * 0.55, 4, { caps: false }); } } });
  }
  /** 方向盘，面朝 +z */
  wheel(R: number, c: RGB = C.ink) { const m = this.m; m.use(RB(c, 0.5)); m.torus(R, R * 0.09, this.n(20, 14), 7, 'z'); m.use(MT(C.chrome, 0.2)); for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 3; m.sweep([[0, 0, -0.02], [Math.cos(a) * R, Math.sin(a) * R, 0]], rect(0.03, 0.012), { up: [0, 0, 1] }); } m.use(PL(C.coral, 0.3, 1)); m.with(xf(0, 0, 0, Math.PI / 2), () => m.lathe([[R * 0.2, -0.03], [R * 0.2, 0.012], [0, 0.022]], 10)); }
  /** 鞭天线：尖上一颗笑脸球 */
  whip(h: number, c: RGB = C.sun, o: { ball?: boolean; lean?: number } = {}) { const m = this.m, L = o.lean ?? 0.1, A = this.at(0, 0, 0), old = m.soft; m.soft = (_x, y) => [((y - A[1]) / h) ** 2 * h * 0.55, 0, 0]; m.use(PL(C.foam, 0.35)); m.spar(curve([[0, 0, 0], [0, h * 0.5, L * 0.3], [0, h, L]], 6), (t) => 0.012 - 0.008 * t, 5); if (o.ball !== false) { m.use(PL(c, 0.3, 1)); this.go(0, h, L, () => m.ball(0.05, 0.05, 0.05, 10, 8)); } m.soft = old; }
  cleat(s = 0.12) { const m = this.m; m.use(MT(C.chrome, 0.2)); this.go(0, 0.02, 0, () => m.rbox(s * 0.3, 0.04, s * 0.5)); m.pill([0, 0.045, -s], [0, 0.045, s], 0.012, 6, 2); }
  /** 绳圈 */
  coil(R: number, r: number, n: number, c: RGB) { const m = this.m, pts: V3[] = []; for (let i = 0; i <= n * 12; i++) { const a = (i / 12) * Math.PI * 2, k = R * (0.7 + 0.3 * Math.sin(i * 0.9)); pts.push([Math.cos(a) * k, r + (i / (n * 12)) * n * r * 1.2, Math.sin(a) * k]); } m.use(paint(K.ROPE, c, 0.8)); m.rope(pts, r, 5); }
  /** 软垫 */
  pad(w: number, h: number, d: number, c: RGB, pipe: RGB = C.foam) { const m = this.m; m.use(FB(c, 0.65)); m.rbox(w, h, d, Math.min(h * 0.45, 0.05)); m.use(PL(pipe, 0.4)); const e = 0.01; m.tube([[-w / 2 + e, h * 0.36, -d / 2 + e], [w / 2 - e, h * 0.36, -d / 2 + e], [w / 2 - e, h * 0.36, d / 2 - e], [-w / 2 + e, h * 0.36, d / 2 - e], [-w / 2 + e, h * 0.36, -d / 2 + e]], 0.009, 5, { closed: true }); }
  /** 挡风玻璃：弧形，box 为底边半宽、上沿半宽、高、后倾 */
  screen(w: number, h: number, bow: number, lean: number, o: { frame?: RGB; x?: number; wt?: number } = {}) { const m = this.m, P = (u: number, v: number): V3 => { const a = (u * 2 - 1) * 1.25, k = 1 + ((o.wt ?? 0.92) - 1) * v; return [Math.sin(a) * w * k * 1.05, v * h, -Math.cos(a) * bow + lean * v + bow * Math.cos(1.25)]; }; for (const f of [false, true]) { m.use(paint(K.GLASS, [0.012, 0.03, 0.045], 0.05, 0, f ? 0 : (o.x ?? 0))); m.grid(this.n(12, 8), 2, P, { flip: f }); } m.use(PT(o.frame ?? C.foam, 0.2)); m.tube(Array.from({ length: 13 }, (_, i) => P(i / 12, 1)), 0.016, 6); m.tube(Array.from({ length: 13 }, (_, i) => P(i / 12, 0)), 0.016, 6); for (const e of [0, 1]) m.tube([P(e, 0), P(e, 1)], 0.016, 6); }
  /** 冲浪板，立着：长沿 y */
  surf(L: number, w: number, c: RGB, c2: RGB) { const m = this.m; m.use(PT(c, 0.12)); m.grid(this.n(14, 10), this.n(14, 10), (u, v) => { const b = (v - 0.5) * Math.PI, a = u * Math.PI * 2, yy = Math.sin(b), k = Math.pow(Math.cos(b), 0.62) * (1 - 0.12 * yy); return [Math.cos(a) * k * w * 0.5, yy * L * 0.5, Math.sin(a) * 0.035 * Math.pow(Math.cos(b), 0.4)]; }, { wrapU: true, flip: true, col: (u, v) => (Math.abs(Math.cos(u * Math.PI * 2)) < 0.2 || (v > 0.62 && v < 0.72) ? c2 : c) }); }
}
export { circ };
