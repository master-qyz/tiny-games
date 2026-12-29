// 吞金港的模型：码头家具（MAKE）、集装箱、吊车、箱子里的怪货、镇店的纯金船锚。
//   GPT 定稿：port_container、port_controls、port_crane、port_yard、port_cargo、port_anchor（art/gpt/）；没装上时用这里的初稿，尺寸和挂点一样。
//   坐标：米，原点脚底正中，正面 +Z。集装箱横着放，门在 +X 那头。任务表是 Blender 坐标 (x, y, z)，换到这里是 (x, z, −y)。
//   会动的（箱子、门、吊车、货）怎么摆在 heist/mods/place/portView.js，这里只给几何。
import * as THREE from 'three';
import { box, cachedGeo, cyl, deform, lathe, soft, sphere, torus, tube } from '../kit.js';
import { piece } from '../furnKit.js';
import { geoOf, into } from '../gpt/index.js';
import { toyMat } from '../materials.js';

const PI = Math.PI, H = PI / 2, AU = '#ffc23a', WOOD = '#a4602c', IRON = '#59646a', ROPE = '#d9bd86', CREAM = '#fff0d2', NO = { ao: 0 };

// ---------------------------------------------------------------- 挂点（各自的坐标）
/** 集装箱 4.9 × 2.3 × 2.3：num 顶上写号码的平地，hook 吊钩挂的地方，hinge 两扇门的轴，load 货堆 */
export const BOX = { w: 4.9, d: 2.3, h: 2.3, num: [0, 2.315, 0, 1.4], hook: 2.3, hinge: [[2.4, 1.15, 1.05], [2.4, 1.15, -1.05]], load: [0.8, 0.15, 0] };
/** 操作台：stick 操纵杆的轴，cell 三格电；舱单牌：text 写字的那块（宽、高） */
export const DESK = { stick: [-0.15, 0.95, 0.15], cell: [0.2, 0.35, 0.5].map((x) => [x, 0.8, 0.515]), text: [0, 1.15, 0.158, 2.2, 1.1] };
/** 吊车：小车的轴 trolley（吊臂原点起），吊钩的轴在小车下面 hook 米，钩底再往下 reach 米就碰到箱顶；lamp 臂头的灯；span 一节吊臂多长 */
export const CRANE_RIG = { trolley: [0, 2.7, 1.5], hook: -1.1, reach: 0.82, rope: -0.1, lamp: [0, 2.75, 3.1], span: 6.1 };
/** 六只箱子的漆：红、青、黄、蓝、绿、紫。箱号 1 起 */
export const PAINT = ['#e4573c', '#2fa3a6', '#eeb23a', '#4a78c4', '#6fae52', '#a565b8'];

// ---------------------------------------------------------------- 初稿
const drum = (k) => { k.add(cyl(0.33, 0.33, 0.96, 16, 0.03), '#2b62a0', 'paint', { y: 0.5 }); for (const y of [0.34, 0.66]) k.add(torus(0.335, 0.022, 4, 16), '#24548c', 'paint', { y, rx: H }); k.add(cyl(0.06, 0.06, 0.04, 8, 0), IRON, 'metal', { x: 0.16, y: 0.99 }); };
const bollard = (k) => { k.add(lathe([[0.22, 0], [0.2, 0.08], [0.13, 0.14], [0.13, 0.34], [0.24, 0.42], [0.2, 0.52], [0, 0.55]], 14, 0), '#33403f', 'metal'); for (const y of [0.2, 0.27]) k.add(torus(0.16, 0.035, 5, 14), ROPE, 'fabric', { y, rx: H }); };
const netpile = (k) => { k.add(deform(sphere(0.58, 14, 8), (p) => { p.y = Math.max(0, p.y) * (0.72 + 0.12 * Math.sin(p.x * 9) * Math.cos(p.z * 8)); }), '#3c5a2c', 'fabric'); for (const [x, y, z] of [[0.3, 0.3, 0.2], [-0.26, 0.34, 0.14], [0.02, 0.36, -0.2]]) k.add(sphere(0.09, 9, 7), '#ff8a2a', 'rubber', { x, y, z }); };
const boardDraft = (k) => { for (const s of [1, -1]) k.add(cyl(0.08, 0.08, 1.7, 9, 0.01), WOOD, 'wood', { x: s * 1.02, y: 0.85 }); k.add(box(2.4, 1.3, 0.14, 0.03), WOOD, 'wood', { y: 1.15 }); k.add(box(2.24, 1.14, 0.03, 0), '#1c4c3c', 'satin', { y: 1.15, z: 0.08 }); };
const cabDraft = (k) => { k.add(box(1.2, 0.16, 1, 0.03), '#1c4c3c', 'satin', { y: 0.08 }); k.add(box(1.1, 0.8, 0.92, 0.05), '#f9b508', 'paint', { y: 0.5 }); k.add(box(1.14, 0.08, 0.98, 0.03), '#f9b508', 'paint', { y: 0.93, rx: 0.12 }); k.add(cyl(0.12, 0.13, 0.08, 12, 0.01), '#ea2612', 'paint', { x: 0.28, y: 1.01, z: 0.1 }); };
const F = { drum: ['port_yard', drum], bollard: ['port_yard', bollard], netpile: ['port_yard', netpile], board: ['port_controls', boardDraft], cab: ['port_controls', cabDraft] };
export const MAKE = Object.fromEntries(Object.entries(F).map(([id, [job, draft]]) => [id, () => {
  const g = geoOf(job, id); if (!g) return piece('pt_' + id, draft); const o = new THREE.Group(), m = new THREE.Mesh(g, toyMat); m.castShadow = m.receiveShadow = true; m.name = o.name = 'port.' + id; o.add(m); return o;
}]));

// ---------------------------------------------------------------- 集装箱
const _c = new THREE.Color(), _t = new THREE.Color(), copy = (g) => { const q = g.clone(); q.userData = {}; return q; };
/** 近白的钢板按 PAINT 上漆：越白越听漆的，锈（偏橙的）留着 */
function paint(g, hex) {
  const q = copy(g), C = q.attributes.color; _t.set(hex); for (let i = 0; i < C.count; i++) { _c.fromBufferAttribute(C, i); const k = Math.min(1, Math.max(0, (_c.b / (_c.r + 1e-4) - 0.35) / 0.35)); C.setXYZ(i, _c.r * (1 - k + k * _t.r), _c.g * (1 - k + k * _t.g), _c.b * (1 - k + k * _t.b)); } return q;
}
const shellDraft = (k) => {
  for (const s of [1, -1]) { k.add(box(4.8, 2.2, 0.06, 0), '#f5ebe0', 'satin', { y: 1.15, z: s * 1.1 }); for (let i = 0; i < 8; i++) k.add(box(0.3, 1.9, 0.07, 0.02), '#fff8ee', 'satin', { x: -2.0 + i * 0.571, y: 1.15, z: s * 1.13 }); for (const x of [-2.36, 2.36]) k.add(box(0.18, 2.3, 0.18, 0.03), '#e7dace', 'satin', { x, y: 1.15, z: s * 1.06 }); }
  k.add(box(4.8, 0.08, 2.2, 0), '#f5ebe0', 'satin', { y: 2.26 }); k.add(box(1.4, 0.03, 1.4, 0.01), '#fff8ee', 'satin', { y: 2.3 }); k.add(box(4.8, 0.12, 2.2, 0), '#8a7a6a', 'wood', { y: 0.08 }); k.add(box(0.06, 2.2, 2.2, 0), '#f5ebe0', 'satin', { x: -2.38, y: 1.15 });
};
const doorDraft = (s) => (k) => { k.add(box(0.07, 2.02, 1.02, 0.02), '#f5ebe0', 'satin', { z: -s * 0.52 }); k.add(cyl(0.03, 0.03, 1.9, 7, 0), '#ded1c2', 'metal', { x: 0.06, z: -s * 0.8 }); k.add(box(0.05, 0.06, 0.34, 0.01), '#ded1c2', 'metal', { x: 0.09, z: -s * 0.66 }); };
/** 第 no 只箱子（1–6）的一块：'body' | 'doorL'（近处那扇，+Z）| 'doorR' */
export const boxGeo = (no, node = 'body') => cachedGeo(`pt_box${no}${node}`, () => { const g = geoOf('port_container', node) || cachedGeo('pt_box0' + node, node === 'body' ? shellDraft : doorDraft(node === 'doorL' ? 1 : -1)); return paint(g, PAINT[no - 1]); });

// ---------------------------------------------------------------- 吊车
const beam = (k) => { for (const s of [1, -1]) for (const y of [2.76, 3.3]) k.add(box(0.14, 0.14, 6.3, 0.03), '#fdc411', 'paint', { x: s * 0.62, y }); for (let i = 0; i < 7; i++) k.add(box(1.3, 0.1, 0.12, 0.02), '#fdc411', 'paint', { y: 3.3, z: -3 + i }); };
/** 龙门吊的大梁：n 节吊臂首尾相接，两头四条腿踩在前后两道墙头的轨上。原点在正中、吊臂自己的地面；north south 两头的墙头比原点低多少 */
const SLIM = 0.62; // 大梁收窄：定稿的梁有一米六宽，整条横在头顶太挡路
export const beamGeo = (n, north, south) => cachedGeo('pt_beam' + n, (k) => {
  const L = CRANE_RIG.span; for (let i = n - 1; i >= 0; i--) k.at({ z: (i - (n - 1) / 2) * L }, () => { if (!into(k, 'port_crane', { sx: SLIM })) k.at({ sx: SLIM }, () => beam(k)); });
  for (const [s, y] of [[-1, north], [1, south]]) k.at({ z: s * (n * L) / 2 }, () => {
    k.add(box(1.7, 0.44, 0.44, 0.06), '#e0a010', 'paint', { y: 2.56 }); for (const x of [-1, 1]) { k.add(tube([[x * 0.6, 2.5, 0], [x * 0.85, (2.5 + y) / 2, 0], [x * 0.95, y + 0.3, 0]], 0.11, 5, 7), '#fdc411', 'paint', NO); k.add(cyl(0.22, 0.22, 0.2, 12, 0.02), IRON, 'metal', { x: x * 0.95, y: y + 0.24, rx: H }); k.add(box(0.6, 0.3, 0.3, 0.05), '#e94c02', 'paint', { x: x * 0.95, y: y + 0.42 }); } k.add(box(1.65, 0.12, 0.12, 0.02), '#fdc411', 'paint', { y: (2.5 + y) / 2, ...NO });
  });
});
/** 大梁两头踩的轨，搭在墙头上。len 多长 */
export const railGeo = (len) => cachedGeo('pt_rail' + Math.round(len), (k) => { k.add(box(len, 0.1, 0.3, 0.02), IRON, 'metal', { y: 0.05 }); k.add(box(len, 0.1, 0.1, 0.01), '#8c979c', 'metal', { y: 0.13 }); });
export const trolleyGeo = () => geoOf('port_crane', 'trolley') || cachedGeo('pt_trolley', (k) => { k.add(box(0.8, 0.3, 0.7, 0.05), '#795b41', 'paint', { y: -0.1 }); });
export const hookGeo = () => geoOf('port_crane', 'hook') || cachedGeo('pt_hook', (k) => { k.add(box(0.8, 0.56, 0.6, 0.12), '#fdc411', 'paint', { y: 0.1 }); k.add(torus(0.26, 0.08, 7, 14, PI * 1.5), '#9e8d7f', 'metal', { y: -0.5 }); });
/** 四根吊索：从钩子斜拉到箱顶四角。原点在箱顶正中，往上 up 米收成一点 */
export const slingGeo = (up = 0.86) => cachedGeo('pt_sling', (k) => { for (const x of [1, -1]) for (const z of [1, -1]) k.add(tube([[0, up, 0], [x * 1.1, up * 0.44, z * 0.5], [x * 2.25, 0, z * 1.02]], 0.035, 3, 5), '#6a5a4a', 'metal', NO); });
export const ropeGeo = () => cachedGeo('pt_rope', (k) => { for (const x of [-0.12, 0.12]) k.add(cyl(0.028, 0.028, 1, 6, 0), '#4a4038', 'metal', { x, y: -0.5, ...NO }); }); // 一米长，往下拉
export const stickGeo = () => geoOf('port_controls', 'stick') || cachedGeo('pt_stick', (k) => { k.add(cyl(0.03, 0.03, 0.26, 8, 0), IRON, 'metal', { y: 0.13 }); k.add(sphere(0.1, 12, 9), '#2a2220', 'gloss', { y: 0.3 }); });
export const cellGeo = (on) => cachedGeo('pt_cell' + on, (k) => { k.add(box(0.11, 0.11, 0.03, 0.01), on ? '#7dff6a' : '#33261f', on ? 'glow' : 'satin', NO); });

// ---------------------------------------------------------------- 号码、轻重、圈：都做成实物，跟着全场合批走，不另外占绘制
const DIGIT = { 1: [[[-0.2, -0.32], [0.04, -0.5], [0.04, 0.5]], [[-0.22, 0.5], [0.3, 0.5]]], 2: [[[-0.3, -0.24], [-0.2, -0.43], [0.02, -0.51], [0.23, -0.42], [0.3, -0.22], [0.2, 0.02], [-0.3, 0.5], [0.33, 0.5]]], 3: [[[-0.28, -0.4], [0, -0.51], [0.24, -0.42], [0.29, -0.22], [0.16, -0.06], [-0.06, -0.02], [0.18, 0.04], [0.32, 0.24], [0.24, 0.43], [0, 0.51], [-0.3, 0.4]]], 4: [[[0.14, 0.51], [0.14, -0.5], [-0.34, 0.2], [0.36, 0.2]]], 5: [[[0.28, -0.5], [-0.22, -0.5], [-0.27, -0.06], [0.02, -0.12], [0.26, 0.04], [0.31, 0.24], [0.2, 0.44], [-0.04, 0.51], [-0.3, 0.4]]], 6: [[[0.24, -0.46], [0, -0.51], [-0.22, -0.34], [-0.32, 0.08], [-0.26, 0.38], [0, 0.51], [0.25, 0.4], [0.31, 0.18], [0.16, 0], [-0.08, -0.03], [-0.29, 0.12]]], '?': [[[-0.26, -0.28], [-0.16, -0.46], [0.06, -0.51], [0.26, -0.38], [0.26, -0.18], [0.06, 0], [0.02, 0.2]], [[0.02, 0.46], [0.021, 0.47]]] };
/** 一笔一笔描出来的字，平躺着，字头朝 −Z。w 笔画多粗 */
const stroke = (k, c, w, col, surf, t = 0.03) => { for (const L of DIGIT[c]) L.forEach(([x, z], i) => { k.add(cyl(w / 2, w / 2, t, 12, 0), col, surf, { x, y: t / 2, z, ...NO }); if (!i) return; const [a, b] = L[i - 1], dx = x - a, dz = z - b; k.add(box(Math.hypot(dx, dz), t, w, 0), col, surf, { x: (x + a) / 2, y: t / 2, z: (z + b) / 2, ry: -Math.atan2(dz, dx), ...NO }); }); };
/** 箱顶的白漆号码 */
export const digitGeo = (no) => cachedGeo('pt_no' + no, (k) => { k.add(cyl(0.68, 0.68, 0.02, 28, 0), '#241a22', 'satin', { y: 0.01, ...NO }); k.at({ y: 0.02, s: 0.92 }, () => stroke(k, no, 0.17, '#fff6e2', 'lit')); });
/** 轻重牌：立着的小黑牌，上面三道槽，亮几道就是多重。原点在牌子底边正中 */
export const badgeGeo = (w) => cachedGeo('pt_w' + w, (k) => { k.add(box(1.12, 1, 0.08, 0.1), '#241a22', 'satin', { y: 0.5, ...NO }); k.add(box(1.2, 1.08, 0.05, 0.12), '#ffd35a', 'lit', { y: 0.5, z: -0.03, ...NO }); for (let i = 0; i < 3; i++) k.add(box(0.8, 0.2, 0.05, 0.04), i < w ? '#ffb02e' : '#5a4a4e', i < w ? 'glow' : 'satin', { y: 0.2 + i * 0.3, z: 0.05, ...NO }); });
/** 没听清：红问号，立着 */
export const huhGeo = () => cachedGeo('pt_huh', (k) => k.at({ y: 0.7, rx: H, s: 1.15 }, () => stroke(k, '?', 0.24, '#ff4a34', 'glow', 0.1)));
/** 选中的那只：绕着箱脚一圈亮边，头上一个往下指的箭头 */
export const ringGeo = (col, w, d, t = 0.16) => cachedGeo(`pt_ring${col}${w}`, (k) => { for (const s of [1, -1]) { k.add(box(w + t, 0.05, t, 0), col, 'glow', { y: 0.05, z: (s * d) / 2, ...NO }); k.add(box(t, 0.05, d - t, 0), col, 'glow', { y: 0.05, x: (s * w) / 2, ...NO }); } });
export const arrowGeo = () => cachedGeo('pt_arrow', (k) => { k.add(cyl(0.5, 0.02, 0.6, 4, 0), '#ffd35a', 'glow', { y: 0.3, ry: PI / 4, ...NO }); k.add(box(0.34, 0.5, 0.34, 0.03), '#ffd35a', 'glow', { y: 0.82, ...NO }); });
/** 落箱区：地上一圈黄黑斜纹，一直画在那儿 */
export const padGeo = (w, d) => cachedGeo('pt_pad', (k) => { const n = Math.round(w / 0.5), m = Math.round(d / 0.5); for (const s of [1, -1]) { for (let i = 0; i < n; i++) k.add(box(w / n, 0.02, 0.24, 0), i % 2 ? '#221c20' : '#f4b62a', 'satin', { x: (i + 0.5) * (w / n) - w / 2, y: 0.025, z: (s * d) / 2, ...NO }); for (let i = 0; i < m; i++) k.add(box(0.24, 0.02, d / m, 0), i % 2 ? '#f4b62a' : '#221c20', 'satin', { x: (s * w) / 2, y: 0.026, z: (i + 0.5) * (d / m) - d / 2, ...NO }); } });

// ---------------------------------------------------------------- 箱子里的怪货
/** 一种货在箱口的样子：[几何, 摆几个, 怎么摆]。真货（金条、钱袋……）用现成的，不在这儿 */
const cargo = (node, draft) => () => geoOf('port_cargo', node) || cachedGeo('pt_c_' + node, draft);
const CANS = ['#d8452e', '#2f8f7a', '#e8a62a'];
const GAG = {
  tub: cargo('tub', (k) => { k.add(lathe([[0.2, 0.16], [0.62, 0.2], [0.72, 0.66], [0.78, 0.7], [0.66, 0.68], [0.5, 0.34], [0, 0.32]], 18, 0), '#fff8ee', 'gloss', { sz: 0.55 }); k.add(sphere(0.16, 10, 8), '#f7c229', 'rubber', { y: 0.74, z: 0.05 }); }),
  lion: cargo('lion', (k) => { k.add(box(0.8, 0.16, 0.86, 0.03), '#8a857e', 'matte', { y: 0.08 }); k.add(soft(0.56, 0.7, 0.6, 0.2), '#9a948c', 'matte', { y: 0.5 }); k.add(sphere(0.32, 12, 9), '#a29c94', 'matte', { y: 1, z: 0.12 }); k.add(box(0.46, 0.12, 0.06, 0.03), '#211d1c', 'gloss', { y: 1.04, z: 0.4 }); }),
  anvil: cargo('anvil', (k) => { k.add(box(0.5, 0.16, 0.36, 0.03), '#4c4644', 'metal', { y: 0.08 }); k.add(box(0.24, 0.2, 0.24, 0.03), '#4c4644', 'metal', { y: 0.24 }); k.add(box(0.8, 0.16, 0.32, 0.04), '#5a5350', 'metal', { y: 0.42 }); }),
  wig: cargo('wig', (k) => { k.add(cyl(0.14, 0.08, 0.3, 10, 0.02), '#ae5a2b', 'wood', { y: 0.15 }); k.add(sphere(0.16, 10, 8), '#c9864e', 'wood', { y: 0.42 }); for (let i = 0; i < 9; i++) k.add(sphere(0.12, 8, 6), '#e8af54', 'fur', { x: Math.cos(i * 0.7) * 0.15, y: 0.5 + (i % 3) * 0.08, z: Math.sin(i * 0.7) * 0.15 }); }),
  /** 一摞猫罐头：金字塔 */
  cat: () => cachedGeo('pt_c_cat', (k) => { for (const [x, y, z, c] of [[-0.24, 0, 0, 0], [0, 0, 0.02, 1], [0.24, 0, 0, 2], [-0.12, 1, 0, 2], [0.12, 1, 0.01, 0], [0, 2, 0, 1], [-0.12, 0, 0.21, 1], [0.12, 0, 0.22, 0], [0, 1, 0.12, 0]]) { k.add(cyl(0.115, 0.115, 0.17, 12, 0.012), CANS[c], 'gloss', { x, y: 0.09 + y * 0.18, z }); k.add(cyl(0.118, 0.118, 0.06, 12, 0), CREAM, 'satin', { x, y: 0.09 + y * 0.18, z, ...NO }); } }),
  /** 一捆旧报纸 */
  paper: () => cachedGeo('pt_c_paper', (k) => { for (const [x, z, r, n] of [[-0.24, 0, 0.1, 3], [0.26, 0.04, -0.12, 2]]) for (let i = 0; i < n; i++) k.at({ x, y: 0.1 + i * 0.2, z, ry: r + i * 0.09 }, () => { k.add(box(0.46, 0.18, 0.34, 0.015), i % 2 ? '#e6dcc4' : '#efe7d2', 'matte'); k.add(box(0.48, 0.02, 0.05, 0), '#a4602c', 'fabric', { y: 0.092, ...NO }); k.add(box(0.05, 0.19, 0.36, 0), '#a4602c', 'fabric', NO); for (const q of [-0.04, 0.04]) k.add(box(0.16, 0.006, 0.03, 0), '#5a5248', 'matte', { x: 0.14, y: 0.094, z: q * 2, ...NO }); }); }),
  /** 泡菜坛 */
  pickle: () => cachedGeo('pt_c_pickle', (k) => { for (const [x, z, s] of [[-0.25, 0, 1], [0.24, 0.05, 0.86]]) k.at({ x, z, s }, () => { k.add(lathe([[0, 0], [0.16, 0], [0.26, 0.2], [0.24, 0.42], [0.14, 0.52], [0.17, 0.56], [0, 0.56]], 14, 0), '#8a4a28', 'gloss'); k.add(cyl(0.19, 0.17, 0.08, 14, 0.01), '#c8442e', 'cloth', { y: 0.6 }); k.add(torus(0.155, 0.02, 4, 14), ROPE, 'fabric', { y: 0.545, rx: H, ...NO }); k.add(box(0.2, 0.16, 0.02, 0), CREAM, 'satin', { y: 0.28, z: 0.245, rx: -0.12, ...NO }); }); }),
  /** 一只气球，原点在绳头 */
  balloon: () => cachedGeo('pt_c_balloon', (k) => { k.add(deform(sphere(0.26, 14, 11), (p) => { if (p.y < 0) p.y *= 1.22; }), '#ffffff', 'gloss', { y: 0.92, ...NO }); k.add(cyl(0.045, 0.01, 0.07, 7, 0), '#ffffff', 'gloss', { y: 0.58, ...NO }); k.add(cyl(0.008, 0.008, 0.56, 4, 0), CREAM, 'satin', { y: 0.28, ...NO }); }),
  /** 一堆枕头 */
  pillow: () => cachedGeo('pt_c_pillow', (k) => { for (const [x, y, z, r, c] of [[-0.24, 0.12, 0, 0.2, '#fff6e4'], [0.27, 0.12, 0.03, -0.25, '#cfe6f2'], [0.02, 0.34, 0, 0.1, '#ffe2d2']]) { k.add(soft(0.58, 0.24, 0.42, 0.11, 2), c, 'fabric', { x, y, z, ry: r }); } }),
};
export const gagGeo = (id) => GAG[id]?.() || null;
/** 气球六种颜色：几何各存一份，好进合批 */
export const balloonGeo = (i) => cachedGeo('pt_balloon' + (i % PAINT.length), () => { const q = copy(gagGeo('balloon')), C = q.attributes.color; _t.set(PAINT[i % PAINT.length]); for (let n = 0; n < C.count; n++) C.setXYZ(n, C.getX(n) * _t.r, C.getY(n) * _t.g, C.getZ(n) * _t.b); return q; });
/** 顶在你头上的那顶假发：只留发卷，原点在头顶 */
export const wigGeo = () => cachedGeo('pt_wig', (k) => { for (let j = 0; j < 3; j++) for (let i = 0, n = 9 - j * 2; i < n; i++) { const a = (i / n) * PI * 2 + j * 0.3, r = 0.235 - j * 0.07; k.add(sphere(0.105, 8, 6), (i + j) % 2 ? '#f0bd5e' : '#e2a63f', 'fur', { x: Math.cos(a) * r, y: 0.02 + j * 0.115, z: Math.sin(a) * r - 0.02, ...NO }); } k.add(sphere(0.12, 8, 6), '#f0bd5e', 'fur', { y: 0.34, ...NO }); });

// ---------------------------------------------------------------- 纯金船锚
/** 船长室那只：和广场滑梯同一份锚，还没被小孩刷上红漆 */
export const anchorGeo = () => cachedGeo('pt_anchor', (k) => {
  const g = geoOf('port_anchor', 'anchor'); if (g) { const q = copy(g), C = q.attributes.color, P = q.attributes.pbr; _t.set('#f7b016'); for (let i = 0; i < C.count; i++) if (C.getX(i) > 0.2 && C.getY(i) < C.getX(i) * 0.3) { C.setXYZ(i, _t.r, _t.g, _t.b); P.setXYZ(i, 0.25, 0.9, 0); } return q; }
  k.add(torus(0.3, 0.09, 8, 18), AU, 'gold', { y: 2 }); k.add(cyl(0.12, 0.13, 1.5, 12, 0.02), AU, 'gold', { y: 1.05 }); k.add(cyl(0.09, 0.09, 1.3, 10, 0.02), AU, 'gold', { y: 1.6, rz: H }); k.add(torus(0.62, 0.14, 8, 18, PI), AU, 'gold', { y: 0.76, rz: PI }); for (const s of [1, -1]) k.add(cyl(0.24, 0.01, 0.4, 8, 0), AU, 'gold', { x: s * 0.64, y: 0.92 }); return undefined;
});
/** 镇店货：缩到抱得动的大小，原点脚底 */
export function goldAnchor() { const o = new THREE.Group(), m = new THREE.Mesh(anchorGeo(), toyMat); m.scale.setScalar(0.4); m.castShadow = m.receiveShadow = true; o.name = 'goldAnchor'; o.add(m); return o; }
