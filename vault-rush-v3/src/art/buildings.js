// 六种街区的楼房。每栋一个合并网格 + 共用一张招牌图集，正面朝 +Z，底面 y=0。
import * as THREE from 'three';
import { Kit, box, taper, cyl, sphere, extrude, quad, tube, hexa, arcPts, withDetail } from './kit.js';
import { AH, AW, CELL, HH, HS, HW, HY, VH, VS, VW, VY, cityMat, cityTier } from './facade.js';
import { D as LY } from './detail.js';
import { makeRng } from '../core/util.js';

export { cityMat };

const PI = Math.PI, INK = '#2f2430', CREAM = '#f6e6c4', STEEL = '#93a4a9', GOLD = '#ffc23a', RED = '#dd4a2c', TEAL = '#1f7a74';
const SIDE = { ry: -PI / 2 }, NIGHT = [0.6, 0, 0.58], GLOWIN = [0.5, 0, 0.62], DUSKIN = [0.5, 0, 0.6];

/** Kit + uv：普通零件带细节层号（按颜色查 skin，哑光面默认抹灰），招牌与窗指向图集格子 */
export class CityKit extends Kit {
  constructor(o) { super(o); this.uv = []; this.skin = {}; this.flush = false; }
  add(geo, c, s, o = {}) { const n = geo.attributes.position.count, u = o.uvs, l = o.d ?? this.skin[c] ?? (s === 'matte' ? LY.stucco : 0); const i0 = this.idx.length; super.add(geo, c, s, o); if (this.flush && o.ao === 0) this._trim(i0); for (let i = 0; i < n; i++) u ? this.uv.push(u[i * 2], u[i * 2 + 1]) : this.uv.push(4.5 + l, 0.5); return this; }
  /** 贴墙小件的背面永远看不见：去掉朝 -Z 的三角形 */
  _trim(i0) { const I = this.idx, N = this.nor, out = I.splice(i0); for (let i = 0; i < out.length; i += 3) if (N[out[i] * 3 + 2] > -0.99) I.push(out[i], out[i + 1], out[i + 2]); }
  geometry() { const g = super.geometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
  /** 横招牌，宽 w（高 = w/4）；o 同 add */
  hsign(i, w, surf, o) { i %= HS.length; const x = (i % 3) * HW + 2, y = HY + Math.floor(i / 3) * HH + 2; return this.cell([x, y, HW - 4, HH - 4], w, w / 4, '#fff', surf, o); }
  vsign(i, h, surf, o) { i %= VS.length; return this.cell([i * VW + 2, VY + 2, VW - 4, VH - 4], h * VW / VH, h, '#fff', surf, o); }
  /** 贴一格图集 */
  cell([x, y, cw, ch], w, h, c, surf, o) { const p = 1.5, a = (x + p) / AW, b = (x + cw - p) / AW, t = 1 - (y + p) / AH, d = 1 - (y + ch - p) / AH; return this.add(quad(w, h), c, surf, { ao: 0, ...o, uvs: [a, t, b, t, a, d, b, d] }); }
}

/** 用楼房材质直接拼一个网格；skin：颜色 → 细节层号 */
export function cityMesh(fn, skin = {}, { cast = true, ao = 0.2 } = {}) { const k = new CityKit({ ao }); k.skin = skin; fn(k); const m = new THREE.Mesh(k.geometry(), cityMat()); m.castShadow = cast; m.receiveShadow = true; return m; }

// ---------------------------------------------------------------- 部件
class Block {
  constructor(k, r, time, lite = false) { this.lite = lite; k.flush = true; this.k = k; this.r = r; this.night = time === 'night' || time === 'rain'; this.litP = { night: 0.66, rain: 0.5, dusk: 0.34, sunset: 0.2, dawn: 0.05 }[time] ?? 0.2; this.glowS = this.night ? NIGHT : time === 'dusk' ? 'lit' : 'satin'; }
  glass() { const r = this.r; if (r.chance(this.litP)) return [r.pick(['#ffc060', '#ffae48', '#ffd48a', '#ffc060', '#f59a5c', '#8fdccb']), this.night ? NIGHT : 'lit']; return [this.night ? r.pick(['#3b4a5c', '#4a4460']) : r.pick(['#2f5f64', '#3a7074', '#4c8583']), 'glassy']; }
  /** 一片有内景的玻璃：亮的看得见窗帘、灯和人影，暗的映着天 */
  inside(w, h, o) { const r = this.r, lit = r.chance(this.litP), i = r.int(0, 7); this.k.cell(lit ? CELL.lit(i) : CELL.dark(i), w, h, lit ? r.pick(['#ffc878', '#ffb45c', '#ffdc9c', '#ffc878', '#f7a868', '#a9e3d4']) : this.night ? '#5f7884' : r.pick(['#8fb4b4', '#7fa6aa', '#a3bdb6']), lit ? (this.night ? GLOWIN : DUSKIN) : 'glassy', o); }
  /** 正面窗：框 + 玻璃 + 窗台 + 窗楣 */
  win(x, y, z, w, h, o = {}) {
    const { k, lite } = this, fr = o.frame ?? CREAM; k.add(lite ? quad(w + 0.24, h + 0.24) : box(w + 0.24, h + 0.24, 0.16, 0), fr, 'satin', { x, y, z: z + (lite ? 0.08 : 0.02), ao: 0 }); this.inside(w, h, { x, y, z: z + 0.105 });
    if (o.head && !lite) k.add(box(w + 0.5, 0.16, 0.3, 0), fr, 'satin', { x, y: y + h / 2 + 0.18, z: z + 0.1, ao: 0 });
    if (o.sill !== false) k.add(box(w + 0.36, 0.1, 0.24, 0), o.sillC ?? fr, 'satin', { x, y: y - h / 2 - 0.12, z: z + 0.1, ao: 0 });
  }
  /** 便宜窗：只有两片面 */
  pane(x, y, z, w, h, ry = 0, fr = null) { const n = [Math.sin(ry), Math.cos(ry)]; if (fr) this.k.add(quad(w + 0.22, h + 0.22), fr, 'satin', { x: x + n[0] * 0.04, y, z: z + n[1] * 0.04, ry, ao: 0 }); this.inside(w, h, { x: x + n[0] * 0.085, y, z: z + n[1] * 0.085, ry }); }
  /** 两侧山墙的窗 */
  sides(W, D, ys, zs, w, h, fr) { for (const s of [1, -1]) for (const y of ys) for (const z of zs) this.pane((s * W) / 2, y, z, w, h, (s * PI) / 2, fr); void D; }
  /** 条纹雨棚 */
  awning(x, y, z, w, d, a, b = CREAM) { const n = Math.max(3, Math.round(w / 0.8)), e = w / n; for (let i = 0; i < n; i++) { const c = i & 1 ? b : a, X = x - w / 2 + e * i; this.k.add(hexa([[X, y - 0.55, z + d], [X + e, y - 0.55, z + d], [X, y - 0.06, z], [X + e, y - 0.06, z], [X, y - 0.5, z + d], [X + e, y - 0.5, z + d], [X, y, z], [X + e, y, z]], 0), c, 'cloth', { ao: 0 }); this.k.add(quad(e, 0.2), c, 'cloth', { x: X + e / 2, y: y - 0.62, z: z + d + 0.005, ao: 0 }); } }
  /** 沿街店面：壁柱 + 橱窗内景 + 门 + 招牌 + 雨棚；o.shut 为关着的卷帘门 */
  shop(W, h, z, sign, a, o = {}) {
    const { k, r } = this, S = this.night ? GLOWIN : [0.5, 0, 0.62], n = Math.max(2, Math.round(W / 3)), e = (W - 0.6) / n, door = r.int(0, n - 1), top = h - 1.25, i0 = r.int(0, 7);
    k.add(box(W - 0.02, h, 0.12, 0), o.base ?? INK, 'satin', { y: h / 2, z: z + 0.02 }); // 比两边的柱子窄一厘米，侧面不齐平
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.3 + e * (i + 0.5);
      if (i === door) { k.add(quad(1.5, top - 0.1), a, 'satin', { x, y: top / 2, z: z + 0.115 }); k.cell(CELL.lit(i0), 1.05, top - 1.1, '#ffdca6', S, { x, y: top / 2 + 0.35, z: z + 0.15 }); k.add(box(0.08, 0.4, 0.1, 0), GOLD, 'gold', { x: x + 0.6, y: 1.15, z: z + 0.16, ao: 0 }); if (e > 2.4) k.cell(CELL.post(r.int(0, 7)), 0.5, 0.75, '#fff', 'satin', { x: x + 1.05, y: 1.6, z: z + 0.12 }); }
      else { k.cell(CELL.shop(i0 + i), e - 0.35, top - 0.75, '#fff', S, { x, y: (top - 0.75) / 2 + 0.65, z: z + 0.115 }); k.add(box(e - 0.25, 0.5, 0.16, 0), a, 'satin', { x, y: 0.34, z: z + 0.1, ao: 0 }); k.add(box(e - 0.2, 0.09, 0.26, 0), CREAM, 'satin', { x, y: 0.64, z: z + 0.12, ao: 0 }); }
    }
    for (const s of [1, -1]) k.add(box(0.34, h - 0.1, 0.3, 0), o.board ?? CREAM, 'satin', { x: s * (W / 2 - 0.17), y: h / 2, z: z + 0.12 });
    k.hsign(sign, Math.min(W - 0.8, 4.6), this.glowS, { y: h - 0.52, z: z + 0.26 }); k.add(box(Math.min(W - 0.6, 4.8), 1.32, 0.2, 0.03), o.board ?? CREAM, 'satin', { y: h - 0.52, z: z + 0.14 });
    if (this.litP > 0.15 && !this.lite) for (const s of [1, -1]) { k.add(box(0.05, 0.05, 0.5, 0), INK, 'satin', { x: s * 1.5, y: h + 0.3, z: z + 0.4, ao: 0 }); k.add(cyl(0.16, 0.05, 0.2, 6, 0), INK, 'satin', { x: s * 1.5, y: h + 0.24, z: z + 0.68, ao: 0 }); k.add(quad(0.2, 0.2), '#ffd48a', 'glow', { x: s * 1.5, y: h + 0.13, z: z + 0.68, rx: PI / 2, ao: 0 }); }
    if (o.awning !== false) this.awning(0, top + 0.12, z + 0.06, W - 0.4, 1.15, a);
  }
  /** 檐口：一条挑出的线脚 + 一排小托座 */
  cornice(W, y, z, c, h = 0.5) { const { k, lite } = this, n = lite ? 0 : Math.round(W / 0.9); k.add(box(W, h, 0.5, lite ? 0 : 0.05), c, 'satin', { y, z: z + 0.12 }); k.add(box(W + 0.16, 0.14, 0.72, 0), c, 'satin', { y: y + h / 2, z: z + 0.16, ao: 0 }); for (let i = 0; i < n; i++) k.add(box(0.22, 0.3, 0.26, 0), c, 'satin', { x: -W / 2 + (W / n) * (i + 0.5), y: y - h / 2 - 0.12, z: z + 0.14, k: 0.8, ao: 0 }); }
  /** 消防梯：每层一个铁平台 + 栏杆 + 斜梯 */
  escape(x, y0, z, n, fh, w = 3.4) {
    const { k } = this, C = '#33464a', S = 'satin';
    for (let i = 0; i < n; i++) { const y = y0 + i * fh, s = i & 1 ? 1 : -1; k.add(box(w, 0.08, 1.0, 0), C, S, { x, y, z: z + 0.55, ao: 0 }); for (const yy of this.lite ? [0.95] : [0.5, 0.95]) k.add(box(w, 0.05, 0.05, 0), C, S, { x, y: y + yy, z: z + 1.03, ao: 0 }); for (let j = 0; j < 7; j += this.lite ? 3 : 1) k.add(quad(0.05, 0.95), C, S, { x: x - w / 2 + (j * w) / 6, y: y + 0.48, z: z + 1.05, ao: 0 }); for (const e of [1, -1]) k.add(box(0.05, 0.05, 1, 0), C, S, { x: x + (e * w) / 2, y: y + 0.95, z: z + 0.55, ao: 0 });
      if (i < n - 1) for (const o of this.lite ? [0.8] : [0.35, 0.8]) k.add(box(0.07, Math.hypot(fh, w * 0.62), 0.09, 0), C, S, { x, y: y + fh / 2, z: z + o, rz: s * Math.atan2(w * 0.62, fh), ao: 0 }); }
  }
  /** 水落管 */
  pipe(x, y, z, h) { if (!this.lite) this.k.add(cyl(0.07, 0.07, h, 5, 0), '#7d7468', 'satin', { x, y, z: z + 0.1, ao: 0 }); }
  /** 竖招牌（垂直于墙面伸出），两面有字 */
  blade(i, x, y, z, h, c = INK) { const { k } = this, w = (h * VW) / VH; k.add(box(0.2, h + 0.2, w + 0.2, 0.03), c, 'satin', { x, y, z: z + w / 2 + 0.35 }); for (const s of [1, -1]) k.vsign(i, h, this.glowS, { x: x + s * 0.108, y, z: z + w / 2 + 0.35, ry: (s * PI) / 2 }); for (const o of [0.35, -0.35]) k.add(box(0.07, 0.07, 0.36, 0), STEEL, 'satin', { x, y: y + h * o, z: z + 0.16, ao: 0 }); }
  tank(x, y, z, s = 1, c = '#a8643a') { const { k } = this; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(box(0.14 * s, 1.1 * s, 0.14 * s, 0), INK, 'satin', { x: x + a * 0.7 * s, y: y + 0.55 * s, z: z + b * 0.7 * s }); k.add(cyl(1.15 * s, 1.15 * s, 1.7 * s, 12, 0.04), c, 'satin', { x, y: y + 1.95 * s, z }); k.add(cyl(1.3 * s, 0.06, 0.8 * s, 12, 0), INK, 'satin', { x, y: y + 3.2 * s, z }); for (const o of [1.5, 2.4]) k.add(cyl(1.18 * s, 1.18 * s, 0.09, 12, 0), STEEL, 'satin', { x, y: y + o * s, z, ao: 0 }); }
  ac(x, y, z) { this.k.add(box(1.0, 0.65, 0.5, 0), '#cfc4ae', 'satin', { x, y, z: z + 0.27 }); this.k.add(quad(0.46, 0.46), INK, 'satin', { x: x - 0.15, y, z: z + 0.53, ao: 0 }); }
  roofUnit(x, y, z) { this.k.add(box(1.8, 1.0, 1.3, 0.06), '#b8ae9a', 'satin', { x, y: y + 0.5, z }); this.k.add(cyl(0.42, 0.42, 0.1, 10, 0), INK, 'satin', { x, y: y + 1.05, z }); }
  antenna(x, y, z, h) { const { k } = this; k.add(cyl(0.07, 0.03, h, 5, 0), INK, 'satin', { x, y: y + h / 2, z }); for (let i = 0; i < 3; i++) k.add(box(1.4 - i * 0.35, 0.05, 0.05, 0), INK, 'satin', { x, y: y + h * (0.55 + i * 0.14), z, ao: 0 }); if (this.litP > 0.15) k.add(sphere(0.13, 6, 4), '#ff1c06', [0.6, 0, 0.55], { x, y: y + h, z }); }
  door(x, z, c, w = 1.2, h = 2.3, y = 0) { const { k } = this; k.add(box(w + 0.3, h + 0.2, 0.14, 0), CREAM, 'satin', { x, y: y + h / 2 + 0.05, z: z + 0.04 }); k.add(quad(w, h), c, 'satin', { x, y: y + h / 2, z: z + 0.12 }); k.add(quad(w * 0.5, h * 0.28), ...this.glass(), { x, y: y + h * 0.72, z: z + 0.125, ao: 0 }); k.add(box(0.09, 0.09, 0.09, 0), GOLD, 'gold', { x: x + w * 0.34, y: y + h * 0.45, z: z + 0.16, ao: 0 }); }
}
/** 人字屋顶：脊沿 axis，e 为出檐 */
function gable(k, W, D, h, y, axis, c, wall, e = 0.5, z = 0, x = 0) {
  const w = axis === 'x' ? D : W, l = axis === 'x' ? W : D, a = axis === 'x' ? { ry: PI / 2 } : {}, t = 0.24, hw = w / 2, k1 = h / hw;
  k.at({ x, y, z, ...a }, () => { k.add(extrude([[-hw, 0], [hw, 0], [0, h]], l - 0.1, 0), wall, 'matte'); for (const s of [1, -1]) k.add(extrude([[s * (hw + e), -e * k1], [s * (hw + e), -e * k1 + t], [0, h + t], [0, h]], l + e * 1.4, 0.03), c, 'satin'); });
}

// ---------------------------------------------------------------- 住宅区
const HOUSE = ['#e9bf8c', '#d9775a', '#f1dfb6', '#86ab92', '#e3a552', '#c98f86', '#7f9fa3', '#e8cfa0'], ROOF = ['#a8402c', '#2f6a66', '#8a4a34', '#c4552f', '#5c4552', '#2f6a66', '#a8402c', '#7a3f38'];
function suburb(B, i) {
  const { k, r } = B, wall = HOUSE[i], roof = ROOF[i]; k.skin = { [roof]: LY.roof, [wall]: [LY.siding, LY.stucco, LY.siding, LY.brick, LY.siding, LY.stucco, LY.brick, LY.siding][i], '#b5604a': LY.brick, '#a8744a': LY.wood, '#9a8674': LY.concrete };
  if (i === 3 || i === 6) { // 街角小店
    const W = 9.5, D = 8, h = 3.9, Z = 3.35; k.add(box(W, 7, D - 1.2, 0.08), wall, 'matte', { y: 3.5, z: -0.4 }); B.shop(W - 0.6, h, Z - 0.35, i === 3 ? 3 : 6, i === 3 ? RED : TEAL); for (const x of [-3, 0, 3]) B.win(x, 5.35, Z - 0.4, 1.3, 1.5); B.sides(W, D, [5.3], [-2, 0.8], 1.2, 1.4, CREAM);
    k.add(box(W + 0.4, 0.5, D - 0.8, 0.08), CREAM, 'satin', { y: 7.1, z: -0.4 }); B.roofUnit(-2.4, 7.3, -1.5); if (i === 6) B.tank(2.4, 7.3, -1.4, 0.8); else B.antenna(2.6, 7.3, -1.5, 2.6); return [W + 0.4, D];
  }
  const W = 9 + (i % 3) * 0.9, D = 9.4, bd = 6.6, bz = -1.2, H = 5.7, Z = bz + bd / 2, ax = i & 1 ? 'x' : 'z', dx = i % 4 < 2 ? 2.2 : -2.2; // 门的位置
  k.add(box(W + 0.2, 0.5, bd + 0.2, 0.05), '#9a8674', 'matte', { y: 0.25, z: bz }); k.add(box(W, H, bd, 0.06), wall, 'matte', { y: 0.4 + H / 2, z: bz }); k.add(box(W + 0.06, 0.16, bd + 0.06, 0), CREAM, 'satin', { y: 3.25, z: bz }); gable(k, W, bd, ax === 'x' ? 2.5 : 2.9, 0.4 + H, ax, roof, wall, 0.55, bz);
  B.door(dx, Z, r.pick([RED, TEAL, '#8a4a2c']), 1.15, 2.2, 0.45); B.win(-dx, 1.95, Z, 2.1, 1.5); B.win(dx, 4.7, Z, 1.3, 1.35); B.win(-dx, 4.7, Z, 1.5, 1.35); if (ax === 'z') { k.add(cyl(0.55, 0.55, 0.1, 14, 0), CREAM, 'satin', { y: 7.35, z: Z + 0.02, rx: PI / 2 }); k.add(cyl(0.4, 0.4, 0.12, 12, 0), ...B.glass(), { y: 7.35, z: Z + 0.03, rx: PI / 2 }); } B.sides(W, bd, [1.95, 4.7], [bz - 1.6, bz + 1.4], 1.1, 1.3, CREAM);
  // 门廊
  k.add(box(4.2, 0.42, 2.0, 0.04), '#a8744a', 'satin', { x: dx * 0.8, y: 0.21, z: Z + 1 }); k.add(box(1.6, 0.2, 0.5, 0.02), '#a8744a', 'satin', { x: dx, y: 0.1, z: Z + 2.2 }); for (const s of [1, -1]) k.add(box(0.18, 2.5, 0.18, 0.02), CREAM, 'satin', { x: dx * 0.8 + s * 1.9, y: 1.65, z: Z + 1.8 }); k.add(hexa([[dx * 0.8 - 2.3, 2.85, Z + 2.2], [dx * 0.8 + 2.3, 2.85, Z + 2.2], [dx * 0.8 - 2.3, 3.35, Z - 0.1], [dx * 0.8 + 2.3, 3.35, Z - 0.1], [dx * 0.8 - 2.3, 3.02, Z + 2.2], [dx * 0.8 + 2.3, 3.02, Z + 2.2], [dx * 0.8 - 2.3, 3.55, Z - 0.1], [dx * 0.8 + 2.3, 3.55, Z - 0.1]], 0.02), roof, 'satin'); if (B.litP > 0.2) k.add(sphere(0.15, 6, 5), '#ffc060', 'glow', { x: dx, y: 2.75, z: Z + 0.5 });
  k.add(box(0.95, 2.6, 0.95, 0.05), '#b5604a', 'matte', { x: -dx * 1.2, y: H + 2.2, z: bz - 1 }); k.add(box(1.15, 0.24, 1.15, 0.03), CREAM, 'satin', { x: -dx * 1.2, y: H + 3.5, z: bz - 1 });
  // 篱笆与灌木
  for (let j = 0; j < 3; j++) k.add(new THREE.IcosahedronGeometry(0.62, 1), j & 1 ? '#6f9a4c' : '#557f45', 'matte', { x: -dx * (0.55 + j * 0.42), y: 0.42, z: Z + 0.65, sy: 0.85 }); for (let j = 0; j < 7; j++) { const x = -Math.sign(dx) * (0.9 + j * 0.6); if (Math.abs(x) < W / 2) k.add(box(0.16, 0.85, 0.07, 0), CREAM, 'satin', { x, y: 0.45, z: Z + 3.1 }); } k.add(box(W / 2 - 0.8, 0.1, 0.06, 0), CREAM, 'satin', { x: -Math.sign(dx) * (W / 4 + 0.35), y: 0.6, z: Z + 3.06, ao: 0 });
  return [W + 0.9, D];
}

// ---------------------------------------------------------------- 市中心
const TOWN = ['#d9805a', '#e9c792', '#b5584a', '#6f9d96', '#cf9c68', '#9a5a52', '#e3a866', '#64848c'];
function downtown(B, i) {
  const { k, r } = B, wall = TOWN[i], W = [12, 14, 11, 13, 10.5, 15, 12.5, 11.5][i], D = 11, Z = D / 2 - 0.4, fl = [6, 9, 8, 7, 10, 3, 5, 11][i], fh = 3.2, b = 4.6, H = b + fl * fh, trim = i % 3 === 1 ? '#b5584a' : CREAM; k.skin = { [wall]: [LY.brick, LY.concrete, LY.brick, LY.stucco][i % 4], '#2f6a66': LY.roof };
  k.add(box(W, H, D - 0.8, 0.12), wall, 'matte', { y: H / 2, z: -0.4 + 0.4 - 0.4 }); const zf = Z - 0.4; B.shop(W - 0.7, b, zf, [1, 2, 6, 10, 4, 7, 17, 15][i], [RED, TEAL, '#c98a2c', RED, TEAL, '#8a2a3a', TEAL, RED][i]);
  k.add(box(W + 0.35, 0.32, D - 0.45, 0.05), trim, 'satin', { y: b + 0.12, z: -0.4 }); B.pipe(-W / 2 + 0.22, H / 2 + 2, zf, H - 4.6);
  const st = i % 4, n = Math.round((W - 1.2) / 2.6), e = (W - 1.2) / n;
  for (let f = 0; f < fl; f++) {
    const y = b + fh * (f + 0.55);
    if (st === 0) for (let c = 0; c < n; c++) B.win(-W / 2 + 0.6 + e * (c + 0.5), y, zf, 1.35, 1.75, { frame: trim, sill: f % 2 === 0, head: f === 0 || f === fl - 1 });
    else if (st === 1) { k.add(quad(W - 0.8, 1.9), trim, 'satin', { y, z: zf + 0.03, ao: 0 }); for (let c = 0; c < n; c++) B.pane(-W / 2 + 0.6 + e * (c + 0.5), y, zf + 0.02, e - 0.2, 1.6); }
    else if (st === 2) { for (let c = 0; c < n; c++) B.pane(-W / 2 + 0.6 + e * (c + 0.5), y, zf, 1.3, 2.1, 0, trim); if (f % 3 === 2) k.add(box(W + 0.12, 0.18, 0.3, 0), trim, 'satin', { y: y + 1.55, z: zf + 0.06, ao: 0 }); }
    else for (let c = 0; c < n; c++) { const x = -W / 2 + 0.6 + e * (c + 0.5); B.pane(x, y + 0.1, zf, 1.7, 1.9, 0, trim); if ((c + f) % 2 === 0) { k.add(box(2.1, 0.12, 0.85, 0), trim, 'satin', { x, y: y - 1.05, z: zf + 0.42 }); k.add(box(2.1, 0.62, 0.07, 0), r.pick([RED, TEAL, GOLD]), 'satin', { x, y: y - 0.7, z: zf + 0.82, ao: 0 }); } }
    for (const s of [1, -1]) for (const z of [-3.2, 0, 3.0]) B.pane((s * W) / 2, y, z - 0.4, 1.4, 1.6, (s * PI) / 2, trim);
  }
  if (st === 0 || st === 2) for (let c = 0; c <= n; c += st ? 1 : n) k.add(box(0.4, H - b, 0.35, 0.04), st ? wall : trim, 'satin', { x: Math.max(-W / 2 + 0.2, Math.min(W / 2 - 0.2, -W / 2 + 0.6 + e * c)), y: (H + b) / 2, z: zf + 0.1 });
  // 顶部
  k.add(box(W + 0.3, 0.6, D - 0.5, 0.05), trim, 'satin', { y: H + 0.1, z: -0.4 }); B.cornice(W + 0.3, H - 0.1, zf, trim); let top = H + 0.4;
  if (st === 2 || i === 0) B.escape(i === 0 ? W * 0.24 : -W * 0.2, b + 0.5, zf, Math.min(fl, 6), fh); if (st !== 1) for (let f = 1; f < Math.min(fl, 6); f += 2) B.ac(W * (f % 4 === 1 ? 0.36 : -0.36), b + fh * f + 0.35, zf);
  if (i === 2 || i === 4 || i === 7) { const h2 = 3.4; k.add(box(W * 0.66, h2, D * 0.55, 0.1), wall, 'matte', { y: top + h2 / 2, z: -0.6 }); for (const x of [-1.8, 0, 1.8]) B.pane(x, top + 1.8, -0.6 + D * 0.275, 1.1, 1.8, 0, trim); k.add(box(W * 0.7, 0.4, D * 0.6, 0.06), trim, 'satin', { y: top + h2, z: -0.6 }); top += h2 + 0.2; if (i === 2) k.add(taper(4.4, 3.2, 4.4, 0.3, 0.3, 0.05), '#2f6a66', 'satin', { y: top + 1.6, z: -0.6 }); B.antenna(0, i === 2 ? top + 3 : top, -0.6, 4.5); } else { B.roofUnit(W * 0.24, top, -2); B.tank(-W * 0.22, top, -1.2, 1.15, i & 1 ? '#8a4a34' : '#a8643a'); if (i === 5) { k.add(box(9, 2.7, 0.3, 0.05), INK, 'satin', { y: top + 2, z: 3.2 }); k.hsign(7, 8.6, B.glowS, { y: top + 2, z: 3.37 }); for (const x of [-3.4, 3.4]) k.add(box(0.18, 1, 0.18, 0), INK, 'satin', { x, y: top + 0.4, z: 3.1 }); } }
  if (i !== 5) B.blade([7, 5, 0, 8, 10, 0, 2, 1][i], (i & 1 ? 1 : -1) * (W / 2 - 0.5), b + 4.6, zf, 5.2);
  return [W + 0.5, D];
}

// ---------------------------------------------------------------- 夜市老街
const MARK = ['#a8584c', '#c98a58', '#4f8488', '#cc9a5c', '#6f8f86', '#b5503f'];
function market(B, i) {
  const { k, r } = B, wall = MARK[i % 6], W = [7.2, 8.4, 6.6, 9, 7.6, 8][i % 6], D = 9, zf = 3.6, fl = [3, 2, 4, 3, 2, 4][i % 6], fh = 3, b = 4.1, H = b + fl * fh, tr = i & 1 ? '#f0cf9a' : '#e9b06a'; k.skin = { [wall]: i % 3 === 1 ? LY.stucco : LY.brick, '#2f6a66': LY.roof };
  k.add(box(W, H, D - 0.9, 0.08), wall, 'matte', { y: H / 2, z: -0.45 }); B.shop(W - 0.4, b, zf, [8, 0, 9, 10, 1, 19][i % 6], [RED, GOLD, TEAL, RED, '#c98a2c', '#a83a5a'][i % 6]);
  const n = i % 2 ? 3 : 2, e = (W - 0.8) / n;
  for (let f = 0; f < fl; f++) { const y = b + fh * (f + 0.55); for (let c = 0; c < n; c++) { const x = -W / 2 + 0.4 + e * (c + 0.5); B.win(x, y, zf, 1.35, 1.5, { frame: tr, sill: false, head: f === fl - 1 }); if (r.chance(0.35)) B.ac(x, y - 1.15, zf); else if (r.chance(0.5)) { k.add(box(e - 0.35, 0.1, 0.9, 0), tr, 'satin', { x, y: y - 1.1, z: zf + 0.45 }); for (let j = 0; j < 5; j++) k.add(quad(0.07, 0.7), INK, 'satin', { x: x - e * 0.38 + j * e * 0.19, y: y - 0.72, z: zf + 0.86, ao: 0 }); k.add(box(e - 0.35, 0.07, 0.08, 0), INK, 'satin', { x, y: y - 0.36, z: zf + 0.86, ao: 0 }); for (let j = 0; j < 2; j++) k.add(quad(0.5, 0.6), r.pick(['#ef6a3a', '#5fc0b0', '#ffd08a', '#e88aa0']), 'cloth', { x: x - 0.35 + j * 0.7, y: y - 0.72, z: zf + 0.92, ao: 0 }); } } for (const s of [1, -1]) for (const z of [-2.5, 0.8]) B.pane((s * W) / 2, y, z, 1.1, 1.3, (s * PI) / 2, tr); k.add(box(W + 0.1, 0.14, D - 0.8, 0), tr, 'satin', { y: b + fh * f + 0.02, z: -0.45, ao: 0 }); }
  B.pipe(W / 2 - 0.2, H / 2 + 2, zf, H - 4.4); if (i === 2) B.escape(0.4, b + 0.5, zf, fl, fh, 3); if (i % 3 !== 0) B.cornice(W + 0.1, H - 0.1, zf, tr, 0.4);
  B.blade((i * 5 + 4) % 12, -W / 2 + 0.55, b + 3.0 + (fl > 2 ? 1 : 0), zf, 4.2, RED); B.blade((i * 7 + 9) % 12, W / 2 - 0.5, b + 2.0, zf, 3.0, TEAL);
  if (B.glowS !== 'satin') { const nc = r.pick(['#ff3606', '#12c9a8', '#ffa010']); for (const s of [1, -1]) k.add(box(0.09, H - b - 0.8, 0.09, 0), nc, 'glow', { x: s * (W / 2 - 0.12), y: (H + b) / 2, z: zf + 0.12, ao: 0 }); k.add(box(W - 0.24, 0.09, 0.09, 0), nc, 'glow', { y: H - 0.35, z: zf + 0.12, ao: 0 }); }
  if (i % 3 === 0) { for (const s of [1, -1]) k.add(hexa([[-W / 2 - 0.5, H - 0.15, s * 4.9 - 0.45], [W / 2 + 0.5, H - 0.15, s * 4.9 - 0.45], [-W / 2 - 0.2, H + 1.7, -0.45], [W / 2 + 0.2, H + 1.7, -0.45], [-W / 2 - 0.5, H + 0.12, s * 4.9 - 0.45], [W / 2 + 0.5, H + 0.12, s * 4.9 - 0.45], [-W / 2 - 0.2, H + 2, -0.45], [W / 2 + 0.2, H + 2, -0.45]], 0), '#2f6a66', 'satin'); k.add(box(W + 0.8, 0.35, 0.4, 0.08), GOLD, 'satin', { y: H + 1.95, z: -0.45 }); } else { k.add(box(W + 0.3, 0.5, D - 0.6, 0.06), tr, 'satin', { y: H + 0.1, z: -0.45 }); B.tank(W * 0.2, H + 0.3, -1.6, 0.75, '#5f8088'); B.antenna(-W * 0.3, H + 0.3, -1, 2.8); }
  return [W + 0.3, D];
}

// ---------------------------------------------------------------- 港区
function harbor(B, i) {
  const { k, r } = B, wall = ['#b9694b', '#7f978c', '#cda260', '#5f8890', '#a8503a', '#948d78'][i % 6], W = [18, 16, 20, 15, 17, 12][i % 6], D = 14, Z = D / 2 - 0.3, H = [7, 7.5, 8, 9, 8.5, 12][i % 6]; k.skin = { [wall]: [LY.brick, LY.metal, LY.metal, LY.brick, LY.brick, LY.stucco][i % 6], '#5f6a68': LY.metal, '#a8503a': i === 1 ? LY.metal : LY.brick, '#3f7470': LY.metal, '#3f5a5c': LY.metal, '#5a5450': LY.concrete, '#b9563a': LY.brick, [RED]: LY.metal, [TEAL]: LY.metal };
  const gate = (x, w, h, c) => { k.add(box(w + 0.5, h + 0.3, 0.2, 0), CREAM, 'satin', { x, y: h / 2 + 0.1, z: Z }); k.add(quad(w, h), c, 'satin', { x, y: h / 2, z: Z + 0.12 }); for (let j = 1; j < 6; j++) k.add(quad(w, 0.08), INK, 'satin', { x, y: (j * h) / 6, z: Z + 0.155, ao: 0 }); if (B.litP > 0.2) k.add(box(0.5, 0.2, 0.4, 0), '#ffc060', 'glow', { x, y: h + 0.55, z: Z + 0.3 }); };
  k.add(box(W, H, D - 0.6, 0.06), wall, 'matte', { y: H / 2 }); k.add(box(W + 0.1, 0.9, D - 0.5, 0), '#5a5450', 'matte', { y: 0.45 });
  if (i % 6 === 5) { for (let f = 0; f < 3; f++) { k.add(quad(W - 1, 1.6), CREAM, 'satin', { y: 3 + f * 3.4, z: Z + 0.02, ao: 0 }); for (let c = 0; c < 5; c++) B.pane(-W / 2 + 1.5 + c * 2.25, 3 + f * 3.4, Z + 0.02, 1.9, 1.35); } k.add(box(W + 0.5, 0.5, D, 0.06), CREAM, 'satin', { y: H }); k.add(cyl(2.2, 2.2, 2.4, 12, 0.08), CREAM, 'satin', { y: H + 1.3 }); for (let j = 0; j < 10; j++) { const a = (j / 10) * PI * 2 + 0.3; k.add(quad(1.1, 1.3), ...B.glass(), { x: Math.sin(a) * 2.2, y: H + 1.5, z: Math.cos(a) * 2.2, ry: a, ao: 0 }); } k.add(cyl(2.5, 2.3, 0.4, 12, 0.05), RED, 'satin', { y: H + 2.7 }); B.antenna(0, H + 2.8, 0, 4); k.hsign(13, 6, B.glowS, { y: 1.75, z: Z + 0.1 }); return [W, D]; }
  gate(-W * 0.24, 4.4, 4.6, i & 1 ? RED : TEAL); gate(W * 0.24, 4.4, 4.6, i & 1 ? RED : TEAL); B.door(0, Z, '#8a4a2c', 1.2, 2.3); k.add(box(6.7, 1.75, 0.16, 0.03), INK, 'satin', { y: H - 1.05, z: Z + 0.05 }); k.hsign([12, 13, 9, 12, 20, 13][i % 6], 6.4, B.glowS, { y: H - 1.05, z: Z + 0.14 }); for (const s of [1, -1]) for (const z of [-4, 0, 4]) B.pane((s * W) / 2, H - 2, z, 2.4, 1.2, (s * PI) / 2, CREAM);
  if (i % 3 === 0) { const n = 4, e = W / n; for (let j = 0; j < n; j++) { k.add(extrude([[0, 0], [e, 0], [e, 0.25], [0.3, 2.4], [0, 2.4]], D - 0.4, 0), wall, 'matte', { x: -W / 2 + j * e, y: H }); k.add(quad(D - 1.6, 1.7), ...B.glass(), { x: -W / 2 + j * e - 0.02, y: H + 1.25, ry: -PI / 2, ao: 0 }); k.add(box(Math.hypot(e, 2.2), 0.14, D, 0), '#5f6a68', 'satin', { x: -W / 2 + j * e + e / 2 + 0.12, y: H + 1.4, rz: -Math.atan2(2.15, e - 0.3), ao: 0 }); } } else if (i % 3 === 1) { const p = arcPts(0, 0, 1, 0, PI, 10).map(([x, y]) => [x * (W / 2 + 0.35), y * 3.4]); k.add(extrude(p, D, 0.05), i === 1 ? '#a8503a' : '#3f7470', 'satin', { y: H - 0.05 }); for (let j = 0; j < 4; j++) k.add(cyl(0.45, 0.45, 0.7, 8, 0.04), STEEL, 'satin', { y: H + 3.6, z: -4.5 + j * 3 }); } else { gable(k, W, D - 0.6, 3, H, 'x', '#3f5a5c', wall, 0.5); }
  if (i === 0 || i === 4) { const x = W * 0.34; k.add(cyl(1.0, 0.72, 11, 12, 0.04), '#b9563a', 'matte', { x, y: H + 5.5, z: -3.5 }); for (const y of [8, 9.6]) k.add(cyl(0.83, 0.79, 0.8, 12, 0), CREAM, 'satin', { x, y: H + y, z: -3.5 }); if (B.litP > 0.15) k.add(sphere(0.2, 6, 4), '#ff1c06', [0.6, 0, 0.55], { x, y: H + 11.2, z: -3.5 }); }
  return [W + 0.6, D];
}

// ---------------------------------------------------------------- 高速沿线
function highway(B, i) {
  const { k } = B; i %= 6; k.skin = { '#b9402c': LY.wood, '#d9a04a': LY.wood, '#5c4a4a': LY.roof, '#e3c08c': LY.stucco, '#7f9f8a': LY.metal, '#8a4a34': LY.roof, '#b98a5c': LY.brick, '#b9563a': LY.brick, '#f1dfb6': LY.siding, '#2f6a66': LY.roof, '#c9cfc4': LY.metal, '#d9cfb4': LY.metal }; const silo = (x, z, h, c = '#c9cfc4') => { k.add(cyl(1.7, 1.7, h, 14, 0.04), c, 'satin', { x, y: h / 2, z }); k.add(sphere(1.7, 14, 6), RED, 'satin', { x, y: h, z, sy: 0.6 }); for (let j = 1; j < 4; j++) k.add(cyl(1.74, 1.74, 0.14, 14, 0), STEEL, 'satin', { x, y: (j * h) / 4, z, ao: 0 }); };
  if (i === 0 || i === 3) { const c = i ? '#d9a04a' : '#b9402c', W = 9, D = 10, Z = 4.9; k.add(box(W, 4.2, D - 0.4, 0.05), c, 'matte', { x: -1.5, y: 2.1 }); const p = [[-4.9, 0], [4.9, 0], [3.4, 2.6], [0, 4], [-3.4, 2.6]]; k.add(extrude(p.map(([x, y]) => [x * 0.92, y]), D - 0.5, 0), c, 'matte', { x: -1.5, y: 4.15 }); for (const s of [1, -1]) for (const [a, b] of [[p[1], p[2]], [p[2], p[3]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); k.add(box(l + 0.1, 0.2, D + 0.6, 0.02), '#5c4a4a', 'satin', { x: -1.5 + (s * (a[0] + b[0])) / 2, y: 4.2 + (a[1] + b[1]) / 2, rz: s * Math.atan2(b[1] - a[1], b[0] - a[0]) }); } k.add(quad(4.2, 3.6), CREAM, 'satin', { x: -1.5, y: 1.8, z: Z - 0.07 }); for (const s of [1, -1]) { k.add(quad(1.85, 3.3), c, 'matte', { x: -1.5 + s * 1, y: 1.75, z: Z - 0.05 }); k.add(quad(0.16, 3.7), CREAM, 'satin', { x: -1.5 + s, y: 1.75, z: Z - 0.04, rz: s * 0.5, ao: 0 }); } B.win(-1.5, 6, Z - 0.1, 1.3, 1.3); silo(5, -1, 9.5); return [15, D]; }
  if (i === 1) { k.add(box(14, 6.2, 6, 0.06), '#e3c08c', 'matte', { y: 3.1, z: -1.5 }); for (let f = 0; f < 2; f++) for (let c = 0; c < 4; c++) { const x = -5.2 + c * 3.4; B.door(x - 0.7, 1.5, TEAL, 1, 2.1, 0.2 + f * 3); B.win(x + 0.8, 1.6 + f * 3, 1.5, 1.2, 1.1, { sill: false }); } k.add(box(14.2, 0.2, 1.7, 0), CREAM, 'satin', { y: 3.1, z: 2.3 }); k.add(box(14.2, 0.1, 0.1, 0), RED, 'satin', { y: 4.1, z: 3.1, ao: 0 }); for (let c = 0; c < 6; c++) k.add(box(0.14, 6, 0.14, 0), CREAM, 'satin', { x: -6.9 + c * 2.76, y: 3, z: 3.05 }); k.add(box(14.8, 0.35, 8, 0.05), RED, 'satin', { y: 6.3, z: -0.8 }); for (const x of [4.6, 6.4]) k.add(box(0.25, 5, 0.25, 0), INK, 'satin', { x, y: 8.5, z: -1 }); k.add(box(6.6, 1.8, 0.3, 0.04), INK, 'satin', { x: 4.2, y: 10.2, z: -0.8 }); k.hsign(15, 6.3, B.glowS === 'satin' ? 'lit' : B.glowS, { x: 4.2, y: 10.2, z: -0.63 }); return [15, 8]; }
  if (i === 2) { for (const x of [-4, 0.2]) silo(x, -1, 11, '#d9cfb4'); k.add(box(9, 4.5, 6, 0.06), '#7f9f8a', 'matte', { x: 1, y: 2.25, z: 1 }); gable(k, 9, 6, 2, 4.5, 'x', '#8a4a34', '#7f9f8a', 0.4, 1, 1); k.hsign(18, 5.4, B.glowS, { x: 1, y: 3.6, z: 4.1 }); B.door(3.2, 4, RED); B.win(-1, 1.6, 4, 1.6, 1.2); k.add(tube([[0.2, 11.8, -1], [2.5, 11.4, -0.6], [4.4, 5, 0.6]], 0.22, 6, 6), STEEL, 'satin'); return [13, 8]; }
  if (i === 4) { k.add(box(15, 7, 9, 0.06), '#b98a5c', 'matte', { y: 3.5 }); for (let c = 0; c < 5; c++) B.win(-5.8 + c * 2.9, 4.4, 4.5, 1.8, 2.2); k.add(box(15.4, 0.5, 9.4, 0.06), CREAM, 'satin', { y: 7 }); for (const x of [-4, 0]) { k.add(cyl(1.1, 0.75, 10, 12, 0.03), '#b9563a', 'matte', { x, y: 12, z: -2 }); k.add(cyl(0.82, 0.8, 0.9, 12, 0), CREAM, 'satin', { x, y: 16, z: -2 }); } k.hsign(20, 6, B.glowS, { x: 0, y: 1.7, z: 4.6 }); B.roofUnit(5, 7.2, 0); return [15.4, 9.4]; }
  k.add(box(8, 4.6, 6, 0.06), '#f1dfb6', 'matte', { x: -2, y: 2.3, z: 0 }); gable(k, 8, 6, 2.4, 4.6, 'x', '#2f6a66', '#f1dfb6', 0.5, 0, -2); B.door(-2, 3, RED); B.win(-4.4, 2, 3, 1.4, 1.3); B.win(0.4, 2, 3, 1.4, 1.3); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(box(0.2, 11, 0.2, 0), INK, 'satin', { x: 5 + a * 0.75, y: 5.4, z: b * 0.75, rx: -b * 0.085, rz: a * 0.085 }); for (const [y, w] of [[2.2, 2.1], [5, 1.62], [7.8, 1.14]]) for (const s of [1, -1]) { k.add(box(w, 0.12, 0.1, 0), INK, 'satin', { x: 5, y, z: (s * w) / 2 }); k.add(box(0.1, 0.12, w, 0), INK, 'satin', { x: 5 + (s * w) / 2, y }); k.add(box(0.08, 3.2, 0.06, 0), INK, 'satin', { x: 5, y: y + 1.4, z: (s * w * 0.88) / 2, rz: s * 0.55 }); } // 风车
  k.at({ x: 5, y: 11.2, z: 1.2 }, () => { for (let j = 0; j < 10; j++) k.add(taper(0.34, 2.2, 0.06, 0.75, 0.05, 0), j & 1 ? CREAM : RED, 'satin', { x: Math.sin(j * 0.628) * 1.35, y: Math.cos(j * 0.628) * 1.35, rz: -j * 0.628 }); k.add(cyl(0.3, 0.3, 0.3, 8, 0), INK, 'satin', { rx: PI / 2 }); }); return [13, 7];
}
// ---------------------------------------------------------------- 峡谷
function canyon(B, i) {
  const { k } = B, c = ['#d9935c', '#c97a4a', '#e3ad72', '#b9683f'][i % 4], W = 10, D = 8, Z = 3.6; k.add(taper(W, 4.2, 7, W - 0.7, 6.4, 0.3), c, 'matte', { y: 2.1 }); k.add(taper(W * 0.55, 3, 5.4, W * 0.5, 4.9, 0.25), c, 'matte', { x: i & 1 ? 1.8 : -1.8, y: 5.5, z: -0.4 }); for (let j = 0; j < 6; j++) k.add(cyl(0.13, 0.13, 0.8, 7, 0.02), '#7a4a2c', 'matte', { x: -3.7 + j * 1.5, y: 3.6, z: 3.5, rx: PI / 2 });
  k.at({ rx: -0.04 }, () => { B.door(0.2, Z - 0.13, TEAL); B.win(-3, 1.8, Z - 0.13, 1.4, 1.2, { frame: '#7a4a2c' }); B.win(3.2, 1.8, Z - 0.13, 1.4, 1.2, { frame: '#7a4a2c' }); }); B.awning(0.2, 3.1, Z - 0.1, 4, 1.1, RED); if (i % 2 === 0) B.tank(3, 4.1, -1, 0.8); return [W, D];
}

const FN = { suburb, downtown, market, harbor, highway, canyon }, N = { suburb: 8, downtown: 8, market: 6, harbor: 6, highway: 6, canyon: 4 };
const cache = new Map();
/** → {geometry, size:{x,y,z}}，按 主题/时间/变体/精细度 缓存；low / mid 用精简版（窗套、檐口托座、消防梯做减法） */
export function buildingGeo(seed = 0, { key = 'downtown', time = 'dusk' } = {}) {
  const fn = FN[key] || downtown, i = Math.abs(Math.floor(seed)) % (N[key] || 8), lite = cityTier() < 2, id = [key, time, i, lite].join();
  let e = cache.get(id);
  if (!e) {
    const k = new CityKit({ ao: 0.22 }), B = new Block(k, makeRng(i * 131 + 17), time, lite), [x, z] = lite ? withDetail({ e: 0.03, lite: 1 }, () => fn(B, i)) : fn(B, i), geometry = k.geometry(); geometry.userData.shared = true; geometry.computeBoundingBox();
    e = { geometry, size: { x, y: geometry.boundingBox.max.y, z } }; cache.set(id, e);
  }
  return e;
}
export const VARIANTS = N;
