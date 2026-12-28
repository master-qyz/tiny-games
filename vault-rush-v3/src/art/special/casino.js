// 吞金乐宫的家具：圆沙发、吧台、酒瓶架、戏服架、化妆镜、小圆桌、落地射灯。占地见 data/maps/special.js 的 NEW_FURN，摆在哪也在那张图里。
//   有 GPT 定稿的（art/gpt/casino_sofa、casino_lounge、casino_smalls）直接用，没有的用下面的初稿。戏服架和化妆镜一直用初稿：casino_backstage 第一版虎头是碎片、衣服连成方块，不如初稿，等重做。
//   坐标：米，原点脚底正中，正面 +Z。会动的老虎在 art/tiger.js，不在这儿。
import * as THREE from 'three';
import { box, capsule, cyl, extrude, horn, lathe, rrect, soft, sphere, torus, tube } from '../kit.js';
import { piece } from '../furnKit.js';
import { geoOf } from '../gpt/index.js';
import { toyMat } from '../materials.js';

const PI = Math.PI, H = PI / 2, WOOD = '#5a2418', DWOOD = '#3a1610', AU = '#ffc23a', AU2 = '#ffd977', RED = '#b01a28', CREAM = '#fff0d2', OR = '#ff7d12', BLK = '#231a20', CHROME = '#dfe6e8';

// ---------------------------------------------------------------- 定稿
const off = new Map();
/** 停电的晚上：灯、背光、灯泡全灭（发光的面调暗，不再自己亮）。几何是共用的，所以另存一份 */
function unlit(key, g) {
  let q = off.get(key); if (q) return q; q = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); const C = g.attributes.color.clone(), P = g.attributes.pbr.clone();
  for (let i = 0; i < P.count; i++) if (P.getZ(i) > 0) { P.setXYZ(i, 0.58, 0, 0); C.setXYZ(i, C.getX(i) * 0.3, C.getY(i) * 0.3, C.getZ(i) * 0.34); } q.setAttribute('color', C); q.setAttribute('pbr', P); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; q.userData.shared = true; off.set(key, q); return q;
}
/** 一件：有定稿用定稿，没有就 null */
function done(id, node, dark) {
  let g = geoOf(id, node); if (!g) return null; if (dark) g = unlit(id + node, g);
  const o = new THREE.Group(), m = new THREE.Mesh(g, toyMat); m.castShadow = m.receiveShadow = true; m.name = o.name = id + '.' + node; o.add(m); return o;
}

// ---------------------------------------------------------------- 初稿
const rsofa = (k) => {
  k.add(cyl(1.24, 1.2, 0.14, 24, 0.02), DWOOD, 'polished', { y: 0.07 }); k.add(torus(1.25, 0.03, 4, 24), AU, 'gold', { y: 0.15, rx: H }); k.add(lathe([[0, 0.14], [1.24, 0.14], [1.3, 0.24], [1.28, 0.4], [1.16, 0.47], [0.5, 0.43], [0, 0.43]], 24, 0), RED, 'velvet');
  for (let i = 0; i < 10; i++) { const a = (i * PI) / 5; k.add(sphere(0.035, 6, 4), AU, 'gold', { x: Math.sin(a) * 0.95, y: 0.45, z: Math.cos(a) * 0.95, ao: 0 }); }
  k.add(cyl(0.42, 0.34, 0.44, 18, 0.05), '#c22434', 'velvet', { y: 0.64 }); k.add(torus(0.34, 0.03, 4, 18), AU, 'gold', { y: 0.86, rx: H });
  k.add(sphere(0.14, 10, 8), AU, 'gold', { y: 0.98 }); k.add(sphere(0.12, 10, 8), AU, 'gold', { y: 1.13, z: 0.03, rz: 0.2 }); for (const q of [1, -1]) k.add(sphere(0.04, 7, 5), AU2, 'gold', { x: q * 0.08, y: 1.22 }); k.add(cyl(0.06, 0.06, 0.02, 10, 0), AU2, 'gold', { y: 1.09, z: 0.16, rx: H });
};
const bar = (k) => {
  k.add(box(1.9, 0.12, 0.56, 0.015), DWOOD, 'polished', { y: 0.06 }); k.add(box(1.9, 0.86, 0.5, 0.02), WOOD, 'polished', { y: 0.53 }); k.add(box(2, 0.1, 0.7, 0.04), '#7d3a22', 'polished', { y: 1 });
  for (const x of [-0.62, 0, 0.62]) { k.add(soft(0.56, 0.62, 0.09, 0.04, 2), RED, 'leather', { x, y: 0.56, z: 0.25 }); k.add(sphere(0.03, 6, 5), AU, 'gold', { x, y: 0.56, z: 0.3, ao: 0 }); }
  k.add(cyl(0.028, 0.028, 1.8, 7, 0), AU, 'gold', { y: 0.2, z: 0.32, rz: H }); for (const x of [-0.8, 0, 0.8]) k.add(sphere(0.045, 7, 5), AU, 'gold', { x, y: 0.2, z: 0.32 });
  for (const [x, c] of [[-0.66, '#cfe8c0'], [-0.46, '#ffcf8a'], [-0.27, '#bfe0f0']]) k.add(cyl(0.055, 0.07, 0.15, 9, 0), c, 'glassy', { x, y: 1.125, z: 0.05 }); k.add(lathe([[0, 0], [0.12, 0], [0.12, 0.03], [0.1, 0.08], [0.05, 0.13], [0, 0.14]], 10, 0), AU, 'gold', { x: 0.55, y: 1.05, z: 0.05 }); k.add(sphere(0.024, 6, 5), AU2, 'gold', { x: 0.55, y: 1.2, z: 0.05 });
};
const bottles = (k) => {
  k.add(box(1.8, 0.14, 0.45, 0.02), DWOOD, 'polished', { y: 0.07 }); k.add(box(1.8, 0.16, 0.45, 0.03), WOOD, 'polished', { y: 1.72 }); k.add(box(1.7, 1.5, 0.05, 0), '#ffb648', 'lit', { y: 0.9, z: -0.19 }); for (const s of [1, -1]) k.add(box(0.1, 1.52, 0.42, 0.02), AU, 'gold', { x: s * 0.84, y: 0.9 });
  const C = ['#2a6e2a', '#b81c28', '#ffc04a', '#2f70a0']; for (let j = 0; j < 3; j++) { const y = 0.2 + j * 0.5; k.add(box(1.6, 0.04, 0.38, 0), AU, 'gold', { y }); for (let i = 0; i < 6; i++) { const x = -0.65 + i * 0.26; k.add(lathe([[0, 0], [0.095, 0], [0.1, 0.18], [0.04, 0.25], [0.035, 0.32], [0, 0.32]], 8, 0), C[(i + j) % 4], 'gloss', { x, y: y + 0.02, z: 0.03 }); k.add(sphere(0.045, 6, 4), AU2, 'gold', { x, y: y + 0.36, z: 0.03 }); } }
};
/** 一件亮片外套：肩、身子、两只袖子、领口 */
const jacket = (k, x, z, col, trim) => k.at({ x, z }, () => { k.add(extrude([[-0.3, 0], [0.3, 0], [0.25, 0.52], [0.1, 0.62], [-0.1, 0.62], [-0.25, 0.52]], 0.2, 0.05), col, 'gloss', { y: 0.62, z: -0.1 }); for (const s of [1, -1]) k.add(horn([[s * 0.24, 1.16, 0], [s * 0.36, 0.9, 0.05], [s * 0.34, 0.66, 0.08]], 0.09, 0.075, 4, 7), col, 'gloss'); k.add(box(0.05, 0.5, 0.03, 0), trim, 'gold', { y: 0.9, z: 0.13 }); k.add(torus(0.06, 0.014, 4, 8, PI), CHROME, 'chrome', { y: 1.28 }); });
/** 备用的老虎头套，搁在架子顶上，一脸吃惊 */
const mask = (k, x, y, z, s = 1) => k.at({ x, y, z, s }, () => {
  k.add(sphere(0.24, 14, 9), OR, 'paint', { sy: 0.84 }); for (const q of [1, -1]) { k.add(sphere(0.075, 8, 6), OR, 'paint', { x: q * 0.17, y: 0.17 }); k.add(sphere(0.06, 8, 6), '#fffbe8', 'gloss', { x: q * 0.09, y: 0.04, z: 0.2, sz: 0.5, ao: 0 }); k.add(sphere(0.028, 7, 5), BLK, 'gloss', { x: q * 0.09, y: 0.04, z: 0.232, sz: 0.5, ao: 0 }); k.add(sphere(0.07, 8, 6), CREAM, 'paint', { x: q * 0.055, y: -0.06, z: 0.19, sy: 0.75, sz: 0.7 }); k.add(box(0.14, 0.025, 0.02, 0), BLK, 'paint', { x: q * 0.2, y: -0.01, z: 0.12, ry: q * 1.1, ao: 0 }); }
  for (const [d, w] of [[0.02, 0.16], [0.07, 0.12]]) k.add(box(w, 0.02, 0.03, 0), BLK, 'paint', { y: 0.15 + d, z: 0.15 - d * 0.6, rx: -0.8, ao: 0 }); k.add(sphere(0.03, 7, 5), '#e8354a', 'gloss', { y: -0.02, z: 0.245, ao: 0 }); k.add(sphere(0.045, 8, 6), '#6a1018', 'matte', { y: -0.12, z: 0.19, sz: 0.5, ao: 0 });
});
/** 羽毛围巾 */
const boa = (k, pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); for (let i = 0; i <= 8; i++) { const p = c.getPoint(i / 8); k.add(sphere(0.085, 6, 4), i & 1 ? '#ff8ab8' : '#ff6aa4', 'cloth', { x: p.x, y: p.y, z: p.z }); } };
const rack = (k) => {
  for (const s of [1, -1]) { k.add(cyl(0.03, 0.03, 1.3, 8, 0), CHROME, 'chrome', { x: s * 0.74, y: 0.72 }); k.add(box(0.07, 0.06, 0.56, 0.015), CHROME, 'chrome', { x: s * 0.74, y: 0.12 }); for (const z of [0.24, -0.24]) k.add(cyl(0.06, 0.06, 0.05, 8, 0), BLK, 'rubber', { x: s * 0.74, y: 0.06, z, rz: H }); }
  k.add(cyl(0.028, 0.028, 1.5, 8, 0), CHROME, 'chrome', { y: 1.32, rz: H }); k.add(box(1.56, 0.05, 0.5, 0.012), '#8a5230', 'wood', { y: 1.38 }); k.add(box(1.5, 0.05, 0.46, 0.012), '#8a5230', 'wood', { y: 0.2 });
  [['#ffc22e', '#a3141c'], ['#17a090', AU], ['#ff7ab0', '#fff0d2']].forEach(([c, t], i) => jacket(k, -0.44 + i * 0.42, (i & 1 ? -0.04 : 0.03), c, t)); boa(k, [[0.66, 1.34, 0.08], [0.7, 0.9, 0.2], [0.6, 0.5, 0.16]]); mask(k, -0.1, 1.6, 0.02);
};
/** 窄的那种（图里只留了半米多一点的地方）：不压扁，少挂两件。k 是图里写的宽度倍数，外面会按它压，所以这里先撑回去 */
const thin = (w) => (k) => k.at({ sx: 1 / w }, () => {
  for (const s of [1, -1]) { k.add(cyl(0.03, 0.03, 1.3, 8, 0), CHROME, 'chrome', { x: s * 0.29, y: 0.72 }); k.add(box(0.07, 0.06, 0.5, 0.015), CHROME, 'chrome', { x: s * 0.29, y: 0.12 }); for (const z of [0.22, -0.22]) k.add(cyl(0.06, 0.06, 0.05, 8, 0), BLK, 'rubber', { x: s * 0.29, y: 0.06, z, rz: H }); }
  k.add(box(0.64, 0.05, 0.46, 0.012), '#8a5230', 'wood', { y: 1.38 }); k.add(box(0.6, 0.05, 0.42, 0.012), '#8a5230', 'wood', { y: 0.2 }); for (const [z, c, t] of [[-0.12, '#17a090', AU], [0.12, '#ffc22e', '#a3141c']]) k.at({ sx: 0.78 }, () => jacket(k, 0, z, c, t)); boa(k, [[0.24, 1.34, 0.22], [0.1, 1.05, 0.28], [-0.16, 0.7, 0.26], [-0.22, 0.4, 0.24]]); mask(k, 0, 1.6, 0.02);
});
const mirror = (k) => {
  for (const s of [1, -1]) { k.add(box(0.36, 0.56, 0.5, 0.02), '#8c1c38', 'paint', { x: s * 0.5, y: 0.32 }); k.add(sphere(0.025, 6, 5), AU, 'gold', { x: s * 0.5, y: 0.42, z: 0.26 }); } k.add(box(1.4, 0.06, 0.55, 0.025), '#fff0d2', 'gloss', { y: 0.63 });
  k.add(extrude(rrect(1.16, 0.76, 0.2, 4), 0.07, 0.02), '#c22434', 'paint', { y: 1.02, z: -0.24 }); k.add(extrude(rrect(0.86, 0.5, 0.12, 4), 0.02, 0), '#dfeef4', 'chrome', { y: 1.02, z: -0.165 });
  for (const [x, y] of [[0.52, 0.8], [0.52, 1.02], [0.5, 1.23], [0.34, 1.35], [0.115, 1.37]]) for (const s of [1, -1]) k.add(sphere(0.05, 7, 5), '#ffe2a0', 'glow', { x: s * x, y, z: -0.16, ao: 0 });
  k.add(cyl(0.09, 0.09, 0.06, 10, 0.01), '#ffb3c8', 'gloss', { x: -0.45, y: 0.69, z: 0.06 }); k.add(sphere(0.075, 8, 6), '#fff6f0', 'cloth', { x: -0.45, y: 0.75, z: 0.06, sy: 0.6 }); for (const x of [0.3, 0.4]) { k.add(cyl(0.026, 0.026, 0.08, 7, 0), AU, 'gold', { x, y: 0.7, z: 0.1 }); k.add(cyl(0.02, 0.012, 0.05, 7, 0), '#d8182e', 'gloss', { x, y: 0.76, z: 0.1 }); }
  k.add(tube([[-0.13, 0.67, 0.14], [-0.05, 0.69, 0.1], [0.02, 0.67, 0.14], [0.09, 0.69, 0.1], [0.17, 0.67, 0.14]], 0.022, 8, 5), BLK, 'fur'); // 一副假胡子
};
const table = (k) => { k.add(cyl(0.34, 0.3, 0.06, 16, 0.015), AU, 'gold', { y: 0.03 }); k.add(lathe([[0.24, 0.06], [0.26, 0.1], [0.12, 0.18], [0.16, 0.32], [0.1, 0.46], [0.2, 0.6]], 12, 0), WOOD, 'polished'); k.add(cyl(0.5, 0.53, 0.1, 20, 0.02), RED, 'leather', { y: 0.65 }); k.add(torus(0.5, 0.05, 5, 20), RED, 'leather', { y: 0.7, rx: H }); k.add(cyl(0.45, 0.45, 0.02, 20, 0), '#1f7a3a', 'velvet', { y: 0.715, ao: 0 }); };
const spot = (k) => {
  for (let i = 0; i < 3; i++) { const a = (i * PI * 2) / 3; k.add(capsule(0.035, 0.62, 2, 7), BLK, 'satin', { x: Math.sin(a) * 0.15, y: 0.34, z: Math.cos(a) * 0.15, order: 'YXZ', ry: a, rx: -0.42 }); k.add(sphere(0.045, 7, 5), AU, 'gold', { x: Math.sin(a) * 0.27, y: 0.05, z: Math.cos(a) * 0.27 }); }
  k.add(cyl(0.05, 0.05, 0.2, 8, 0), AU, 'gold', { y: 0.74 }); k.at({ y: 1.04, rx: 0.15 }, () => { k.add(cyl(0.25, 0.15, 0.4, 14, 0.02), BLK, 'satin', { rx: -H }); k.add(torus(0.24, 0.03, 4, 16), AU, 'gold', { z: 0.2 }); k.add(cyl(0.21, 0.21, 0.02, 14, 0), '#ffedc0', 'glow', { z: 0.205, rx: H, ao: 0 }); });
};

/** 家具名 → [定稿是哪份的哪一块, 初稿]。份名空着 = 用初稿；casino_backstage 重做好了，把份名填回 rack 和 mirror */
const F = { rsofa: ['casino_sofa', 'body', rsofa], bar: ['casino_lounge', 'bar', bar], bottles: ['casino_lounge', 'bottles', bottles], rack: ['', 'rack', rack], mirror: ['', 'mirror', mirror], table: ['casino_smalls', 'table', table], spot: ['casino_smalls', 'spot', spot] };
export const MAKE = Object.fromEntries(Object.entries(F).map(([id, [job, node, draft]]) => [id, (o = {}) => {
  const w = o.k || 1; if (id === 'rack' && w < 0.7) return piece('cs_rack_' + w, thin(w), o); return done(job, node, o.dark) || piece('cs_' + id, draft, o);
}]));
/** 不管有没有定稿，都做一份初稿：测试和陈列室用 */
export const drafts = () => Object.fromEntries(Object.entries(F).map(([id, [, , draft]]) => [id, piece('cs_' + id, draft)]));

// ---------------------------------------------------------------- 大厅的地：两块深绿爪印地毯、中间那张虎脸
const GRN = '#146a56', GRN2 = '#238a70', TRIM = '#7a1420', ATLAS = [2048, 1024];
const paw = (g, x, y, r, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, r * 0.3, r * 0.62, r * 0.5, 0, 0, 7); for (const [u, v, q] of [[-0.72, -0.28, 0.24], [-0.27, -0.68, 0.26], [0.27, -0.68, 0.26], [0.72, -0.28, 0.24]]) { g.moveTo((u + q) * r, v * r); g.ellipse(u * r, v * r, q * r, q * 1.2 * r, 0, 0, 7); } g.fill(); g.restore(); };
/** 地毯：金线、红边、绿底菱格，格心一只爪印 */
function paintRug(g, w, h, m) {
  g.fillStyle = '#d99a2c'; g.fillRect(0, 0, w, h); g.fillStyle = TRIM; g.fillRect(0.05 * m, 0.05 * m, w - 0.1 * m, h - 0.1 * m); g.fillStyle = '#e8b048'; g.fillRect(0.3 * m, 0.3 * m, w - 0.6 * m, h - 0.6 * m); g.fillStyle = GRN; g.fillRect(0.35 * m, 0.35 * m, w - 0.7 * m, h - 0.7 * m);
  g.save(); g.beginPath(); g.rect(0.35 * m, 0.35 * m, w - 0.7 * m, h - 0.7 * m); g.clip(); const c = 1.05 * m, cols = Math.round(w / c), dx = w / cols, dy = dx; g.strokeStyle = GRN2; g.lineWidth = 0.035 * m;
  for (let i = -Math.ceil(h / dy); i <= cols + Math.ceil(h / dy); i++) { g.beginPath(); g.moveTo(i * dx, 0); g.lineTo(i * dx + h, h); g.moveTo(i * dx, 0); g.lineTo(i * dx - h, h); g.stroke(); }
  g.fillStyle = '#b8862e'; for (let j = 0; j * dy < h + dy; j++) for (let i = 0; i <= cols; i++) { paw(g, (i + 0.5) * dx, (j + 1) * dy - dy * 0.5, 0.12 * m, ((i * 7 + j * 3) % 5 - 2) * 0.22); } g.restore();
}
/** 虎脸圆徽：绿底金圈，和怀里抱牌子那几只一个长相 */
function paintFace(g, r) {
  const E = (x, y, a, b, c, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * r, y * r, a * r, b * r, t, 0, 7); g.fill(); }, F = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x * r, y * r) : g.moveTo(x * r, y * r))); g.fill(); };
  E(0, 0, 1, 1, '#e0a236'); E(0, 0, 0.95, 0.95, GRN); for (const s of [1, -1]) { E(s * 0.47, -0.47, 0.2, 0.2, '#f07818'); E(s * 0.47, -0.46, 0.11, 0.11, '#ffe6c0'); } E(0, -0.02, 0.7, 0.58, '#f07818');
  for (const s of [1, -1]) { F('#fff0d2', [s * 0.42, 0.12], [s * 0.86, 0.16], [s * 0.66, 0.24], [s * 0.8, 0.36], [s * 0.56, 0.36], [s * 0.62, 0.5], [s * 0.3, 0.42]); } E(0, 0.28, 0.36, 0.26, '#fff0d2');
  F('#241a1e', [-0.7, -0.2], [-0.5, -0.1], [-0.36, -0.26], [0, -0.16], [0.36, -0.26], [0.5, -0.1], [0.7, -0.2], [0.68, 0.1], [0.3, 0.14], [0, 0.04], [-0.3, 0.14], [-0.68, 0.1]);
  for (const [x, w] of [[-0.17, 0.05], [0, 0.06], [0.17, 0.05]]) F('#241a1e', [x - w, -0.55], [x + w, -0.55], [x + w * 0.4, -0.3], [x - w * 0.4, -0.3]); for (const s of [1, -1]) { E(s * 0.27, -0.05, 0.13, 0.12, '#fffbe8'); E(s * 0.24, -0.04, 0.062, 0.07, '#1c1216'); E(s * 0.265, -0.07, 0.022, 0.022, '#fff'); }
  E(0, 0.12, 0.1, 0.065, '#d8202e'); g.fillStyle = '#6a1018'; g.beginPath(); g.ellipse(0, 0.27 * r, 0.25 * r, 0.2 * r, 0, 0, PI); g.fill(); E(0, 0.4, 0.12, 0.06, '#ff7f8c'); for (const s of [1, -1]) F('#ffffff', [s * 0.21, 0.265], [s * 0.1, 0.265], [s * 0.155, 0.39]);
}
/** 大厅地上那两样的贴图和几何：rugs 是 [[中心x, 中心z, 宽, 深], …]（同样大），face 是 [中心x, 中心z, 半径]。一张图、一次绘制 */
export function hallFloor(rugs, face, scale = 1) {
  const c = document.createElement('canvas'), [W, HH] = ATLAS; c.width = W * scale; c.height = HH * scale; const g = c.getContext('2d'); g.scale(scale, scale); const [, , rw, rd] = rugs[0], m = Math.min((W - HH) / rw, HH / rd), pw = rw * m, ph = rd * m; paintRug(g, pw, ph, m); g.save(); g.translate(W - HH / 2, HH / 2); paintFace(g, HH / 2 - 4); g.restore();
  const pos = [], uv = [], idx = [], quadAt = (x, z, w, d, y, u0, v0, u1, v1) => { const n = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x + (a - 0.5) * w, y, z + (b - 0.5) * d); uv.push(u0 + (u1 - u0) * a, 1 - (v0 + (v1 - v0) * b)); } idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
  for (const [x, z, w, d] of rugs) quadAt(x, z, w, d, 0.02, 0, 0, pw / W, ph / HH);
  { const [x, z, r] = face, n = pos.length / 3, N = 40, u = (W - HH / 2) / W; pos.push(x, 0.06, z); uv.push(u, 0.5); for (let i = 0; i <= N; i++) { const a = (i / N) * PI * 2, s = Math.sin(a), q = Math.cos(a); pos.push(x + s * r, 0.06, z + q * r); uv.push(u + (s * (HH / 2 - 5)) / W, 0.5 - (q * (HH / 2 - 5)) / HH); if (i) idx.push(n, n + i, n + i + 1); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(idx); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); mesh.receiveShadow = true; mesh.name = 'hallFloor'; return mesh;
}
