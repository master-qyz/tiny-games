// 大堂家具 + 三种装钱的家具（抽屉盘、小保险柜、运钞手推车）。原点在底部中心，正面朝 +Z。
// 每件是 (o) => Group，o = { skin, seed, dark, v 指定花色, …各自的选项 }；名字与占地见 heist/furn.js。
// 柜台类：+Z 是客人一侧，−Z 是柜员一侧（抽屉、文件格、屏幕），两侧都会对着镜头，都要好看。
import * as THREE from 'three';
import { clamp, smooth } from '../core/util.js';
import * as K from './kit.js';
import { V, PI, INK, CREAM, PAPER, RED, GOLD, STEEL, STEEL2, BRASS, KRAFT, piece, styleOf, pick, box, taper, pad, cyl, ring, sphere, extrude, torus, tube, capsule, quad, rrect, lathe, hexa, monitor, keyboard, cup, bun, paper, bankLamp, phone, stamps, bell, penSet, abacus, adder, luckyCat, bookPile, cactus, photo, nameplate, tuft, bush, blooms, bills } from './furnKit.js';
import { geoOf, into } from './gpt/index.js';
import { recolor } from './kitGpt.js';
import { soften } from './soften.js';

/** 柜台上的现金抽屉盘 0.98×0.5。原点 = 台面中心（y=0 是台面）。slots: 8 个 Vector3，先下层后上层，取货从末尾往前拿 */
export function tillTray() {
  const g = piece('till', (k, L) => {
    k.add(box(0.965, 0.03, 0.485, 0.01), '#8a2f22', 'paint', { y: 0.015 }); // 底板比四边缩一点，不和红边齐平
    for (const z of [-0.235, 0.235]) k.add(box(0.98, 0.09, 0.03, 0.01), RED, 'paint', { y: 0.045, z }); k.both((q, s) => q.add(box(0.03, 0.09, 0.45, 0.01), RED, 'paint', { x: 0.475 * s, y: 0.045 }));
    k.add(box(0.02, 0.07, 0.44, 0), '#8a2f22', 'satin', { x: 0.262, y: 0.045 });
    // 右边一格：成卷的硬币
    for (let i = 0; i < 4; i++) k.add(cyl(0.032, 0.032, 0.15, 10, 0.006), i % 2 ? GOLD : STEEL2, i % 2 ? 'gold' : 'metal', { x: 0.366, y: 0.065, z: -0.165 + i * 0.11, rz: PI / 2 });
    if (L) { k.add(box(0.26, 0.035, 0.03, 0.01), BRASS, 'brass', { x: -0.11, y: 0.05, z: 0.26 }); for (let i = 0; i < 4; i++) k.add(cyl(0.034, 0.034, 0.03, 10, 0.004), CREAM, 'matte', { x: 0.366, y: 0.065, z: -0.165 + i * 0.11, rz: PI / 2, ao: 0 }); }
  });
  const s = (g.userData.slots = []);
  for (let l = 0; l < 2; l++) for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) s.push(V(-0.285 + c * 0.355 + (l ? 0.012 : 0), 0.032 + l * 0.121, -0.105 + r * 0.205));
  return g;
}

/** 落地小保险柜 0.9×0.7×1.0。doors[1]: {mesh, open(t), pos}，用法与 depositWall() 完全相同 */
export function smallSafe() {
  const W = 0.9, D = 0.6, H = 0.92, Y = 0.08; // 柜身进深 0.6，门和把手占掉前面 0.1
  const g = piece('safe', (k, L) => {
    k.both((q, s) => { for (const z of [-0.24, 0.2]) q.add(cyl(0.06, 0.05, 0.08, 10, 0.01), INK, 'rubber', { x: 0.35 * s, y: 0.04, z }); });
    const z0 = -0.05, t = 0.07, C = '#2f6d68', C2 = '#245652';
    k.add(box(W, t, D, 0.022), C, 'paint', { y: Y + t / 2, z: z0 }); k.add(box(W, t, D, 0.022), C, 'paint', { y: Y + H - t / 2, z: z0 }); k.both((q, s) => q.add(box(t, H - 0.02, D, 0.022), C, 'paint', { x: (W / 2 - t / 2) * s, y: Y + H / 2, z: z0 })); k.add(box(W - 0.02, H - 0.04, 0.05, 0), C2, 'satin', { y: Y + H / 2, z: z0 - D / 2 + 0.03 });
    k.add(box(W - 0.14, H - 0.14, 0.02, 0), '#1c1416', 'matte', { y: Y + H / 2, z: z0 - D / 2 + 0.07, ao: 0 }); k.add(box(W - 0.15, 0.025, D - 0.12, 0), STEEL, 'brushed', { y: Y + H / 2 - 0.05, z: z0 - 0.01 }); k.add(box(W - 0.15, 0.02, D - 0.1, 0), '#7a2230', 'matte', { y: Y + t + 0.01, z: z0 });
    // 门框一圈铜边、柜顶金线
    const f = 0.255; for (const y of [Y + t + 0.012, Y + H - t - 0.012]) k.add(box(W - 0.14, 0.024, 0.03, 0.004), BRASS, 'brass', { y, z: f - 0.012 }); k.both((q, s) => q.add(box(0.024, H - 0.14, 0.03, 0.004), BRASS, 'brass', { x: (W / 2 - t - 0.012) * s, y: Y + H / 2, z: f - 0.012 }));
    if (L) { k.add(box(W - 0.16, 0.006, 0.02, 0), GOLD, 'gold', { y: Y + H + 0.002, z: z0 + 0.22, ao: 0 }); k.add(box(W - 0.16, 0.006, 0.02, 0), GOLD, 'gold', { y: Y + H + 0.002, z: z0 - 0.22, ao: 0 }); k.both((q, s) => q.add(box(0.02, 0.006, 0.42, 0), GOLD, 'gold', { x: 0.36 * s, y: Y + H + 0.002, z: z0, ao: 0 })); k.pic('postits', 0.24, null, { x: 0.12, y: Y + H + 0.006, z: z0 + 0.03, ry: 0.3, up: 1 }); }
    if (L > 1) k.both((q, s) => { for (const y of [0.24, 0.84]) q.add(cyl(0.026, 0.026, 0.1, 10, 0.006), STEEL2, 'chrome', { x: 0.44 * s, y, z: f + 0.012 }); });
  });
  const side = -1, w = W - 0.1, h = H - 0.1, hinge = new THREE.Group(); hinge.position.set((side * w) / 2, Y + H / 2, 0.262);
  hinge.add(piece('safedoor', (k, L) => {
    const cx = w / 2, y0 = 0; k.add(box(w, h, 0.075, 0.02), '#3a837c', 'paint', { x: cx }); k.add(box(w - 0.12, h - 0.12, 0.02, 0.008), '#2f6d68', 'paint', { x: cx, z: 0.04 }); k.add(box(w - 0.14, h - 0.14, 0.05, 0.01), STEEL, 'brushed', { x: cx, z: -0.055 });
    // 密码盘 + 三叉把手 + 铭牌
    k.add(cyl(0.115, 0.115, 0.025, 20, 0.008), CREAM, 'gloss', { x: cx - 0.13, y: y0 + 0.1, z: 0.058, rx: PI / 2 }); k.add(cyl(0.062, 0.07, 0.05, 16, 0.012), BRASS, 'brass', { x: cx - 0.13, y: y0 + 0.1, z: 0.085, rx: PI / 2 });
    if (L) for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.add(quad(0.008, i % 3 ? 0.018 : 0.03), INK, 'matte', { x: cx - 0.13 + Math.sin(a) * 0.092, y: y0 + 0.1 + Math.cos(a) * 0.092, z: 0.0715, rz: -a, ao: 0 }); }
    k.add(cyl(0.04, 0.05, 0.06, 12, 0.01), BRASS, 'brass', { x: cx + 0.17, y: y0 + 0.1, z: 0.07, rx: PI / 2 }); for (let i = 0; i < 3; i++) { const a = 0.4 + (i / 3) * PI * 2; k.add(cyl(0.016, 0.016, 0.13, 8, 0.004), BRASS, 'brass', { x: cx + 0.17 + Math.sin(a) * 0.07, y: y0 + 0.1 + Math.cos(a) * 0.07, z: 0.088, rz: -a }); k.add(sphere(0.027, 8, 6), BRASS, 'brass', { x: cx + 0.17 + Math.sin(a) * 0.14, y: y0 + 0.1 + Math.cos(a) * 0.14, z: 0.088 }); }
    k.add(box(0.36, 0.11, 0.012, 0.004), BRASS, 'brass', { x: cx, y: y0 - 0.2, z: 0.054 }); if (L) { k.add(quad(0.26, 0.018), INK, 'matte', { x: cx, y: y0 - 0.18, z: 0.0605, ao: 0 }); k.add(quad(0.18, 0.014), INK, 'matte', { x: cx, y: y0 - 0.215, z: 0.0605, ao: 0 }); }
    for (const y of [-0.26, 0.26]) { k.add(cyl(0.028, 0.028, 0.14, 10, 0.006), STEEL2, 'metal', { x: 0, y, z: 0.03 }); if (L) k.add(cyl(0.022, 0.022, 0.07, 8, 0.004), STEEL2, 'chrome', { x: w - 0.03, y, z: -0.055, rz: PI / 2 }); }
  }));
  g.add(hinge);
  g.userData.doors = [{ mesh: hinge, open(t) { hinge.rotation.y = side * smooth(clamp(t, 0, 1)) * 1.95; }, pos: V(0, Y + H / 2 - 0.1, 0.45) }];
  return g;
}

/** 运钞手推车 1.2×0.7×0.9，推把在 −X 端。slots: 12 个 Vector3（下层 6、上层 6，从末尾往前拿） */
export function cashCart() {
  const g = piece('cart', (k, L) => {
    for (const x of [-0.44, 0.44]) for (const z of [-0.25, 0.25]) { k.add(cyl(0.085, 0.085, 0.045, 14, 0.01), INK, 'rubber', { x, y: 0.085, z, rx: PI / 2 }); k.add(cyl(0.04, 0.04, 0.056, 8, 0.006), STEEL2, 'metal', { x, y: 0.085, z, rx: PI / 2 }); k.add(box(0.05, 0.07, 0.075, 0.01), STEEL, 'metal', { x, y: 0.17, z }); }
    for (const y of [0.24, 0.6]) { k.add(box(1.14, 0.03, 0.62, 0.01), '#a9b8ba', 'brushed', { y }); for (const z of [-0.315, 0.315]) k.add(box(1.17, 0.09, 0.025, 0.008), RED, 'paint', { y: y + 0.04, z }); k.both((q, s) => q.add(box(0.025, 0.09, 0.62, 0.008), RED, 'paint', { x: 0.572 * s, y: y + 0.04 })); }
    for (const x of [-0.545, 0.545]) for (const z of [-0.29, 0.29]) k.add(cyl(0.022, 0.022, x < 0 ? 0.72 : 0.5, 8, 0.004), STEEL2, 'chrome', { x, y: x < 0 ? 0.54 : 0.44, z });
    k.add(tube([[-0.545, 0.86, -0.29], [-0.585, 0.89, -0.27], [-0.585, 0.89, 0.27], [-0.545, 0.86, 0.29]], 0.024, 10, 8), STEEL2, 'chrome'); k.add(cyl(0.034, 0.034, 0.36, 10, 0.008), INK, 'rubber', { x: -0.585, y: 0.89, rx: PI / 2 });
    k.add(box(0.34, 0.12, 0.012, 0.004), CREAM, 'matte', { x: 0.26, y: 0.44, z: 0.32, ao: 0 }); if (L) { k.add(quad(0.24, 0.022), RED, 'matte', { x: 0.26, y: 0.46, z: 0.3275, ao: 0 }); k.add(quad(0.16, 0.016), INK, 'matte', { x: 0.26, y: 0.42, z: 0.3275, ao: 0 }); for (const x of [-0.44, 0.44]) for (const z of [-0.25, 0.25]) k.add(cyl(0.012, 0.012, 0.07, 6, 0), GOLD, 'gold', { x, y: 0.085, z, rx: PI / 2 }); }
  });
  const s = (g.userData.slots = []);
  for (const y of [0.257, 0.617]) for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) s.push(V(-0.36 + c * 0.365, y, -0.14 + r * 0.275));
  return g;
}

// ---------------------------------------------------------------- 柜台
/** 柜台正面一段（宽 w，墙面在 z），六家六种做法；左右两端收平，首尾相接看不出缝 */
function front(k, S, L, w, z) {
  const [pc, ps] = S.panel, [bc, bs] = S.body, n2 = w > 1.5 ? 2 : 1, H = 0.76, Y = 0.52;
  if (S.front === 'plank') { // 竖木条 + 青绿腰带
    const n = L ? Math.round(w * (L > 1 ? 6 : 3)) : 1, a = w / n; for (let i = 0; i < n; i++) k.add(box(a - 0.016, 0.56, 0.03, 0.01), bc, bs, { x: -w / 2 + a * (i + 0.5), y: 0.4, z: z + 0.015, k: i % 2 ? 0.95 : 1.02 });
    k.add(box(w, 0.2, 0.045, 0), pc, ps, { y: 0.8, z: z + 0.02 }); for (let i = 0; i < n2 * 2; i++) k.add(box(0.36, 0.07, 0.02, 0.006), '#fff0cf', 'paint', { x: -w / 2 + (w / (n2 * 2)) * (i + 0.5), y: 0.8, z: z + 0.045 }); k.add(box(w, 0.018, 0.055, 0), ...S.line, { y: 0.695, z: z + 0.02 });
  } else if (S.front === 'flute') { // 半圆凹槽
    k.add(box(w, H, 0.02, 0), '#0f565c', 'satin', { y: Y, z: z + 0.005 }); const n = Math.round(w * [3.5, 5, 7][L]), a = w / n; for (let i = 0; i < n; i++) k.add(cyl(a * 0.47, a * 0.47, H - 0.08, [6, 8, 12][L], 0), i % 7 === 3 ? pc : bc, bs, { x: -w / 2 + a * (i + 0.5), y: Y, z: z + 0.012, sz: 0.75 }); for (const y of [Y - H / 2 + 0.03, Y + H / 2 - 0.03]) k.add(box(w, 0.055, 0.075, 0), ...S.line, { y, z: z + 0.025 });
  } else if (S.front === 'tuft') { // 拉扣丝绒 + 金扣
    k.add(box(w, H, 0.02, 0), '#4a1020', 'velvet', { y: Y, z: z + 0.004 }); const n = n2 * 2, a = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) k.add(L ? K.taper(a - 0.01, H / 2 - 0.01, 0.07, a - 0.01, 0.07, 0.03, 0, 0, 0.55) : box(a - 0.03, H / 2 - 0.03, 0.07, 0), pc, ps, { x: -w / 2 + a * (i + 0.5), y: Y - H / 4 + (j * H) / 2, z: z + 0.02 });
    for (let i = 0; i <= n; i++) for (let j = 0; j < 3; j++) if (i && i < n) k.add(sphere(0.022, 7, 5), ...S.line, { x: -w / 2 + a * i, y: Y - H / 2 + 0.03 + j * (H / 2 - 0.03), z: z + 0.05, sz: 0.6, ao: 0 }); for (const y of [Y - H / 2, Y + H / 2]) k.add(box(w, 0.03, 0.07, 0), ...S.line, { y, z: z + 0.025 });
  } else if (S.front === 'slab') { // 大理石板 + 琥珀竖条
    const a = w / n2; for (let i = 0; i < n2; i++) { const x = -w / 2 + a * (i + 0.5); k.add(box(a - 0.3, H, 0.05, 0.02), bc, bs, { x: x - 0.0, y: Y, z: z + 0.02 }); k.both((q, s) => { q.add(box(0.11, H, 0.05, 0.014), pc, ps, { x: x + s * (a / 2 - 0.075), y: Y, z: z + 0.022 }); q.add(box(0.014, H, 0.06, 0), ...S.line, { x: x + s * (a / 2 - 0.142), y: Y, z: z + 0.02 }); }); if (L) for (let j = 0; j < 3; j++) k.add(quad(0.012 + (j % 2) * 0.012, 0.5 - j * 0.08), '#c8b492', 'gloss', { x: x - 0.2 + j * 0.2, y: Y + (j - 1) * 0.08, z: z + 0.0465, rz: 0.7 + j * 0.3, ao: 0 }); }
  } else if (S.front === 'wain') { // 护墙板：皮革芯 + 铜钉
    const a = w / n2; for (let i = 0; i < n2; i++) { const x = -w / 2 + a * (i + 0.5); k.add(box(a - 0.1, H - 0.02, 0.03, 0.012), ...S.wood, { x, y: Y, z: z + 0.015 }); k.add(box(a - 0.22, H - 0.16, 0.03, 0.012), pc, ps, { x, y: Y, z: z + 0.028 }); if (L) for (let j = 0; j < 9; j++) for (const y of [Y - H / 2 + 0.12, Y + H / 2 - 0.12]) k.add(L > 1 ? sphere(0.013, 6, 4) : box(0.022, 0.022, 0.01, 0), ...S.line, { x: x - (a - 0.3) / 2 + (j * (a - 0.3)) / 8, y, z: z + 0.045, sz: 0.6, ao: 0 }); }
  } else { // 铆接钢板 + 红腰带
    const a = w / n2; for (let i = 0; i < n2; i++) { const x = -w / 2 + a * (i + 0.5); k.add(box(a - 0.02, H, 0.04, 0.012), bc, bs, { x, y: Y, z: z + 0.012 }); if (L) k.both((q, s) => { for (const y of [0.24, 0.52, 0.86]) q.add(L > 1 ? cyl(0.02, 0.024, 0.016, 8, 0) : box(0.032, 0.032, 0.012, 0), STEEL2, 'chrome', { x: x + s * (a / 2 - 0.06), y, z: z + 0.036, rx: PI / 2, ao: 0 }); }); }
    k.add(box(w, 0.15, 0.06, 0), pc, ps, { y: 0.7, z: z + 0.012 }); for (const y of [0.615, 0.785]) k.add(box(w, 0.02, 0.066, 0), ...S.line, { y, z: z + 0.012 }); for (let i = 0; i < n2; i++) k.pic('hazard', a, 0.1, { x: -w / 2 + a * (i + 0.5), y: 0.2, z: z + 0.034, rough: 0.5 });
  }
}
/** 柜台主体。end: 'l' | 'r' | 'lr' 在这一头包一根收口立柱（柜台外露的断头用） */
function counterBase(k, S, L, { w = 2, end = '' } = {}) {
  k.add(box(w, 0.12, 0.54, 0), ...S.kick, { y: 0.06, z: 0.01 }); k.add(box(w, 0.86, 0.3, 0), ...S.body, { y: 0.54, z: 0.1 }); front(k, S, L, w, 0.25);
  // 台面：客人那一边倒圆，两端平齐
  k.add(extrude(L ? [[-0.35, 0.97], [0.31, 0.97], [0.345, 0.985], [0.35, 1.012], [0.34, 1.036], [0.31, 1.05], [-0.33, 1.05], [-0.35, 1.035]] : [[-0.35, 0.97], [0.35, 0.97], [0.35, 1.05], [-0.35, 1.05]], w, 0), ...S.top, { ry: -PI / 2, ao: 0.4 }); k.add(box(w, 0.022, 0.05, 0), ...S.line, { y: 0.955, z: 0.3 });
  if (L) k.add(quad(w, 0.03), ...S.line, { y: 1.0525, z: 0.2, rx: -PI / 2, ao: 0 });
  if (L) k.add(cyl(0.02, 0.02, w, 8, 0), ...S.line, { y: 0.16, z: 0.325, rz: PI / 2 }); if (L) for (const x of w > 1.5 ? [-0.5, 0.5] : [0]) k.add(box(0.03, 0.03, 0.07, 0), ...S.line, { x, y: 0.16, z: 0.29 });
  // 柜员一侧：上排抽屉、下面敞开的格子
  k.add(box(w, 0.03, 0.27, 0), ...S.wood2, { y: 0.135, z: -0.185 }); k.add(box(w, 0.025, 0.25, 0), ...S.wood2, { y: 0.46, z: -0.175 }); k.add(box(w, 0.03, 0.27, 0), ...S.wood2, { y: 0.765, z: -0.185 }); k.add(box(w, 0.19, 0.24, 0), ...S.wood, { y: 0.872, z: -0.17 });
  const n = w > 1.5 ? 4 : 1, a = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + a * (i + 0.5); k.add(box(a - 0.04, 0.16, 0.025, 0.008), ...S.wood, { x, y: 0.872, z: -0.297, k: 1.12 }); if (L) k.add(box(0.13, 0.024, 0.03, 0.006), ...S.line, { x, y: 0.885, z: -0.315 }); }
  for (let i = 0; i <= n; i += 2) k.add(box(0.04, 0.66, 0.26, 0), ...S.wood, { x: Math.max(-w / 2 + 0.02, Math.min(w / 2 - 0.02, -w / 2 + a * i)), y: 0.44, z: -0.18 });
  for (const s of [-1, 1]) if (end.includes(s < 0 ? 'l' : 'r')) { k.add(box(0.12, 1.0, 0.66, 0.02), ...S.kick, { x: s * (w / 2 - 0.055), y: 0.5 }); k.add(box(0.1, 0.72, 0.6, 0.02), ...S.panel, { x: s * (w / 2 - 0.04), y: 0.52 }); k.add(box(0.14, 0.03, 0.7, 0.008), ...S.line, { x: s * (w / 2 - 0.06), y: 0.96 }); }
}
/** 柜员脚边格子里塞的东西 */
function cubby(k, S, L, v) {
  for (const [x, i] of [[-0.5, 0], [0.5, 1]]) {
    const q = (v + i * 2) % 4; if (q === 0) k.pic('files', 0.82, 0.27, { x, y: 0.61, z: -0.292, ry: PI }); else if (q === 1) { k.add(box(0.36, 0.2, 0.16, 0.012), KRAFT, 'matte', { x: x - 0.18, y: 0.575, z: -0.2 }); k.pic('label', 0.13, null, { x: x - 0.18, y: 0.59, z: -0.284, ry: PI }); k.add(cyl(0.045, 0.045, 0.2, 10, 0.012), '#c93a1e', 'paint', { x: x + 0.16, y: 0.575, z: -0.2 }); k.add(cyl(0.034, 0.034, 0.045, 8, 0), STEEL2, 'chrome', { x: x + 0.16, y: 0.697, z: -0.2 }); }
    else if (q === 2) { for (let j = 0; j < 3; j++) k.add(box(0.44, 0.035, 0.18, 0), [PAPER, '#e8d8b4', PAPER][j], 'matte', { x: x + 0.05, y: 0.49 + j * 0.036, z: -0.19, ry: (j - 1) * 0.05 }); k.add(sphere(0.055, 8, 6), RED, 'gloss', { x: x - 0.3, y: 0.52, z: -0.2 }); } else k.pic('books', 0.84, 0.25, { x, y: 0.6, z: -0.29, ry: PI });
    if (q % 2) k.add(box(0.5, 0.2, 0.17, 0.014), '#8a5a34', 'matte', { x: x - 0.08, y: 0.25, z: -0.2 }); else { k.add(taper(0.3, 0.22, 0.14, 0.26, 0.08, 0.02), S.fab2[0], 'leather', { x: x + 0.2, y: 0.26, z: -0.2 }); if (L) k.add(torus(0.07, 0.011, 5, 10, PI), INK, 'leather', { x: x + 0.2, y: 0.37, z: -0.2 }); k.add(box(0.26, 0.12, 0.17, 0), INK, 'satin', { x: x - 0.22, y: 0.21, z: -0.2 }); k.pic('hazard', 0.24, 0.05, { x: x - 0.22, y: 0.22, z: -0.287, ry: PI, tint: '#e8e0d0' }); }
  }
}
/** 台面上的家什，只放在两头（|x| > 0.55），中间一米留给抽屉盘。side = ±1 */
function topping(k, S, L, v, side) {
  const x = 0.76 * side, y = 1.05;
  switch (v % 8) {
    case 0: monitor(k, L, { x, y, z: 0.04, ry: PI + 0.18 * side }, 'ledger'); keyboard(k, L, { x, y, z: -0.22, ry: PI }); break;
    case 1: stamps(k, L, { x: x - 0.06, y, z: 0.08 }); paper(k, L, { x: x + 0.03, y, z: -0.14, ry: 0.12 * side }, 'slip', 0.17, 3); break;
    case 2: bankLamp(k, L, { x, y, z: 0.12 }); paper(k, L, { x: x - 0.08, y, z: -0.14, ry: -0.2 }, 'note', 0.17); cup(k, L, { x: x + 0.13, y, z: -0.16 }, S.fab2[0]); break;
    case 3: bun(k, L, { x: x + 0.02, y, z: -0.12, ry: PI }); cup(k, L, { x: x - 0.16, y, z: 0.02 }); penSet(k, L, { x: x + 0.12, y, z: 0.18 }); break;
    case 4: k.add(cyl(0.06, 0.085, 0.16, 12, 0.008), S.fab[0], 'gloss', { x, y: y + 0.08, z: 0.06 }); tuft(k, L, { x, y: y + 0.15, z: 0.06 }, { n: L ? 7 : 5, r: 0.2, w: 0.09, c: S.leaf, up: 1.5 }); blooms(k, L, { x, y: y + 0.36, z: 0.06 }, 5, 0.12, 0.1, ['#ff8a6a', '#ffd27a', '#fff3d8']); break;
    case 5: luckyCat(k, L, { x, y, z: 0.1 }); paper(k, L, { x, y, z: -0.16, ry: 0.1 }, 'slip', 0.16); break;
    case 6: abacus(k, L, { x, y, z: -0.1 }); bell(k, L, { x: x + 0.05, y, z: 0.17 }); break;
    default: adder(k, L, { x: x - 0.04, y, z: -0.04, ry: PI - 0.2 }); phone(k, L, { x: x + 0.02, y, z: 0.17, ry: PI, s: 0.9 }, S.fab[0]);
  }
}
/** 柜台段 2×0.7×1.05。o.bare 台面全空；o.end 收口（见 counterBase） */
export const counter = (o = {}) => { const S = styleOf(o), v = pick(o, 8), end = o.end || ''; return piece(`counter${S.key}_${o.bare ? 'x' : v}${end}`, (k, L) => { counterBase(k, S, L, { end }); cubby(k, S, L, v); if (o.bare) return; topping(k, S, L, v, end === 'r' ? -1 : 1); if (L) topping(k, S, L, (v * 3 + 2) % 8 === v ? v + 1 : v * 3 + 2, end === 'r' ? 1 : -1); }, o); };
/** 带防弹玻璃的柜台段：黄铜框、窗口号牌、传话孔，玻璃立在客人那一侧 */
export const glass = (o = {}) => {
  const S = styleOf(o), v = pick(o, 8), n = (o.n ?? (o.seed ?? 0)) % 6 + 1, end = o.end || '';
  return piece(`glass${S.key}_${o.bare ? 'x' : v}_${n}${end}`, (k, L) => {
    counterBase(k, S, L, { end }); cubby(k, S, L, v); const z = 0.285, F = S.line; for (const x of [-0.975, 0.975]) k.add(box(0.05, 0.85, 0.06, 0), ...F, { x, y: 1.475, z }); k.add(box(2, 0.07, 0.1, 0), ...S.wood, { y: 1.865, z }); k.add(box(2, 0.018, 0.108, 0), ...F, { y: 1.825, z }); k.add(box(1.9, 0.03, 0.04, 0), ...F, { y: 1.27, z });
    k.pane(1.9, 0.56, { y: 1.545, z }); for (const s of [-1, 1]) { k.pane(0.6, 0.2, { x: 0.65 * s, y: 1.155, z }); k.add(box(0.025, 0.21, 0.04, 0), ...F, { x: 0.35 * s, y: 1.155, z }); } k.add(box(0.66, 0.012, 0.13, 0), STEEL2, 'chrome', { y: 1.056, z: 0.27, ao: 0 });
    k.add(ring(0.1, 0.075, 0.03, 16, 0.004), ...F, { y: 1.47, z, rx: PI / 2 }); if (L) for (let i = 0; i < 7; i++) { const a = (i * PI) / 3; k.add(cyl(0.013, 0.013, 0.02, 6, 0), INK, 'matte', { x: i ? Math.sin(a) * 0.045 : 0, y: 1.47 + (i ? Math.cos(a) * 0.045 : 0), z, rx: PI / 2, ao: 0 }); }
    k.add(box(0.34, 0.34, 0.06, 0.02), ...F, { y: 1.95, z }); for (const s of [1, -1]) k.pic('win' + n, 0.28, 0.28, { y: 1.95, z: z + s * 0.034, ry: s > 0 ? 0 : PI });
    if (o.bare) return; topping(k, S, L, v, end === 'r' ? -1 : 1); if (L) topping(k, S, L, v * 3 + 2, end === 'r' ? 1 : -1);
  }, o);
};
/** 柜台转角块 0.7×0.7：四面镶板，接在两段互相垂直的柜台中间 */
export const corner = (o = {}) => { const S = styleOf(o), v = pick(o, 3); return piece(`corner${S.key}_${o.nook ? 'clear' : v}`, (k, L) => { k.add(box(0.6, 0.12, 0.6, 0), ...S.kick, { y: 0.06 }); k.add(box(0.6, 0.86, 0.6, 0), ...S.body, { y: 0.54 }); for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => { k.add(box(0.44, 0.66, 0.05, 0.014), ...S.panel, { y: 0.52, z: 0.3 }); k.add(box(0.7, 0.022, 0.05, 0), ...S.line, { y: 0.955, z: 0.3 }); }); k.add(box(0.7, 0.08, 0.7, 0.02), ...S.top, { y: 1.01 }); if (o.nook) return; if (v === 0) { k.add(cyl(0.13, 0.1, 0.18, 14, 0.012), S.fab[0], 'gloss', { y: 1.14 }); tuft(k, L, { y: 1.2 }, { n: 9, r: 0.36, w: 0.15, c: S.leaf, up: 1.2 }); } else if (v === 1) luckyCat(k, L, { y: 1.05, s: 1.3 }); else bankLamp(k, L, { y: 1.05, s: 1.15 }); }, o); };
/** 柜台半圆收头 0.5×0.7：圆弧朝 +X，平的一边接柜台 */
export const cap = (o = {}) => { const S = styleOf(o); return piece(`cap${S.key}`, (k, L) => { const n = [6, 9, 16][L], arc = (r, sx) => [[-0.25, -r], ...Array.from({ length: n + 1 }, (_, i) => { const a = -PI / 2 + (i / n) * PI; return [-0.25 + Math.cos(a) * r * sx, Math.sin(a) * r]; }), [-0.25, r]], slab = (r, sx, h, y, m, b = 0) => k.add(extrude(arc(r, sx), h, b, { crease: 0.9 }), ...m, { y, rx: -PI / 2 }); slab(0.27, 1.5, 0.12, 0.06, S.kick); slab(0.3, 1.45, 0.86, 0.54, S.panel); slab(0.31, 1.45, 0.03, 0.2, S.line); slab(0.31, 1.45, 0.03, 0.88, S.line); slab(0.35, 1.42, 0.08, 1.01, S.top, L > 1 ? 0.014 : 0); }, o); };

// ---------------------------------------------------------------- 大堂
/** 排队围栏的尺寸：立柱离中心多远、绳子挂多高、绳子多粗、中间垂多少。heist/ropes.js 按它挂绳子 */
export const ROPEWAY = { x: 0.86, y: 0.8, r: 0.078, sag: 0.24 };
/** 围栏的一根立柱：大圆盘底座、粗铜杆、亮球头，从上往下看就是两个醒目的圆点。sign 挂"请排队" */
export const ropePost = (o = {}) => piece('ropepost' + (o.sign ? 's' : ''), (k, L) => {
  k.add(lathe([[0, 0], [0.26, 0], [0.26, 0.026], [0.2, 0.055], [0, 0.055]], 22, 0.006), '#d92a14', 'paint'); k.add(ring(0.268, 0.222, 0.036, 22, 0), GOLD, 'gold', { y: 0.02 }); k.add(cyl(0.075, 0.12, 0.06, 14, 0.008), GOLD, 'gold', { y: 0.078 });
  k.add(cyl(0.05, 0.05, 0.74, 10, 0), GOLD, 'gold', { y: 0.45 }); k.add(cyl(0.088, 0.088, 0.13, 12, 0.012), '#d92a14', 'paint', { y: 0.79 }); if (L) for (const y of [0.72, 0.86]) k.add(cyl(0.098, 0.098, 0.026, 12, 0), GOLD, 'gold', { y }); k.add(sphere(0.115, 16, 12), GOLD, 'gold', { y: 0.955 });
  if (o.sign) { k.add(box(0.5, 0.22, 0.03, 0.01), GOLD, 'gold', { y: 1.17 }); for (const s of [1, -1]) k.pic('queue', 0.46, 0.168, { y: 1.17, z: 0.0165 * s, ry: s > 0 ? 0 : PI }); }
});
/** 围栏脚下的一条地毯边：红底、两道奶油白宽边，不管铺在米色砖还是红毯上都跳得出来，提醒这儿有道绳子 */
export const ropeBand = () => piece('ropeband', (k) => { k.add(box(1.5, 0.012, 0.44, 0), '#d92a14', 'velvet', { y: 0.006, ao: 0 }); for (const s of [1, -1]) k.add(box(1.5, 0.013, 0.07, 0), '#fff3d8', 'satin', { y: 0.0068, z: 0.185 * s, ao: 0 }); });
/** 整副围栏 2×0.24（图册、体检用；关里的绳子是活的，由 heist/ropes.js 挂）。o.sign 在左边柱子上挂"请排队" */
export const rope = (o = {}) => {
  const g = new THREE.Group(), sg = o.sign ?? (o.seed ?? 0) % 4 === 1, W = ROPEWAY; for (const s of [-1, 1]) { const q = ropePost({ sign: sg && s < 0 }); q.position.x = W.x * s; g.add(q); }
  g.add(ropeBand(), piece('ropeline', (k, L) => k.add(tube([[-0.82, W.y, 0], [-0.44, W.y - W.sag * 0.75, 0], [0, W.y - W.sag, 0], [0.44, W.y - W.sag * 0.75, 0], [0.82, W.y, 0]], W.r, [6, 10, 18][L], [5, 6, 8][L]), '#ff3a1c', 'velvet'))); return g;
};
/** 填单台 0.8×0.8：八边桌面、斜写字板、单据格、台灯 */
export const stand = (o = {}) => { const S = styleOf(o); return piece((o.nook ? 'nightstand' : 'stand') + S.key, (k, L) => {
  k.add(cyl(0.3, 0.26, 0.07, 8, 0.012), ...S.kick, { y: 0.035 }); k.add(cyl(0.13, 0.11, 0.8, 8, 0), ...S.body, { y: 0.45 }); k.add(cyl(0.15, 0.15, 0.03, 8, 0), ...S.line, { y: 0.2 }); k.add(cyl(0.2, 0.36, 0.1, 8, 0), ...S.wood2, { y: 0.87, ry: PI / 8 }); k.add(cyl(0.4, 0.4, 0.05, 8, 0.012), ...S.top, { y: 0.945, ry: PI / 8 }); k.add(ring(0.405, 0.385, 0.03, 8, 0), ...S.line, { y: 0.93, ry: PI / 8 });
  if (o.nook) return; // 豪宅床头留给八音盒，填单的立牌和纸笔会穿过盒盖
  for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => { k.add(taper(0.3, 0.035, 0.2, 0.3, 0.2, 0.006), ...S.panel, { y: 0.99, z: 0.25, rx: 0.16 }); paper(k, L, { x: -0.03, y: 1.0085, z: 0.25, rx: 0.16, ry: 0.1 }, 'slip', 0.14); if (L) k.add(cyl(0.006, 0.007, 0.12, 5, 0), INK, 'gloss', { x: 0.1, y: 1.02, z: 0.25, rx: PI / 2 + 0.16, rz: 0.2 }); });
  k.add(box(0.17, 0.12, 0.17, 0.01), ...S.wood, { y: 1.03 }); k.add(cyl(0.016, 0.016, 0.26, 8, 0), ...S.line, { y: 1.18 }); k.add(box(0.36, 0.15, 0.035, 0.01), ...S.line, { y: 1.32 }); for (const s of [1, -1]) k.pic('form', 0.33, 0.12, { y: 1.32, z: 0.019 * s, ry: s > 0 ? 0 : PI });
}, o); };
/** 取款机 0.95×0.7×1.75：灯箱、发亮的屏幕、斜键盘，出钞口叼着一张钞票 */
export const atm = (o = {}) => { const S = styleOf(o), v = pick(o, 3); return piece(`atm${S.key}_${v}`, (k, L) => {
  const C = S.key === 5 ? ['#c8372a', 'paint'] : S.key === 0 ? ['#1f8a82', 'paint'] : S.panel[1] === 'velvet' ? ['#8a2440', 'paint'] : S.panel; k.add(box(0.95, 0.08, 0.66, 0), INK, 'satin', { y: 0.04 });
  k.add(extrude([[-0.33, 0.08], [0.33, 0.08], [0.33, 0.8], [0.3, 0.9], [0.1, 1.0], [0.02, 1.42], [0.24, 1.47], [0.24, 1.7], [0.2, 1.74], [-0.33, 1.74]], 0.95, L > 1 ? 0.03 : 0), ...C, { ry: -PI / 2 }); k.both((q, s) => q.add(extrude([[-0.3, 0.12], [0.36, 0.12], [0.36, 0.82], [0.32, 0.94], [0.14, 1.03], [0.06, 1.4], [-0.3, 1.4]], 0.05, 0), CREAM, 'paint', { x: 0.456 * s, ry: -PI / 2 })); // 侧板比机身多出 6 毫米：齐平的话两层颜色会闪
  k.add(box(0.8, 0.52, 0.03, 0.01), CREAM, 'paint', { y: 0.45, z: 0.335 }); k.add(box(0.5, 0.09, 0.03, 0.006), INK, 'satin', { y: 0.6, z: 0.35 }); if (v === 2) k.pic('closed', 0.4, null, { y: 0.36, z: 0.353 }); else { k.pic('bill', 0.24, 0.12, { x: 0.02, y: 0.585, z: 0.4, rx: -PI / 2 + 0.5 }); k.pic('mag', 0.17, null, { x: -0.24, y: 0.36, z: 0.353 }); }
  // 斜台：键盘、读卡口、取条口
  k.add(box(0.8, 0.024, 0.22, 0.006), STEEL2, 'brushed', { y: 0.956, z: 0.2, rx: 0.46 }); k.pic('pad', 0.17, 0.17, { x: -0.18, y: 0.972, z: 0.205, rx: 0.46 - PI / 2 }); k.add(box(0.17, 0.02, 0.04, 0.004), INK, 'satin', { x: 0.2, y: 0.985, z: 0.16, rx: 0.46 }); k.add(box(0.13, 0.012, 0.012, 0), '#6fe08a', 'glow', { x: 0.2, y: 0.995, z: 0.165, ao: 0 });
  k.add(box(0.7, 0.4, 0.04, 0.012), INK, 'satin', { y: 1.215, z: 0.06, rx: -0.19 }); k.pic('atm', 0.5, 0.345, { x: -0.04, y: 1.219, z: 0.083, rx: -0.19, glow: 1.1, rough: 0.25 }); if (L) for (let i = 0; i < 3; i++) k.add(box(0.05, 0.05, 0.02, 0.004), ['#ef4a2a', '#ffc23d', '#4fb06a'][i], 'gloss', { x: 0.28, y: 1.33 - i * 0.1, z: 0.103 - i * 0.019, rx: -0.19 });
  k.add(box(0.86, 0.22, 0.03, 0.01), ...S.line, { y: 1.585, z: 0.245 }); k.pic('atmsign', 0.78, 0.17, { y: 1.585, z: 0.263, glow: 0.7 });
}, o); };

/** 沙发 / 单人椅：一套做法，座位数不同 */
function seat(k, S, L, W, n) {
  const kind = S.sofa, D = kind === 'bench' ? 0.8 : 0.85, [fc, fs] = S.fab, arm = kind === 'wood' ? 0.09 : kind === 'chrome' ? 0.05 : kind === 'bench' ? 0.0 : 0.2, iw = W - arm * 2, a = iw / n;
  const legs = kind === 'chrome' ? ['#d6dede', 'chrome'] : S.wood2; if (kind !== 'chrome') k.both((q, s) => { for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) q.add(kind === 'block' ? box(0.08, 0.1, 0.08, 0) : cyl(0.034, 0.022, 0.12, 8, 0), ...(kind === 'block' ? S.metal : legs), { x: (W / 2 - 0.1) * s, y: 0.055, z }); });
  k.add(box(iw, 0.17, D - 0.14, 0.03), fc, fs, { y: 0.19, z: 0.02, k: 0.82 }); for (let i = 0; i < n; i++) k.add(pad(a - 0.012, 0.17, D - 0.2, 0.055), fc, fs, { x: -iw / 2 + a * (i + 0.5), y: 0.35, z: 0.08, k: 1.03 });
  if (kind === 'chester') { k.add(pad(W - 0.06, 0.4, 0.2, 0.09), fc, fs, { y: 0.52, z: -D / 2 + 0.11 }); k.add(capsule(0.1, W - 0.24, 3, 10), fc, fs, { y: 0.7, z: -D / 2 + 0.11, rz: PI / 2, k: 1.06 }); if (L) for (let r = 0; r < 2; r++) for (let i = 0; i < n * 3 - r; i++) k.add(sphere(0.02, 6, 4), ...S.line, { x: -iw / 2 + ((i + 0.5 + r * 0.5) * iw) / (n * 3), y: 0.62 - r * 0.11, z: -D / 2 + 0.212, sz: 0.5, ao: 0 }); }
  else for (let i = 0; i < n; i++) k.add(pad(a - 0.012, kind === 'bench' ? 0.34 : 0.42, 0.17, 0.06), fc, fs, { x: -iw / 2 + a * (i + 0.5), y: 0.57, z: -D / 2 + 0.13, rx: -0.12 });
  k.both((q, s) => {
    const x = (W / 2 - arm / 2) * s;
    if (kind === 'wood') { q.add(box(0.1, 0.05, D - 0.1, 0.02), ...S.wood, { x, y: 0.58, z: 0.01 }); for (const z of [-0.3, 0.32]) q.add(box(0.07, 0.5, 0.06, 0.012), ...S.wood, { x, y: 0.33, z }); }
    else if (kind === 'chrome') { q.add(tube([[x, 0.03, 0.34], [x, 0.03, -0.34], [x, 0.56, -0.36], [x, 0.6, -0.3], [x, 0.6, 0.3], [x, 0.56, 0.35], [x, 0.03, 0.36]], 0.024, [8, 14, 26][L], [4, 5, 8][L]), ...S.metal); q.add(box(0.05, 0.03, 0.34, 0.01), INK, 'leather', { x, y: 0.62, z: 0.02 }); }
    else if (kind === 'chester') { q.add(box(arm - 0.02, 0.34, D - 0.06, 0.03), fc, fs, { x, y: 0.36 }); q.add(cyl(0.1, 0.1, D - 0.04, 12, 0.02), fc, fs, { x, y: 0.56, rx: PI / 2, k: 1.06 }); q.add(cyl(0.05, 0.05, 0.02, 10, 0.004), ...S.line, { x, y: 0.56, z: D / 2 - 0.014, rx: PI / 2 }); }
    else if (kind !== 'bench') q.add(pad(arm, kind === 'block' ? 0.5 : 0.44, D - 0.04, kind === 'block' ? 0.035 : 0.09), fc, fs, { x, y: 0.36, k: 0.94 });
  });
  if (kind === 'bench') { k.add(box(W, 0.035, D - 0.08, 0.01), ...S.wood, { y: 0.115, z: 0.02 }); k.add(box(W, 0.05, 0.05, 0.012), ...S.wood, { y: 0.77, z: -D / 2 + 0.07 }); if (L) for (let i = 0; i < n; i++) for (const q of [-0.2, 0.2]) k.add(sphere(0.02, 6, 4), ...S.line, { x: -iw / 2 + a * (i + 0.5) + q * a * 1.4, y: 0.435, z: 0.08, sy: 0.4, ao: 0 }); }
}
export const sofa = (o = {}) => { const S = styleOf(o), v = pick(o, 3); return piece(`sofa${S.key}_${v}`, (k, L) => { seat(k, S, L, 2, 2); if (v < 2) k.add(pad(0.36, 0.34, 0.13, 0.055), ...S.fab2, { x: v ? 0.62 : -0.62, y: 0.6, z: -0.1, rx: -0.32, rz: v ? -0.18 : 0.18 }); if (v === 1) k.pic('news', 0.36, null, { x: -0.42, y: 0.442, z: 0.12, ry: 0.4, up: 1 }); if (v === 2) { k.add(taper(0.34, 0.24, 0.14, 0.28, 0.1, 0.03), '#7a4a2a', 'leather', { x: 0.45, y: 0.55, z: 0.0 }); k.add(torus(0.08, 0.013, 5, 10, PI), '#4a2a18', 'leather', { x: 0.45, y: 0.665 }); k.add(box(0.05, 0.05, 0.015, 0), GOLD, 'gold', { x: 0.45, y: 0.6, z: 0.075 }); } }, o); };
export const armchair = (o = {}) => { const S = styleOf(o), v = pick(o, 2); return piece(`armchair${S.key}_${v}`, (k, L) => { k.at({ sz: 1.04 }, () => seat(k, S.sofa === 'bench' ? { ...S, sofa: 'chester' } : S, L, 0.9, 1)); if (v) k.add(pad(0.32, 0.3, 0.12, 0.05), ...S.fab2, { x: 0.05, y: 0.58, z: -0.12, rx: -0.3, rz: 0.12 }); }, o); };
/** 茶几 1.1×0.6：杂志、茶杯、糖碗 */
export const tea = (o = {}) => { const S = styleOf(o), v = pick(o, 3); return piece(`tea${S.key}_${o.nook ? 'clear' : v}`, (k, L) => {
  const steel = S.key === 3 || S.key === 5; k.add(box(1.1, 0.05, 0.6, 0.018), ...(steel ? S.top : S.wood), { y: 0.425 }); k.add(box(1.0, 0.012, 0.5, 0), ...(steel ? S.metal : S.panel[1] === 'velvet' ? S.top : S.wood), { y: 0.4515, k: 1.12, ao: 0 }); k.both((q, s) => { for (const z of [-0.23, 0.23]) q.add(steel ? box(0.05, 0.4, 0.05, 0) : cyl(0.032, 0.022, 0.4, 8, 0), ...(steel ? S.metal : S.wood2), { x: 0.47 * s, y: 0.2, z, rz: steel ? 0 : 0.1 * s }); }); k.add(box(0.92, 0.025, 0.42, 0), ...S.wood2, { y: 0.16 }); if (L) bookPile(k, L, { x: 0.2, y: 0.172 }, ['#f0b04a', '#1f7f78']);
  if (o.nook) return; // 饼干盒正好占了茶杯和花瓶的位置
  const y = 0.458; k.pic('mag', 0.19, null, { x: -0.32, y: y + 0.002, z: 0.02, ry: 0.3, up: 1 }); k.pic('news', 0.32, null, { x: v ? 0.3 : 0.05, y: y + 0.004, z: 0.08, ry: -0.35, up: 1 });
  if (v === 0) { k.add(lathe([[0, 0], [0.05, 0], [0.1, 0.06], [0.085, 0.06], [0.05, 0.02], [0, 0.02]], 14, 0.004), S.fab[0], 'gloss', { x: 0.32, y, z: -0.1 }); for (let i = 0; i < 5; i++) k.add(sphere(0.024, 6, 5), [RED, '#ffc23d', '#4fb06a'][i % 3], 'gloss', { x: 0.32 + Math.cos(i * 1.3) * 0.036, y: y + 0.05, z: -0.1 + Math.sin(i * 1.3) * 0.036 }); } else if (v === 1) { k.add(cyl(0.06, 0.045, 0.14, 10, 0.01), S.fab2[0], 'gloss', { y: y + 0.07, z: -0.08 }); tuft(k, L, { y: y + 0.13, z: -0.08 }, { n: 5, r: 0.17, w: 0.07, c: S.leaf, up: 1.6 }); blooms(k, L, { y: y + 0.32, z: -0.08 }, 4, 0.09, 0.08); } else bun(k, L, { x: -0.02, y, z: -0.1, ry: 0.5 });
  cup(k, L, { x: -0.12, y, z: 0.17 }); if (L) cup(k, L, { x: 0.12, y, z: -0.2, ry: 2 }, S.fab2[0]);
}, o); };
/** 候客长椅 1.6×0.5 */
export const bench = (o = {}) => { const S = styleOf(o), v = o.nook ? 1 : pick(o, 3); return piece(`bench${S.key}_${v}`, (k, L) => { const soft = S.key > 1; k.both((q, s) => { q.add(box(0.07, 0.36, 0.42, 0.014), ...(S.key === 5 || S.key === 3 ? S.metal : S.wood2), { x: 0.62 * s, y: 0.18 }); q.add(box(0.1, 0.03, 0.46, 0), ...S.line, { x: 0.62 * s, y: 0.02 }); }); if (soft) { k.add(box(1.6, 0.05, 0.48, 0.014), ...S.wood, { y: 0.35 }); for (let i = 0; i < 2; i++) k.add(pad(0.78, 0.1, 0.46, 0.035), ...S.fab, { x: -0.395 + i * 0.79, y: 0.41 }); } else for (let i = 0; i < 4; i++) k.add(box(1.6, 0.05, 0.1, 0.014), ...S.wood, { y: 0.42, z: -0.18 + i * 0.12, k: i % 2 ? 1.06 : 0.97 });
  const y = soft ? 0.462 : 0.447; if (v === 0) k.pic('news', 0.34, null, { x: 0.35, y, ry: 0.5, up: 1 }); else if (v === 1) { k.add(taper(0.32, 0.26, 0.14, 0.27, 0.1, 0.03), S.fab2[0], 'leather', { x: -0.45, y: y + 0.12, ry: 0.2 }); k.add(torus(0.08, 0.012, 5, 10, PI), INK, 'leather', { x: -0.45, y: y + 0.24, ry: 0.2 }); } else { cup(k, L, { x: 0.5, y, z: 0.08 }); k.add(cyl(0.02, 0.012, 0.85, 7, 0), '#1f7f78', 'cloth', { x: -0.2, y: y + 0.03, z: -0.1, rz: PI / 2 - 0.03 }); k.add(torus(0.045, 0.012, 5, 9, PI), '#6a3420', 'polished', { x: 0.24, y: y + 0.03, z: -0.055, rx: -PI / 2 }); } }, o); };
/** 绿植槽 2×0.6×0.95：可首尾相接 */
export const planter = (o = {}) => { const S = styleOf(o), v = pick(o, 3); return piece(`planter${S.key}_${v}`, (k, L) => {
  const raw = geoOf('bank_plants', 'planter'); if (raw) return void into(k, null, { geo: recolor(L > 1 ? soften(raw, { tol: 0.005, crease: 50 }) : raw, [['#26441d', ...(S.panel[1] === 'velvet' ? S.wood : S.panel)], ['#d78d0e', ...S.line], ...(v ? [['#eb362a', v > 1 ? '#ff8fa0' : '#fff3d8', 'gloss']] : [])]) }); // 定稿：槽身和铜边换成这家银行的颜色，花分红、白、粉三种
  k.add(box(1.94, 0.08, 0.52, 0), ...S.kick, { y: 0.04 }); k.add(taper(1.94, 0.44, 0.52, 2, 0.6, 0.02), ...(S.panel[1] === 'velvet' ? S.wood : S.panel), { y: 0.29 }); k.add(box(2, 0.05, 0.6, 0.012), ...S.line, { y: 0.505 }); k.add(box(1.92, 0.05, 0.52, 0), '#4a2f22', 'matte', { y: 0.515, ao: 0 });
  for (let i = 0; i < (L ? 4 : 2); i++) k.both((q, s) => q.add(box(0.34, 0.2, 0.02, 0.006), ...S.body, { x: L ? -0.72 + i * 0.48 : -0.5 + i, y: 0.3, z: 0.283 * s, rx: -0.09 * s * -1 }));
  const c = S.leaf, c2 = '#6fb56a'; if (v === 0) { for (let i = 0; i < 5; i++) bush(k, L, { x: -0.76 + i * 0.38, y: 0.68 + (i % 2) * 0.05, z: (i % 2) * 0.05 - 0.02, ry: i * 1.3 }, 0.235 + (i % 2) * 0.02, i % 2 ? c : c2); for (let i = 0; i < (L ? 5 : 3); i++) blooms(k, L, { x: -0.72 + i * 0.36, y: 0.9, z: 0.02 }, 3, 0.13, 0.13); }
  else if (v === 1) { for (let i = 0; i < 4; i++) tuft(k, L, { x: -0.72 + i * 0.48, y: 0.54, z: (i % 2) * 0.06 - 0.03 }, { n: [5, 7, 12][L], r: 0.44, w: 0.17, c: i % 2 ? c : c2, seed: i }); }
  else { for (let i = 0; i < 3; i++) bush(k, L, { x: -0.66 + i * 0.66, y: 0.62, ry: i }, 0.2, i % 2 ? c2 : c); for (let i = 0; i < 2; i++) tuft(k, L, { x: -0.33 + i * 0.66, y: 0.54 }, { n: [5, 7, 13][L], r: 0.46, w: 0.15, c: '#4f9a5c', up: 1.3, seed: i * 2 }); blooms(k, L, { x: 0.66, y: 0.8 }, 4, 0.12, 0.12, ['#ff8fa0', '#fff3d8']); blooms(k, L, { x: -0.66, y: 0.8 }, 4, 0.12, 0.12, ['#ffc23d', RED]); }
}, o); };
/** 大厅立柱 0.9×0.9×2.2：柱头平截，顶上嵌一圈铜 */
export const pillar = (o = {}) => { const S = styleOf(o); return piece('pillar' + S.key, (k, L) => {
  const C = [['#fff0d2', 'gloss'], ['#f4f2e4', 'gloss'], ['#5a2026', 'gloss'], ['#f0e4cc', 'gloss'], ['#efe2c2', 'gloss'], ['#dfe3e0', 'gloss']][S.key], P = S.panel[1] === 'velvet' ? S.body : S.panel, raw = geoOf('bank_pillar');
  if (raw) return void into(k, null, { geo: recolor(L > 1 ? soften(raw, { tol: 0.004, crease: 40 }) : raw, [['#37584a', ...P], ['#385b4b', ...P], ['#ffdaaa', ...C], ...['#d48c1f', '#e3931a', '#dc9323', '#fcb224'].map((q) => [q, ...S.line])]) }); // 定稿：柱身、底座、镶条换成这家银行的颜色
  k.add(box(0.9, 0.16, 0.9, 0.02), ...S.kick, { y: 0.08 }); k.add(box(0.82, 0.12, 0.82, 0.02), ...P, { y: 0.21 }); k.add(lathe([[0.3, 0], [0.38, 0.02], [0.4, 0.06], [0.37, 0.1], [0.32, 0.12]], 20, 0, { smooth: true }), ...S.line, { y: 0.27 });
  k.add(cyl(0.31, 0.285, 1.42, [12, 16, 28][L], 0), ...C, { y: 1.08 }); const n = [0, 0, 14][L]; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; k.add(capsule(0.026, 1.16, 1, 5), ...C, { x: Math.sin(a) * 0.294, y: 1.08, z: Math.cos(a) * 0.294, k: 1.05 }); }
  k.add(ring(0.33, 0.27, 0.05, 20, 0.008), ...S.line, { y: 1.76 }); k.add(cyl(0.3, 0.42, 0.18, [8, 12, 20][L], 0), ...P, { y: 1.88 }); k.add(box(0.86, 0.1, 0.86, 0.02), ...C, { y: 2.02 }); k.add(box(0.9, 0.09, 0.9, 0.025), ...S.line, { y: 2.1 }); k.add(box(0.8, 0.06, 0.8, 0.012), ...C, { y: 2.15 }); k.add(ring(0.3, 0.26, 0.02, 20, 0), ...S.line, { y: 2.182, ao: 0 }); k.add(cyl(0.2, 0.2, 0.02, 8, 0), ...P, { y: 2.182, ao: 0 });
}, o); };
/** 大堂经理台 1.8×1：弧形台，里面有转椅和屏幕，头顶弯杆挂牌 */
export const kiosk = (o = {}) => { const S = styleOf(o); return piece('kiosk' + S.key, (k, L) => {
  const n = [8, 12, 22][L], arc = (rx, rz, z0) => Array.from({ length: n + 1 }, (_, i) => { const a = PI - (i / n) * PI; return [Math.cos(a) * rx, z0 + Math.sin(a) * rz]; }), U = (t, rx = 0.9, rz = 0.72, z0 = -0.22) => [[-rx, 0.5], ...arc(rx, rz, z0).map(([x, z]) => [x, -z]), [rx, 0.5], [rx - t, 0.5], ...arc(rx - t, rz - t, z0).reverse().map(([x, z]) => [x, -z]), [-rx + t, 0.5]], slab = (t, h, y, m, d = 0, kk) => k.add(extrude(U(t, 0.9 - d, 0.72 - d).map(([x, z]) => [x, z]), h, 0, { crease: 0.9 }), ...m, { y, rx: -PI / 2, k: kk });
  slab(0.3, 0.1, 0.05, S.kick, 0.05); slab(0.26, 0.82, 0.5, S.panel[1] === 'velvet' ? S.wood : S.panel, 0.05); slab(0.27, 0.035, 0.2, S.line, 0.045); slab(0.27, 0.035, 0.86, S.line, 0.045); slab(0.38, 0.06, 1.0, S.top); slab(0.2, 0.028, 0.955, S.line, 0.015);
  if (L) for (let i = 1; i < 8; i++) { const a = (i / 8) * PI, x = Math.cos(a) * 0.86, z = -0.22 + Math.sin(a) * 0.68; k.add(box(0.13, 0.5, 0.03, 0.01), ...S.body, { x, y: 0.53, z, ry: Math.atan2(Math.cos(a) / 0.86, Math.sin(a) / 0.68) }); }
  k.add(cyl(0.2, 0.2, 0.08, 14, 0.02), ...S.fab, { y: 0.62, z: -0.28 }); k.add(cyl(0.03, 0.03, 0.55, 8, 0), ...S.metal, { y: 0.3, z: -0.28 }); k.add(cyl(0.2, 0.17, 0.04, 10, 0.008), ...S.metal, { y: 0.03, z: -0.28 });
  const y = 1.03; monitor(k, L, { x: -0.62, y, z: -0.06, ry: PI + 0.7 }, 'rates'); phone(k, L, { x: 0.68, y, z: -0.1, ry: PI - 0.9 }, S.fab[0]); bell(k, L, { x: 0.3, y, z: 0.33 }); paper(k, L, { x: 0.05, y, z: 0.32 }, 'mag', 0.13, 3); paper(k, L, { x: -0.18, y, z: 0.3, ry: 0.15 }, 'note', 0.13, 2); if (L) { cup(k, L, { x: 0.62, y, z: 0.14 }); penSet(k, L, { x: 0.45, y, z: 0.25 }); }
  k.both((q, s) => q.add(cyl(0.02, 0.02, 0.66, 8, 0), ...S.line, { x: 0.46 * s, y: 1.33, z: 0.22 })); k.add(box(1.06, 0.3, 0.06, 0.02), ...S.line, { y: 1.62, z: 0.22 }); for (const s of [1, -1]) k.pic('kiosk', 0.98, 0.23, { y: 1.62, z: 0.22 + 0.0315 * s, ry: s > 0 ? 0 : PI });
}, o); };
/** 冰镇汽水机 1×0.8×1.85 */
export const vending = (o = {}) => piece('vending', (k, L) => {
  k.add(box(1, 1.77, 0.72, 0.045), '#e2442a', 'paint', { y: 0.965, z: -0.02 }); k.add(box(0.92, 0.08, 0.66, 0), INK, 'satin', { y: 0.04 }); k.add(box(0.94, 1.7, 0.03, 0.014), '#f7543a', 'paint', { y: 0.965, z: 0.345 });
  k.add(box(0.94, 0.24, 0.05, 0.014), CREAM, 'gloss', { y: 1.66, z: 0.355 }); k.pic('soda', 0.8, 0.21, { y: 1.66, z: 0.3815, glow: 0.75 }); k.add(box(0.62, 0.84, 0.03, 0), '#3a1712', 'satin', { x: -0.12, y: 1.06, z: 0.35 });
  if (L > 1) { const C = ['#ef4a2a', '#ffc23d', '#4fb06a', '#3f8fc0', '#fff3d8']; for (let r = 0; r < 4; r++) { k.add(box(0.58, 0.018, 0.09, 0), '#d9d2c2', 'brushed', { x: -0.12, y: 0.685 + r * 0.205, z: 0.375 }); for (let i = 0; i < 6; i++) { k.add(cyl(0.038, 0.038, 0.13, 9, 0.008), C[(i + r * 2) % 5], 'metal', { x: -0.36 + i * 0.096, y: 0.76 + r * 0.205, z: 0.375, k: 1.1 }); k.add(quad(0.045, 0.045), PAPER, 'lit', { x: -0.36 + i * 0.096, y: 0.765 + r * 0.205, z: 0.4145, ao: 0 }); } } } else for (let r = 0; r < 2; r++) k.pic('cans', 0.58, 0.39, { x: -0.12, y: 0.85 + r * 0.41, z: 0.367, glow: 0.45 });
  k.pane(0.6, 0.84, { x: -0.12, y: 1.06, z: 0.425 }); for (const s of [-1, 1]) { k.add(box(0.025, 0.88, 0.09, 0.006), STEEL2, 'chrome', { x: -0.12 + s * 0.31, y: 1.06, z: 0.39 }); k.add(box(0.645, 0.025, 0.09, 0.006), STEEL2, 'chrome', { x: -0.12, y: 1.06 + s * 0.43, z: 0.39 }); }
  k.add(box(0.2, 0.5, 0.03, 0.01), CREAM, 'gloss', { x: 0.335, y: 1.16, z: 0.36 }); k.pic('pad', 0.14, 0.17, { x: 0.335, y: 1.28, z: 0.377 }); k.add(box(0.09, 0.02, 0.012, 0), INK, 'satin', { x: 0.335, y: 1.12, z: 0.378 }); k.add(cyl(0.03, 0.03, 0.02, 10, 0.004), GOLD, 'gold', { x: 0.335, y: 1.03, z: 0.38, rx: PI / 2 });
  k.add(box(0.62, 0.22, 0.03, 0.01), INK, 'satin', { x: -0.12, y: 0.36, z: 0.36 }); k.add(cyl(0.04, 0.04, 0.13, 10, 0.008), '#ffc23d', 'metal', { x: -0.2, y: 0.3, z: 0.395, rz: PI / 2 }); if (L) { k.pic('art1', 0.24, 0.17, { x: 0.33, y: 0.62, z: 0.3615, rz: 0.12 }); k.pic('slats', 0.7, 0.12, { y: 0.16, z: 0.3615 }); }
}, o);
