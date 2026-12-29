// 吞金印钞厂的东西：趴着的铁牛印钞机、大红停机钮、扳道杆、三卷纸、油墨桶、晾钞架、直通正门的传送带、扛大扳手的工头。
//   机器、纸卷、钮和杆、晾钞架、工头的头和衣服都有 GPT 定稿（art/gpt/mint_*、folk_butler_foreman），没有文件时用下面的初稿，节点名一样。
//   坐标：米，原点脚底正中，正面 +Z。会动的块单独给：机器 pressModel()、钮帽 knobGeo、杆子 armGeo、纸卷 rollGeo；底座那半截从 MAKE 走，焊进场景。
import * as THREE from 'three';
import { Kit, box, cachedGeo, capsule, cyl, detail, extrude, horn, rrect, soft, sphere, torus } from '../kit.js';
import { skin } from '../sculpt.js';
import { B, H, HY, PI, REST, arms, collar, eyes, humanHead, legs, torsoSurf, wTorso } from '../characterKit.js';
import { createCharacter } from '../characters.js';
import { geoOf, into } from '../gpt/index.js';
import { neighbour, specialBody, carriedGeo } from '../neighbours.js';
import { toyMat } from '../materials.js';
import { toyTier } from '../toyShader.js';
import { brick, junk } from '../bricks.js';

const IRON = '#176a5c', IRON2 = '#0f4c44', AU = '#ffb92a', RED = '#e8301f', BLK = '#241f22', PAPER = '#d9f2c8', CREAM = '#fff3d8', STEEL = '#9fb0b4', WOOD = '#a8713e', WOOD2 = '#7a4a2a';
const mesh = (g, cast = true) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = cast; m.receiveShadow = true; return m; };

// ---------------------------------------------------------------- 印钞机
/** 几处要紧的地方，量定稿量出来的：dial 表盘正中（指针绕它转），button 机身上的红钮，steam 烟囱口，out 出钞盘的外沿，head 牛头绕哪一点点 */
export const PRESS_AT = { dial: [1.07, 1.39, 0.88], button: [1.07, 0.75, 0.93], steam: [-1.18, 2.62, 0], out: [2.12, 0.6, 0], head: [-1.7, 1.5, 0], size: [4.2, 2.6, 2] };
const DRAFT = {
  body(k) {
    k.add(soft(3.5, 1.3, 1.7, 0.22, 3), IRON, 'paint', { y: 1.12 }); k.add(box(3.7, 0.34, 1.85, 0.08), IRON2, 'paint', { y: 0.46 }); for (const x of [-1.5, 1.15]) for (const z of [-0.6, 0.6]) k.add(cyl(0.3, 0.22, 0.28, 12, 0.04), AU, 'gold', { x, y: 0.14, z });
    k.add(cyl(0.3, 0.24, 0.7, 16, 0.03), BLK, 'satin', { x: -1.18, y: 2.1 }); k.add(torus(0.28, 0.09, 8, 18), AU, 'gold', { x: -1.18, y: 2.5, rx: H }); k.add(cyl(0.36, 0.36, 0.1, 22, 0.02), AU, 'gold', { x: 1.07, y: 1.39, z: 0.86, rx: H }); k.add(cyl(0.29, 0.29, 0.02, 22, 0), CREAM, 'satin', { x: 1.07, y: 1.39, z: 0.92, rx: H, ao: 0 });
    k.add(cyl(0.21, 0.23, 0.08, 16, 0.02), AU, 'gold', { x: 1.07, y: 0.75, z: 0.88, rx: H }); k.add(sphere(0.17, 14, 9), RED, 'gloss', { x: 1.07, y: 0.75, z: 0.92, sz: 0.6 }); k.add(box(0.6, 0.14, 0.95, 0.04), AU, 'gold', { x: 1.8, y: 0.62 }); k.add(box(0.42, 0.26, 0.7, 0.02), '#8ed79a', 'satin', { x: 1.78, y: 0.83 });
  },
  head(k) {
    k.at({ x: 0.45, y: -0.05, z: 0.55 }, () => { k.add(sphere(0.52, 18, 13), AU, 'gold', { sy: 0.95, sz: 0.72 }); k.add(sphere(0.28, 14, 9), '#ffd46a', 'gold', { y: -0.26, z: 0.24, sx: 1.15, sy: 0.75 }); k.add(torus(0.17, 0.035, 7, 18), '#ffd977', 'gold', { y: -0.42, z: 0.44 }); for (const s of [1, -1]) { k.add(sphere(0.1, 10, 8), CREAM, 'gloss', { x: 0.2 * s, y: 0.08, z: 0.31, sz: 0.6 }); k.add(sphere(0.055, 8, 6), BLK, 'gloss', { x: 0.19 * s, y: 0.07, z: 0.37 }); k.add(horn([[0.36 * s, 0.32, -0.05], [0.62 * s, 0.5, -0.05], [0.6 * s, 0.82, -0.02]], 0.12, 0.02, 7, 7), CREAM, 'satin'); k.add(box(0.26, 0.07, 0.1, 0.02), AU, 'gold', { x: 0.2 * s, y: 0.24, z: 0.32, rz: -0.35 * s }); } });
  },
  needle(k) { k.add(box(0.05, 0.27, 0.02, 0.005), RED, 'gloss', { x: 0.075, y: 0.075, rz: -PI / 4 }); k.add(cyl(0.05, 0.05, 0.04, 12, 0), RED, 'gloss', { rx: H }); },
  roller(k) { k.add(box(0.4, 0.05, 1.1, 0.01), PAPER, 'satin', { y: 0.86 }); k.add(box(0.4, 0.75, 0.05, 0.01), PAPER, 'satin', { y: 0.5, z: 0.6 }); k.add(cyl(0.22, 0.22, 0.46, 16, 0.02), AU, 'gold', { y: 0.02, z: 0.52, rz: H }); },
};
const part = (id, node, key, fn) => geoOf(id, node) || cachedGeo('mint_' + key, fn);
/** 印钞机。needle 绕自己的原点转（0 = 定稿画的那个角度，往右上 45°）；rollers 三条纸带，一上一下地压；head 牛头 */
export function pressModel() {
  const root = new THREE.Group(), g = geoOf('mint_press'), A = PRESS_AT; root.name = 'press'; const body = mesh(g || cachedGeo('mint_body', DRAFT.body)); root.add(body);
  const head = mesh(part('mint_press', 'head', 'head', DRAFT.head)); head.position.set(...A.head); root.add(head);
  const needle = new THREE.Group(), n = mesh(part('mint_press', 'needle', 'needle', DRAFT.needle), false); if (g) n.position.set(1.5 - A.dial[0], 1.7 - A.dial[1], 1 - A.dial[2]); needle.position.set(...A.dial); needle.add(n); root.add(needle);
  const rollers = [[-0.9, 1.35, 0], [0.1, 1.35, 0], [1, 1.2, 0]].map((p, i) => { const m = mesh(part('mint_press', 'roller' + (i + 1), 'roller', DRAFT.roller), false); m.position.set(...(g ? p : [-0.47 + i * 0.47, 1, 0])); m.userData.y = m.position.y; root.add(m); return m; });
  return { root, body, head, needle, rollers };
}
/** 整台拼进一个合并器，不会动：广场上退休的那台用 */
export function pressInto(k) {
  if (!geoOf('mint_press')) { const g = (key, x, y, z) => k.at({ x, y, z }, () => DRAFT[key](k)); DRAFT.body(k); g('head', ...PRESS_AT.head); g('needle', ...PRESS_AT.dial); for (let i = 0; i < 3; i++) g('roller', -0.47 + i * 0.47, 1, 0); return; }
  for (const [node, x, y, z] of [['body', 0, 0, 0], ['head', ...PRESS_AT.head], ['needle', 1.5, 1.7, 1], ['roller1', -0.9, 1.35, 0], ['roller2', 0.1, 1.35, 0], ['roller3', 1, 1.2, 0]]) into(k, 'mint_press', { node, x, y, z });
}
/** 表盘上那一段红区，贴在表面前面一点，原点是表盘正中：指针过了右边就进红区 */
export const zoneGeo = () => cachedGeo('mint_zone', (k) => { k.add(torus(0.235, 0.028, 4, 12, 1.25), '#ff3a24', 'gloss', { rz: -PI / 2 - 0.1, sz: 0.4, ao: 0 }); k.add(torus(0.235, 0.028, 4, 12, 1.25), '#4fc46a', 'gloss', { rz: PI / 2 + 0.45, sz: 0.4, ao: 0 }); });
/** 亮起来的红钮：罩在原来那颗外面，闪的时候才画。big 大红停机钮的帽子，不然是机身上那颗 */
export const glowGeo = (big) => cachedGeo('mint_glow' + (big ? 1 : 0), (k) => (big ? k.add(sphere(0.345, 18, 10), '#ff3b22', 'hot', { y: -0.06, sy: 0.5, ao: 0 }) : k.add(sphere(0.2, 14, 9), '#ff3b22', 'hot', { sz: 0.55, ao: 0 })));

// ---------------------------------------------------------------- 钮、杆、纸卷
/** 大红停机钮的帽子，原点离地 KNOB_Y，按下去往下沉 */
export const KNOB_Y = 1;
export const knobGeo = () => part('mint_controls', 'knob', 'knob', (k) => { k.add(cyl(0.2, 0.2, 0.16, 16, 0), '#9c1a10', 'satin', { y: -0.14 }); k.add(sphere(0.33, 18, 10), RED, 'gloss', { y: -0.06, sy: 0.48 }); });
/** 扳道杆，原点离地 ARM_Y：绕 x 转，往前（朝机器）是送出来，往后是倒回去 */
export const ARM_Y = 0.25;
export const armGeo = () => part('mint_controls', 'arm', 'arm', (k) => { k.add(cyl(0.035, 0.035, 0.62, 10, 0), STEEL, 'metal', { y: 0.35 }); k.add(sphere(0.115, 12, 9), '#7f9c22', 'gloss', { y: 0.72 }); });
/** 一卷白纸，立着；core 用完以后剩下的纸筒和木托 */
export const rollGeo = () => part('mint_paper', 'roll', 'roll', (k) => { k.add(cyl(0.54, 0.54, 0.98, 26, 0.03), CREAM, 'matte', { y: 0.6 }); k.add(cyl(0.12, 0.12, 0.02, 12, 0), WOOD2, 'wood', { y: 1.1 }); });
export const coreGeo = () => cachedGeo('mint_core', (k) => { k.add(box(1.02, 0.1, 1.02, 0.02), WOOD, 'wood', { y: 0.05 }); for (const s of [1, -1]) k.add(box(1.06, 0.05, 0.18, 0.01), WOOD2, 'wood', { y: 0.12, z: s * 0.34 }); k.add(cyl(0.13, 0.13, 0.96, 14, 0.01), '#c89a62', 'satin', { y: 0.6 }); k.add(cyl(0.085, 0.085, 0.02, 12, 0), BLK, 'matte', { y: 1.085, ao: 0 }); });

const F = {
  stopbtn: ['mint_controls', 'stopbtn', (k) => { k.add(cyl(0.32, 0.29, 0.66, 18, 0.03), '#e0a21f', 'paint', { y: 0.35 }); for (let i = 0; i < 4; i++) k.add(box(0.1, 0.62, 0.02, 0), BLK, 'paint', { x: Math.sin(i * 1.57 + 0.4) * 0.3, y: 0.35, z: Math.cos(i * 1.57 + 0.4) * 0.3, ry: i * 1.57 + 0.4, rz: 0.5, ao: 0 }); k.add(torus(0.3, 0.05, 7, 20), STEEL, 'metal', { y: 0.7, rx: H }); }],
  lever: ['mint_controls', 'lever', (k) => { k.add(box(0.48, 0.28, 0.44, 0.05), IRON2, 'paint', { y: 0.14 }); k.add(cyl(0.08, 0.08, 0.32, 12, 0.01), STEEL, 'metal', { y: 0.28, rz: H }); k.add(box(0.09, 0.02, 0.36, 0), BLK, 'rubber', { y: 0.29, ao: 0 }); }],
  inkvat: ['mint_paper', 'vat', (k) => { k.add(cyl(0.5, 0.46, 1, 20, 0.04), STEEL, 'metal', { y: 0.52 }); for (const y of [0.24, 0.8]) k.add(torus(0.49, 0.035, 6, 22), '#6d7c80', 'metal', { y, rx: H }); k.add(cyl(0.45, 0.45, 0.03, 20, 0), '#1f7a4a', 'gloss', { y: 1.02, ao: 0 }); k.add(cyl(0.03, 0.03, 0.7, 8, 0), WOOD, 'wood', { x: 0.2, y: 1.12, rz: -0.35 }); }],
};
/** 晾钞架：两根立柱几根绳，挂着还没裁开的大张钞票 */
const drying = (k) => { for (const s of [1, -1]) { k.add(box(0.07, 1.5, 0.07, 0.01), WOOD, 'wood', { x: s * 0.96, y: 0.75 }); k.add(box(0.09, 0.07, 0.56, 0.01), WOOD2, 'wood', { x: s * 0.96, y: 0.04 }); } k.add(box(2, 0.06, 0.06, 0.01), WOOD, 'wood', { y: 1.45 }); for (let i = 0; i < 3; i++) { const x = -0.6 + i * 0.6; k.add(box(0.5, 1.08, 0.015, 0), PAPER, 'satin', { x, y: 0.86, rx: 0.05 }); for (let j = 0; j < 4; j++) k.add(box(0.4, 0.18, 0.02, 0), '#7fc98a', 'satin', { x, y: 0.5 + j * 0.25, z: 0.02 - j * 0.012, rx: 0.05, ao: 0 }); } };
const put = (g, name) => { const o = new THREE.Group(), m = mesh(g); m.name = o.name = name; o.add(m); return o; };
export const MAKE = Object.fromEntries(Object.entries(F).map(([id, [job, node, draft]]) => [id, () => put(part(job, node, id, draft), 'mint_' + id)]));
MAKE.roll = () => put(coreGeo(), 'mint_roll'); // 只有木托和纸筒，纸由 heist/mods/place/mintView.js 摆：越印越瘦
MAKE.drying = () => { const g = geoOf('mint_drying'); if (!g) return put(cachedGeo('mint_dry', drying), 'mint_drying'); const o = put(g, 'mint_drying'), n = mesh(geoOf('mint_drying', 'notes')); n.position.y = 1.4; o.add(n); return o; };
/** 不管有没有定稿，都做一份初稿：测试和陈列室用 */
export const drafts = () => ({ ...Object.fromEntries(Object.entries(F).map(([id, [, , d]]) => [id, cachedGeo('mint_d_' + id, d)])), drying: cachedGeo('mint_dry', drying), ...Object.fromEntries(Object.entries(DRAFT).map(([id, d]) => [id, cachedGeo('mint_d_' + id, d)])) });
/** 钞砖、花票各一块，给实例池用 */
export const brickGeo = () => cachedGeo('mint_brick', (k) => { k.ao = 0.2; brick(k); });
export const junkGeo = () => cachedGeo('mint_junk', (k) => { k.ao = 0.24; junk(k); });

// ---------------------------------------------------------------- 传送带
/** 直带子半宽、带面多高；滑道半宽 */
export const BELT = { half: 0.66, top: 0.05, rail: 0.75, slide: 0.31 };
/** 滑道的中线：从出钞盘往外，绕半圈下到直带子上。原点在直带子起点，−Z 朝正门；tray 是出钞盘外沿 [x, y, z] */
export const slidePts = ([x, y, z]) => [[x - 0.3, y - 0.02, z], [x + 0.28, y - 0.03, z - 0.02], [x + 0.72, y - 0.11, z - 0.42], [x + 0.72, y - 0.22, z - 1.05], [x + 0.24, y - 0.34, z - 1.62], [x - 0.62, y - 0.45, z - 2.02], [x - 1.4, BELT.top + 0.05, z - 2.24]];
/** 两边的护栏、两头的滚筒、滑道的边和撑脚。len 直带子多长，curve 滑道中线（CatmullRomCurve3） */
export function beltRails(len, curve) {
  const k = new Kit({ ao: 0.12 }), R = BELT.rail, n = Math.round(len / 1.15), step = len / n;
  for (const s of [1, -1]) { k.add(box(0.13, 0.1, len + 0.1, 0.015), '#3b4644', 'metal', { x: s * R, y: 0.05, z: -len / 2 }); for (let i = 0; i < n; i++) if (i & 1 || i === n - 1) k.add(box(0.08, 0.012, step * 0.5, 0), AU, 'satin', { x: s * R, y: 0.104, z: -(i + 0.5) * step, ao: 0 }); }
  for (const z of [0.02, -len - 0.02]) k.add(cyl(0.07, 0.07, R * 2 - 0.1, 14, 0.01), STEEL, 'chrome', { y: 0.045, z, rz: H });
  const N = 22, p = new THREE.Vector3(), t = new THREE.Vector3(), side = [[], []]; for (let i = 0; i <= N; i++) { curve.getPoint(i / N, p); curve.getTangent(i / N, t); const l = Math.hypot(t.x, t.z) || 1; [1, -1].forEach((s, j) => side[j].push([p.x + (t.z / l) * s * (BELT.slide + 0.035), p.y + 0.035, p.z - (t.x / l) * s * (BELT.slide + 0.035)])); }
  const wall = (pts) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b, c] = pts[i], [d, e, f] = pts[i + 1], l = Math.hypot(d - a, f - c); if (Math.abs((a + d) / 2) < R && (c + f) / 2 < 0.02) continue; k.add(box(0.05, 0.12, l + 0.03, 0.01), AU, 'gold', { x: (a + d) / 2, y: (b + e) / 2, z: (c + f) / 2, order: 'YXZ', ry: Math.atan2(d - a, f - c), rx: -Math.atan2(e - b, l) }); } }; side.forEach(wall);
  for (const u of [0.2, 0.42, 0.64]) { curve.getPoint(u, p); if (p.y > 0.14) { k.add(cyl(0.05, 0.06, p.y - 0.03, 8, 0), STEEL, 'metal', { x: p.x, y: (p.y - 0.03) / 2, z: p.z }); k.add(cyl(0.13, 0.13, 0.04, 10, 0), '#3b4644', 'metal', { x: p.x, y: 0.02, z: p.z }); } }
  return k.geometry();
}

// ---------------------------------------------------------------- 工头
const SLEEVE = '#e9d9b4', JEAN = '#3a5f86', GLOVE = '#c98a3e';
function manBody(k) {
  legs(k, { pants: JEAN, surf: 'cloth', r: 0.098, flare: 0.24, bulk: 1.1, shoeOpt: { col: '#6b3f22', sole: '#2a1d1a', trim: '#2a1d1a', dress: true } }); arms(k, { sleeve: SLEEVE, surf: 'cloth', glove: GLOVE, cuff: SLEEVE, r: 0.086, handSize: 1.05 });
  const S = torsoSurf({ w: 0.46, d: 0.32, belly: 0.1, waist: 1.04 }); skin(k, S, JEAN, 'cloth', { na: 22, nv: 10, bone: wTorso, zones: [{ v: [S.vy(0.93), 1], c: SLEEVE }] }); collar(k, SLEEVE, { r: 0.12, t: 0.036, y: 1.05 });
}
/** 没有定稿时的头：黄安全帽、护目镜、八字胡 */
const manHead = (k) => { const M = humanHead(k, '#efb083', { jaw: 0.1, rosy: '#e08a66' }); eyes(k, M, { a: 0.36, el: 0.02 }); k.add(sphere(0.33, 18, 9), '#ffc21f', 'gloss', { y: HY + 0.12, sy: 0.78, bone: B.head }); k.add(cyl(0.4, 0.4, 0.035, 20, 0.01), '#ffc21f', 'gloss', { y: HY + 0.09, z: 0.05, bone: B.head }); for (const s of [1, -1]) k.add(capsule(0.035, 0.12, 3, 7), '#5b3414', 'fur', { x: 0.08 * s, y: HY - 0.12, z: 0.29, rz: 1.2 * s, bone: B.head }); };
/** 大扳手，原点在握把中间，竖着 */
const spanner = (k) => { k.add(box(0.075, 0.5, 0.045, 0.012), RED, 'paint', { y: 0.02 }); k.add(extrude(rrect(0.2, 0.2, 0.05, 3), 0.05, 0.01), RED, 'paint', { y: 0.34, z: -0.025 }); k.add(box(0.08, 0.14, 0.07, 0), BLK, 'matte', { y: 0.42 }); };
const LOD = [{ e: 0.012, k: 0.7, lite: 2 }, { e: 0.007, k: 0.85, lite: 1 }, { e: 0, k: 1, lite: 0 }], built = new Map();
const manGeo = (own) => { const q = toyTier.lod >= 1 ? 2 : toyTier.lod > 0.6 ? 1 : 0, id = q + (own ? 'h' : ''); let g = built.get(id); if (!g) { const k = new Kit({ ao: 0.22 }); k.si = []; k.sw = []; Object.assign(detail, LOD[q]); try { manBody(k); if (own) manHead(k); } finally { Object.assign(detail, { e: 0, k: 1, lite: 0 }); } built.set(id, (g = k.geometry())); } return g.clone(); };
/** 定稿里的一块：缩一缩、挪一挪，出一份新的（原件是共用的） */
const moved = (key, g, s, x, y, z) => cachedGeo('mint_f_' + key, () => { const q = g.clone(), P = q.attributes.position; q.userData = {}; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * s + x, P.getY(i) * s + y, P.getZ(i) * s + z); q.boundingBox = q.boundingSphere = null; q.computeBoundingSphere(); return q; });
/** 扳道杆时两手的样子：使劲往后拽；平时一只手拎着扳手 */
export const FORE = { pull: { L: [1.25, 0.1, 0.5, 0], R: [1.25, 0.1, 0.5, 0], lean: -0.22, headX: 0.1 }, hold: { L: [0.1, 0.06, 0.25, 0], R: [0.35, 0.1, 0.9, 0], lean: 0, headX: 0 }, shake: { L: [2.5, 0.3, 0.7, 0], R: [0.35, 0.1, 0.9, 0], lean: 0.1, headX: -0.1 } };
/** 工头：{ root, mesh, anchors, animate }，和别的保安一个接口。pose 换姿势（FORE 里的） */
export function makeForeman() {
  const fresh = neighbour('foreman'), head = !fresh && geoOf('folk_butler_foreman', 'head2'), ch = createCharacter({ kind: 'civ' }), old = ch.mesh.geometry, g = fresh ? specialBody('foreman', toyTier.lod > 0.6) : manGeo(!head); ch.mesh.geometry = g; ch.mesh.traverse((o) => { if (o !== ch.mesh && o.geometry === old) o.geometry = g; }); g.addEventListener('dispose', () => ch.mesh.skeleton.dispose());
  ch.body.scale.set(1.06, 1, 1.06); const root = new THREE.Group(), bones = ch.mesh.skeleton.bones; root.name = 'foreman'; root.add(ch.root); const hang = (b, geo, x = 0, y = 0, z = 0) => { const m = mesh(geo); m.position.set(x, y, z); bones[b].add(m); return m; };
  if (head) { hang(B.head, moved('head', head, 0.86, -0.045, 1.07 - REST[B.head][1] + 0.11, -0.03)); hang(B.chest, moved('torso', geoOf('folk_butler_foreman', 'torso2'), 0.98, -0.1, 0.24, -0.09)); }
  const tool = hang(B.handR, fresh ? carriedGeo('foreman', 'nloose') : geoOf('folk_butler_foreman', 'hand2') ? moved('hand', geoOf('folk_butler_foreman', 'hand2'), 1, 0.07, 0.12, 0.28) : cachedGeo('mint_spanner', spanner), 0, -0.05, 0.03); tool.rotation.x = 1.2; if (fresh) tool.castShadow = false;
  const me = { ...ch, root, bones, pose: null, height: 1.78, animate(dt, st) { ch.animate(dt, st.stun || (st.action || 'none') !== 'none' ? st : { ...st, pose: me.pose || (st.speed > 0.4 ? null : FORE.hold), rate: 10 }); } }; me.animate(0.001, {}); return me;
}
