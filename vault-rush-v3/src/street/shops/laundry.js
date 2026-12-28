// 自助洗衣店：圆窗像滚筒。一级三台圆窗洗衣机转起来；二级屋顶两排晾衣绳；三级临街那扇大圆窗换成金鱼缸，三条鱼慢慢游，屋顶牵着一只两米长的金鱼气球灯，远远就看得见。
import { CELL, LY, box, cyl, ring, sphere, torus, quad, deform, extrude, H, INK, CREAM, STEEL, DWOOD, WOOD2, lights, awning, shutter, nameBoard, pipe, antenna, cornice, flat, shell, hang, derelict, worksite, stool, goose, aged, castBox, shifted, text, L } from '../kit.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { FIXED, SHOP_AT } from '../../data/town.js';

const W = 4.6, HT = 5.8, H1 = 3.0, AT = SHOP_AT.laundry, NO = { cast: false, ao: 0 }, BX = -1.2, BY = 1.75, MX = [0.0, 0.92, 1.84];
/** 屋顶的金鱼气球灯（三级）：两米长，拿绳子牵在晾衣杆中间，风里慢慢扭头。原点在鱼肚子，头朝 +X */
const BIG = [0.1, HT + 3.0, -1.75];
function bigFish(k) {
  const o = { ao: 0 }, A = [0.55, 0, 0.6]; k.add(deform(sphere(0.62, 16, 11), (v) => { v.x *= 1.22; v.z *= 0.72; if (v.x < 0) v.y *= 1 + v.x * 0.35; }), (x, y) => (y < -0.22 ? '#ffc24a' : '#ff7420'), A, o);
  for (const [y, r] of [[0.16, 0.55], [-0.16, -0.55]]) k.add(deform(sphere(0.36, 9, 6), (v) => { v.x *= 1.15; v.y *= 0.62; v.z *= 0.22; }), '#ffa03a', A, { x: -0.98, y: y * 1.5, rz: -r, ...o }); k.add(deform(sphere(0.34, 9, 6), (v) => { v.x *= 1.2; v.y *= 0.7; v.z *= 0.2; }), '#ffa03a', A, { x: -0.1, y: 0.6, rz: 0.2, ...o }); // 尾巴、背鳍
  for (const s of [1, -1]) { k.add(sphere(0.2, 11, 8), '#fff8e8', 'gloss', { x: 0.42, y: 0.12, z: s * 0.33, sz: 0.7, ...o }); k.add(sphere(0.1, 9, 6), INK, 'gloss', { x: 0.47, y: 0.12, z: s * 0.44, sz: 0.6, ...o }); k.add(deform(sphere(0.2, 8, 5), (v) => { v.y *= 0.5; v.z *= 0.25; }), '#ffa03a', A, { x: 0.02, y: -0.16, z: s * 0.5, rz: -0.5, rx: s * 0.4, ...o }); k.add(cyl(0.014, 0.014, 2.5, 3, 0), INK, 'satin', { x: s * 0.42, y: -1.75, rz: s * 0.34, ...o }); }
  k.add(torus(0.09, 0.035, 6, 12), '#d2480f', 'satin', { x: 0.76, y: -0.06, ry: H, ...o });
}
/** 投币两个字 */
const COIN = (g, w, h) => { g.fillStyle = '#2f8f88'; g.fillRect(0, 0, w, h); text(g, L('投币', 'COIN-OP'), w / 2, h / 2 + 0.01, w - 0.1, L(0.24, 0.18), '#fff3d8'); };
/** 泡泡机冒出来的泡：[左右, 高, 前后, 半径]，从机器顶上算 */
const SUDS = [[0.05, 0.25, 0.1, 0.12], [-0.16, 0.55, 0.05, 0.09], [0.2, 0.8, -0.05, 0.14], [-0.05, 1.15, 0.12, 0.08], [0.24, 1.4, 0.2, 0.11]];
/** 大圆窗里没养鱼的时候：一窗肥皂水和泡泡 */
function soap(c, x, y, z, r) { c.add(cyl(r, r, 0.04, 28, 0), '#8fd0dc', [0.25, 0, 0.35], { x, y, z, rx: H, ...NO }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.14 + (i % 4) * 0.12; c.add(sphere(0.05 + (i % 3) * 0.035, 8, 6), '#f4fdff', [0.2, 0, 0.5], { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: z + 0.025, sz: 0.3, ...NO }); } }

/** GPT 做的店体：瓷砖楼、三只圆窗框、大圆窗框、门洞、洗衣机、长凳、晾衣杆、泡泡机、缸里的水和石子都在模型里；这里补会变的：窗里的灯、肥皂水、雨棚、字、衣服。
 *  模型的屋顶高 6.29，鸽子屋和放鸽子的人按 5.8 站，所以楼上几样倒进来时整块往下挪；窗子和大圆窗的位置也跟初稿不一样 */
const ID = 'shop_laundry', GPT = () => !!geoOf(ID), GX = -1.37, GY = 1.96, GW = [-1.37, 0.015, 1.39], GM = [0.08, 0.685, 1.285], ROOF = 5.86, POST = [1.49, 7.02];
const lower = (v) => { v.y -= v.y > 5.7 ? 0.43 : v.y > 4.1 ? 0.2 : 0; };
function gpt(c, lv, wreck) {
  const on = lv > 0, body = () => shifted(c, ID, 'body', () => true, lower); on ? body() : aged(c, body);
  if (on) into(c, ID, { node: 'lv1', cast: false }); if (lv > 1) shifted(c, ID, 'lv2', () => true, (v) => { if (v.y > 5.7) lower(v); else v.set(1.785 + (v.x - 1.785) * 0.74, 0.44 + (v.y - 0.44) * 0.74, 0.4 + (v.z - 0.555) * 0.74); }); // 泡泡机收小一点，整个站上台阶
  castBox(c, -2.4, 2.4, 3.05, 5.9, -5.5, 0.3); castBox(c, -2.4, -0.45, 0, 3.05, -5.5, 0.3); castBox(c, -0.45, 2.4, 0, 3.05, -5.5, -0.78); castBox(c, -2.4, 2.4, 0, 0.44, -0.78, 0.52); castBox(c, 2.08, 2.4, 0.44, 3.05, -0.78, 0.36);
  // 模型自己的玻璃在 .366（楼上）和 .347（大圆窗），灯和水要放在它前面
  for (const [i, x] of GW.entries()) { const lit = lv > 2 || (lv > 1 && i !== 1) || (lv > 0 && !i); // 几级亮几扇
    c.add(cyl(0.5, 0.5, 0.04, 20, 0), lit ? '#c8641e' : on ? '#5f9aa4' : '#55686a', lit ? [0.4, 0, 0.15] : 'glassy', { x, y: 4.67, z: 0.36, rx: H, ...NO }); if (lit) c.cell(CELL.lit([1, 4, 6][i]), 0.88, 0.88, '#ffc878', [0.5, 0, 0.62], { x, y: 4.67, z: 0.384 }); for (const q of [0, H]) c.add(box(0.05, 1, 0.03, 0), on ? '#2f6f68' : '#a59d8e', 'satin', { x, y: 4.67, z: 0.405, rz: q, ...NO }); }
  if (on) {
    if (lv < 3) soap(c, GX, GY, 0.35, 0.74); else c.add(cyl(0.74, 0.74, 0.04, 28, 0), '#5fa9b8', [0.25, 0, 0.08], { x: GX, y: GY, z: 0.35, rx: H, ...NO });
    c.add(quad(2.36, 2.36), '#ffdca0', [0.8, 0, lv > 1 ? 0.42 : 0.3], { x: 0.85, y: 1.66, z: -0.765, ao: 0 }); c.add(quad(2.36, 0.7), '#fff0cf', [0.8, 0, 0.5], { x: 0.85, y: 2.84, z: -0.4, rx: H, ao: 0 });
    c.at({ x: 0.85, z: 0.38 }, () => awning(c, 0, 3.1, 0, 2.8, 0.95, '#2f8f88', '#fffaf0', { drop: 0.4 })); goose(c, GX, 3.0, 0.3); const [sx, sz] = FIXED.stool.at; stool(c, -(sz - AT.at[1]), sx - AT.at[0], '#2f8f88', 0.42); c.face('coin', 0.62, 0.4, COIN, { x: 0.2, y: 0.225, z: 0.545 }, c.se, 1.5);
  } else { shutter(c, 0.85, 2.42, 2.45, 0.3, { y: 0.44, col: '#93a09e', mark: true, note: AT.note, open: 0.12 }); c.add(cyl(0.74, 0.74, 0.04, 24, 0), '#55686a', 'glassy', { x: GX, y: GY, z: 0.35, rx: H, ...NO }); for (const [y, a] of [[0.3, 0.16], [-0.18, -0.12]]) c.add(box(1.9, 0.2, 0.05, 0), '#8f7355', 'satin', { x: GX, y: GY + y, z: 0.58, rz: a, d: LY.wood, cast: false }); c.at({ z: 0.5 }, () => derelict(c, W, 6)); antenna(c, -1.2, ROOF, -2.2); }
  nameBoard(c, 'laundry', 3.5, 0.62, '#fffaf0', '#1f7a74', { y: 3.62, z: 0.36, rz: -0.025 }, { frame: '#1f7a74', size: 0.74, sp: 0.16 });
  if (lv > 1) { for (const [z, n, seed, hood] of [[-0.44, 6, 11, 3], [-4.78, 6, 23, -1]]) hang(c, [-POST[0], POST[1], z], [POST[0], POST[1], z], n, seed, { hood }); for (const [x, y, z, r] of SUDS) c.add(sphere(r, 10, 7), '#d8f6ff', [0.08, 0, 0.35], { x: 1.79 + x, y: 1.25 + y, z: 0.4 + z, ...NO }); }
  if (wreck) c.at({ z: 0.3 }, () => worksite(c, W, HT, { half: on }));
}
export default {
  id: 'laundry',
  build(c, lv, { wreck } = {}) {
    if (GPT()) return void gpt(c, lv, wreck);
    const on = lv > 0, wall = on ? '#a9d3cd' : '#8c9896', floor = '#e9dfc8'; shell(c, W, HT, wall, LY.tile, { open: on ? 2.2 : 0, h1: H1, inner: '#cfeae2', floor }); c.k.skin[floor] = LY.tile;
    if (on) {
      c.add(box(2.1, H1, 0.24, 0), wall, 'matte', { x: BX, y: H1 / 2, z: -0.12 }); c.add(cyl(0.86, 0.86, 0.16, 28, 0.03), '#fffaf0', 'satin', { x: BX, y: BY, z: 0.05, rx: H, cast: false }); c.add(ring(0.8, 0.68, 0.1, 28, 0.01), '#2f8f88', 'gloss', { x: BX, y: BY, z: 0.14, rx: H, cast: false }); // 临街大圆窗
      if (lv < 3) soap(c, BX, BY, 0.12, 0.7);
      for (const x of MX) { c.at({ x, z: -1.75 }, () => { c.add(box(0.86, 1.3, 0.75, 0.04), '#f7f4e8', 'gloss', { y: 0.68 }); c.add(torus(0.3, 0.05, 7, 20), STEEL, 'metal', { y: 0.62, z: 0.38, ...NO }); c.add(box(0.66, 0.16, 0.02, 0), '#3f8f88', 'satin', { y: 1.17, z: 0.385, ...NO }); c.add(sphere(0.035, 7, 5), '#ffd45e', [0.5, 0, 1.4], { x: 0.24, y: 1.17, z: 0.4, ...NO }); }); }
      c.add(box(2.7, 0.06, 0.5, 0), CREAM, 'satin', { x: 0.9, y: 1.85, z: -1.95 }); for (let i = 0; i < 5; i++) c.add(box(0.42, 0.24, 0.34, 0.05), ['#e8603f', '#fff3d8', '#5fa8c0', '#ffc23d', '#5fae6b'][i], 'cloth', { x: -0.1 + i * 0.5, y: 2.0, z: -1.95, ...NO }); c.add(box(0.5, 0.42, 0.5, 0.02), '#d9b27a', 'cloth', { x: 1.9, y: 0.24, z: -0.6, d: LY.wood }); for (let i = 0; i < 4; i++) c.add(sphere(0.14, 7, 5), ['#fff6e2', '#e8603f', '#4f9fb4', '#ffc23d'][i], 'cloth', { x: 1.8 + (i % 2) * 0.2, y: 0.46, z: -0.7 + (i >> 1) * 0.2, ...NO });
      c.at({ x: 0.98, z: 0.05 }, () => awning(c, 0, H1 + 0.02, 0, 2.5, 1.05, '#2f8f88', '#fffaf0', { drop: 0.45 })); goose(c, BX, 2.72, 0.02);
      const [sx, sz] = FIXED.stool.at; stool(c, -(sz - AT.at[1]), sx - AT.at[0], '#2f8f88', 0.42); // 阿婆的凳子
      c.add(box(1.5, 0.07, 0.36, 0.01), WOOD2, 'satin', { x: BX, y: 0.45, z: 0.42, d: LY.wood }); for (const s of [1, -1]) c.add(box(0.07, 0.42, 0.3, 0), DWOOD, 'satin', { x: BX + s * 0.6, y: 0.21, z: 0.42 }); // 长凳
    } else { shutter(c, -1.05, 1.95, 2.5, 0.03, { col: '#93a09e', mark: true }); shutter(c, 1.05, 1.95, 2.5, 0.03, { col: '#8a9896', note: AT.note, open: 0.14 }); derelict(c, W, 6); }
    nameBoard(c, 'laundry', 3.5, 0.62, '#fffaf0', '#1f7a74', { y: H1 + 0.46, z: 0.14, rz: -0.035 }, { frame: '#1f7a74', size: 0.74, sp: 0.16 });
    for (const x of [-1.4, 0.0, 1.4]) { c.add(cyl(0.6, 0.6, 0.14, 22, 0.03), on ? CREAM : '#a59d8e', 'satin', { x, y: 4.65, z: 0.05, rx: H, cast: false }); const lit = lights(c) === 'lit'; c.add(cyl(0.47, 0.47, 0.05, 20, 0), lit ? '#f0943a' : on ? '#7fb8c0' : '#55686a', lit ? [0.4, 0, 0.5] : 'glassy', { x, y: 4.65, z: 0.12, rx: H, ...NO }); for (const q of [0, H]) c.add(box(0.05, 0.94, 0.03, 0), on ? '#2f6f68' : '#a59d8e', 'satin', { x, y: 4.65, z: 0.15, rz: q, ...NO }); }
    cornice(c, W, HT - 0.08, on ? CREAM : '#a8a698'); flat(c, W, HT, wall, 0.4); pipe(c, 2.15, 0, HT); if (!on) antenna(c, -1.2, HT, -2.2);
    if (lv > 1) { // 屋顶两排晾衣绳，红帽衫也在；门口一只泡泡机
      for (const [z, n, seed, hood] of [[-0.9, 7, 11, 4], [-2.6, 6, 23, -1]]) { hang(c, [-2.0, HT + 1.7, z], [2.0, HT + 1.7, z], n, seed, { hood }); for (const x of [-2.05, 2.05]) c.add(cyl(0.04, 0.04, 1.85, 6, 0), DWOOD, 'satin', { x, y: HT + 0.9, z }); }
      c.at({ x: 1.95, z: 0.7 }, () => { c.add(cyl(0.2, 0.17, 0.62, 12, 0.02), '#e8603f', 'paint', { y: 0.31 }); c.add(cyl(0.16, 0.2, 0.1, 12, 0), CREAM, 'satin', { y: 0.67, ...NO }); for (const [x, y, z, r] of SUDS) c.add(sphere(r, 10, 7), '#d8f6ff', [0.08, 0, 0.35], { x, y: y + 0.75, z, ...NO }); });
    }
    if (on) c.face('coin', 0.62, 0.4, COIN, { x: 2.0, y: 2.1, z: 0.01 }, c.se, 1.5);
    if (wreck) worksite(c, W, HT, { half: on });
  },
  glow: (lv) => (lv ? [{ x: GPT() ? GX : BX, y: GPT() ? GY : BY, z: GPT() ? 0.7 : 0.4, color: '#a8f0f0', r: 1.2 }, { x: 0.9, y: 1.6, z: 0.2, color: '#ffe2b0', r: 1.8, pool: 2.4 }, ...(lv > 2 ? [{ x: BIG[0], y: BIG[1], z: BIG[2] + 0.5, color: '#ff9a4a', r: 1.9 }] : [])] : []),
  movers: (lv) => (lv ? [{ key: 'drums', at: [0, 0, 0], n: 3, make: (k) => { k.add(cyl(0.27, 0.27, 0.05, 16, 0), '#3a4a58', 'gloss', { rx: H, ao: 0 }); const C = ['#e8603f', '#3f8fae', '#ffc23d', '#5fae6b', '#fff3d8']; for (let i = 0; i < 5; i++) k.add(deform(sphere(0.095, 8, 6), (v) => { v.z *= 0.35; }), C[i], 'cloth', { x: Math.cos(i * 1.257) * 0.15, y: Math.sin(i * 1.257) * 0.15, z: 0.035, sx: 1.2, rz: i, ao: 0 }); },
    tick: (o, t, i) => { const G = GPT(); o.position.set(G ? GM[i] : MX[i], G ? 1.17 : 0.62, G ? 0.13 : -1.36); o.scale.setScalar(G ? 0.7 : 1); o.rotation.set(0, 0, -t * (2.2 + i * 0.5) + Math.sin(t * 0.9 + i) * 0.8); } },
    ...(lv > 2 ? [{ key: 'bigfish', at: BIG, make: bigFish, cast: true, tick: (m, t) => { m.position.y = BIG[1] + Math.sin(t * 0.8) * 0.14; m.rotation.set(Math.sin(t * 0.63) * 0.05, 0.5 + Math.sin(t * 0.37) * 0.35, Math.sin(t * 1.1) * 0.06); } }] : []),
    ...(lv > 2 ? [{ key: 'fishes', at: [0, 0, 0], n: 3, make: (k) => { k.add(deform(sphere(0.12, 10, 7), (v) => { v.x *= 1.35; v.z *= 0.45; }), '#ff7a2a', [0.3, 0, 0.5], { ao: 0 }); k.add(extrude([[0, 0], [-0.17, 0.11], [-0.12, 0], [-0.17, -0.11]], 0.02, 0), '#ffb04a', [0.3, 0, 0.5], { x: -0.13, ao: 0 }); k.add(extrude([[-0.05, 0], [0.06, 0], [-0.04, 0.1]], 0.015, 0), '#ffb04a', [0.3, 0, 0.5], { y: 0.09, ao: 0 }); k.add(sphere(0.018, 6, 4), INK, 'gloss', { x: 0.11, y: 0.03, z: 0.045, ao: 0 }); },
      tick: (o, t, i) => { const a = t * (0.35 + i * 0.08) + i * 2.1, x = Math.cos(a) * 0.4, G = GPT(); o.position.set((G ? GX : BX) + x, (G ? 1.66 : BY) + 0.24 - i * 0.24 + Math.sin(t * 1.1 + i * 2) * 0.05, G ? 0.62 : 0.2); o.rotation.set(0, Math.sin(a) > 0 ? Math.PI : 0, Math.sin(t * 3 + i) * 0.08); } }, { key: 'tank', relic: 'fish', at: GPT() ? [0, 0, 0] : [BX, BY, 0.12], make: (k) => { if (into(k, ID, { node: 'lv3' })) return; k.add(cyl(0.72, 0.72, 0.04, 28, 0), '#4fb4d8', [0.2, 0, 0.55], { rx: H, ao: 0 }); for (let i = 0; i < 7; i++) k.add(sphere(0.09, 6, 4), ['#d9b27a', '#b98a52', '#e8d2a0'][i % 3], 'matte', { x: -0.36 + i * 0.12, y: -0.5 - (i % 2) * 0.03, z: 0.03, sz: 0.4, ao: 0 }); for (const [x, l] of [[-0.3, 0.4], [-0.18, 0.28], [0.34, 0.5]]) k.add(deform(box(0.06, l, 0.02, 0), (v) => { v.x += Math.sin(v.y * 9) * 0.03; }), '#3f9a5a', 'satin', { x, y: -0.48 + l / 2, z: 0.04, ao: 0 }); } }] : [])] : []),
};
