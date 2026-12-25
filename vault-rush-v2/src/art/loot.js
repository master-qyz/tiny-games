// 战利品模型。原点在底部中心，正面朝 +Z。
import * as THREE from 'three';
import { Kit, box, taper, soft, cyl, ring, sphere, lathe, extrude, starPts, tube, torus, deform, quad, cachedMesh, cachedGeo, hexa } from './kit.js';
import { cashMat, goldMat, glassMat } from './materials.js';
import { artMat } from './artworks.js';
import { statueCat, statueBull, TROPHIES } from './treasures.js';
export { cashMat, goldMat };

const mark = (g) => { g.userData.shared = true; return g; };
// ---------------------------------------------------------------- 可实例化的两种
/** 钞票捆：配 cashMat。0.34×0.12×0.18，底部中心为原点 */
export const cashGeo = mark((() => {
  const uv = (g, face, u0, v0, u1, v1) => { const a = g.attributes.uv; for (let i = 0; i < 4; i++) { const k = face * 4 + i; a.setXY(k, u0 + a.getX(k) * (u1 - u0), v0 + a.getY(k) * (v1 - v0)); } };
  const a = new THREE.BoxGeometry(0.34, 0.115, 0.18), b = new THREE.BoxGeometry(0.085, 0.122, 0.187);
  for (const f of [0, 1]) uv(a, f, 0, 0, 0.35, 0.5); for (const f of [4, 5]) uv(a, f, 0, 0, 0.7, 0.5); for (const f of [2, 3]) uv(a, f, 0, 0.5, 1, 1);
  for (const f of [0, 1]) uv(b, f, 0.74, 0.03, 0.76, 0.05); for (const f of [2, 3, 4, 5]) uv(b, f, 0.7, 0, 1, 0.5);
  const P = [], N = [], U = [], I = []; let base = 0;
  for (const g of [a, b]) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); for (const i of g.index.array) I.push(i + base); base += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.translate(0, 0.061, 0); g.computeBoundingSphere(); return g;
})());
/** 金条：配 goldMat。0.42×0.13×0.2 梯形锭，顶面有凸印 */
export const goldGeo = mark((() => {
  const k = new Kit({ ao: 0 });
  k.add(taper(0.42, 0.13, 0.2, 0.345, 0.135, 0.014, 0, 0, 0.5), '#fff', 'gold', { y: 0.065 });
  k.add(taper(0.2, 0.012, 0.07, 0.19, 0.06, 0.004, 0, 0, 0.4), '#fff', 'gold', { y: 0.133 });
  const g = k.geometry(); g.deleteAttribute('color'); g.deleteAttribute('pbr'); return g;
})());

// ---------------------------------------------------------------- 小工具
/** 切面宝石（平直着色）：r 半径，y=0 为腰线 */
export function gem(r = 0.1, seg = 8, top = 0.45, bot = 0.75) {
  const g = lathe([[0, -r * bot], [r, 0], [r * 0.62, r * top], [0, r * top]], seg, 0).toNonIndexed(); g.computeVertexNormals(); return g;
}
/** 立体 $ 符号（XY 平面，高约 h） */
export function dollar(k, h, color, surf, o = {}) {
  const s = h / 1.3, r = 0.075; // S 曲线
  const pts = [[0.27, 0.27], [0.16, 0.42], [-0.04, 0.46], [-0.24, 0.36], [-0.24, 0.16], [-0.02, 0.02], [0.23, -0.12], [0.25, -0.34], [0.04, -0.46], [-0.17, -0.42], [-0.28, -0.26]].map(([x, y]) => [x, y, 0]);
  k.at({ ...o, s }, () => { k.add(tube(pts, r, 16, 4), color, surf, { ao: 0, sz: 0.8 }); k.add(box(0.085, 1.24, 0.09, 0.02), color, surf, { ao: 0 }); });
}

const SACK = ['#d8a868', '#c98b4a', '#dcb47c'];
const GEMS = ['#ff3d55', '#22b57a', '#2f9fd8', '#ff9a2a', '#ff6fa0'];
const BUILD = {
  coin(k, v) { // 硬币袋
    const c = SACK[v % 3], dk = '#a9713a';
    const g = deform(lathe([[0, 0], [0.2, 0], [0.262, 0.07], [0.285, 0.19], [0.255, 0.32], [0.17, 0.42], [0.088, 0.465], [0.1, 0.5], [0.155, 0.575], [0.135, 0.585], [0.05, 0.53], [0, 0.52]], 16, 0, { smooth: true }), (p) => { const a = Math.atan2(p.x, p.z), y = p.y; if (y > 0.36) { const f = 1 + Math.sin(a * 6) * 0.1; p.x *= f; p.z *= f; } else if (y > 0.02) { const f = 1 + Math.sin(a * 3 + v) * 0.03; p.x *= f; p.z *= f; } });
    k.add(g, c, 'cloth'); k.add(torus(0.098, 0.022, 5, 14), GOLDC, 'satin', { y: 0.472, rx: Math.PI / 2, sz: 1.2 });
    k.both((q, s) => { q.add(cyl(0.135, 0.135, 0.02, 16, 0.006), '#fff3d8', 'matte', { y: 0.2, z: s * 0.272, rx: s * Math.PI / 2, ao: 0 }); dollar(q, 0.2, '#2b6b3d', 'matte', { y: 0.2, z: s * 0.286, ry: s > 0 ? 0 : Math.PI }); });
    k.add(box(0.1, 0.1, 0.02, 0.004), dk, 'cloth', { x: 0.24, y: 0.14, z: 0.1, ry: 1.2, rz: 0.2 }); // 补丁
    k.add(cyl(0.05, 0.05, 0.014, 12, 0.004), GOLDC, 'gold', { x: 0.03, y: 0.565, z: 0.03, rx: 0.5, rz: 0.3 }); k.add(cyl(0.05, 0.05, 0.014, 12, 0.004), GOLDC, 'gold', { x: -0.045, y: 0.56, z: -0.02, rx: -0.4, rz: -0.6 });
  },
  jewel(k, v) { // 丝绒托盘上的大宝石项链
    const c = GEMS[v % 5];
    k.add(soft(0.34, 0.07, 0.26, 0.03, 1), '#5a1626', 'matte', { y: 0.038 }); k.add(extrudeRing(0.36, 0.28, 0.025, 0.04), GOLDC, 'gold', { y: 0.02, rx: -Math.PI / 2 });
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.12 + (i / 8) * 0.76); if (i === 4) continue; k.add(sphere(0.017, 7, 5), '#fff6e2', 'gloss', { x: Math.cos(a) * 0.125, y: 0.085, z: 0.055 - Math.sin(a) * 0.12, ao: 0 }); }
    k.add(gem(0.082, 8), c, [0.08, 0, 0.22], { y: 0.13, z: 0.025, rx: 0.25, ao: 0 }); k.add(torus(0.08, 0.012, 5, 16), GOLDC, 'gold', { y: 0.13, z: 0.025, rx: Math.PI / 2 + 0.25 });
    k.both((q, s) => { q.add(gem(0.034, 6), c, [0.08, 0, 0.22], { x: 0.115 * s, y: 0.1, z: 0.07, ao: 0 }); q.add(torus(0.034, 0.007, 4, 10), GOLDC, 'gold', { x: 0.115 * s, y: 0.1, z: 0.07, rx: Math.PI / 2 }); });
  },
  bond(k) { // 债券 + 卷轴
    k.add(box(0.32, 0.03, 0.22, 0.004), '#f4e6c0', 'matte', { y: 0.015 }); k.add(box(0.31, 0.012, 0.215, 0.002), '#fff6dc', 'matte', { y: 0.034, ry: 0.07 });
    k.at({ y: 0.041, ry: 0.07 }, () => { for (const [x, z, w, d] of [[0, 0.09, 0.27, 0.014], [0, -0.09, 0.27, 0.014], [0.13, 0, 0.014, 0.19], [-0.13, 0, 0.014, 0.19]]) k.add(box(w, 0.004, d, 0), '#3f8f55', 'matte', { x, z, ao: 0 }); for (let i = 0; i < 3; i++) k.add(box(0.12, 0.004, 0.01, 0), '#8a6a4a', 'matte', { x: -0.03, z: 0.0 + i * 0.026, ao: 0 }); });
    k.add(cyl(0.034, 0.034, 0.27, 10, 0.004), '#fdeec6', 'matte', { y: 0.075, z: -0.035, rz: Math.PI / 2, ry: 0.2 }); k.add(cyl(0.039, 0.039, 0.035, 10, 0.005), '#ef4a2a', 'satin', { y: 0.075, z: -0.035, rz: Math.PI / 2, ry: 0.2 });
    k.add(cyl(0.034, 0.034, 0.012, 12, 0.004), '#d8341c', 'gloss', { x: 0.095, y: 0.046, z: 0.062 }); k.add(extrude(starPts(0.02, 0.01), 0.008, 0.002), GOLDC, 'gold', { x: 0.095, y: 0.054, z: 0.062, rx: -Math.PI / 2 });
  },
  watch(k) { // 名表：表枕上的金表
    k.add(soft(0.2, 0.13, 0.2, 0.05, 1), '#7a2230', 'matte', { y: 0.068 });
    const S = '#6b3a22'; k.add(ring(0.1, 0.085, 0.075, 16, 0.008), S, 'satin', { y: 0.105, rz: Math.PI / 2, sx: 0.86 });
    k.at({ y: 0.2, z: 0.02, rx: 0.32 }, () => {
      k.add(cyl(0.088, 0.088, 0.036, 18, 0.01), GOLDC, 'gold'); k.add(cyl(0.07, 0.07, 0.012, 18, 0.003), '#fffaf0', 'gloss', { y: 0.017, ao: 0 });
      for (let i = 0; i < 12; i++) k.add(box(0.006, 0.004, i % 3 ? 0.01 : 0.018, 0), '#2a1d1a', 'matte', { x: Math.sin((i / 6) * Math.PI) * 0.056, y: 0.025, z: Math.cos((i / 6) * Math.PI) * 0.056, ry: (i / 6) * Math.PI, ao: 0 });
      k.add(box(0.009, 0.004, 0.044, 0), '#2a1d1a', 'matte', { x: 0.013, y: 0.027, z: -0.012, ry: -0.9, ao: 0 }); k.add(box(0.007, 0.004, 0.056, 0), '#ef4a2a', 'matte', { x: -0.008, y: 0.028, z: -0.022, ry: 0.35, ao: 0 }); k.add(cyl(0.013, 0.013, 0.026, 8, 0.003), GOLDC, 'gold', { x: 0.1, rz: Math.PI / 2 });
    });
  },
  ledger(k) { // 黑账本
    k.at({ ry: 0.15 }, () => {
      k.add(box(0.25, 0.06, 0.32, 0.004), '#f3e4bf', 'matte', { x: 0.006, y: 0.04 }); for (const y of [0.007, 0.075]) k.add(box(0.27, 0.014, 0.34, 0.005), '#3a2f3a', 'satin', { y }); k.add(box(0.022, 0.082, 0.34, 0.008), '#3a2f3a', 'satin', { x: -0.13, y: 0.041 });
      for (const x of [-0.115, 0.118]) for (const z of [-0.15, 0.15]) k.add(box(0.04, 0.018, 0.045, 0.004), GOLDC, 'gold', { x, y: 0.076, z }); k.add(box(0.035, 0.088, 0.345, 0.004), '#ef4a2a', 'satin', { x: 0.075, y: 0.041 });
      dollar(k, 0.13, GOLDC, 'gold', { x: -0.025, y: 0.083, rx: -Math.PI / 2 }); k.add(box(0.018, 0.004, 0.1, 0), '#ef4a2a', 'satin', { x: -0.05, y: 0.035, z: 0.2, ao: 0 });
    });
  },
  diamond(k) { // 裸钻袋：黑丝绒袋 + 散落的钻石
    k.at({ z: -0.04 }, () => { k.add(deform(lathe([[0, 0], [0.1, 0], [0.125, 0.06], [0.1, 0.13], [0.06, 0.165], [0.085, 0.215], [0.06, 0.2], [0, 0.17]], 12, 0, { smooth: true }), (p) => { if (p.y > 0.12) { const f = 1 + Math.sin(Math.atan2(p.x, p.z) * 5) * 0.12; p.x *= f; p.z *= f; } }), '#3b2a44', 'cloth'); k.add(torus(0.062, 0.011, 4, 12), GOLDC, 'gold', { y: 0.163, rx: Math.PI / 2 }); });
    [[0, 0.035, 0.125, 0.055, 0.3], [0.1, 0.028, 0.09, 0.042, 0.9], [-0.1, 0.028, 0.085, 0.044, -0.6], [0.055, 0.02, 0.17, 0.03, 0.2], [-0.05, 0.02, 0.17, 0.028, 0.5], [0.0, 0.215, -0.04, 0.05, 0.2]].forEach(([x, y, z, r, a]) => k.add(gem(r, 7), '#d8fbff', [0.05, 0, 0.45], { x, y, z, rx: a, rz: a * 0.6, ao: 0 }));
  },
  box(k) { // 抽屉式保管箱
    k.add(box(0.34, 0.16, 0.42, 0.014), '#9fb0b4', 'metal', { y: 0.085 }); k.add(box(0.3, 0.12, 0.02, 0.008), '#cfd8da', 'metal', { y: 0.085, z: 0.21 }); k.add(tube([[-0.06, 0.07, 0.22], [-0.055, 0.07, 0.255], [0.055, 0.07, 0.255], [0.06, 0.07, 0.22]], 0.01, 8, 5), GOLDC, 'gold'); k.add(cyl(0.02, 0.02, 0.014, 10, 0.004), GOLDC, 'gold', { y: 0.12, z: 0.222, rx: Math.PI / 2 });
  },
  pallet(k) { // 钞票垛
    for (const x of [-0.6, 0, 0.6]) k.add(box(0.13, 0.09, 1.16, 0.01), '#9a6a3c', 'matte', { x, y: 0.045 }); for (let i = 0; i < 6; i++) k.add(box(1.48, 0.04, 0.16, 0.008), i % 2 ? '#c08a52' : '#b07a45', 'matte', { y: 0.11, z: -0.51 + i * 0.204 });
    const G1 = ['#6fbd78', '#5fae6b', '#7cc784'];
    for (let l = 0; l < 6; l++) { const y = 0.215 + l * 0.17, j = ((l * 7) % 3 - 1) * 0.008; k.add(box(1.36, 0.164, 1.04, 0.012), G1[l % 3], 'matte', { x: j, y, z: -j }); for (let i = 0; i < 4; i++) k.add(box(0.075, 0.168, 1.052, 0), '#fff3d8', 'matte', { x: -0.51 + i * 0.34 + j, y, z: -j, ao: 0.4 }); for (const z of [-0.26, 0.26]) k.add(box(1.366, 0.03, 0.02, 0), '#3f8f55', 'matte', { x: j, y: y - 0.07, z: z - j, ao: 0 }); }
    // 顶层：散着的几捆
    for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) { if ((c * 5 + r * 3) % 7 === 0) continue; const x = -0.51 + c * 0.34, z = -0.42 + r * 0.21, a = ((c * 3 + r * 5) % 5 - 2) * 0.03; k.add(box(0.32, 0.1, 0.19, 0.01), G1[(c + r) % 3], 'matte', { x, y: 1.185, z, ry: a }); k.add(box(0.075, 0.104, 0.194, 0), '#fff3d8', 'matte', { x, y: 1.186, z, ry: a, ao: 0 }); }
    for (const z of [-0.33, 0.33]) { k.add(box(1.4, 1.14, 0.05, 0.006), '#ef4a2a', 'satin', { y: 0.7, z }); k.add(box(0.12, 0.05, 0.08, 0.01), '#dfe6e8', 'metal', { x: 0.25, y: 1.275, z }); }
  },
};
const GOLDC = '#ffc23a';
/** 矩形环（画框、托盘边） */
function extrudeRing(w, h, depth, t) {
  const k = new Kit({ ao: 0 }); const W = w / 2, H = h / 2, d = depth / 2;
  const bar = (a, b, c, e) => hexa([[a[0], a[1], -d], [b[0], b[1], -d], [c[0], c[1], -d], [e[0], e[1], -d], [a[0], a[1], d], [b[0], b[1], d], [c[0], c[1], d], [e[0], e[1], d]], Math.min(t, depth) * 0.22);
  k.add(bar([-W, -H], [W, -H], [-W + t, -H + t], [W - t, -H + t])); k.add(bar([-W + t, H - t], [W - t, H - t], [-W, H], [W, H])); k.add(bar([-W, -H], [-W + t, -H + t], [-W, H], [-W + t, H - t])); k.add(bar([W - t, -H + t], [W, -H], [W - t, H - t], [W, H]));
  const g = k.geometry(); g.deleteAttribute('color'); g.deleteAttribute('pbr'); return g;
}
export { extrudeRing };

/** 名画：1.3×1.0×0.1 雕花金框 */
function painting(seed) {
  const g = new THREE.Group();
  g.add(cachedMesh('loot_frame' + (seed % 2), (k) => {
    const alt = seed % 2, c = alt ? '#7a4a2a' : GOLDC, sf = alt ? 'gloss' : 'gold';
    k.at({ y: 0.5 }, () => {
      k.add(extrudeRing(1.3, 1.0, 0.09, 0.115), c, sf); k.add(extrudeRing(1.12, 0.82, 0.11, 0.035), alt ? GOLDC : '#fff0c8', alt ? 'gold' : 'satin', { ao: 0 });
      k.add(box(1.1, 0.8, 0.03, 0.004), '#8a6a4a', 'matte', { z: -0.02 });
      k.both((q, s) => { for (const y of [-1, 1]) { q.add(cyl(0.085, 0.085, 0.1, 8, 0.02), GOLDC, 'gold', { x: 0.59 * s, y: 0.44 * y, rx: Math.PI / 2, ry: 0.39 }); q.add(sphere(0.042, 8, 6), GOLDC, 'gold', { x: 0.59 * s, y: 0.44 * y, z: 0.05 }); } });
      for (const [x, y] of [[0, 0.46], [0, -0.46]]) k.add(taper(0.24, 0.07, 0.11, 0.13, 0.09, 0.015), GOLDC, 'gold', { x, y, rz: y < 0 ? Math.PI : 0 }); k.both((q, s) => q.add(taper(0.2, 0.06, 0.11, 0.1, 0.09, 0.015), GOLDC, 'gold', { x: 0.61 * s, rz: -s * Math.PI / 2 }));
    });
  }));
  const art = new THREE.Mesh(cachedGeo('loot_canvas', () => { const q = quad(1.07, 0.77); return q; }), artMat(seed)); art.position.set(0, 0.5, 0.012); art.receiveShadow = true; g.add(art);
  return g;
}

/**
 * lootMesh(type, {bankId, seed}) → Object3D。type: LOOT 的键或 'box'
 * cash/gold 返回单个 Mesh（几何体与材质可直接拿去做 InstancedMesh）
 */
export function lootMesh(type, { bankId = 0, seed = 0 } = {}) {
  const sd = Math.abs(Math.floor(seed)) || 0;
  if (type === 'cash' || type === 'gold') { const m = new THREE.Mesh(type === 'cash' ? cashGeo : goldGeo, type === 'cash' ? cashMat : goldMat); m.castShadow = m.receiveShadow = true; return m; }
  if (type === 'painting') return painting(sd);
  if (type === 'statue') return cachedMesh('statue' + (bankId === 5 ? 5 : 4), bankId === 5 ? statueBull : statueCat);
  if (type === 'trophy') return TROPHIES[bankId in TROPHIES ? bankId : 0]();
  const v = type === 'coin' ? sd % 3 : type === 'jewel' ? sd % 5 : 0;
  const m = cachedMesh('loot_' + type + v, (k) => (BUILD[type] || BUILD.box)(k, v));
  if (type === 'pallet') { const g = new THREE.Group(), w = new THREE.Mesh(cachedGeo('loot_wrap', () => { const b = box(1.44, 1.13, 1.1, 0.05); b.translate(0, 0.7, 0); return b; }), glassMat); w.renderOrder = 2; g.add(m, w); return g; }
  return m;
}
