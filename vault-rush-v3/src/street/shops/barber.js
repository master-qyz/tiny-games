// 阿强理发：窄楼、转灯、大镜子。二级屋顶一把 2 米大剪刀，八秒一开合；三级老转椅归位，自己慢慢打转。
import { THREE, CELL, LY, box, cyl, extrude, ring, sphere, torus, lathe, soft, quad, H, INK, CREAM, RED, GOLD, STEEL, LEAF, LEAF2, text, win, lights, awning, shutter, nameBoard, pipe, tank, cornice, flat, shell, derelict, worksite, bench, goose, L } from '../kit.js';
import { SHOP_AT } from '../../data/town.js';

const W = 3.6, HT = 7.7, H1 = 2.9, AT = SHOP_AT.barber, NO = { cast: false, ao: 0 };
/** 老转椅：铸铁脚、红皮、白瓷扶手。4E 的正式模型到了就用它的 */
function chair(k) {
  k.add(cyl(0.3, 0.24, 0.07, 18, 0.015), '#e8e4da', 'gloss', { y: 0.035 }); k.add(cyl(0.07, 0.06, 0.34, 10, 0), STEEL, 'metal', { y: 0.22 }); k.add(soft(0.6, 0.16, 0.56, 0.06, 2), RED, 'leather', { y: 0.47 }); k.add(soft(0.56, 0.66, 0.14, 0.06, 2), RED, 'leather', { y: 0.84, z: -0.27, rx: -0.14 }); k.add(soft(0.34, 0.18, 0.12, 0.05, 2), RED, 'leather', { y: 1.26, z: -0.33, rx: -0.14 });
  for (const s of [1, -1]) { k.add(box(0.09, 0.07, 0.5, 0.02), '#f6f1e4', 'gloss', { x: s * 0.36, y: 0.72, z: -0.02 }); k.add(box(0.05, 0.24, 0.05, 0), STEEL, 'metal', { x: s * 0.36, y: 0.58, z: 0.12 }); } k.add(box(0.4, 0.05, 0.2, 0.01), STEEL, 'metal', { y: 0.18, z: 0.5, rx: 0.2 }); for (const s of [1, -1]) k.add(box(0.04, 0.3, 0.04, 0), STEEL, 'metal', { x: s * 0.16, y: 0.3, z: 0.38, rx: -0.7 }); k.add(torus(0.31, 0.02, 5, 20), GOLD, 'gold', { y: 0.075, rx: H });
}
export default {
  id: 'barber',
  build(c, lv, { wreck } = {}) {
    const on = lv > 0, wall = on ? '#7fc0c4' : '#87928e'; shell(c, W, HT, wall, LY.siding, { open: on ? 2.2 : 0, h1: H1, inner: '#e6f1ea', floor: '#e9dfc8' }); c.k.skin['#e9dfc8'] = LY.tile;
    if (on) {
      c.add(quad(W - 0.5, 1.1), '#5fa8c0', 'gloss', { y: 0.56, z: -2.17, ao: 0, d: LY.tile }); c.add(box(1.5, 1.3, 0.08, 0.02), GOLD, 'gold', { x: 0.35, y: 1.95, z: -2.14 }); c.add(quad(1.34, 1.14), '#dff0f2', [0.12, 0.9, 0.12], { x: 0.35, y: 1.95, z: -2.09, ao: 0 }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) c.add(sphere(0.055, 7, 5), '#fff0c8', [0.6, 0, 2.2], { x: 0.35 + s * 0.86, y: 1.5 + i * 0.42, z: -2.06, ...NO }); // 大镜子一圈灯泡
      c.add(box(1.7, 0.1, 0.36, 0.02), CREAM, 'gloss', { x: 0.35, y: 1.12, z: -1.98 }); for (let i = 0; i < 5; i++) c.add(cyl(0.05, 0.035, 0.2, 8, 0), ['#4f9fd0', '#ff8a5a', '#fff3d8', '#8fd0c4', '#e8472a'][i], 'gloss', { x: -0.25 + i * 0.28, y: 1.27, z: -1.96, ...NO });
      if (lv < 3) c.at({ x: 0.5, z: -1.2, ry: 0.5 }, () => { c.add(box(0.5, 0.07, 0.48, 0.02), '#8a5232', 'polished', { y: 0.48 }); c.add(box(0.5, 0.6, 0.05, 0.02), '#8a5232', 'polished', { y: 0.82, z: -0.23, rx: -0.1 }); for (const a of [1, -1]) for (const b of [1, -1]) c.add(box(0.05, 0.46, 0.05, 0), '#6a3d2a', 'satin', { x: a * 0.2, y: 0.23, z: b * 0.19, cast: false }); }); // 普通木椅
      for (const s of [1, -1]) c.add(box(0.2, H1 - 0.1, 0.16, 0.02), CREAM, 'satin', { x: s * (W / 2 - 0.12), y: (H1 - 0.1) / 2, z: 0.02 }); // 门柱
      if (lv > 1) { // 橱窗：两层玻璃搁板，十二只瓶瓶罐罐
        c.add(box(1.1, 0.62, 0.3, 0.02), '#c8402a', 'satin', { x: -1.02, y: 0.31, z: -0.08 }); for (let j = 0; j < 2; j++) { c.add(box(1.06, 0.035, 0.28, 0), '#e8f4f2', 'glassy', { x: -1.02, y: 0.64 + j * 0.5, z: -0.08, ...NO }); for (let i = 0; i < 6; i++) { const q = i + j * 6, col = ['#e8472a', '#ffc83a', '#2f8a80', '#4f8fe0', '#ff8ab0', '#fff3d8'][(q * 5 + j) % 6]; c.add(q % 3 ? cyl(0.055, 0.045, 0.24 + (q % 2) * 0.08, 8, 0.01) : lathe([[0, 0], [0.065, 0], [0.07, 0.12], [0.025, 0.18], [0.025, 0.25], [0, 0.26]], 8, 0), col, 'gloss', { x: -1.44 + i * 0.17, y: 0.66 + j * 0.5 + (q % 3 ? 0.13 : 0), z: -0.06, ...NO }); } }
      } else bench(c, -0.85, -1.2, H, '#b07a48', false, 1.2);
      awning(c, 0, H1 - 0.02, 0.06, W - 0.2, 0.95, '#3f8fc0', '#fffaf0', { drop: 0.42 });
    } else { shutter(c, 0, 2.8, 2.5, 0.03, { col: '#8d9a98', mark: true, note: AT.note, open: 0.14 }); derelict(c, W, 4); }
    for (const y of [4.45, 6.35]) for (const x of [-0.85, 0.85]) win(c, x, y, 0.95, 1.1, { kind: on ? lights(c) : y > 5 && x > 0 ? 'board' : 'dark', frame: on ? CREAM : '#a59d8e', pot: lv > 1 && y < 5 ? '#ffd45e' : null }); c.add(box(W + 0.06, 0.14, 0.12, 0), on ? CREAM : '#a59d8e', 'satin', { y: 5.4, z: 0.03, ...NO }); cornice(c, W, HT - 0.1, on ? CREAM : '#a8a294'); flat(c, W, HT, wall, 0.4); pipe(c, 1.68, 0, HT);
    nameBoard(c, 'barber', 2.9, 0.58, '#fff3d8', '#c8321c', { y: H1 + 0.42, z: 0.14, rz: 0.03 }, { frame: '#c8402a', size: 0.74, sp: 0.1 });
    c.at({ y: HT + 0.04 }, () => { tank(c, 1.0, 0, -4.4, 0.62, on ? '#3f8f88' : '#6d6a5e'); if (on) for (const z of [-2.2, -3.2]) { c.add(box(2.3, 0.3, 0.7, 0.02), '#9a5a38', 'satin', { x: -0.3, y: 0.15, z, d: LY.wood }); for (let i = 0; i < 7; i++) { c.add(new THREE.IcosahedronGeometry(0.17, 1), i & 1 ? LEAF : LEAF2, 'matte', { x: -1.25 + i * 0.32, y: 0.42, z, d: 0, cast: false }); if (i % 2 === 0) c.add(sphere(0.06, 7, 5), z < -3 ? '#ff9a2a' : '#e8432a', 'gloss', { x: -1.2 + i * 0.32, y: 0.5, z: z + 0.16, ...NO }); } } });
    const X = -W / 2 + 0.2; c.at({ x: X, y: 2.0, z: 0.42 }, () => { c.add(box(0.08, 0.08, 0.4, 0), STEEL, 'satin', { z: -0.2, ...NO }); for (const s of [1, -1]) { c.add(cyl(0.2, 0.2, 0.14, 12, 0.03), STEEL, 'metal', { y: s * 0.56 }); c.add(sphere(0.13, 9, 6), GOLD, on ? 'gold' : 'satin', { y: s * 0.66, cast: false }); } if (!on) pole(c.k, 'gloss', 0.6); });
    if (lv > 1) c.at({ x: 0.1, y: HT + 1.35, z: -0.3 }, () => { c.add(box(0.1, 1.5, 0.1, 0), INK, 'satin', { y: -0.75, z: -0.12 }); c.add(sphere(0.1, 9, 6), GOLD, 'gold', { z: 0.13, ...NO }); goose(c, -1.2, -0.95, 0.1); }); // 剪刀的架子
    c.face('hair', 0.5, 0.7, (g, w, h) => { g.fillStyle = on ? '#fff3d8' : '#a39c8c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8321c'; g.lineWidth = 0.03; g.strokeRect(0.03, 0.03, w - 0.06, h - 0.06); text(g, L('剪', 'CUT'), w / 2, h * 0.36, w - 0.1, 0.26, '#c8321c'); text(g, L('刮', '& SHAVE'), w / 2, h * 0.72, w - 0.1, L(0.26, 0.14), '#2f6fa0'); }, { x: W / 2 - 0.02, y: 2.0, z: 0.4, ry: 0 }, c.se * 0.7, 1.6); c.add(box(0.56, 0.76, 0.05, 0), INK, 'satin', { x: W / 2 - 0.02, y: 2.0, z: 0.365, cast: false }); // 右边小吊牌
    if (wreck) worksite(c, W, HT, { half: on });
  },
  glow: (lv) => (lv ? [{ x: -1.6, y: 2, z: 0.5, color: '#ffd0b8', r: 0.9 }, { x: 0.2, y: 1.7, z: 0.3, color: '#ffe2b0', r: 1.9, pool: 2.2 }, ...(lv > 1 ? [{ x: -1.1, y: HT + 0.35, z: 0.3, color: '#ffc878', r: 0.7 }] : [])] : []),
  movers: (lv) => (lv ? [{ key: 'barberpole', at: [-W / 2 + 0.2, 2.0, 0.42], make: (k) => pole(k, [0.4, 0, 0.9]), tick: (m, t) => { m.rotation.y = -t * 1.6; } },
    ...(lv > 1 ? [{ // 大剪刀：两片刀，八秒一次开合
      key: 'shears', at: [0.1, HT + 1.35, -0.3], n: 2, cast: true, make: (k) => { k.add(extrude([[-0.1, -0.1], [0.1, -0.1], [0.13, 0.6], [0, 1.35], [-0.1, 0.7]], 0.09, 0.02), '#dfe6e6', 'chrome', { z: 0.05 }); k.add(torus(0.27, 0.085, 7, 18), RED, 'gloss', { y: -0.42, z: 0.05, sy: 1.25 }); },
      tick: (o, t, i) => { const u = t % 8, a = 0.42 - (u < 1.2 ? Math.sin((u / 1.2) * Math.PI) ** 2 * 0.36 : 0); o.rotation.set(0, i ? Math.PI : 0, (i ? 1 : 1) * a + (i ? -0.08 : 0.08), 'YZX'); } }] : []),
    ...(lv > 2 ? [{ relic: 'chair', key: 'oldchair', make: chair, at: [0.5, 0.03, -1.2], tick: (m, t) => { m.rotation.y = t * 0.35; } }] : [])] : []),
};
/** 三色转灯：斜纹绕着柱子走，转起来像往上爬 */
function pole(k, surf, dim = 1) { const N = 12, M = 9, R = 0.155, hh = 1.0, C = ['#f6f1e4', '#d63a26', '#f6f1e4', '#2f6fa0']; for (let j = 0; j < M; j++) { let n = 0; k.add(new THREE.CylinderGeometry(R, R, hh / M, N, 1, true).toNonIndexed(), () => C[Math.floor((Math.floor(n++ / 6) + j) / 3) % 4], surf, { y: -hh / 2 + (j + 0.5) * (hh / M), ao: 0, k: dim }); } }
