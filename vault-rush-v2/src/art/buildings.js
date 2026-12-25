// 六种街区的楼房。每栋一个合并网格 + 共用一张招牌图集，正面朝 +Z，底面 y=0。
import * as THREE from 'three';
import { Kit, box, taper, cyl, sphere, extrude, quad, tube, hexa, arcPts } from './kit.js';
import { ToyMaterial, textTex, fitText } from './materials.js';
import { makeRng } from '../core/util.js';

const PI = Math.PI, INK = '#2f2430', CREAM = '#f6e6c4', STEEL = '#93a4a9', GOLD = '#ffc23a', RED = '#dd4a2c', TEAL = '#1f7a74';
const SIDE = { ry: -PI / 2 }, NIGHT = [0.6, 0, 0.58];

// ---------------------------------------------------------------- 招牌图集（左上角留白块给普通面用）
const AW = 1024, HW = 336, HH = 84, VW = 84, VH = 360, HY = 24, VY = 640;
const INKS = [['#dd3f20', '#ffe9b8'], ['#ffc23d', '#8a2413'], ['#1f7a74', '#fff0cc'], ['#fbeed0', '#d5391c'], ['#7a2f55', '#ffd3a8'], ['#33303c', '#ffa24a'], ['#f08a2c', '#fff4d6'], ['#2f5a7a', '#ffe08a']];
const HS = ['老王面馆', '聚宝典当', '福记金店', '便民超市', '好运彩票', '老李修车', '街角咖啡', '通宵录像厅', '夜宵大排档', '海鲜酒家', '金鱼茶餐厅', '旧书店', '远洋仓储', '第三码头', '老张农机', '星光旅馆', '洗衣店', '钟表眼镜', '丰收粮仓', '开心游戏厅', '平安五金'];
const VS = ['酒楼', '旅馆', '当铺', '桑拿', '烧烤', '药房', '麻将', '金行', '舞厅', '火锅', '照相', '茶馆'];
function drawAtlas(g, w, h) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  const cell = (x, y, cw, ch, i, fn) => { const [a, b] = INKS[(i * 5 + (i >> 2)) % INKS.length]; g.fillStyle = a; g.fillRect(x, y, cw, ch); g.strokeStyle = b; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, cw - 14, ch - 14); fn(b); };
  HS.forEach((t, i) => { const x = (i % 3) * HW, y = HY + Math.floor(i / 3) * HH; cell(x + 2, y + 2, HW - 4, HH - 4, i, (c) => fitText(g, t, x + HW / 2, y + HH / 2 + 3, HW - 44, 58, { color: c, stroke: c, sw: 1.5, spacing: 4 })); });
  VS.forEach((t, i) => { const x = i * VW, y = VY; cell(x + 2, y + 2, VW - 4, VH - 4, i + 3, (c) => { [...t].forEach((ch, j) => fitText(g, ch, x + VW / 2, y + VH * (j ? 0.72 : 0.28) + 3, VW - 20, 66, { color: c, stroke: c, sw: 2 })); }); });
}
let _mat = null;
/** 楼房材质（带招牌图集的玩具材质），给 InstancedMesh / 合并网格用 */
export function cityMat() {
  if (!_mat) { const t = textTex(AW, AW, drawAtlas); t.userData.shared = true; _mat = new ToyMaterial({ map: t }); _mat.userData.shared = true; }
  return _mat;
}
/** Kit + uv：普通零件指向白块，招牌指向图集格子 */
export class CityKit extends Kit {
  constructor(o) { super(o); this.uv = []; }
  add(geo, c, s, o = {}) { const n = geo.attributes.position.count, u = o.uvs; super.add(geo, c, s, o); for (let i = 0; i < n; i++) u ? this.uv.push(u[i * 2], u[i * 2 + 1]) : this.uv.push(8 / AW, 1 - 8 / AW); return this; }
  geometry() { const g = super.geometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
  /** 横招牌，宽 w（高 = w/4）；o 同 add */
  hsign(i, w, surf, o) { i %= HS.length; const x = (i % 3) * HW + 2, y = HY + Math.floor(i / 3) * HH + 2; return this._sign(w, w / 4, x, y, HW - 4, HH - 4, surf, o); }
  vsign(i, h, surf, o) { i %= VS.length; return this._sign(h * VW / VH, h, i * VW + 2, VY + 2, VW - 4, VH - 4, surf, o); }
  _sign(w, h, x, y, cw, ch, surf, o) { const a = x / AW, b = (x + cw) / AW, t = 1 - y / AW, d = 1 - (y + ch) / AW; return this.add(quad(w, h), '#fff', surf, { ao: 0, ...o, uvs: [a, t, b, t, a, d, b, d] }); }
}

// ---------------------------------------------------------------- 部件
class Block {
  constructor(k, r, time) { this.k = k; this.r = r; this.night = time === 'night' || time === 'rain'; this.litP = { night: 0.66, rain: 0.5, dusk: 0.34, sunset: 0.2, dawn: 0.05 }[time] ?? 0.2; this.glowS = this.night ? NIGHT : time === 'dusk' ? 'lit' : 'satin'; }
  glass() { const r = this.r; if (r.chance(this.litP)) return [r.pick(['#ffc060', '#ffae48', '#ffd48a', '#ffc060', '#f59a5c', '#8fdccb']), this.night ? NIGHT : 'lit']; return [this.night ? r.pick(['#3b4a5c', '#4a4460']) : r.pick(['#2f5f64', '#3a7074', '#4c8583']), 'glassy']; }
  /** 正面窗：框 + 玻璃 + 窗台 */
  win(x, y, z, w, h, o = {}) {
    const { k } = this, [c, s] = this.glass(), fr = o.frame ?? CREAM; k.add(box(w + 0.2, h + 0.2, 0.1, 0), fr, 'satin', { x, y, z: z + 0.03, ao: 0 }); k.add(quad(w, h), c, s, { x, y, z: z + 0.115, ao: 0 });
    if (o.cross !== false) { k.add(quad(0.07, h), fr, 'satin', { x, y, z: z + 0.145, ao: 0 }); k.add(quad(w, 0.07), fr, 'satin', { x, y: y + h * 0.12, z: z + 0.145, ao: 0 }); }
    if (o.sill !== false) k.add(box(w + 0.36, 0.1, 0.24, 0), o.sillC ?? fr, 'satin', { x, y: y - h / 2 - 0.12, z: z + 0.1, ao: 0 });
  }
  /** 便宜窗：只有两片面 */
  pane(x, y, z, w, h, ry = 0, fr = null) { const n = [Math.sin(ry), Math.cos(ry)], [c, s] = this.glass(); if (fr) this.k.add(quad(w + 0.22, h + 0.22), fr, 'satin', { x: x + n[0] * 0.04, y, z: z + n[1] * 0.04, ry, ao: 0 }); this.k.add(quad(w, h), c, s, { x: x + n[0] * 0.085, y, z: z + n[1] * 0.085, ry, ao: 0 }); }
  /** 两侧山墙的窗 */
  sides(W, D, ys, zs, w, h, fr) { for (const s of [1, -1]) for (const y of ys) for (const z of zs) this.pane((s * W) / 2, y, z, w, h, (s * PI) / 2, fr); void D; }
  /** 条纹雨棚 */
  awning(x, y, z, w, d, a, b = CREAM) { const n = Math.max(3, Math.round(w / 0.8)), e = w / n; for (let i = 0; i < n; i++) { const c = i & 1 ? b : a, X = x - w / 2 + e * i; this.k.add(hexa([[X, y - 0.55, z + d], [X + e, y - 0.55, z + d], [X, y - 0.06, z], [X + e, y - 0.06, z], [X, y - 0.5, z + d], [X + e, y - 0.5, z + d], [X, y, z], [X + e, y, z]], 0), c, 'cloth', { ao: 0 }); this.k.add(quad(e, 0.2), c, 'cloth', { x: X + e / 2, y: y - 0.62, z: z + d + 0.005, ao: 0 }); } }
  /** 沿街店面：大橱窗 + 门 + 招牌 */
  shop(W, h, z, sign, a, o = {}) {
    const { k, r } = this, lit = this.night || r.chance(0.6), c = lit ? '#ffc878' : '#3a7074', s = lit ? (this.night ? NIGHT : 'lit') : 'glassy', n = Math.max(2, Math.round(W / 3)), e = (W - 0.6) / n, door = r.int(0, n - 1), top = h - 1.25;
    k.add(box(W, h, 0.12, 0), o.base ?? INK, 'satin', { y: h / 2, z: z + 0.02 });
    for (let i = 0; i < n; i++) { const x = -W / 2 + 0.3 + e * (i + 0.5); if (i === door) { k.add(quad(1.5, top - 0.1), a, 'satin', { x, y: top / 2, z: z + 0.115 }); k.add(quad(1.05, top - 1.1), c, s, { x, y: top / 2 + 0.35, z: z + 0.15, ao: 0 }); k.add(box(0.08, 0.4, 0.1, 0), GOLD, 'gold', { x: x + 0.6, y: 1.15, z: z + 0.16, ao: 0 }); } else { k.add(quad(e - 0.35, top - 0.75), c, s, { x, y: (top - 0.75) / 2 + 0.65, z: z + 0.115, ao: 0 }); for (let j = 0; j < 3; j++) { const hh = r.range(0.3, 0.9); k.add(quad(0.34, hh), r.pick([RED, TEAL, '#8a4a3a', GOLD]), 'satin', { x: x - e * 0.28 + j * e * 0.28, y: 0.65 + hh / 2, z: z + 0.15, ao: 0 }); } } }
    k.hsign(sign, Math.min(W - 0.8, 4.6), this.glowS, { y: h - 0.52, z: z + 0.26 }); k.add(box(Math.min(W - 0.6, 4.8), 1.32, 0.2, 0.03), o.board ?? CREAM, 'satin', { y: h - 0.52, z: z + 0.14 });
    if (o.awning !== false) this.awning(0, top + 0.12, z + 0.06, W - 0.4, 1.15, a);
  }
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
  const { k, r } = B, wall = HOUSE[i], roof = ROOF[i];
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
const TOWN = ['#d9805a', '#e9c792', '#b5584a', '#6f9d96', '#cf9c68', '#8f5f6c', '#e3a866', '#64848c'];
function downtown(B, i) {
  const { k, r } = B, wall = TOWN[i], W = [12, 14, 11, 13, 10.5, 15, 12.5, 11.5][i], D = 11, Z = D / 2 - 0.4, fl = [6, 9, 8, 7, 10, 3, 5, 11][i], fh = 3.2, b = 4.6, H = b + fl * fh, trim = i % 3 === 1 ? '#b5584a' : CREAM;
  k.add(box(W, H, D - 0.8, 0.12), wall, 'matte', { y: H / 2, z: -0.4 + 0.4 - 0.4 }); const zf = Z - 0.4; B.shop(W - 0.7, b, zf, [1, 2, 6, 10, 4, 7, 17, 15][i], [RED, TEAL, '#c98a2c', RED, TEAL, '#8a2a3a', TEAL, RED][i]);
  k.add(box(W + 0.35, 0.32, D - 0.45, 0.05), trim, 'satin', { y: b + 0.12, z: -0.4 });
  const st = i % 4, n = Math.round((W - 1.2) / 2.6), e = (W - 1.2) / n;
  for (let f = 0; f < fl; f++) {
    const y = b + fh * (f + 0.55);
    if (st === 0) for (let c = 0; c < n; c++) B.win(-W / 2 + 0.6 + e * (c + 0.5), y, zf, 1.35, 1.75, { cross: false, frame: trim, sill: f % 2 === 0 });
    else if (st === 1) { k.add(quad(W - 0.8, 1.9), trim, 'satin', { y, z: zf + 0.03, ao: 0 }); for (let c = 0; c < n; c++) B.pane(-W / 2 + 0.6 + e * (c + 0.5), y, zf + 0.02, e - 0.2, 1.6); }
    else if (st === 2) { for (let c = 0; c < n; c++) B.pane(-W / 2 + 0.6 + e * (c + 0.5), y, zf, 1.3, 2.1, 0, trim); if (f % 3 === 2) k.add(box(W + 0.12, 0.18, 0.3, 0), trim, 'satin', { y: y + 1.55, z: zf + 0.06, ao: 0 }); }
    else for (let c = 0; c < n; c++) { const x = -W / 2 + 0.6 + e * (c + 0.5); B.pane(x, y + 0.1, zf, 1.7, 1.9, 0, trim); if ((c + f) % 2 === 0) { k.add(box(2.1, 0.12, 0.85, 0), trim, 'satin', { x, y: y - 1.05, z: zf + 0.42 }); k.add(box(2.1, 0.62, 0.07, 0), r.pick([RED, TEAL, GOLD]), 'satin', { x, y: y - 0.7, z: zf + 0.82, ao: 0 }); } }
    for (const s of [1, -1]) for (const z of [-3.2, 0, 3.0]) B.pane((s * W) / 2, y, z - 0.4, 1.4, 1.6, (s * PI) / 2, trim);
  }
  if (st === 0 || st === 2) for (let c = 0; c <= n; c += st ? 1 : n) k.add(box(0.4, H - b, 0.35, 0.04), st ? wall : trim, 'satin', { x: Math.max(-W / 2 + 0.2, Math.min(W / 2 - 0.2, -W / 2 + 0.6 + e * c)), y: (H + b) / 2, z: zf + 0.1 });
  // 顶部
  k.add(box(W + 0.5, 0.6, D - 0.3, 0.08), trim, 'satin', { y: H + 0.1, z: -0.4 }); let top = H + 0.4;
  if (i === 2 || i === 4 || i === 7) { const h2 = 3.4; k.add(box(W * 0.66, h2, D * 0.55, 0.1), wall, 'matte', { y: top + h2 / 2, z: -0.6 }); for (const x of [-1.8, 0, 1.8]) B.pane(x, top + 1.8, -0.6 + D * 0.275, 1.1, 1.8, 0, trim); k.add(box(W * 0.7, 0.4, D * 0.6, 0.06), trim, 'satin', { y: top + h2, z: -0.6 }); top += h2 + 0.2; if (i === 2) k.add(taper(4.4, 3.2, 4.4, 0.3, 0.3, 0.05), '#2f6a66', 'satin', { y: top + 1.6, z: -0.6 }); B.antenna(0, i === 2 ? top + 3 : top, -0.6, 4.5); } else { B.roofUnit(W * 0.24, top, -2); B.tank(-W * 0.22, top, -1.2, 1.15, i & 1 ? '#8a4a34' : '#a8643a'); if (i === 5) { k.add(box(9, 2.7, 0.3, 0.05), INK, 'satin', { y: top + 2, z: 3.2 }); k.hsign(7, 8.6, B.glowS, { y: top + 2, z: 3.37 }); for (const x of [-3.4, 3.4]) k.add(box(0.18, 1, 0.18, 0), INK, 'satin', { x, y: top + 0.4, z: 3.1 }); } }
  if (i !== 5) B.blade([7, 5, 0, 8, 10, 0, 2, 1][i], (i & 1 ? 1 : -1) * (W / 2 - 0.5), b + 4.6, zf, 5.2);
  return [W + 0.5, D];
}

// ---------------------------------------------------------------- 夜市老街
const MARK = ['#9a5f7c', '#b9634f', '#4f8488', '#cc8d5c', '#7a6496', '#ad4f5c'];
function market(B, i) {
  const { k, r } = B, wall = MARK[i % 6], W = [7.2, 8.4, 6.6, 9, 7.6, 8][i % 6], D = 9, zf = 3.6, fl = [3, 2, 4, 3, 2, 4][i % 6], fh = 3, b = 4.1, H = b + fl * fh, tr = i & 1 ? '#f0cf9a' : '#e9b06a';
  k.add(box(W, H, D - 0.9, 0.08), wall, 'matte', { y: H / 2, z: -0.45 }); B.shop(W - 0.4, b, zf, [8, 0, 9, 10, 1, 19][i % 6], [RED, GOLD, TEAL, RED, '#c98a2c', '#a83a5a'][i % 6]);
  const n = i % 2 ? 3 : 2, e = (W - 0.8) / n;
  for (let f = 0; f < fl; f++) { const y = b + fh * (f + 0.55); for (let c = 0; c < n; c++) { const x = -W / 2 + 0.4 + e * (c + 0.5); B.win(x, y, zf, 1.35, 1.5, { frame: tr, sill: false }); if (r.chance(0.35)) B.ac(x, y - 1.15, zf); else if (r.chance(0.5)) { k.add(box(e - 0.35, 0.1, 0.9, 0), tr, 'satin', { x, y: y - 1.1, z: zf + 0.45 }); for (let j = 0; j < 5; j++) k.add(quad(0.07, 0.7), INK, 'satin', { x: x - e * 0.38 + j * e * 0.19, y: y - 0.72, z: zf + 0.86, ao: 0 }); k.add(box(e - 0.35, 0.07, 0.08, 0), INK, 'satin', { x, y: y - 0.36, z: zf + 0.86, ao: 0 }); for (let j = 0; j < 2; j++) k.add(quad(0.5, 0.6), r.pick(['#ef6a3a', '#5fc0b0', '#ffd08a', '#e88aa0']), 'cloth', { x: x - 0.35 + j * 0.7, y: y - 0.72, z: zf + 0.92, ao: 0 }); } } for (const s of [1, -1]) for (const z of [-2.5, 0.8]) B.pane((s * W) / 2, y, z, 1.1, 1.3, (s * PI) / 2, tr); k.add(box(W + 0.1, 0.14, D - 0.8, 0), tr, 'satin', { y: b + fh * f + 0.02, z: -0.45, ao: 0 }); }
  B.blade((i * 5 + 4) % 12, -W / 2 + 0.55, b + 3.0 + (fl > 2 ? 1 : 0), zf, 4.2, RED); B.blade((i * 7 + 9) % 12, W / 2 - 0.5, b + 2.0, zf, 3.0, TEAL);
  if (B.glowS !== 'satin') { const nc = r.pick(['#ff3606', '#12c9a8', '#ffa010']); for (const s of [1, -1]) k.add(box(0.09, H - b - 0.8, 0.09, 0), nc, 'glow', { x: s * (W / 2 - 0.12), y: (H + b) / 2, z: zf + 0.12, ao: 0 }); k.add(box(W - 0.24, 0.09, 0.09, 0), nc, 'glow', { y: H - 0.35, z: zf + 0.12, ao: 0 }); }
  if (i % 3 === 0) { for (const s of [1, -1]) k.add(hexa([[-W / 2 - 0.5, H - 0.15, s * 4.9 - 0.45], [W / 2 + 0.5, H - 0.15, s * 4.9 - 0.45], [-W / 2 - 0.2, H + 1.7, -0.45], [W / 2 + 0.2, H + 1.7, -0.45], [-W / 2 - 0.5, H + 0.12, s * 4.9 - 0.45], [W / 2 + 0.5, H + 0.12, s * 4.9 - 0.45], [-W / 2 - 0.2, H + 2, -0.45], [W / 2 + 0.2, H + 2, -0.45]], 0), '#2f6a66', 'satin'); k.add(box(W + 0.8, 0.35, 0.4, 0.08), GOLD, 'satin', { y: H + 1.95, z: -0.45 }); } else { k.add(box(W + 0.3, 0.5, D - 0.6, 0.06), tr, 'satin', { y: H + 0.1, z: -0.45 }); B.tank(W * 0.2, H + 0.3, -1.6, 0.75, '#5f8088'); B.antenna(-W * 0.3, H + 0.3, -1, 2.8); }
  return [W + 0.3, D];
}

// ---------------------------------------------------------------- 港区
function harbor(B, i) {
  const { k, r } = B, wall = ['#b9694b', '#7f978c', '#cda260', '#5f8890', '#a8503a', '#948d78'][i % 6], W = [18, 16, 20, 15, 17, 12][i % 6], D = 14, Z = D / 2 - 0.3, H = [7, 7.5, 8, 9, 8.5, 12][i % 6];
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
  const { k } = B; i %= 6; const silo = (x, z, h, c = '#c9cfc4') => { k.add(cyl(1.7, 1.7, h, 14, 0.04), c, 'satin', { x, y: h / 2, z }); k.add(sphere(1.7, 14, 6), RED, 'satin', { x, y: h, z, sy: 0.6 }); for (let j = 1; j < 4; j++) k.add(cyl(1.74, 1.74, 0.14, 14, 0), STEEL, 'satin', { x, y: (j * h) / 4, z, ao: 0 }); };
  if (i === 0 || i === 3) { const c = i ? '#d9a04a' : '#b9402c', W = 9, D = 10, Z = 4.9; k.add(box(W, 4.2, D - 0.4, 0.05), c, 'matte', { x: -1.5, y: 2.1 }); const p = [[-4.9, 0], [4.9, 0], [3.4, 2.6], [0, 4], [-3.4, 2.6]]; k.add(extrude(p.map(([x, y]) => [x * 0.92, y]), D - 0.5, 0), c, 'matte', { x: -1.5, y: 4.15 }); for (const s of [1, -1]) for (const [a, b] of [[p[1], p[2]], [p[2], p[3]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); k.add(box(l + 0.1, 0.2, D + 0.6, 0.02), '#5c4a4a', 'satin', { x: -1.5 + (s * (a[0] + b[0])) / 2, y: 4.2 + (a[1] + b[1]) / 2, rz: s * Math.atan2(b[1] - a[1], b[0] - a[0]) }); } k.add(quad(4.2, 3.6), CREAM, 'satin', { x: -1.5, y: 1.8, z: Z - 0.07 }); for (const s of [1, -1]) { k.add(quad(1.85, 3.3), c, 'matte', { x: -1.5 + s * 1, y: 1.75, z: Z - 0.05 }); k.add(quad(0.16, 3.7), CREAM, 'satin', { x: -1.5 + s, y: 1.75, z: Z - 0.04, rz: s * 0.5, ao: 0 }); } B.win(-1.5, 6, Z - 0.1, 1.3, 1.3); silo(5, -1, 9.5); return [15, D]; }
  if (i === 1) { k.add(box(14, 6.2, 6, 0.06), '#e3c08c', 'matte', { y: 3.1, z: -1.5 }); for (let f = 0; f < 2; f++) for (let c = 0; c < 4; c++) { const x = -5.2 + c * 3.4; B.door(x - 0.7, 1.5, TEAL, 1, 2.1, 0.2 + f * 3); B.win(x + 0.8, 1.6 + f * 3, 1.5, 1.2, 1.1, { sill: false }); } k.add(box(14.2, 0.2, 1.7, 0), CREAM, 'satin', { y: 3.1, z: 2.3 }); k.add(box(14.2, 0.1, 0.1, 0), RED, 'satin', { y: 4.1, z: 3.1, ao: 0 }); for (let c = 0; c < 6; c++) k.add(box(0.14, 6, 0.14, 0), CREAM, 'satin', { x: -6.9 + c * 2.76, y: 3, z: 3.05 }); k.add(box(14.8, 0.35, 8, 0.05), RED, 'satin', { y: 6.3, z: -0.8 }); for (const x of [4.6, 6.4]) k.add(box(0.25, 5, 0.25, 0), INK, 'satin', { x, y: 8.5, z: -1 }); k.add(box(6.6, 1.8, 0.3, 0.04), INK, 'satin', { x: 4.2, y: 10.2, z: -0.8 }); k.hsign(15, 6.3, B.glowS === 'satin' ? 'lit' : B.glowS, { x: 4.2, y: 10.2, z: -0.63 }); return [15, 8]; }
  if (i === 2) { for (const x of [-4, 0.2]) silo(x, -1, 11, '#d9cfb4'); k.add(box(9, 4.5, 6, 0.06), '#7f9f8a', 'matte', { x: 1, y: 2.25, z: 1 }); gable(k, 9, 6, 2, 4.5, 'x', '#8a4a34', '#7f9f8a', 0.4, 1, 1); k.hsign(18, 5.4, B.glowS, { x: 1, y: 3.6, z: 4.1 }); B.door(3.2, 4, RED); B.win(-1, 1.6, 4, 1.6, 1.2); k.add(tube([[0.2, 11.8, -1], [2.5, 11.4, -0.6], [4.4, 5, 0.6]], 0.22, 6, 6), STEEL, 'satin'); return [13, 8]; }
  if (i === 4) { k.add(box(15, 7, 9, 0.06), '#b98a5c', 'matte', { y: 3.5 }); for (let c = 0; c < 5; c++) B.win(-5.8 + c * 2.9, 4.4, 4.5, 1.8, 2.2); k.add(box(15.4, 0.5, 9.4, 0.06), CREAM, 'satin', { y: 7 }); for (const x of [-4, 0]) { k.add(cyl(1.1, 0.75, 10, 12, 0.03), '#b9563a', 'matte', { x, y: 12, z: -2 }); k.add(cyl(0.82, 0.8, 0.9, 12, 0), CREAM, 'satin', { x, y: 16, z: -2 }); } k.hsign(20, 6, B.glowS, { x: 0, y: 1.7, z: 4.6 }); B.roofUnit(5, 7.2, 0); return [15.4, 9.4]; }
  k.add(box(8, 4.6, 6, 0.06), '#f1dfb6', 'matte', { x: -2, y: 2.3, z: 0 }); gable(k, 8, 6, 2.4, 4.6, 'x', '#2f6a66', '#f1dfb6', 0.5, 0, -2); B.door(-2, 3, RED); B.win(-4.4, 2, 3, 1.4, 1.3); B.win(0.4, 2, 3, 1.4, 1.3); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(box(0.2, 11, 0.2, 0), INK, 'satin', { x: 5 + a * 0.95, y: 5.4, z: b * 0.95, rx: b * 0.07, rz: -a * 0.07 }); // 风车
  k.at({ x: 5, y: 11.2, z: 1.2 }, () => { for (let j = 0; j < 10; j++) k.add(taper(0.34, 2.2, 0.06, 0.75, 0.05, 0), j & 1 ? CREAM : RED, 'satin', { x: Math.sin(j * 0.628) * 1.35, y: Math.cos(j * 0.628) * 1.35, rz: -j * 0.628 }); k.add(cyl(0.3, 0.3, 0.3, 8, 0), INK, 'satin', { rx: PI / 2 }); }); return [13, 7];
}
// ---------------------------------------------------------------- 峡谷
function canyon(B, i) {
  const { k } = B, c = ['#d9935c', '#c97a4a', '#e3ad72', '#b9683f'][i % 4], W = 10, D = 8, Z = 3.6; k.add(taper(W, 4.2, 7, W - 0.7, 6.4, 0.3), c, 'matte', { y: 2.1 }); k.add(taper(W * 0.55, 3, 5.4, W * 0.5, 4.9, 0.25), c, 'matte', { x: i & 1 ? 1.8 : -1.8, y: 5.5, z: -0.4 }); for (let j = 0; j < 6; j++) k.add(cyl(0.13, 0.13, 0.8, 7, 0.02), '#7a4a2c', 'matte', { x: -3.7 + j * 1.5, y: 3.6, z: 3.5, rx: PI / 2 });
  k.at({ rx: -0.04 }, () => { B.door(0.2, Z - 0.13, TEAL); B.win(-3, 1.8, Z - 0.13, 1.4, 1.2, { frame: '#7a4a2c' }); B.win(3.2, 1.8, Z - 0.13, 1.4, 1.2, { frame: '#7a4a2c' }); }); B.awning(0.2, 3.1, Z - 0.1, 4, 1.1, RED); if (i % 2 === 0) B.tank(3, 4.1, -1, 0.8); return [W, D];
}

const FN = { suburb, downtown, market, harbor, highway, canyon }, N = { suburb: 8, downtown: 8, market: 6, harbor: 6, highway: 6, canyon: 4 };
const cache = new Map();
/** → {geometry, size:{x,y,z}}，按 主题/时间/变体 缓存 */
export function buildingGeo(seed = 0, { key = 'downtown', time = 'dusk' } = {}) {
  const fn = FN[key] || downtown, i = Math.abs(Math.floor(seed)) % (N[key] || 8), id = [key, time, i].join();
  let e = cache.get(id);
  if (!e) {
    const k = new CityKit({ ao: 0.22 }), B = new Block(k, makeRng(i * 131 + 17), time), [x, z] = fn(B, i), geometry = k.geometry(); geometry.userData.shared = true; geometry.computeBoundingBox();
    e = { geometry, size: { x, y: geometry.boundingBox.max.y, z } }; cache.set(id, e);
  }
  return e;
}
export const VARIANTS = N;
