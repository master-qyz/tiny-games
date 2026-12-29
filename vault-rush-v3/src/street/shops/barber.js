// 阿强理发：窄楼、转灯、大镜子。二级屋顶一把 2 米大剪刀，八秒一开合；三级老转椅归位，坐着一位剪到一半的客人慢慢打转，楼角亮起一条竖招牌。
import { THREE, CELL, LY, box, cyl, extrude, sphere, torus, lathe, quad, deform, H, INK, CREAM, RED, GOLD, STEEL, LEAF, LEAF2, text, vtext, win, lights, awning, shutter, nameBoard, pipe, tank, cornice, flat, shell, derelict, worksite, bench, goose, aged, castBox, shifted, L, EN } from '../kit.js';
import { stillHead } from '../../art/neighbours.js';
import { MAKE_B } from '../../art/relicsB.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { SHOP_AT } from '../../data/town.js';

const W = 3.6, HT = 7.7, H1 = 2.9, AT = SHOP_AT.barber, NO = { cast: false, ao: 0 };
/** 老转椅和坐在上面的客人：围布一直盖到脚，头发剪到一半，美得很。两样是一件，拼装那会儿一起借走 */
function chair(k) {
  if (!into(k, 'chair', { node: '*' })) MAKE_B.chair(k); const o = { ao: 0 };
  k.add(deform(lathe([[.36, .56], [.35, .64], [.27, .8], [.2, 1.0], [.1, 1.12], [0, 1.13]], 14, 0, { smooth: true }), (v) => { if (v.y < .7) v.z += .05; }), '#fff6e6', 'cloth', { z: .02 }); for (let i = 0; i < 7; i++) k.add(box(.03, .5, .012, 0), '#4f9fd0', 'cloth', { x: Math.sin(i * .5 - 1.5) * .28, y: .82, z: .02 + Math.cos(i * .5 - 1.5) * .28, ry: i * .5 - 1.5, rx: -.36, ...o }); // 条纹围布
  if (stillHead(k, 'office', 'barber')) return;
  k.add(sphere(.2, 13, 10), '#f2c49a', 'satin', { y: 1.3, z: .03 }); k.add(deform(sphere(.212, 12, 9), (v) => { if (v.y < .02) v.y = .02 + v.y * .1; if (v.x > .02 && v.y > .1) v.y = .1 + (v.y - .1) * .25; }), '#3a2418', 'fur', { y: 1.33, z: .01 }); // 右边剪短了，左边还没动
  for (const s of [1, -1]) { k.add(sphere(.04, 7, 5), '#f2c49a', 'satin', { x: s * .2, y: 1.28, z: .03, ...o }); k.add(box(.06, .014, .012, 0), INK, 'satin', { x: s * .075, y: 1.32, z: .218, rz: s * .2, ...o }); k.add(sphere(.03, 6, 4), '#ee8f78', 'satin', { x: s * .12, y: 1.25, z: .185, sz: .4, ...o }); } k.add(sphere(.03, 7, 5), '#e8ab80', 'satin', { y: 1.28, z: .225, ...o }); k.add(box(.09, .016, .012, 0), '#8a2318', 'satin', { y: 1.215, z: .213, ...o });
}
/** 楼角伸出来的竖招牌（三级）：从远处斜着看过来最先看见它。隔壁画廊贴着墙，所以挂在门脸前面、朝镜头拧过来一点。两面都有字，外沿一溜跑马灯泡 */
function blade(c, x, y, z) {
  for (const s of [1, -1]) c.add(box(.07, .07, .62, 0), INK, 'satin', { x: x - .02, y: y + s * .97, z: z - .32, cast: false }); // 两根铁撑子
  const w = .72, h = 2.7, draw = (g, W, Q) => { g.fillStyle = '#c8321c'; g.fillRect(0, 0, W, Q); g.fillStyle = '#fff3d8'; g.fillRect(.09, .09, W - .18, Q - .18); vtext(g, L('理发', 'BARBER'), W / 2, EN ? .33 : .42, Q - (EN ? .33 : .42), EN ? .42 : .54, '#c8321c'); for (const v of [.2, Q - .2]) for (let i = 0; i < 3; i++) { g.fillStyle = ['#d63a26', '#f6f1e4', '#2f6fa0'][i]; g.fillRect(.13 + i * .155, v - .04, .15, .08); } };
  c.at({ x, y, z, ry: -.62 }, () => { c.add(box(.16, h + .1, w + .1, .03), INK, 'satin', { cast: true }); for (const s of [1, -1]) c.face('barberblade', w, h, draw, { x: s * .088, ry: s * H }, 1.0, 1.3); for (let i = 0; i < 9; i++) c.add(sphere(.06, 6, 4), i & 1 ? '#ffe2a0' : '#ff9a6a', [.6, 0, 2.4], { y: -h / 2 + (i + .5) * (h / 9), z: w / 2 + .08, ...NO }); });
}
/** 右边门柱上的小吊牌 */
const HAIR = (on) => (g, w, h) => { g.fillStyle = on ? '#fff3d8' : '#a39c8c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8321c'; g.lineWidth = 0.03; g.strokeRect(0.03, 0.03, w - 0.06, h - 0.06); text(g, L('剪', 'CUT'), w / 2, h * 0.36, w - 0.1, 0.26, '#c8321c'); text(g, L('刮', '& SHAVE'), w / 2, h * 0.72, w - 0.1, L(0.26, 0.14), '#2f6fa0'); };
/** 屋顶菜地：两只木箱，绿叶里冒小红果 */
const beds = (c, y) => { for (const z of [-2.2, -3.2]) { c.add(box(2.3, 0.3, 0.7, 0.02), '#9a5a38', 'satin', { x: -0.3, y: y + 0.15, z, d: LY.wood }); for (let i = 0; i < 7; i++) { c.add(new THREE.IcosahedronGeometry(0.17, 1), i & 1 ? LEAF : LEAF2, 'matte', { x: -1.25 + i * 0.32, y: y + 0.42, z, d: 0, cast: false }); if (i % 2 === 0) c.add(sphere(0.06, 7, 5), z < -3 ? '#ff9a2a' : '#e8432a', 'gloss', { x: -1.2 + i * 0.32, y: y + 0.5, z: z + 0.16, ...NO }); } } };

/** GPT 做的店体：楼、窗框、门柱、转灯帽、镜子、瓶罐架、棋盘地都在模型里；这里补会变的：窗里的灯、屋里的光、雨棚、招牌字、剪刀支架、竖招牌。
 *  地台高 .5、往街上伸 .44；屋里只有 1 米深，三级把长凳收走、镜台抬高一点，转椅才坐得下 */
const FL = 0.54, SEATED = [0.62, FL, 0.12], ROOF = 7.67, PIVOT = [0, 9.45, -0.34], SCREW = 0.315;
function gpt(c, lv, wreck) {
  const on = lv > 0, body = () => into(c, 'shop_barber', { cast: false }); on ? body() : aged(c, body);
  if (on) lv > 2 ? shifted(c, 'shop_barber', 'lv1', (b) => (b[3] < 1.3 && b[2] > 0.5) || (b[3] < 2.2 && b[2] > 1.55), (v) => { v.y += v.y < 1.5 ? -4 : 0.22; }) : into(c, 'shop_barber', { node: 'lv1', cast: false }); for (let i = 2; i <= lv; i++) into(c, 'shop_barber', { node: 'lv' + i, cast: false });
  castBox(c, -1.7, 1.8, 3.45, 7.7, -5.5, 0.25); castBox(c, -1.7, 1.8, 0, 3.45, -5.5, -0.7); castBox(c, -1.8, 1.85, 0, 0.5, -0.7, 0.42); for (const x of [-1.46, 1.62]) castBox(c, x - 0.16, x + 0.16, 0.5, 3.45, -0.05, 0.32);
  if (on) { const e = [0, 0.26, 0.34, 0.38][lv]; c.add(quad(2.9, 2.9), '#a9d6d8', [0.8, 0, e], { x: 0.05, y: 1.98, z: -0.645, ao: 0 }); if (lv < 3) c.add(quad(2.9, 1.1), '#5fa8c0', 'gloss', { x: 0.05, y: 1.06, z: -0.63, ao: 0, d: LY.tile }); else c.add(quad(2.9, 1.18), '#4f9fc0', [0.2, 0, 0.25], { x: 0.05, y: 1.1, z: -0.6, ao: 0 }); c.add(quad(2.9, 0.95), '#fff0cf', [0.8, 0, e * 1.3], { x: 0.05, y: 3.38, z: -0.16, rx: H, ao: 0 }); for (const s of [1, -1]) for (let i = 0; i < 2; i++) c.add(sphere(0.055, 7, 5), '#fff0c8', [0.6, 0, 2.2], { x: 0.74 + s * 0.62, y: 2.5 + i * 0.4, z: -0.4, ...NO }); }
  else { shutter(c, 0.05, 2.75, 2.75, 0.2, { y: 0.5, col: '#8d9a98', mark: true, note: AT.note, open: 0.14 }); c.at({ z: 0.42 }, () => derelict(c, W, 4)); }
  for (const [j, y] of [5.155, 6.445].entries()) for (const [i, x] of [-0.62, 0.71].entries()) { const lit = on && lights(c) === 'lit', n = c.r.int(0, 7); c.cell(lit ? CELL.lit(n) : CELL.dark(n), 0.68, 0.7, lit ? '#ffc878' : on ? '#9fbfbd' : '#7f8a8a', lit ? [0.5, 0, 0.62] : 'glassy', { x, y, z: 0.29 }); if (!on && i && j) for (const [d, a] of [[0.18, 0.12], [-0.16, -0.18]]) c.add(box(1.1, 0.16, 0.04, 0), '#8f7355', 'satin', { x, y: y + d, z: 0.4, rz: a, d: LY.wood, cast: false }); if (lv > 1 && !j) c.at({ x, y: y - 0.5, z: 0.42 }, () => { c.add(box(0.86, 0.2, 0.24, 0.02), '#c8402a', 'satin', NO); for (let k = 0; k < 5; k++) c.add(new THREE.IcosahedronGeometry(0.12, 0), k & 1 ? LEAF : '#ffd45e', 'matte', { x: -0.34 + k * 0.17, y: 0.15, d: 0, ...NO }); }); }
  if (on) awning(c, 0.05, 3.78, 0.3, 3.3, 0.8, '#3f8fc0', '#fffaf0', { drop: 0.36 }); nameBoard(c, 'barber', 2.9, 0.58, '#fff3d8', '#c8321c', { x: 0.05, y: 4.18, z: 0.42, rz: 0.03 }, { frame: '#c8402a', size: 0.74, sp: 0.1 });
  c.face('hair' + (on ? 1 : 0), 0.5, 0.7, HAIR(on), { x: 1.62, y: 2.0, z: 0.415 }, c.se * 0.7, 1.6); c.add(box(0.56, 0.76, 0.05, 0), INK, 'satin', { x: 1.62, y: 2.0, z: 0.38, cast: false });
  if (!on) into(c, 'shop_barber', { node: 'pole', x: -1.6, y: 2, z: 0.42, k: 0.6, cast: false }); c.add(box(2.86, 0.02, 5.16, 0), on ? '#7f8c88' : '#66625a', 'matte', { x: 0.025, y: ROOF, z: -2.58, d: LY.roof, ...NO }); if (on) beds(c, ROOF); tank(c, 1.0, ROOF, -4.3, 0.62, on ? '#3f8f88' : '#6d6a5e');
  if (lv > 1) { c.add(box(0.09, 1.1, 0.09, 0), INK, 'satin', { y: 8.95, z: -0.5, cast: false }); c.add(box(0.1, 0.1, 0.24, 0), INK, 'satin', { y: PIVOT[1], z: -0.42, ...NO }); if (!into(c, 'barber_shears', { x: PIVOT[0], y: PIVOT[1] - SCREW, z: PIVOT[2], cast: false })) c.add(sphere(0.1, 9, 6), GOLD, 'gold', { x: PIVOT[0], y: PIVOT[1], z: PIVOT[2] + 0.13, ...NO }); } if (lv > 2) blade(c, 1.72, 5.75, 0.84);
  if (wreck) c.at({ z: 0.32 }, () => worksite(c, W, HT, { half: on }));
}
export default {
  id: 'barber',
  build(c, lv, { wreck } = {}) {
    if (geoOf('shop_barber')) return gpt(c, lv, wreck);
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
    tank(c, 1.0, HT + 0.04, -4.4, 0.62, on ? '#3f8f88' : '#6d6a5e'); if (on) beds(c, HT + 0.04); if (lv > 2) blade(c, 1.72, 5.75, 0.72);
    const X = -W / 2 + 0.2; c.at({ x: X, y: 2.0, z: 0.42 }, () => { c.add(box(0.08, 0.08, 0.4, 0), STEEL, 'satin', { z: -0.2, ...NO }); for (const s of [1, -1]) { c.add(cyl(0.2, 0.2, 0.14, 12, 0.03), STEEL, 'metal', { y: s * 0.56 }); c.add(sphere(0.13, 9, 6), GOLD, on ? 'gold' : 'satin', { y: s * 0.66, cast: false }); } if (!on) pole(c.k, 'gloss', 0.6); });
    if (lv > 1) c.at({ x: 0.1, y: HT + 1.35, z: -0.3 }, () => { c.add(box(0.1, 1.5, 0.1, 0), INK, 'satin', { y: -0.75, z: -0.12 }); c.add(sphere(0.1, 9, 6), GOLD, 'gold', { z: 0.13, ...NO }); goose(c, -1.2, -0.95, 0.1); }); // 剪刀的架子
    c.face('hair' + (on ? 1 : 0), 0.5, 0.7, HAIR(on), { x: W / 2 - 0.02, y: 2.0, z: 0.4, ry: 0 }, c.se * 0.7, 1.6); c.add(box(0.56, 0.76, 0.05, 0), INK, 'satin', { x: W / 2 - 0.02, y: 2.0, z: 0.365, cast: false }); // 右边小吊牌
    if (wreck) worksite(c, W, HT, { half: on });
  },
  glow: (lv) => { if (!lv) return []; const G = !!geoOf('shop_barber'); return [{ x: -1.6, y: G ? 2.3 : 2, z: 0.6, color: '#ffd0b8', r: 0.9 }, { x: 0.2, y: G ? 3.1 : 1.7, z: G ? 0.5 : 0.3, color: '#ffe2b0', r: G ? 1.3 : 1.9, pool: 2.2 }, ...(lv > 1 ? [{ x: -1.1, y: HT + 0.35, z: 0.3, color: '#ffc878', r: 0.7 }] : []), ...(lv > 2 ? [{ x: 1.9, y: 5.75, z: 1.1, color: '#ff8a5a', r: 1.6 }] : [])]; },
  movers: (lv) => { if (!lv) return []; const G = !!geoOf('shop_barber'); return [{ key: 'barberpole', at: G ? [-1.6, 2, 0.42] : [-W / 2 + 0.2, 2.0, 0.42], make: (k) => into(k, 'shop_barber', { node: 'pole' }) || pole(k, [0.4, 0, 0.9]), tick: (m, t) => { m.rotation.y = -t * 1.6; } },
    ...(lv > 1 ? [{ // 大剪刀：两片刀，八秒一次开合
      key: 'shears', at: G ? PIVOT : [0.1, HT + 1.35, -0.3], n: 2, cast: true, make: (k) => { if (into(k, 'barber_shears', { node: 'bladeL', y: -SCREW })) return; // 定稿那片自己就歪着 .2，螺丝在它原点上头一点
        k.add(extrude([[-0.1, -0.1], [0.1, -0.1], [0.13, 0.6], [0, 1.35], [-0.1, 0.7]], 0.09, 0.02), '#dfe6e6', 'chrome', { z: 0.05 }); k.add(torus(0.27, 0.085, 7, 18), RED, 'gloss', { y: -0.42, z: 0.05, sy: 1.25 }); },
      tick: (o, t, i) => { const u = t % 8, a = (geoOf('barber_shears') ? 0.05 : 0.42) - (u < 1.2 ? Math.sin((u / 1.2) * Math.PI) ** 2 * 0.36 : 0); o.rotation.set(0, i ? Math.PI : 0, a + (i ? -0.08 : 0.08), 'YZX'); } }] : []),
    ...(lv > 2 ? [{ relic: 'chair', key: 'oldchair', make: chair, at: G ? SEATED : [0.5, 0.03, -1.2], s: G ? 0.92 : 1, tick: (m, t) => { m.rotation.y = 0.3 + t * 0.35; } }] : [])]; },
};
/** 三色转灯：斜纹绕着柱子走，转起来像往上爬 */
function pole(k, surf, dim = 1) { const N = 12, M = 9, R = 0.155, hh = 1.0, C = ['#f6f1e4', '#d63a26', '#f6f1e4', '#2f6fa0']; for (let j = 0; j < M; j++) { let n = 0; k.add(new THREE.CylinderGeometry(R, R, hh / M, N, 1, true).toNonIndexed(), () => C[Math.floor((Math.floor(n++ / 6) + j) / 3) % 4], surf, { y: -hh / 2 + (j + 0.5) * (hh / M), ao: 0, k: dim }); } }
