// 老街茶馆：两层木楼、翘角瓦顶、二楼敞廊。二级竹帘卷起来坐人、挂一排鸟笼；三级鹦鹉回到门口。
import { CELL, LY, box, cyl, lathe, ring, tube, H, CREAM, STONE, WOOD2, GOLD, INK, win, pot, shutter, board, poster, mute, lantern, table, stool, around, tiled, shell, derelict, worksite, text, castBox, quad, aged, L } from '../kit.js';
import { into, geoOf } from '../../art/gpt/index.js';
import { FIXED, SHOP_AT } from '../../data/town.js';

const W = 5.6, H1 = 3.05, AT = SHOP_AT.tea, NO = { cast: false, ao: 0 }, seat = (id) => { const [x, z] = FIXED[id].at; return [x - AT.at[0], z - AT.at[1]]; };
/** 醒木案台正面那块“说书”牌 */
const TALE = (g, w, h) => { g.fillStyle = '#a8321f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd98a'; g.lineWidth = 0.02; g.strokeRect(0.04, 0.04, w - 0.08, h - 0.08); text(g, L('说书', 'TALES'), w / 2, h / 2 + 0.01, w - 0.2, 0.32, '#ffd98a', { sp: 0.05 }); };
/** 门口两桌：桌、四张凳、壶、四只杯 */
function teaTables(c) { for (const id of ['tea1', 'tea2']) { const [x, z] = seat(id); table(c, x, z, { w: 0.8, h: 0.68, col: '#a8643a' }); for (const [a, b] of around(x, z, 0.64, 4, 0)) stool(c, a, b, '#a83a26', 0.42); c.add(lathe([[0, 0], [0.1, 0], [0.13, 0.1], [0.07, 0.18], [0, 0.2]], 10, 0), id === 'tea1' ? '#3f7a6a' : '#7a4a30', 'gloss', { x, y: 0.68, z, ...NO }); c.add(tube([[0.1, 0.06, 0], [0.18, 0.09, 0], [0.2, 0.15, 0]], 0.018, 4, 5), '#3f7a6a', 'gloss', { x, y: 0.68, z, ...NO }); for (let i = 0; i < 4; i++) c.add(cyl(0.04, 0.05, 0.06, 7, 0), '#f4f1e2', 'gloss', { x: x + Math.sin(i * H) * 0.27, y: 0.71, z: z + Math.cos(i * H) * 0.27, ...NO }); } }
/** GPT 做的店体：整栋往后退 BACK 米，门扇和台阶才不碰门口的凳子和说书先生。里面补会变的：窗里的灯、货架背后的光、招牌字、灯笼、一级放下的竹帘、鹦鹉的吊台 */
const BACK = -0.3, WX = [-1.72, 0, 1.72], LAN = [2.59, 2.62, 1.5], PERCH = [2.5, 2.09, 1.62];
function gpt(c, lv, wreck) {
  c.at({ z: BACK }, () => {
    const body = () => into(c, 'shop_tea', { cast: false }); lv ? body() : aged(c, body); for (let i = 1; i <= lv; i++) into(c, 'shop_tea', { node: 'lv' + i, cast: false });
    castBox(c, -2.7, 2.7, 0, 6, -5.2, -0.5); castBox(c, -2.7, 2.7, 3.2, 3.6, -0.5, 1.1); castBox(c, -3.1, 3.1, 6.2, 7.2, -5.6, 1.5); for (const x of [-2.59, 2.59]) castBox(c, x - 0.26, x + 0.26, 0, 6.1, 0.69, 1.2);
    WX.forEach((x, i) => win(c, x, 4.3, 1.05, 1.2, { kind: lv > 1 ? 'lit' : lv ? (i === 1 ? 'lit' : 'dark') : i === 1 ? 'dark' : 'board', i: [1, 4, 6][i], frame: lv ? '#a83a26' : '#6b5148', sill: false, z: -0.31 }));
    if (lv) {
      c.add(quad(4.5, 2.3), '#ffb866', [0.7, 0, lv > 1 ? 0.5 : 0.36], { y: 1.44, z: -0.475, ao: 0 }); for (const s of [1, -1]) c.cell(CELL.shop(s > 0 ? 4 : 6), 0.94, 1.9, '#ffe6bc', [0.6, 0, 0.5], { x: s * 1.79, y: 1.5, z: -0.46 });
      c.face('tale', 1.1, 0.42, TALE, { y: 0.75, z: 0.938 }, 0.3); c.add(box(0.2, 0.07, 0.09, 0.01), '#3a1f16', 'polished', { x: 0.42, y: 1.285, z: 0.62, ry: 0.3, ...NO }); c.add(lathe([[0, 0], [0.09, 0], [0.12, 0.09], [0.07, 0.17], [0, 0.18]], 10, 0), '#3f7a6a', 'gloss', { x: -0.45, y: 1.25, z: 0.6, ...NO }); // 醒木、茶壶
      if (lv < 2) for (const x of WX) { c.add(box(1.22, 1.35, 0.03, 0), '#c9a45e', 'cloth', { x, y: 5.0, z: 0.8, cast: false }); for (let k = 0; k < 7; k++) c.add(box(1.22, 0.02, 0.012, 0), '#9a7638', 'cloth', { x, y: 4.41 + k * 0.19, z: 0.822, ...NO }); } // 一级竹帘放着
      for (const s of lv < 3 ? [-1, 1] : [-1]) { lantern(c, s * LAN[0], LAN[1], LAN[2], 0.95); c.add(box(0.05, 0.05, 0.5, 0), INK, 'satin', { x: s * LAN[0], y: LAN[1] + 0.42, z: LAN[2] - 0.2, ...NO }); } if (lv > 1) { for (const s of [1, -1]) lantern(c, s * 2.59, 5.12, 1.5, 0.8); c.add(cyl(0.02, 0.02, W - 0.4, 5, 0), INK, 'satin', { y: 5.5, z: 1.35, rz: H, ...NO }); }
      if (lv > 2) { const [x, y, z] = PERCH; c.add(box(0.05, 0.06, 0.95, 0), GOLD, 'gold', { x, y: 3.4, z: z - 0.42, ...NO }); for (const [a, b] of [[-0.18, -0.1], [0.18, -0.1], [0, 0.2]]) c.add(cyl(0.008, 0.008, 1.32, 4, 0), GOLD, 'gold', { x: x + a * 0.6, y: y + 0.65, z: z + b * 0.6, ...NO }); c.add(ring(0.27, 0.0, 0.05, 16, 0), '#7a4630', 'polished', { x, y: y - 0.03, z, cast: false }); } // 鹦鹉的吊台：挂在右边柱子前头
    } else { for (const [x, o] of [[-1.52, { col: '#7d6a58' }], [0, { col: '#75614f', mark: true }], [1.52, { col: '#7d6a58', note: AT.note, open: 0.14 }]]) shutter(c, x, 1.5, 2.36, 0.5, { y: 0.26, ...o }); c.at({ z: 0.8 }, () => derelict(c, W, 2)); }
    board(c, 'sg_tea' + (lv ? 1 : 0), 2.6, 0.62, poster(lv ? '#2a1a16' : '#453c35', lv ? '#ffc94a' : '#a89a78', AT.sign, { size: 0.68, old: !lv, sp: 0.4 }), { y: 3.06, z: 1.2, rz: lv ? 0 : -0.06 }, { e: c.se * 0.9, frame: lv ? '#a83a26' : mute('#a83a26') });
  });
  if (lv) { teaTables(c); pot(c, -2.62, 1.55, { kind: 1 }); } if (wreck) worksite(c, W, 5.9, { half: lv > 0 });
}
export default {
  id: 'tea',
  build(c, lv, { wreck } = {}) {
    if (geoOf('shop_tea')) { gpt(c, lv, wreck); return; }
    const on = lv > 0, wall = on ? '#e6c595' : '#a89d8a', red = on ? '#a83a26' : '#6b5148'; shell(c, W, 5.9, wall, LY.stucco, { open: on ? 2.4 : 0, h1: H1, inner: '#d99a5c' });
    for (const x of [-2.62, -0.9, 0.9, 2.62]) { c.add(cyl(0.13, 0.13, 5.8, 10, 0), red, 'satin', { x, y: 2.95, z: 0.95 }); c.add(cyl(0.2, 0.17, 0.18, 10, 0.02), STONE, 'matte', { x, y: 0.09, z: 0.95, cast: false }); }
    c.add(box(W + 0.1, 0.18, 1.15, 0.02), on ? '#7a4630' : '#64503f', 'satin', { y: H1 + 0.1, z: 0.55, d: LY.wood }); // 二楼廊板、栏杆
    for (const y of [0.28, 0.82]) c.add(box(W, 0.07, 0.07, 0), red, 'satin', { y: H1 + 0.18 + y, z: 1.02 }); for (let i = 0; i < 17; i++) c.add(box(0.05, 0.62, 0.05, 0), red, 'satin', { x: -W / 2 + 0.2 + i * 0.325, y: H1 + 0.6, z: 1.02, rz: !on && i % 5 === 3 ? 0.3 : 0, ...NO });
    c.add(box(W + 0.1, 0.24, 0.12, 0.02), red, 'satin', { y: 5.72, z: 0.95 }); for (const [i, x] of [-1.76, 0, 1.76].entries()) win(c, x, 4.45, 1.15, 1.5, { kind: lv > 1 ? 'lit' : on ? (i === 1 ? 'lit' : 'dark') : i === 1 ? 'dark' : 'board', i: [1, 4, 6][i], frame: red, sill: false });
    for (const x of [-1.76, 0, 1.76]) { if (lv > 1) c.add(cyl(0.09, 0.09, 1.5, 8, 0), '#d9b46a', 'cloth', { x, y: 5.52, z: 0.93, rz: H, ...NO }); else if (on) { c.add(box(1.5, 1.35, 0.03, 0), '#c9a45e', 'cloth', { x, y: 4.95, z: 0.93, cast: false }); for (let k = 0; k < 7; k++) c.add(box(1.5, 0.02, 0.012, 0), '#9a7638', 'cloth', { x, y: 4.36 + k * 0.19, z: 0.952, ...NO }); } } // 竹帘：一级放着，二级卷起来
    tiled(c, W, 5.82, 1.7, on ? '#2f746c' : '#56645f', 5.6, 1.35);
    if (on) {
      for (const [x, s] of [[-1.75, 0], [1.75, 1]]) c.cell(CELL.shop(s ? 4 : 6), 1.7, 1.5, '#ffe6bc', [0.6, 0, 0.6], { x, y: 1.75, z: -2.38 });
      for (const s of [1, -1]) for (const [i, a] of [[0, 1.15], [1, 1.3]]) c.at({ x: s * (2.52 - i * 0.12), z: -0.05 - i * 0.12, ry: -s * a }, () => { c.add(box(0.8, 2.5, 0.06, 0), red, 'satin', { x: -s * 0.4, y: 1.27 }); for (let k = 0; k < 3; k++) for (const q of [-0.18, 0.18]) c.add(box(0.26, 0.4, 0.02, 0), '#f6deb0', [0.6, 0, 0.3], { x: -s * 0.4 + q, y: 1.35 + k * 0.45, z: 0.035, ...NO }); }); // 四扇格子门，两边推开
      c.at({ y: 0, z: -1.45 }, () => { c.add(box(1.9, 0.24, 1.0, 0.02), '#6a3d2a', 'satin', { y: 0.12, d: LY.wood }); c.add(box(1.25, 0.78, 0.5, 0.02), '#a83a26', 'satin', { y: 0.63 }); c.add(box(1.4, 0.07, 0.62, 0.01), WOOD2, 'satin', { y: 1.05, d: LY.wood }); c.face('tale', 1.1, 0.5, TALE, { y: 0.62, z: 0.256 }, 0.3); c.add(box(0.2, 0.07, 0.09, 0.01), '#3a1f16', 'polished', { x: 0.32, y: 1.12, z: 0.12, ry: 0.3, ...NO }); c.add(lathe([[0, 0], [0.09, 0], [0.12, 0.09], [0.07, 0.17], [0, 0.18]], 10, 0), '#3f7a6a', 'gloss', { x: -0.35, y: 1.085, z: 0.05, ...NO }); }); // 醒木案台
      teaTables(c);
      lantern(c, -2.1, 2.42, 1.25, 0.95); if (lv < 3) lantern(c, 2.1, 2.42, 1.25, 0.95); if (lv > 1) for (const x of [-2.62, 2.62]) lantern(c, x, 5.12, 1.3, 0.8); pot(c, -2.35, 1.4, { kind: 1 });
      if (lv > 1) { c.add(cyl(0.02, 0.02, W - 0.4, 5, 0), INK, 'satin', { y: 5.5, z: 1.35, rz: H, ...NO }); for (const x of [-1.2, 1.2]) { table(c, x, 0.55, { w: 0.5, h: 0.5, y: H1 + 0.19, round: true, col: '#a8643a' }); } }
      if (lv > 2) { for (const [x, z] of [[1.72, 0.42], [2.08, 0.42], [1.9, 0.72]]) c.add(cyl(0.008, 0.008, 1.0, 4, 0), GOLD, 'gold', { x, y: 2.58, z, ...NO }); c.add(ring(0.27, 0.0, 0.05, 16, 0), '#7a4630', 'polished', { x: 1.9, y: 2.06, z: 0.52, cast: false }); } // 鹦鹉的吊台
    } else { shutter(c, -1.75, 1.55, 2.5, 0.03, { col: '#7d6a58' }); shutter(c, 0, 1.6, 2.5, 0.03, { col: '#75614f', mark: true }); shutter(c, 1.75, 1.55, 2.5, 0.03, { col: '#7d6a58', note: AT.note, open: 0.14 }); derelict(c, W, 2); }
    board(c, 'sg_tea' + (on ? 1 : 0), 2.6, 0.72, poster(on ? '#2a1a16' : '#453c35', on ? '#ffc94a' : '#a89a78', AT.sign, { size: 0.68, old: !on, sp: 0.4 }), on ? { y: H1 - 0.4, z: 1.18 } : { y: H1 - 0.5, z: 1.18, rz: -0.09 }, { e: c.se * 0.9, frame: on ? red : mute('#a83a26') });
    if (wreck) worksite(c, W, 5.9, { half: on }); void CREAM;
  },
  glow: (lv) => (lv && geoOf('shop_tea') ? [...(lv < 3 ? [-1, 1] : [-1]).map((k) => ({ x: k * LAN[0], y: LAN[1], z: LAN[2] + BACK + 0.05, color: '#ff8a4a', r: 1 })), { x: 0, y: 1.7, z: 0.75, color: '#ffb866', r: 2.2, pool: 2.6 }, ...(lv > 1 ? [-2.59, 2.59].map((x) => ({ x, y: 5.12, z: 1.25, color: '#ff8a4a', r: 0.9 })) : [])] : lv ? [{ x: -2.1, y: 2.42, z: 1.3, color: '#ff8a4a', r: 1 }, { x: 0, y: 1.7, z: 0.4, color: '#ffb866', r: 2.2, pool: 2.6 }, ...(lv < 3 ? [{ x: 2.1, y: 2.42, z: 1.3, color: '#ff8a4a', r: 1 }] : []), ...(lv > 1 ? [-2.62, 2.62].map((x) => ({ x, y: 5.12, z: 1.35, color: '#ff8a4a', r: 0.9 })) : [])] : []),
  movers: (lv) => [...(lv > 1 ? [{ // 一排鸟笼，风一吹一起晃
    key: 'cages', at: [0, 5.48, geoOf('shop_tea') ? 1.35 + BACK : 1.35], make: (k) => { for (const x of [-1.76, 0, 1.76]) k.at({ x, y: -0.12 }, () => { if (into(k, 'tea_cages', { y: 0.1, s: 0.9 })) return into(k, 'tea_cages', { node: 'bird', y: -0.37, s: 0.9 }); k.add(cyl(0.01, 0.01, 0.18, 4, 0), INK, 'satin', { y: 0.03, ao: 0 }); k.add(cyl(0.19, 0.19, 0.04, 12, 0), '#a8703a', 'polished', { y: -0.52 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; k.add(tube([[Math.cos(a) * 0.18, -0.52, Math.sin(a) * 0.18], [Math.cos(a) * 0.18, -0.2, Math.sin(a) * 0.18], [Math.cos(a) * 0.1, -0.08, Math.sin(a) * 0.1], [0, -0.05, 0]], 0.007, 5, 3), '#d9a860', 'polished', { ao: 0 }); } k.add(cyl(0.012, 0.012, 0.34, 4, 0), '#8a5232', 'wood', { y: -0.36, rz: H, ao: 0 }); k.add(lathe([[0, -0.07], [0.05, -0.04], [0.055, 0.02], [0.035, 0.07], [0, 0.09]], 8, 0), ['#ffc83a', '#5fae6b', '#4f8fe0'][(x > 0) + (x >= 0)], 'satin', { y: -0.29, ao: 0 }); }); },
    tick: (m, t) => { m.rotation.x = Math.sin(t * 1.3) * 0.07 + Math.sin(t * 0.47) * 0.04; } }] : []), ...(lv > 2 ? [{ relic: 'parrot', at: geoOf('shop_tea') ? [PERCH[0], PERCH[1], PERCH[2] + BACK] : [1.9, 2.09, 0.52], ry: 0.2, tick: (m, t) => { const u = t % 6; m.rotation.y = 0.2 + (u < 0.8 ? Math.sin((u / 0.8) * Math.PI) * 0.5 : 0); } }] : [])],
};
