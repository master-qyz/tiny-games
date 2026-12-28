// 地下画廊：往下五级台阶。一级门口亮一幅画框；二级临街橱窗挂满高仿画，每三次回街换一幅；三级蜡像站门口。
import { CELL, LY, box, cyl, extrude, sphere, quad, soft, lathe, deform, H, INK, CREAM, TEAL, GOLD, WOOD, text, win, lights, shutter, nameBoard, tank, flat, derelict, worksite, goose, L } from '../kit.js';
import { SHOP_AT } from '../../data/town.js';

const W = 4.8, HT = 6.4, H1 = 3.4, D = 5.6, AT = SHOP_AT.gallery, NO = { cast: false, ao: 0 }, SX = -1.25; // SX 下台阶的门洞中心
/** 画在画框里的高仿画。八幅轮着换 */
const ART = [
  (g, w, h) => { fill(g, '#ffd36b', w, h); disc(g, '#e8583a', w * 0.5, h * 0.4, 0.2); g.fillStyle = '#1f7a74'; g.fillRect(0, h * 0.62, w, h); g.fillStyle = '#ffd36b'; for (let k = 0; k < 5; k++) g.fillRect(0, h * (0.68 + k * 0.07), w, 0.012); },
  (g, w, h) => { fill(g, '#8fd0c4', w, h); g.fillStyle = '#ffb23c'; g.beginPath(); g.moveTo(w * 0.2, h * 0.3); g.lineTo(w * 0.32, h * 0.12); g.lineTo(w * 0.44, h * 0.26); g.lineTo(w * 0.58, h * 0.26); g.lineTo(w * 0.7, h * 0.12); g.lineTo(w * 0.82, h * 0.3); g.lineTo(w * 0.86, h); g.lineTo(w * 0.16, h); g.fill(); disc(g, '#2a1d1a', w * 0.38, h * 0.42, 0.03); disc(g, '#2a1d1a', w * 0.64, h * 0.42, 0.03); g.fillStyle = '#c8321c'; g.fillRect(w * 0.18, h * 0.62, w * 0.66, 0.06); },
  (g, w, h) => { fill(g, '#f7b7a0', w, h); for (let k = 0; k < 6; k++) disc(g, ['#7a3a5a', '#ffd34a', '#2f8a80'][k % 3], w * (0.22 + (k % 3) * 0.28), h * (0.26 + (k >> 1) * 0.24), 0.08 + (k % 2) * 0.04); },
  (g, w, h) => { fill(g, '#24345a', w, h); disc(g, '#ffe9a8', w * 0.7, h * 0.24, 0.1); g.strokeStyle = '#8fb4e0'; g.lineWidth = 0.02; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(w * 0.3, h * 0.42, 0.05 + k * 0.05, 0.4 + k * 0.3, 5.4 + k * 0.3); g.stroke(); } g.fillStyle = '#122038'; g.beginPath(); g.moveTo(w * 0.1, h); g.lineTo(w * 0.24, h * 0.36); g.lineTo(w * 0.36, h); g.fill(); },
  (g, w, h) => { fill(g, '#e9dcc0', w, h); g.strokeStyle = '#2a1d1a'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(w * 0.2, h * 0.8); g.quadraticCurveTo(w * 0.3, h * 0.2, w * 0.55, h * 0.5); g.quadraticCurveTo(w * 0.7, h * 0.7, w * 0.84, h * 0.22); g.stroke(); disc(g, '#c8321c', w * 0.78, h * 0.82, 0.05); },
  (g, w, h) => { fill(g, '#c8321c', w, h); g.fillStyle = '#fff3d8'; g.fillRect(w * 0.34, h * 0.34, w * 0.32, h * 0.56); g.fillStyle = '#e8583a'; g.fillRect(w * 0.34, h * 0.46, w * 0.32, h * 0.26); g.fillStyle = '#ffd34a'; g.fillRect(w * 0.3, h * 0.28, w * 0.4, h * 0.07); },
  (g, w, h) => { fill(g, '#5fa8c0', w, h); g.fillStyle = '#fff3d8'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(w * (0.2 + k * 0.2), h * (0.7 - (k % 2) * 0.1), 0.1, 0.05, 0, 0, 7); g.fill(); } g.fillStyle = '#2f5f7a'; g.fillRect(0, h * 0.78, w, h); g.fillStyle = '#ffc23d'; g.beginPath(); g.moveTo(w * 0.4, h * 0.76); g.lineTo(w * 0.56, h * 0.26); g.lineTo(w * 0.62, h * 0.76); g.fill(); },
  (g, w, h) => { const C = ['#ffd34a', '#c8321c', '#2f6fa0', '#fff3d8', '#1f7a74', '#e8583a']; let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { g.fillStyle = C[(n++ * 5) % 6]; g.fillRect((w * i) / 3, (h * j) / 4, w / 3 - 0.01, h / 4 - 0.01); } },
];
const fill = (g, c, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); }, disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
/** 橱窗第 i 格挂哪幅：每回三次街换一格 */
export const hung = (visit, i) => (i + (Math.floor(visit / 3) + 5 - i >= 0 ? Math.floor((Math.floor(visit / 3) + 5 - i) / 6) * 6 : 0)) % ART.length;
export default {
  id: 'gallery', hung, ART,
  build(c, lv, { wreck, visit = 0 } = {}) {
    const on = lv > 0, wall = on ? '#f2e8d6' : '#9d958e', trim = on ? '#b84a34' : '#6f625c'; c.k.skin[wall] = LY.concrete; c.k.skin[trim] = LY.brick;
    if (!on) c.add(box(W, HT, D, 0.05), wall, 'matte', { y: HT / 2, z: -D / 2 });
    else { // 一楼挖出一个下台阶的洞：左边是洞，右边是橱窗
      c.add(box(W, HT - H1, D, 0.04), wall, 'matte', { y: H1 + (HT - H1) / 2, z: -D / 2 }); c.add(box(W, H1, D - 2.2, 0), wall, 'matte', { y: H1 / 2, z: -2.2 - (D - 2.2) / 2 }); c.add(box(0.24, H1, 2.2, 0), wall, 'matte', { x: -W / 2 + 0.12, y: H1 / 2, z: -1.1 }); c.add(box(2.7, H1, 2.2, 0), trim, 'matte', { x: W / 2 - 1.35, y: H1 / 2, z: -1.1 });
      const x0 = -W / 2 + 0.24, x1 = -0.3, w = x1 - x0, cx = (x0 + x1) / 2; for (let i = 0; i < 5; i++) c.add(box(w, 1.2, 0.36, 0), i & 1 ? '#c9a06a' : '#d8b47e', 'satin', { x: cx, y: -0.64 - i * 0.19, z: -0.2 - i * 0.36, d: LY.stucco, cast: false }); c.add(quad(w, 1.2), '#d8b47e', [0.7, 0, 0.2], { x: cx, y: -1.0, z: -1.7, rx: -H, ao: 0 });
      c.add(quad(w, H1 + 1.1), '#f0c988', [0.8, 0, 0.5], { x: cx, y: H1 / 2 - 0.55, z: -2.18, ao: 0 }); c.add(quad(2.2, H1 + 1.1), '#e6b678', [0.8, 0, 0.36], { x: x0 + 0.005, y: H1 / 2 - 0.55, z: -1.1, ry: H, ao: 0 }); c.add(quad(2.2, H1 + 1.1), '#e6b678', [0.8, 0, 0.36], { x: x1 - 0.005, y: H1 / 2 - 0.55, z: -1.1, ry: -H, ao: 0 }); c.add(quad(w, 2.2), '#fff0cf', [0.8, 0, 0.5], { x: cx, y: H1 - 0.01, z: -1.1, rx: H, ao: 0 });
      c.add(box(0.82, 1.06, 0.08, 0.02), GOLD, 'gold', { x: cx, y: 1.35, z: -2.12, ...NO }); c.face('art_door', 0.66, 0.9, ART[1], { x: cx, y: 1.35, z: -2.07 }, 0.7); for (const s of [1, -1]) { c.add(cyl(0.025, 0.025, 1.9, 6, 0), GOLD, 'gold', { x: cx + s * (w / 2 - 0.08), y: 0.55, z: -0.75, rx: -1.08, ...NO }); c.add(cyl(0.03, 0.03, 0.95, 6, 0), GOLD, 'gold', { x: cx + s * (w / 2 - 0.08), y: 0.48, z: 0.05, ...NO }); } // 扶手
      const gx = W / 2 - 1.35, FR = lv > 1 ? 'gold' : 'satin'; // 橱窗：一级只亮一幅，二级六幅
      c.add(box(2.4, 2.3, 0.16, 0.03), lv > 1 ? GOLD : '#c79a4e', FR, { x: gx, y: 1.75, z: 0.03, cast: false }); c.add(quad(2.16, 2.06), '#fff1d6', [0.7, 0, lv > 1 ? 0.55 : 0.2], { x: gx, y: 1.75, z: 0.115, ao: 0 });
      if (lv > 1) for (let i = 0; i < 6; i++) { const n = hung(visit, i), x = gx - 0.7 + (i % 3) * 0.7, y = 2.24 - Math.floor(i / 3) * 0.98; c.add(box(0.6, 0.84, 0.05, 0.01), i % 2 ? GOLD : '#3a2a28', i % 2 ? 'gold' : 'satin', { x, y, z: 0.13, ...NO }); c.face('art' + n, 0.5, 0.74, ART[n], { x, y, z: 0.16 }, 0.45, 1.3); }
      else { c.add(box(1.0, 1.36, 0.06, 0.02), GOLD, 'gold', { x: gx, y: 1.75, z: 0.13, ...NO }); c.face('art0', 0.5, 0.74, ART[0], { x: gx, y: 1.75, z: 0.165, s: 1.66 }, 0.5, 1.3); goose(c, gx, 2.75, 0.05); }
    }
    if (!on) { shutter(c, 0, 3.6, 2.7, 0.03, { col: '#8f8a84', mark: true, note: AT.note, open: 0.13 }); derelict(c, W, 7); }
    const fr = on ? GOLD : '#7d7056', su = on ? 'gold' : 'satin'; for (const [x, y, w, h] of [[0, H1 - 0.02, W - 0.1, 0.3], [-W / 2 + 0.17, H1 / 2, 0.26, H1], [W / 2 - 0.17, H1 / 2, 0.26, H1]]) c.add(box(w, h, 0.28, 0.06), fr, su, { x, y, z: 0.12 }); for (const s of [1, -1]) c.add(sphere(0.22, 11, 8), fr, su, { x: s * (W / 2 - 0.2), y: H1 + 0.02, z: 0.24, sz: 0.6, cast: false }); // 整个门脸像只画框
    nameBoard(c, 'gallery', 3.1, 0.66, '#1f6f6b', '#fff0cc', { y: H1 + 0.58, z: 0.1, rz: 0.03 }, { frame: on ? GOLD : INK, size: 0.72, sp: 0.16 });
    for (const x of [-1.45, 0, 1.45]) win(c, x, 5.35, 0.95, 1.0, { kind: on ? lights(c) : x ? 'dark' : 'board', frame: on ? '#3a3440' : '#6a645e', sill: false }); c.add(box(W + 0.16, 0.22, 0.3, 0.02), on ? TEAL : '#6d746d', 'satin', { y: HT - 0.05, z: 0.02 }); flat(c, W, HT, wall, 0.4);
    if (on) c.at({ y: HT + 0.03, z: -3.6 }, () => { c.add(box(2.6, 0.35, 1.7, 0.02), CREAM, 'satin', { y: 0.17 }); for (const s of [1, -1]) c.at({ rx: s * 0.62, y: 0.66, z: s * 0.4 }, () => { c.add(box(2.5, 0.05, 1.05, 0), lv > 1 ? '#ffd48a' : '#8fc4cc', lv > 1 ? [0.4, 0, 0.6] : 'glassy', {}); for (let i = 0; i < 6; i++) c.add(box(0.05, 0.07, 1.07, 0), INK, 'satin', { x: -1.25 + i * 0.5, ...NO }); }); }); else tank(c, 1.1, HT, -2.6, 0.9, '#75604e'); // 天窗
    if (lv > 1) c.at({ x: 0, y: HT + 0.25, z: -1 }, () => { c.add(cyl(0.05, 0.05, 1.7, 8, 0), INK, 'satin', { y: 0.7 }); c.add(extrude([[-0.75, 0.1], [-0.35, -0.42], [0.35, -0.5], [0.8, 0], [0.62, 0.5], [0, 0.62], [-0.55, 0.5]], 0.14, 0.05, { crease: 1.4 }), '#c98a4a', 'polished', { y: 1.55, cast: true }); [['#e8432a', -0.42, 0.18], ['#ffc23d', -0.12, 0.38], ['#2f9a90', 0.26, 0.34], ['#f6f0e0', 0.46, 0.02], ['#7a3a8a', 0.2, -0.26]].forEach(([q, x, y]) => c.add(sphere(0.15, 10, 7), q, 'gloss', { x, y: 1.55 + y, z: 0.08, sz: 0.5, ...NO })); c.add(cyl(0.035, 0.05, 1.9, 6, 0), WOOD, 'satin', { x: 0.2, y: 1.7, z: 0.2, rz: -0.8 }); c.add(sphere(0.12, 8, 6), '#e8432a', 'satin', { x: 0.93, y: 2.4, z: 0.2, ...NO }); }); // 屋顶调色盘
    if (lv > 2) wax(c, visit);
    if (wreck) worksite(c, W, HT, { half: on }); void CELL; void text; void L;
  },
  glow: (lv) => (lv ? [{ x: SX, y: 1.3, z: -0.6, color: '#ffc878', r: 1.7, pool: 2 }, { x: 1.05, y: 1.75, z: 0.4, color: '#fff0c8', r: lv > 1 ? 1.7 : 1.0 }] : []),
  movers: () => [],
};
/** 蜡像：每次回街换一身。礼服、救生圈、厨师服、保安服、舞狮裤、睡衣 */
function wax(c, visit) {
  const n = visit % 6, [x, , z] = AT.foot, skin = '#f2cfa8', top = ['#2a2430', skin, '#fffaf0', '#2f4f7a', '#e8472a', '#8fc0e0'][n], leg = ['#2a2430', '#e8472a', '#d9d2c4', '#26364f', '#ffc23a', '#8fc0e0'][n];
  c.at({ x, z, ry: 0.15 }, () => { c.add(cyl(0.34, 0.3, 0.1, 18, 0.02), GOLD, 'gold', { y: 0.05 }); for (const s of [1, -1]) { c.add(cyl(n === 4 ? 0.13 : 0.085, 0.08, 0.55, 9, 0), leg, 'satin', { x: s * 0.1, y: 0.4 }); c.add(soft(0.13, 0.08, 0.22, 0.035, 2), INK, 'gloss', { x: s * 0.1, y: 0.14, z: 0.03, ...NO }); c.add(cyl(0.05, 0.06, 0.5, 8, 0), n === 1 ? skin : top, 'satin', { x: s * 0.24, y: 0.95, z: 0.03, rz: s * 0.24, cast: false }); c.add(sphere(0.06, 8, 6), skin, 'gloss', { x: s * 0.3, y: 0.71, z: 0.04, ...NO }); }
    c.add(deform(sphere(1, 13, 10), (v) => { v.x *= 0.2; v.y *= 0.3; v.z *= 0.15; }), top, 'satin', { y: 0.93 }); c.add(sphere(0.2, 14, 11), skin, 'gloss', { y: 1.36 }); for (const s of [1, -1]) c.add(sphere(0.024, 7, 5), INK, 'gloss', { x: s * 0.07, y: 1.38, z: 0.185, ...NO }); c.add(box(0.16, 0.03, 0.03, 0.01), '#5a3222', 'satin', { y: 1.3, z: 0.19, ...NO });
    const HAT = [() => { c.add(cyl(0.24, 0.24, 0.03, 16, 0), INK, 'satin', { y: 1.52 }); c.add(cyl(0.15, 0.16, 0.26, 16, 0.01), INK, 'satin', { y: 1.66 }); c.add(box(0.12, 0.05, 0.03, 0), '#c8321c', 'satin', { y: 1.17, z: 0.14, ...NO }); }, () => c.add(cyl(0.3, 0.3, 0.13, 18, 0.05), '#ffc23a', 'gloss', { y: 0.76 }), () => { c.add(cyl(0.14, 0.14, 0.12, 12, 0), '#fffaf0', 'cloth', { y: 1.57 }); c.add(sphere(0.2, 11, 7), '#fffaf0', 'cloth', { y: 1.68, sy: 0.6 }); }, () => { c.add(cyl(0.2, 0.22, 0.1, 14, 0.01), '#2f4f7a', 'satin', { y: 1.54 }); c.add(sphere(0.04, 7, 5), GOLD, 'gold', { y: 1.55, z: 0.2, ...NO }); }, () => { for (const s of [1, -1]) c.add(sphere(0.08, 8, 6), '#fff3d8', 'fur', { x: s * 0.1, y: 0.2, z: 0.02, ...NO }); c.add(sphere(0.1, 8, 6), '#e8472a', 'fur', { y: 1.6, ...NO }); }, () => c.add(cyl(0.17, 0.02, 0.36, 12, 0), '#8fc0e0', 'cloth', { x: 0.04, y: 1.66, rz: -0.35 })]; HAT[n](); });
  void lathe;
}
