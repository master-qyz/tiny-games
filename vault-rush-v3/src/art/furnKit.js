// 家具建模的公用件：带图集 / 玻璃通道的合并器、按画质收细分、按银行缓存、六家银行的配色，以及桌面上反复出现的小东西。
// 一件家具最多三个网格：玩具材质（全部零件）、图集（屏幕、字牌、纸）、玻璃。同款重复摆放共用几何体，进静态批后全场只多两三种材质。
import * as THREE from 'three';
import * as K from './kit.js';
import { toyMat, glassMat } from './materials.js';
import { toyTier } from './toyShader.js';
import { atlasMat, UV } from './furnAtlas.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const INK = '#2a1d1a', CREAM = '#fff3d8', PAPER = '#fffaf0', RED = '#ef4a2a', GOLD = '#ffc23a', TEAL = '#1f6f6b', STEEL = '#9db0b4', STEEL2 = '#c9d6d8', BRASS = '#e0a63a', LEAF = '#3f8f55', KRAFT = '#c99a5e';
/** 细节档：0 低 | 1 中 | 2 高、极致。大块面三档都在；if (L) 是凑近才看的小件；if (L > 1) 是缝线、铆钉这一层 */
export const lod = () => (toyTier.hi ? 2 : toyTier.lod < 0.6 ? 0 : 1);
const lean = (fn) => { const { e, lite } = K.detail, l = lod(); K.detail.e = [0.024, 0.01, 0.0028][l]; K.detail.lite = l < 2 ? 1 : 0; try { fn(l); } finally { K.detail.e = e; K.detail.lite = lite; } };
export const { ring, lathe, extrude, tube, capsule, quad, hexa, deform, rrect, starPts, arcPts, ico } = K;
/** 圆的分段跟着实际大小走：细杆、小旋钮用不着十几面，省下的留给大件 */
const segs = (n, r) => { const l = lod(); return Math.min(n, l > 1 ? (r < 0.03 ? 6 : r < 0.06 ? 9 : r < 0.12 ? 14 : n) : l ? (r < 0.03 ? 5 : r < 0.06 ? 6 : r < 0.12 ? 8 : r < 0.25 ? 12 : n) : r < 0.05 ? 4 : r < 0.1 ? 6 : r < 0.25 ? 8 : 12); };
export const cyl = (a, b, h, n = 16, bev, ...r) => { const R = Math.max(a, b); return K.cyl(a, b, h, segs(n, R), R < 0.045 || h < 0.02 || (lod() < 2 && R < 0.16) ? 0 : bev, ...r); };
export const sphere = (r, n = 16, m = 12, ...o) => { const q = segs(n, r); return K.sphere(r, q, Math.max(3, Math.min(m, Math.round(q * 0.75))), ...o); };
export const torus = (R, r, a = 6, b = 16, ...o) => { const l = lod(); return K.torus(R, r, Math.min(a, l > 1 ? (r < 0.02 ? 4 : a) : l ? 4 : 3), Math.min(b, l > 1 ? (R < 0.06 ? 10 : b) : l ? (R < 0.1 ? 8 : 14) : R < 0.1 ? 5 : 10), ...o); };
/** 中低档省掉看不出来的倒角：44 → 12 个三角形 */
const flatB = (b, w, h, d) => (toyTier.hi ? Math.min(w, h, d) < 0.036 || Math.max(w, h, d) < 0.15 : b === undefined || b <= 0.03 || toyTier.lod < 0.6);
export const box = (w, h, d, b = Math.min(w, h, d) * 0.16) => K.box(w, h, d, flatB(b, w, h, d) ? 0 : b);
export const taper = (w, h, d, tw, td, b = Math.min(w, h, d) * 0.16, ...a) => K.taper(w, h, d, tw, td, flatB(b, w, h, d) ? 0 : b, ...a);
/** 软垫：高档全圆角，中低档大倒角 + 外张法线（44 面，看着还是鼓的）；lv 单独降一级，−1 是方盒 */
export const pad = (w, h, d, r = Math.min(w, h, d) * 0.36, lv = lod()) => { if (lv < 0) return K.box(w, h, d, 0); if (lod() > 1) return K.soft(w, h, d, r, Math.max(1, lv)); const e = K.detail.e; K.detail.e = 0; const g = K.taper(w, h, d, w, d, r * 0.8, 0, 0, 0.45); K.detail.e = e; return g; };

const SZ = new THREE.Vector3(), LIT = new Set(['lit', 'warm', 'glow', 'hot']);
class UvKit extends K.Kit { constructor(o) { super(o); this.uv = []; } geometry() { const g = super.geometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; } }
/** 家具合并器：add 同 Kit；pic 贴图集里的一格；pane 一片玻璃。dark = 停电：所有发光面熄灭 */
export class FKit extends K.Kit {
  constructor(dark) { super({ ao: 0.16 }); this.dark = dark; this.min = [0.078, 0.055, 0][lod()]; /* 中低档：比这还小的零件在屏幕上不到两像素，直接不做 */ this.d = new UvKit({ ao: 0 }); this.g = new K.Kit({ ao: 0 }); }
  add(g, c, s, o) { if (this.min) { g.computeBoundingBox(); g.boundingBox.getSize(SZ); const q = (o?.s ?? 1) * (o && o.sx !== undefined && SZ.x > 1.5 ? Math.max(o.sx, o.sy ?? 0, o.sz ?? 0) : 1); if (Math.max(SZ.x, SZ.y, SZ.z) * q * this.M.getMaxScaleOnAxis() < this.min) return this; } if (this.dark && LIT.has(s)) { s = 'satin'; o = { ...o, k: 0.45 }; } return super.add(g, c, s, o); }
  /** 图集一格，w×h 米（h 省略则按格子比例），默认朝 +Z；o.up 平放朝上（字的上边朝 −Z）；glow 发光强度；tint 染色 */
  pic(name, w, h, o = {}) {
    const u = UV[name], glow = o.glow && !this.dark ? o.glow : 0; h ??= w / u[4]; this.d.M.copy(this.M);
    this.d.add(quad(w, h), o.tint || (this.dark && o.glow ? '#3a4648' : '#ffffff'), [o.rough ?? 0.62, 0, glow], o.up ? { ...o, rx: -PI / 2, order: 'YXZ', ao: 0 } : { ...o, ao: 0 });
    const x = o.flip ? [u[2], u[0]] : [u[0], u[2]]; this.d.uv.push(x[0], u[3], x[1], u[3], x[0], u[1], x[1], u[1]); return this;
  }
  pane(w, h, o = {}) { this.g.M.copy(this.M); const g = new THREE.BoxGeometry(w, h, 0.016); this.g.add(g, '#fff', 'glassy', o); return this; }
}
const share = (g) => { g.userData.shared = true; return g; }, cache = new Map();
/** 一件家具：按 键 + 画质 缓存几何体，返回 Group */
export function piece(key, build, { dark = false } = {}) {
  key = `f_${key}_${lod()}${dark ? 'd' : ''}`; let p = cache.get(key);
  if (!p) { const k = new FKit(dark); lean((l) => build(k, l)); p = { a: k.pos.length ? share(k.geometry()) : null, b: k.d.pos.length ? share(k.d.geometry()) : null, c: k.g.pos.length ? share(k.g.geometry()) : null }; if (p.c) for (const n of ['color', 'pbr']) p.c.deleteAttribute(n); cache.set(key, p); }
  const g = new THREE.Group(), put = (geo, m, cast) => { if (!geo) return null; const q = new THREE.Mesh(geo, m); q.castShadow = cast; q.receiveShadow = true; q.name = key; g.add(q); return q; };
  put(p.a, toyMat, true); put(p.b, atlasMat(), false); const w = put(p.c, glassMat, false); if (w) w.renderOrder = 3; g.name = key; return g;
}

// ---------------------------------------------------------------- 六家银行的家具腔调
/**
 * top 台面 / body 柜身 / panel 正面镶板 / kick 踢脚 / line 镶条 / fab 坐垫 / fab2 靠枕与点缀 / wood 木作 / metal 五金，都是 [颜色, 表面]
 * front: 柜台正面的做法  plank 竖木条 | flute 半圆凹槽 | tuft 软包丝绒 | slab 石板 | wain 护墙板 | plate 铆接钢板
 * sofa: 沙发样式  wood 木扶手 | tub 圆桶 | chester 拉扣 | chrome 钢管 | bench 无靠长凳式 | block 方正皮沙发
 */
const STYLES = [
  { key: 0, top: ['#e0a45e', 'polished'], body: ['#fff0cf', 'paint'], panel: ['#2a8a82', 'paint'], kick: ['#7a4a28', 'polished'], line: [BRASS, 'brass'], fab: ['#e8593a', 'cloth'], fab2: ['#ffd27a', 'cloth'], wood: ['#c07c42', 'polished'], wood2: ['#8f5630', 'polished'], metal: ['#cfdad8', 'metal'], front: 'plank', sofa: 'wood', leaf: '#4f9a5c' },
  { key: 1, top: ['#fbf6e8', 'gloss'], body: ['#a9dfc8', 'paint'], panel: ['#17737a', 'paint'], kick: ['#1d4a50', 'satin'], line: [BRASS, 'brass'], fab: ['#1f8088', 'cloth'], fab2: ['#f4b04a', 'cloth'], wood: ['#a9683c', 'polished'], wood2: ['#6f4226', 'polished'], metal: ['#cfdde0', 'chrome'], front: 'flute', sofa: 'tub', leaf: '#4a9a6a' },
  { key: 2, top: ['#3a1520', 'gloss'], body: ['#6a1c30', 'polished'], panel: ['#a32b4c', 'velvet'], kick: ['#241014', 'gloss'], line: ['#f0b44a', 'gold'], fab: ['#a02848', 'velvet'], fab2: ['#f2d3a0', 'velvet'], wood: ['#5a2420', 'polished'], wood2: ['#381614', 'polished'], metal: ['#f0b44a', 'brass'], front: 'tuft', sofa: 'chester', leaf: '#3f7a52' },
  { key: 3, top: ['#f7efde', 'gloss'], body: ['#e9dfca', 'gloss'], panel: ['#d98a1f', 'gloss'], kick: ['#4a3322', 'gloss'], line: [BRASS, 'brass'], fab: ['#1f6f6b', 'leather'], fab2: ['#e89a30', 'cloth'], wood: ['#7a4526', 'polished'], wood2: ['#4a2a18', 'polished'], metal: ['#d6dede', 'chrome'], front: 'slab', sofa: 'chrome', leaf: '#4f8f58' },
  { key: 4, top: ['#a9652f', 'polished'], body: ['#356a4c', 'paint'], panel: ['#28533c', 'leather'], kick: ['#3a2012', 'polished'], line: ['#e0a63a', 'brass'], fab: ['#2f6b4a', 'leather'], fab2: ['#d9583a', 'velvet'], wood: ['#9a5a2c', 'polished'], wood2: ['#5a3018', 'polished'], metal: ['#e0a63a', 'brass'], front: 'wain', sofa: 'bench', leaf: '#3f8a50' },
  { key: 5, top: ['#454e57', 'gloss'], body: ['#a3b0b6', 'brushed'], panel: ['#c8372a', 'paint'], kick: ['#2a2f36', 'satin'], line: ['#ffc23d', 'gold'], fab: ['#c0301f', 'leather'], fab2: ['#3c444c', 'leather'], wood: ['#6a3020', 'polished'], wood2: ['#3a1a14', 'polished'], metal: ['#d6dee0', 'chrome'], front: 'plate', sofa: 'block', leaf: '#3f7f58' },
];
export const styleOf = (o = {}) => STYLES[o.bankId ?? 0] || STYLES[0];
/** 摆放种子 → 花色编号 0..n-1；opts.v 可以指定 */
export const pick = (o, n) => (o.v ?? ((o.seed ?? 0) * 7 + 3)) % n;

// ---------------------------------------------------------------- 桌面小物。原点 = 放它的台面，正面朝 +Z；(k, L, o) o 为摆放
/** 老式显示器：奶油色机壳、鼓屏发光，屏幕朝 +Z */
export const monitor = (k, L, o, cell = 'ledger', c = '#f2e4c6') => k.at(o, () => {
  k.add(box(0.26, 0.035, 0.22, 0.01), '#cdbd9c', 'satin', { y: 0.018 }); if (L) k.add(cyl(0.06, 0.07, 0.04, 10, 0), '#a89a7e', 'satin', { y: 0.05 });
  k.add(box(0.42, 0.34, 0.12, 0.03), c, 'vinyl', { y: 0.24, z: 0.06 }); k.add(taper(0.38, 0.16, 0.3, 0.24, 0.2, 0.02), c, 'vinyl', { y: 0.235, z: -0.08, rx: -PI / 2 }); k.add(box(0.35, 0.27, 0.012, 0.004), INK, 'satin', { y: 0.25, z: 0.121 });
  k.pic(cell, 0.32, 0.24, { y: 0.25, z: 0.1285, glow: 1.05, rough: 0.25 }); if (L) { k.add(cyl(0.012, 0.012, 0.012, 8, 0), '#6fe08a', 'glow', { x: 0.17, y: 0.095, z: 0.124, rx: PI / 2 }); k.pic('slats', 0.2, 0.09, { y: 0.24, z: -0.165, ry: PI, tint: '#d8c8a8' }); }
});
export const keyboard = (k, L, o) => k.at(o, () => { k.add(taper(0.36, 0.03, 0.15, 0.35, 0.14, 0.006), '#cdbd9c', 'satin', { y: 0.015 }); k.pic('keys', 0.335, 0.125, { y: 0.0315, up: 1 }); });
export const cup = (k, L, o, c = CREAM, drink = '#5a2f1a') => k.at(o, () => { k.add(L > 1 ? lathe([[0, 0], [0.045, 0], [0.052, 0.09], [0.044, 0.09], [0.042, 0.07], [0, 0.07]], 14, 0.004) : cyl(0.045, 0.052, 0.09, 9, 0), c, 'gloss'); k.add(cyl(0.043, 0.043, 0.004, 10, 0), drink, 'gloss', { y: L > 1 ? 0.075 : 0.09, ao: 0 }); if (L) k.add(torus(0.028, 0.009, 5, 8), c, 'gloss', { x: 0.058, y: 0.045 }); });
/** 咬了两口的肉包子：缺口里露出馅 */
export const bun = (k, L, o) => k.at(o, () => {
  k.add(cyl(0.12, 0.085, 0.02, 16, 0.005), '#cfe6e0', 'gloss', { y: 0.01 }); const n = L > 1 ? 14 : 8;
  k.add(deform(sphere(1, n, L > 1 ? 9 : 6), (v) => { const a = Math.atan2(v.x, v.z), r = Math.hypot(v.x, v.z), f = 1 + 0.06 * Math.cos(a * 9) * r * Math.max(0, v.y); v.y = v.y > 0 ? v.y * 0.95 : v.y * 0.5; v.x *= f; v.z *= f; if (v.z > 0.45) v.z = 0.45 - 0.12 * Math.cos(v.x * 7); }), '#fff4dc', 'vinyl', { y: 0.05, sx: 0.085, sy: 0.075, sz: 0.085 });
  k.add(sphere(0.042, 8, 6), '#b4552c', 'matte', { y: 0.052, z: 0.022, sx: 1.25, sz: 0.55 }); if (L) k.add(taper(0.02, 0.018, 0.02, 0.006, 0.006, 0.004), '#fff4dc', 'vinyl', { y: 0.127 });
});
export const paper = (k, L, o, cell = 'note', w = 0.19, n = 1) => k.at(o, () => { if (n > 1) k.add(box(w, 0.008 * n, w * 1.32, 0), '#efe6d2', 'matte', { y: 0.004 * n }); k.pic(cell, w, null, { y: 0.008 * n * (n > 1) + 0.003, up: 1 }); });
/** 绿罩银行台灯 */
export const bankLamp = (k, L, o, c = '#1f8f64') => k.at(o, () => { k.add(cyl(0.095, 0.085, 0.028, 16, 0.008), BRASS, 'brass', { y: 0.014 }); k.add(cyl(0.013, 0.013, 0.3, 8, 0), BRASS, 'brass', { y: 0.17 }); k.add(K.capsule(0.066, 0.2, 3, 10), c, 'gloss', { y: 0.335, rz: PI / 2, sx: 0.8 }); k.add(box(0.26, 0.012, 0.09, 0), '#ffe9b0', 'glow', { y: 0.288, ao: 0 }); if (L) k.both((q, s) => q.add(sphere(0.016, 6, 5), BRASS, 'brass', { x: 0.175 * s, y: 0.335 })); });
/** 拨盘电话 */
export const phone = (k, L, o, c = '#c93a1e') => k.at(o, () => { k.add(taper(0.22, 0.075, 0.2, 0.17, 0.12, 0.018, 0, -0.02), c, 'gloss', { y: 0.038 }); k.add(cyl(0.052, 0.052, 0.012, 14, 0.003), CREAM, 'gloss', { y: 0.066, z: 0.045, rx: 0.62 }); if (L) k.add(cyl(0.02, 0.02, 0.016, 8, 0), c, 'gloss', { y: 0.069, z: 0.048, rx: 0.62 }); k.add(capsule(0.024, 0.18, 2, 7), c, 'gloss', { y: 0.105, z: -0.035, rz: PI / 2 }); k.both((q, s) => q.add(sphere(0.036, 8, 6), c, 'gloss', { x: 0.1 * s, y: 0.092, z: -0.035, sy: 0.8 })); });
/** 印章架 + 印泥 */
export const stamps = (k, L, o) => k.at(o, () => { k.add(box(0.24, 0.02, 0.1, 0.004), '#8a4e2c', 'polished', { y: 0.01 }); k.add(box(0.24, 0.014, 0.06, 0.004), '#8a4e2c', 'polished', { y: 0.1, z: -0.01 }); k.both((q, s) => q.add(box(0.014, 0.11, 0.05, 0), '#8a4e2c', 'polished', { x: 0.113 * s, y: 0.055, z: -0.01 })); for (let i = 0; i < 3; i++) { const c = [RED, '#1f7f78', '#2a1d1a'][i]; k.add(cyl(0.012, 0.012, 0.05, 6, 0), c, 'gloss', { x: -0.07 + i * 0.07, y: 0.115 }); k.add(sphere(0.024, 8, 6), c, 'gloss', { x: -0.07 + i * 0.07, y: 0.152 }); if (L) k.add(box(0.04, 0.02, 0.03, 0), INK, 'rubber', { x: -0.07 + i * 0.07, y: 0.08 }); } k.add(box(0.13, 0.022, 0.09, 0.005), '#2f6d68', 'gloss', { x: 0.2, y: 0.011, z: 0.02 }); k.add(box(0.11, 0.004, 0.07, 0), '#c9241a', 'velvet', { x: 0.2, y: 0.0235, z: 0.02, ao: 0 }); });
export const bell = (k, L, o) => k.at(o, () => { k.add(cyl(0.062, 0.058, 0.014, 14, 0.003), INK, 'gloss', { y: 0.007 }); k.add(lathe([[0.056, 0.014], [0.048, 0.044], [0.02, 0.062], [0, 0.064]], 14, 0, { smooth: true }), GOLD, 'gold'); k.add(cyl(0.01, 0.01, 0.016, 7, 0), GOLD, 'gold', { y: 0.07 }); });
/** 笔座：斜插一支带链子的笔 */
export const penSet = (k, L, o) => k.at(o, () => { k.add(cyl(0.035, 0.042, 0.022, 10, 0.004), BRASS, 'brass', { y: 0.011 }); k.add(cyl(0.007, 0.009, 0.15, 6, 0), INK, 'gloss', { x: 0.025, y: 0.09, rz: -0.38 }); if (L > 1) k.add(tube([[0.052, 0.16, 0], [0.1, 0.09, 0.02], [0.09, 0.02, 0.05], [0.03, 0.01, 0.045]], 0.005, 9, 4), GOLD, 'gold'); });
/** 算盘：木框 + 彩珠 */
export const abacus = (k, L, o) => k.at(o, () => { for (const z of [-0.075, 0.075]) k.add(box(0.32, 0.026, 0.018, 0), '#6a3420', 'polished', { y: 0.013, z }); k.both((q, s) => q.add(box(0.018, 0.026, 0.16, 0), '#6a3420', 'polished', { x: 0.151 * s, y: 0.013 })); k.add(box(0.29, 0.012, 0.01, 0), '#6a3420', 'polished', { y: 0.015, z: -0.03 }); for (let i = 0; i < 6; i++) { const x = -0.118 + i * 0.047; k.add(box(0.03, 0.022, 0.024, 0.006), RED, 'gloss', { x, y: 0.014, z: i % 2 ? -0.046 : -0.058 }); k.add(box(0.03, 0.022, L ? 0.05 : 0.06, 0.006), '#ffc23d', 'gloss', { x, y: 0.014, z: 0.036 - (i % 3) * 0.014 }); } });
/** 加算机：吐出一长条纸带 */
export const adder = (k, L, o) => k.at(o, () => { k.add(taper(0.2, 0.09, 0.24, 0.18, 0.2, 0.014, 0, -0.012), '#e8d8b4', 'vinyl', { y: 0.045 }); k.pic('pad', 0.115, 0.115, { x: -0.022, y: 0.0745, z: 0.034, up: 1, rough: 0.5 }); k.add(box(0.15, 0.03, 0.06, 0.006), INK, 'satin', { y: 0.095, z: -0.07 }); k.add(cyl(0.03, 0.03, 0.12, 10, 0), PAPER, 'matte', { y: 0.12, z: -0.1, rz: PI / 2 }); k.add(tube([[0, 0.11, -0.06], [0, 0.15, -0.02], [0, 0.17, -0.06]], 0.002, 2, 3), PAPER, 'matte'); k.add(quad(0.1, 0.2), PAPER, 'matte', { x: 0.17, y: 0.004, z: -0.02, rx: -PI / 2, order: 'YXZ', ry: 0.4 }); k.add(box(0.014, 0.075, 0.014, 0), RED, 'gloss', { x: 0.115, y: 0.085, z: 0, rx: 0.3 }); });
/** 招财猫：抬着一只爪 */
export const luckyCat = (k, L, o, c = '#fff6e4') => k.at(o, () => {
  k.add(sphere(0.075, 12, 9), c, 'gloss', { y: 0.066, sy: 0.95, sz: 0.85 }); k.add(sphere(0.066, 12, 9), c, 'gloss', { y: 0.175, sx: 1.08, sy: 0.9, sz: 0.9 }); k.both((q, s) => { q.add(taper(0.036, 0.045, 0.024, 0.006, 0.01, 0.004), c, 'gloss', { x: 0.042 * s, y: 0.24, rz: -0.22 * s }); q.add(sphere(0.026, 7, 5), c, 'gloss', { x: 0.045 * s, y: 0.02, z: 0.05 }); if (L) q.add(sphere(0.008, 5, 4), INK, 'gloss', { x: 0.026 * s, y: 0.182, z: 0.058 }); });
  k.add(capsule(0.021, 0.08, 2, 7), c, 'gloss', { x: 0.075, y: 0.16, z: 0.02, rz: -0.3 }); k.add(sphere(0.028, 8, 6), c, 'gloss', { x: 0.09, y: 0.225, z: 0.025 }); k.add(torus(0.055, 0.011, 5, 12), RED, 'gloss', { y: 0.12, rx: PI / 2 }); k.add(cyl(0.03, 0.03, 0.01, 10, 0.002), GOLD, 'gold', { x: -0.03, y: 0.07, z: 0.068, rx: PI / 2 }); if (L) k.add(sphere(0.007, 5, 4), RED, 'gloss', { y: 0.168, z: 0.062 });
});
/** 一摞书 / 账本 */
export const bookPile = (k, L, o, cs = [RED, '#1f7f78', '#f0b04a']) => k.at(o, () => cs.forEach((c, i) => { k.add(box(0.21 - (i % 2) * 0.02, 0.036, 0.27, 0.004), c, 'fabric', { y: 0.018 + i * 0.038, ry: ((i * 5) % 3 - 1) * 0.14 }); if (L) k.add(box(0.19 - (i % 2) * 0.02, 0.026, 0.02, 0), PAPER, 'matte', { y: 0.018 + i * 0.038, x: Math.sin(((i * 5) % 3 - 1) * 0.14) * 0.13, z: 0.127, ry: ((i * 5) % 3 - 1) * 0.14, ao: 0 }); }));
/** 小仙人掌 */
export const cactus = (k, L, o) => k.at(o, () => { k.add(cyl(0.045, 0.058, 0.075, 10, 0.004), '#e0683c', 'matte', { y: 0.038 }); k.add(capsule(0.04, 0.07, 3, 8), '#4f9a5c', 'matte', { y: 0.13 }); k.add(capsule(0.018, 0.035, 2, 6), '#4f9a5c', 'matte', { x: 0.052, y: 0.145 }); k.add(sphere(0.018, 6, 4), '#ff8fa0', 'matte', { y: 0.212 }); });
/** 台历相框之类：向后斜靠的小框 */
export const photo = (k, L, o, cell = 'art2') => k.at(o, () => k.at({ rx: -0.22 }, () => { k.add(box(0.17, 0.14, 0.016, 0.004), BRASS, 'brass', { y: 0.07 }); k.pic(cell, 0.14, 0.11, { y: 0.07, z: 0.0095 }); }));
/** 散落的单张钞票（贴着台面，量少，不会被当成能拿的整捆） */
export const bills = (k, L, o, list = [[0, 0, 0.3], [0.12, 0.05, -0.5], [-0.08, 0.09, 1.2]]) => k.at(o, () => list.forEach(([x, z, r], i) => k.pic('bill', 0.2, 0.1, { x, y: 0.003 + i * 0.0016, z, ry: r, up: 1 })));
/** 名牌：三角立牌 */
export const nameplate = (k, L, o, cell = 'boss', w = 0.26, h = 0.11) => k.at(o, () => { k.add(taper(w + 0.02, h, 0.08, w + 0.02, 0.02, 0.004), BRASS, 'brass', { y: h / 2 }); k.both((q, s) => q.pic(cell, w, h * 0.86, { y: h / 2, z: 0.0275 * s, ry: s > 0 ? 0 : PI, rx: -0.27 * s, order: 'YXZ' })); });

// ---------------------------------------------------------------- 绿植
const _lv = new THREE.Vector3();
/** 一片宽叶：沿 +Z 长出去、自己垂下来，两面都画。len 长、w 宽、up 抬起、droop 下垂 */
export function leaf(len, w, up = 0.5, droop = 0.6, seg = 3) {
  const pos = [], nor = [], idx = [], at = (t) => [Math.sin(t * PI * 0.92 + 0.12) * w * 0.5, up * len * t - droop * len * t * t, len * t * (1 - 0.18 * t * droop)];
  for (const side of [1, -1]) { const b = pos.length / 3; for (let i = 0; i <= seg; i++) { const t = i / seg, [x, y, z] = at(t), [, y2, z2] = at(t + 0.02), n = _lv.set(0, z2 - z, -(y2 - y)).normalize(); for (const s of [-1, 0, 1]) { pos.push(s * x, y + (s ? 0.12 * x : 0), z); nor.push((-s * 0.3) * side, n.y * side, n.z * side); } } for (let i = 0; i < seg; i++) for (let j = 0; j < 2; j++) { const a = b + i * 3 + j, c = a + 3; side > 0 ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, a + 1, c, a + 1, c + 1, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** 一丛莲座状的叶子。n 片，r 长度 */
export const tuft = (k, L, o, { n = 9, r = 0.42, w = 0.17, c = LEAF, up = 0.9, seed = 0 } = {}) => k.at(o, () => { for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, q = (i % 3) / 2; k.add(leaf(r * (1 - q * 0.22), w * (1 - q * 0.15), up + q * 0.75, 0.62, L ? 3 : 2), c, 'satin', { ry: a, y: q * r * 0.12, k: 0.86 + ((i * 5) % 4) * 0.09, ao: 0.6 }); } });
/** 圆圆的灌木团 */
export const bush = (k, L, o, r, c = LEAF) => k.add(deform(ico(1, L > 1 ? 2 : 1), (v, i) => v.multiplyScalar(1 + 0.09 * Math.sin(v.x * 9 + v.y * 7) * Math.cos(v.z * 8 + i * 0)), true), c, 'matte', { ...o, sx: r, sy: r * 0.88, sz: r });
/** 花：几朵小圆花撒在灌木上 */
export const blooms = (k, L, o, n, rx, rz, cs = [RED, '#ffc23d', '#fff3d8']) => k.at(o, () => { for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n); k.add(sphere(0.035, 6, 4), cs[i % cs.length], 'matte', { x: Math.cos(a) * rx * q, y: 0.05 * Math.sin(i * 1.7) - q * q * 0.06, z: Math.sin(a) * rz * q, sy: 0.7 }); } });
