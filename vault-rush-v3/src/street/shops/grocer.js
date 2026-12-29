// 百宝杂货：门口堆得满满当当。一级货架和秤；二级货摊摆到街上、水箱刷蓝白；三级屋顶架着大礼花筒，炮口冲着街。
import { CELL, LY, box, cyl, extrude, sphere, lathe, ring, tube, H, INK, CREAM, WOOD, WOOD2, TEAL, STEEL, RED, GOLD, text, win, lights, pot, awning, shutter, nameBoard, ac, pipe, tank, crate, carton, basket, flat, shell, derelict, worksite, lantern, castBox, bulbs, flowerBox, quad, aged, tinted, L } from '../kit.js';
import { PROP_FIT } from '../../data/tune/models.js';
import { SHOP_AT } from '../../data/town.js';
import { into, geoOf } from '../../art/gpt/index.js';
import { without } from '../bits.js';

const W = 4.4, HT = 6.9, H1 = 3.0, AT = SHOP_AT.grocer, NO = { cast: false, ao: 0 };
/** 山墙上圆牌子里的字 */
const GIFT = (on) => (g, w, h) => { g.fillStyle = on ? '#1f7a74' : '#5e6662'; g.fillRect(0, 0, w, h); text(g, L('宝', '&'), w / 2, h / 2 + 0.01, 0.4, 0.36, on ? '#ffe08a' : '#a8a088'); };
/** GPT 做的店体：墙、窗框、货架、柜台、水果筐、二级的街摊、三级的屋顶木台都在模型里；这里补会变的：货架后面的灯、窗里亮不亮、招牌字、灯笼、水箱、盆栽 */
const WIN = [[-1.2, 4.7, 0.8, 0.97], [-0.03, 4.7, 0.8, 0.97], [1.11, 4.7, 0.8, 0.97], [-0.87, 6, 0.88, 0.82], [0.77, 5.99, 0.88, 0.82]], ROOF = 7.05;
/** 二级摆到街上的摊子。模型里的番茄柠檬是菱形的、扫把是橘色圆锥，换成圆果子和扎红绳的黄扫把；门口搁着盖蓝布的礼花筒时摊子往街上让一步，扫把桶收起来 */
const FRUIT = (b) => b[1] - b[0] < 0.3 && b[3] - b[2] < 0.3 && b[5] - b[4] < 0.3, BROOM = (b) => b[0] > 1, TUB = (b) => b[0] < -0.82, GREEN = (b, n) => b[0] > 0.6 && b[3] < 1 && n < 30, ORANGE = (b, n) => b[1] < -1.15 && b[4] > 0.2 && b[2] > 0.8 && n < 30, BASKET = (b) => b[0] > 0.6 && b[3] < 1.2;
/** 一级门口两筐果子（左边橙子、右边青苹果）：筐用模型的，菱形的果子换成圆的。step 时往里收，别从蓝布里戳出来 */
function greens(c, step) {
  into(c, 'shop_grocer', { geo: without('shop_grocer', 'lv1', 'rest', (b, n) => BASKET(b) || ORANGE(b, n)), cast: false }); into(c, 'shop_grocer', { geo: without('shop_grocer', 'lv1', 'basket', (b, n) => !BASKET(b) || GREEN(b, n)), z: step ? -0.18 : 0, cast: false });
  for (const [x, y, z, r] of [[-1.78, 1.1, 0.66, 0.185], [-1.4, 1.09, 0.66, 0.185], [-1.58, 1.1, 0.42, 0.19], [-1.59, 1.3, 0.55, 0.18]]) c.add(sphere(r, 11, 8), r > 0.183 ? '#ff8a1e' : '#ffa032', 'gloss', { x, y, z, ...NO });
  c.at({ z: step ? -0.18 : 0 }, () => { for (const [x, y, z, r] of [[0.9, 0.58, 0.82, 0.19], [1.26, 0.57, 0.8, 0.185], [1.07, 0.6, 0.5, 0.19], [1.08, 0.79, 0.67, 0.18]]) { c.add(sphere(r, 11, 8), r > 0.187 ? '#a8c23c' : '#93b23a', 'gloss', { x, y, z, sy: 0.92, ...NO }); c.add(cyl(0.014, 0.02, 0.07, 5, 0), '#7a5428', 'satin', { x, y: y + r * 0.92 + 0.02, z, rz: 0.3, ...NO }); } });
}
function stall(c, step) {
  into(c, 'shop_grocer', { geo: without('shop_grocer', 'lv2', 'tub', (b) => !TUB(b) || b[3] < 0.45), cast: false }); for (const [x, col] of [[-1.24, '#e8361c'], [-0.93, '#2f86c8']]) c.at({ x, y: 0.2, z: 1.1, rz: 0.35, rx: 0.2 }, () => { c.add(sphere(0.15, 14, 10), col, 'gloss', { cast: false }); c.add(cyl(0.152, 0.152, 0.05, 16, 0.012), '#fff3dc', 'gloss', NO); }); /* 两只皮球 */
  const { x, z } = PROP_FIT.stall, done = into(c, 'grocer_stall', { x, z: z + (step ? 0.85 : 0), cast: false });
  if (done && !step) into(c, 'shop_grocer', { geo: without('shop_grocer', 'lv2', 'bucket', (b, n) => !BROOM(b) || n < 60), cast: false }); // 换菜摊，旁边那只扫把桶还要
  if (!done) into(c, 'shop_grocer', { geo: step ? without('shop_grocer', 'lv2', 'stall0', (b) => TUB(b) || FRUIT(b) || BROOM(b)) : without('shop_grocer', 'lv2', 'stall', (b, n) => TUB(b) || FRUIT(b) || (BROOM(b) && n < 60)), z: step ? 0.85 : 0, cast: false });
  c.at({ z: step ? 0.85 : 0 }, () => {
    if (!done) for (const [x0, col] of [[-0.6, '#e8361c'], [0.3, '#ffc021']]) for (let j = 0; j < 3; j++) for (const i of [0, 1]) { const x = x0 + i * 0.195, y = 0.455 + j * 0.185, z = 0.95 - j * 0.227; c.add(sphere(0.112, 11, 8), col, 'gloss', { x, y, z, sy: x0 < 0 ? 0.9 : 1, sx: x0 < 0 ? 1 : 0.9, ...NO }); if (x0 < 0) c.add(cyl(0.032, 0.008, 0.02, 6, 0), '#4a8a34', 'satin', { x, y: y + 0.09, z: z + 0.045, rx: 0.5, ...NO }); }
    if (!step) for (const [x, z, rz, rx] of [[1.66, 0.5, 0.34, -0.1], [1.78, 0.62, 0.02, 0.1], [1.86, 0.5, -0.32, -0.16]]) c.at({ x, y: 0.4, z, rz, rx }, () => { c.add(cyl(0.022, 0.022, 0.5, 6, 0), '#a8642c', 'satin', { y: 0.2, ...NO }); for (let i = 0; i < 12; i++) { const a = i * 2.4, u = i < 4 ? 0.35 : 1, X = Math.cos(a) * u, Z = Math.sin(a) * u; c.add(cyl(0.03, 0.03, 0.46 - (i % 3) * 0.035, 5, 0), ['#d9a03c', '#e8bc62', '#c98e30'][i % 3], 'cloth', { x: X * 0.085, y: 0.7 - (i % 3) * 0.017, z: Z * 0.085, rz: -X * 0.2, rx: Z * 0.2, ...NO }); } c.add(cyl(0.11, 0.05, 0.36, 9, 0), '#d9a03c', 'cloth', { y: 0.68, ...NO }); for (const y of [0.52, 0.6]) c.add(cyl(0.094 + (y - 0.52) * 0.22, 0.088 + (y - 0.52) * 0.22, 0.035, 10, 0.008), RED, 'satin', { y, ...NO }); });
  });
}
function gpt(c, lv, step) {
  const body = () => tinted(c, 'shop_grocer', { cast: false }, [(r, g, b) => r > 0.4 && g < r * 0.36 && b < 0.02, '#ea9a50', 0.89, LY.brick]); lv ? body() : aged(c, body); for (let i = 1; i <= lv; i++) if (i === 1) greens(c, step); else if (i === 2) stall(c, step); else into(c, 'shop_grocer', { node: 'lv' + i, cast: false }); castBox(c, -2.2, 2.2, 0, 7.3, -5.5, -0.2); castBox(c, -1.8, 1.8, 0, 2.6, -0.2, 0.42); // 一栋楼、一排货架各拿一只盒子投影
  if (!lv) { // 荒着：同一栋楼做旧，拉两扇锈卷帘门，窗黑着、钉着木板
    WIN.forEach(([x, y, w, h], i) => { c.cell(CELL.dark(i), w, h, '#7f8a8a', 'glassy', { x, y, z: -0.155 }); if (i === 2 || i === 4) for (const [dy, a] of [[0.25, 0.12], [-0.22, -0.18]]) c.add(box(w + 0.3, 0.17, 0.04, 0), '#8f7355', 'satin', { x, y: y + dy * h, z: -0.04, rz: a, d: LY.wood, cast: false }); });
    shutter(c, -0.88, 1.7, 3.06, -0.12, { y: 0.06, col: '#93877a', note: AT.note, open: 0.12 }); shutter(c, 0.88, 1.7, 3.06, -0.12, { y: 0.06, col: '#9a8d7e', mark: true }); nameBoard(c, 'grocer', 3.4, 0.7, '#ffc23d', '#8a2413', { y: 3.66, z: 0, rz: -0.03 }, { frame: '#8a2413', size: 0.74, sp: 0.14 });
    c.face('gift0', 0.44, 0.44, GIFT(false), { x: -0.03, y: 7.35, z: -0.02 }); tank(c, -1.15, ROOF, -3.9, 0.85, '#75604e'); c.at({ y: 0.06 }, () => derelict(c, W, 3)); return;
  }
  c.add(quad(3.5, 1.75), '#ffc27a', [0.7, 0, lv > 1 ? 0.8 : 0.62], { y: 2.36, z: -0.322, ao: 0 }); // 货架背后透出来的灯光
  for (const [x, y, w, h] of WIN) { const on = lights(c) === 'lit', n = c.r.int(0, 7); c.cell(on ? CELL.lit(n) : CELL.dark(n), w, h, on ? c.r.pick(['#ffc878', '#ffb45c', '#ffdc9c']) : '#9fbfbd', on ? [0.5, 0, 0.62] : 'glassy', { x, y, z: -0.155 }); } if (lv > 1) flowerBox(c, -0.03, 4.12, 0.02, 0.8, '#ffd45e');
  nameBoard(c, 'grocer', 3.4, 0.7, '#ffc23d', '#8a2413', { y: 3.66, z: -0.08 }, { frame: '#8a2413', size: 0.74, sp: 0.14 }); if (lv > 1) bulbs(c, -1.7, 1.7, 3.2, 0.06, 9); lantern(c, 1.95, 2.35, 0.3, 0.9);
  if (lv > 2) { c.add(box(1.3, 0.4, 2.1, 0.03), WOOD, 'satin', { y: 7.44, z: -1.45, d: LY.wood }); for (const s of [1, -1]) c.add(box(0.1, 0.42, 2.14, 0.01), WOOD2, 'satin', { x: s * 0.5, y: 7.45, z: -1.45, ...NO }); } // 礼花筒垫高一截，炮口才高过山墙
  c.face('gift1', 0.44, 0.44, GIFT(true), { x: -0.03, y: 7.35, z: -0.02 }, c.se); tank(c, -1.15, lv > 2 ? 7.2 : ROOF, -3.9, 0.85, lv > 1 ? '#f4f8f4' : '#a8643a', lv > 1 ? '#3f8fc4' : null); pot(c, 1.6, -0.95, { kind: 2, y: lv > 2 ? 7.2 : ROOF }); pot(c, 1.6, -4.6, { kind: 0, y: lv > 2 ? 7.2 : ROOF, col: TEAL });
}
export default {
  id: 'grocer',
  build(c, lv, { wreck, step } = {}) {
    if (geoOf('shop_grocer')) { gpt(c, lv, step); if (wreck) worksite(c, W, HT, { half: lv > 0 }); return; }
    const on = lv > 0, wall = on ? '#e2a35c' : '#948575'; shell(c, W, HT, wall, LY.brick, { open: on ? 2.0 : 0, h1: H1, inner: '#d9985a' });
    if (on) {
      c.cell(CELL.shop(0), 3.7, 1.9, '#fff', [0.6, 0, 0.55], { y: 1.5, z: -1.96 }); // 里墙货架
      c.at({ x: 1.45, z: -1.0, ry: -H * 0.9 }, () => { for (let j = 0; j < 3; j++) { c.add(box(1.5, 0.05, 0.4, 0), WOOD2, 'satin', { y: 0.55 + j * 0.62, z: -0.2, d: LY.wood }); for (let i = 0; i < 6; i++) c.add(i % 3 === 1 ? cyl(0.09, 0.09, 0.28, 8, 0.01) : i % 3 ? box(0.18, 0.3, 0.16, 0.01) : sphere(0.12, 8, 6), ['#e8472a', '#ffc83a', '#2f8a80', '#fff3d8', '#5fa8c0', '#ff8a5a'][(i + j * 2) % 6], 'gloss', { x: -0.6 + i * 0.24, y: 0.71 + j * 0.62, z: -0.2, ...NO }); } for (const s of [1, -1]) c.add(box(0.06, 2.1, 0.4, 0), WOOD, 'satin', { x: s * 0.76, y: 1.05, z: -0.2 }); }); // 三层货架
      c.add(box(2.4, 0.92, 0.5, 0.02), '#3f7a6e', 'satin', { x: -0.75, y: 0.46, z: -0.75 }); c.add(box(2.5, 0.07, 0.6, 0.01), CREAM, 'satin', { x: -0.75, y: 0.95, z: -0.75 }); for (let i = 0; i < 4; i++) c.add(box(0.48, 0.5, 0.02, 0), '#58988b', 'satin', { x: -1.62 + i * 0.58, y: 0.46, z: -0.49, ...NO });
      for (let i = 0; i < 4; i++) { const col = ['#ff8a5a', '#8fd0c4', '#ffd45e', '#e8573a'][i]; c.add(cyl(0.1, 0.1, 0.24, 9, 0.02), '#cfe6e4', 'glassy', { x: -1.75 + i * 0.26, y: 1.1, z: -0.8, ...NO }); c.add(cyl(0.085, 0.085, 0.16, 8, 0), col, 'gloss', { x: -1.75 + i * 0.26, y: 1.08, z: -0.795, ...NO }); c.add(cyl(0.1, 0.08, 0.05, 8, 0), RED, 'gloss', { x: -1.75 + i * 0.26, y: 1.245, z: -0.8, ...NO }); } // 糖罐
      if (lv > 1) awning(c, 0, H1 + 0.02, 0.06, W - 0.1, 1.15, '#e2542f', '#ffe9b8', { drop: 0.5 }); else { c.add(cyl(0.19, 0.19, W - 0.6, 12, 0), STEEL, 'satin', { y: H1 - 0.12, z: 0.02, rz: H }); } // 一级：卷帘门推到顶
      basket(c, -1.72, 1.0, 0, 'orange'); basket(c, -1.72, 0.42, 0, 'cabbage'); crate(c, 1.72, 0, 0.55, 0.5, 0.1); carton(c, 1.72, 0.5, 0.55, 0.4, 0.3, 0.36, 0.4); lantern(c, 1.95, 2.2, 0.45, 0.9);
      c.at({ x: 1.5, y: 2.45, z: 0.12 }, () => { for (let i = 0; i < 3; i++) c.add(box(0.03, 0.5, 0.03, 0), ['#d9a860', '#8a5232', '#c9a45e'][i], 'satin', { x: -0.5 - i * 0.14, y: -0.1, z: 0, ...NO }); });
    } else { shutter(c, -1.0, 1.9, 2.5, 0.03, { col: '#93877a', note: AT.note, open: 0.14 }); shutter(c, 1.0, 1.9, 2.5, 0.03, { col: '#9a8d7e', mark: true }); derelict(c, W, 3); }
    nameBoard(c, 'grocer', 3.4, 0.7, '#ffc23d', '#8a2413', { y: H1 + 0.55, z: 0.14, rz: -0.03 }, { frame: '#8a2413', size: 0.74, sp: 0.14 });
    for (const y of [4.75, 6.1]) for (const x of y < 5 ? [-1.3, 0, 1.3] : [-0.75, 0.75]) win(c, x, y, 0.85, y < 5 ? 1.0 : 0.8, { kind: on ? lights(c) : x > 0 ? 'board' : 'dark', shutter: on && y < 5 ? '#2f746c' : null, pot: lv > 1 && y < 5 && x === 0 ? '#ffd45e' : null });
    c.add(extrude([[-W / 2, 0], [W / 2, 0], [W / 2, 0.25], [1.2, 0.5], [0, 1.05], [-1.2, 0.5], [-W / 2, 0.25]], 0.3, 0.04), on ? CREAM : '#a59a88', 'satin', { y: HT - 0.1, z: -0.05 }); flat(c, W, HT - 0.15, wall, 0.25); ac(c, -1.8, 5.75); pipe(c, -2.08, 0, HT - 0.2);
    c.at({ y: HT + 0.42, z: 0.12 }, () => { c.add(cyl(0.34, 0.34, 0.08, 18, 0.02), on ? TEAL : '#5e6662', 'satin', { rx: H }); c.face('gift' + (on ? 1 : 0), 0.44, 0.44, GIFT(on), { z: 0.045, s: 0.96 }, c.se); });
    tank(c, -1.15, HT - 0.12, -3.9, 0.85, lv > 1 ? '#f4f8f4' : on ? '#a8643a' : '#75604e', lv > 1 ? '#3f8fc4' : null); if (on) { pot(c, 1.6, -0.75, { kind: 2, y: HT - 0.1 }); pot(c, 1.6, -4.6, { kind: 0, y: HT - 0.1, col: TEAL }); }
    if (lv > 1) c.at({ z: 1.5 }, () => { // 摆到街上的货摊：菜、扫把、脸盆、球
      c.add(box(1.5, 0.07, 0.95, 0.01), WOOD2, 'satin', { y: 0.62, z: 0.02, rx: 0.16, d: LY.wood }); for (const sx of [1, -1]) for (const sz of [1, -1]) c.add(box(0.06, 0.6 - sz * 0.07, 0.06, 0), WOOD, 'satin', { x: sx * 0.68, y: 0.3, z: sz * 0.4, cast: false }); const G = [['#e8472a', 0.085], ['#8fbf5a', 0.1], ['#ff9a2a', 0.085], ['#7a4a8a', 0.09], ['#ffd45e', 0.08]]; G.forEach(([col, r], i) => { for (let j = 0; j < 6; j++) c.add(sphere(r, 7, 5), col, 'gloss', { x: -0.6 + i * 0.3 + (j % 2) * 0.12 - 0.04, y: 0.73 - Math.floor(j / 2) * 0.045 + 0.05, z: -0.26 + Math.floor(j / 2) * 0.26, d: 0, ...NO }); });
      c.add(lathe([[0, 0], [0.2, 0], [0.28, 0.14], [0.26, 0.14], [0.18, 0.03]], 12, 0), '#4f9fd0', 'gloss', { x: 0.62, y: 0.03, z: 0.66, rx: 0.1, ...NO }); c.add(sphere(0.13, 10, 8), '#e8472a', 'gloss', { x: 0.62, y: 0.2, z: 0.66, cast: false }); c.add(sphere(0.11, 9, 7), '#ffc83a', 'gloss', { x: 0.36, y: 0.11, z: 0.72, cast: false }); for (const s of [0, 1]) { c.add(cyl(0.016, 0.016, 1.2, 5, 0), '#d9b27a', 'satin', { x: -0.72 - s * 0.05, y: 0.62, z: 0.5 - s * 0.16, rz: 0.12, rx: -0.1, ...NO }); c.add(cyl(0.12, 0.05, 0.24, 7, 0), '#c9a45e', 'cloth', { x: -0.65 - s * 0.05, y: 0.14, z: 0.56 - s * 0.16, ...NO }); }
    });
    if (lv > 2) c.add(box(1.0, 0.3, 2.0, 0.03), WOOD, 'satin', { y: HT + 0.06, z: -1.4, d: LY.wood }); // 礼花筒的木台
    if (wreck) worksite(c, W, HT, { half: on }); void INK; void GOLD;
  },
  glow: (lv) => (lv ? [{ x: 1.95, y: 2.2, z: 0.5, color: '#ff8a4a', r: 0.95 }, { x: 0, y: 1.6, z: geoOf('shop_grocer') ? 0.7 : 0.4, color: '#ffb866', r: 2.1, pool: 2.5 }] : []),
  movers: (lv) => [...(lv ? [{ // 台秤：指针和秤盘轻轻晃
    key: 'scales', at: geoOf('shop_grocer') ? [1.11, 2.2, 0.25] : [0.05, 0.99, -0.72], make: (k) => { if (into(k, 'shop_grocer', { node: 'scales', x: -1.06, y: -1.21, z: -0.97 })) return; k.add(cyl(0.012, 0.012, 0.5, 5, 0), GOLD, 'gold', { y: 0.55, rz: H, ao: 0 }); for (const s of [1, -1]) { for (const a of [0, 2.1, 4.2]) k.add(tube([[s * 0.24, 0.55, 0], [s * 0.24 + Math.cos(a) * 0.1, 0.3, Math.sin(a) * 0.1]], 0.004, 2, 3), GOLD, 'gold', { ao: 0 }); k.add(lathe([[0, 0], [0.09, 0.015], [0.11, 0.045], [0.1, 0.045], [0, 0.015]], 10, 0), GOLD, 'gold', { x: s * 0.24, y: 0.27, ao: 0 }); } k.add(cyl(0.02, 0.016, 0.56, 6, 0), GOLD, 'gold', { y: 0.29 }); k.add(cyl(0.12, 0.1, 0.03, 12, 0), GOLD, 'gold', { y: 0.015 }); k.add(ring(0.04, 0.02, 0.02, 8, 0), GOLD, 'gold', { y: 0.6, rx: H, ao: 0 }); },
    tick: (m, t) => { m.rotation.z = Math.sin(t * 1.7) * 0.05 * (0.6 + 0.4 * Math.sin(t * 0.31)); } }] : []), ...(lv > 2 ? [{ relic: 'cannon', at: [0, HT + (geoOf('shop_grocer') ? 0.78 : 0.2), -1.4], cast: true }] : [])],
};
