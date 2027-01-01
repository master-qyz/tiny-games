// 撤离路段专用的小布景（货摊、灯笼串、护栏、龙门架、斜拉索……），用美术模块的 Kit 拼装，风格一致。
import { stillHead, neighbour, stillShadow } from '../art/neighbours.js';
import * as THREE from 'three';
import { Kit, box, cyl, taper, sphere, tube, lathe, deform, withDetail } from '../art/kit.js';
import { cityMesh } from '../art/buildings.js';
import { D } from '../art/detail.js';
import { textTex, fitText, ToyMaterial } from '../art/materials.js';

let lean = false; const LEAN = { e: 0.022, lite: 1 };
/** low / mid 档：小倒角不做、圆柱少分段，跑起来看不出差别。进场时先定 */
export const setLean = (tier) => { lean = tier < 2; };
export const build = (fn, opt) => { const k = new Kit(); if (lean) withDetail(LEAN, () => fn(k)); else fn(k); return k.mesh(opt); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 货摊：条纹雨棚 + 台面 + 一堆水果箱。正面朝 +Z */
export const stall = (v = 0) => build((k) => {
  const A = [['#ef4a2a', '#fff3d6'], ['#1f8a80', '#ffe3a3'], ['#ffc23d', '#c8412a']][v % 3];
  k.add(box(2.5, 0.85, 1.1, 0.06), '#a8683a', 'satin', { y: 0.43 });
  k.add(box(2.6, 0.08, 1.2, 0), '#e2b574', 'satin', { y: 0.88 });
  for (const x of [-1.18, 1.18]) for (const z of [-0.5, 0.5]) k.add(cyl(0.045, 0.045, 2.3, 5, 0), '#5c3a2a', 'satin', { x, y: 1.15, z });
  for (let i = 0; i < 6; i++) k.add(box(0.45, 0.07, 1.75, 0), A[i & 1], 'cloth', { x: -1.12 + i * 0.45, y: 2.42, z: 0.15, rx: 0.3 });
  const F = ['#ff7a3a', '#ffd04a', '#8fcf6a', '#e2453a'];
  for (let i = 0; i < 4; i++) { k.add(box(0.52, 0.18, 0.6, 0), '#c98b4a', 'satin', { x: -0.9 + i * 0.6, y: 1.0, z: 0.1, rx: 0.25 }); if (lean) for (let j = 0; j < 2; j++) k.add(sphere(0.18, 6, 3), F[(i + v) % 4], 'gloss', { x: -1.03 + i * 0.6 + j * 0.27, y: 1.12 + j * 0.03, z: 0.16 - j * 0.16 }); else for (let j = 0; j < 4; j++) k.add(sphere(0.125, 6, 3), F[(i + v) % 4], 'gloss', { x: -1.02 + i * 0.6 + (j & 1) * 0.24, y: 1.14 + (j > 1 ? 0.05 : 0), z: 0.22 - (j >> 1) * 0.22 }); }
  k.add(sphere(0.13, 8, 5), '#ffdf9a', 'glow', { x: 0, y: 2.1, z: 0.4 });
});
/** 横跨街道的灯笼串，宽 w */
export const lanternLine = (w = 16, hot = '#ff6a3a') => build((k) => {
  const pts = [], n = 9; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V((t - 0.5) * w, 6.4 - Math.sin(t * Math.PI) * 1.15, 0)); }
  k.add(tube(pts, 0.025, 14, 3), '#3a2320', 'matte');
  for (let i = 1; i < n; i++) { const p = pts[i], c = i & 1 ? hot : '#ffcf5a'; k.add(sphere(0.3, lean ? 7 : 8, 4), c, 'glow', { x: p.x, y: p.y - 0.42, z: 0, sy: 0.86 }); if (!lean) k.add(cyl(0.12, 0.12, 0.08, 6, 0), '#ffc23d', 'satin', { x: p.x, y: p.y - 0.14 }); k.add(cyl(0.03, 0.05, 0.3, 4, 0), '#ffc23d', 'cloth', { x: p.x, y: p.y - 0.8 }); }
}, { cast: false });
/** 挂着的一条布：竖着打褶，越往下摆得越开。y0 是这一条离绳子多远（几条拼成一块时褶子对得上） */
const fold = (w, h, y0, ph, seg = lean ? 3 : 6) => deform(new THREE.BoxGeometry(w, h, 0.02, seg, 1, 1), (v) => { v.z += Math.sin(v.x * 11 + ph) * (0.015 + 0.075 * Math.max(0, y0 + h / 2 - v.y)); });
/** 晾着的一件：0 汗衫　1 条纹毛巾　2 长裤　3 镶边床单 */
const wash = (k, kind, x, y, [a, b], ph) => k.at({ x, y, ry: Math.sin(ph) * 0.3, rz: Math.sin(ph * 2) * 0.05 }, () => {
  const strip = (w, h, y0, c, dx = 0, rz = 0) => k.add(fold(w, h, y0, ph), c, 'cloth', { x: dx, y: -y0 - h / 2, rz });
  if (kind === 0) { strip(0.46, 0.2, 0.02, a); strip(0.46, 0.1, 0.22, b); strip(0.46, 0.26, 0.32, a); for (const d of [-1, 1]) strip(0.2, 0.17, 0.05, a, d * 0.31, d * 0.35); }
  else if (kind === 1) for (let i = 0; i < 5; i++) strip(0.4, 0.13, i * 0.13, i & 1 ? b : a);
  else if (kind === 2) { strip(0.4, 0.12, 0, b); for (const d of [-1, 1]) strip(0.17, 0.56, 0.12, a, d * 0.11, d * 0.03); }
  else { strip(0.72, 0.09, 0, b); strip(0.72, 0.42, 0.09, a); strip(0.72, 0.09, 0.51, b); }
  for (const d of [-0.15, 0.15]) k.add(box(0.03, 0.1, 0.05, 0), '#a8683a', 'satin', { x: d, y: 0.01 }); // 木夹子
});
/** 电线 + 三角彩旗：挂在车顶两倍高的地方，不挡前头的路；旗子镶边、各转各的角度 */
export const buntingLine = (w = 18) => build((k) => {
  const C = [['#ef4a2a', '#ffe3a3'], ['#ffc23d', '#c8412a'], ['#1f8a80', '#fff3d6'], ['#fff3d6', '#1f8a80']], n = 21;
  const P = (t) => V((t - 0.5) * w, 8.7 - Math.sin(t * Math.PI) * 0.9, 0);
  k.add(tube(Array.from({ length: 10 }, (_, i) => P(i / 9)), 0.02, 24, 4), '#3a2320', 'matte');
  for (let i = 1; i < n; i++) { const p = P(i / n), [a, b] = C[i % 4]; k.at({ x: p.x, y: p.y, ry: Math.sin(i * 2.3) * 0.45, rz: Math.sin(i * 1.7) * 0.08 }, () => { k.add(box(0.4, 0.07, 0.03, 0), b, 'cloth', { y: -0.05 }); k.add(taper(0.17, 0.18, 0.02, 0.36, 0.02, 0), a, 'cloth', { y: -0.175 }); k.add(taper(0.12, 0.05, 0.02, 0.17, 0.02, 0), b, 'cloth', { y: -0.29 }); k.add(taper(0.01, 0.13, 0.02, 0.12, 0.02, 0), a, 'cloth', { y: -0.38 }); }); }
}, { cast: false });
/** 晾衣绳：衣服只晾在靠墙两头，中间空着，看得见前头 */
export const laundryLine = (w = 13) => build((k) => {
  const C = [['#fff3d6', '#d96a6a'], ['#ef8a5a', '#fff3d6'], ['#8fc7c0', '#3f7f86'], ['#ffd36b', '#b8662a'], ['#6f8fb8', '#fff3d6'], ['#d96a6a', '#ffe3a3']], P = (t) => V((t - 0.5) * w, 7.9 - Math.sin(t * Math.PI) * 0.6, 0);
  k.add(tube(Array.from({ length: 8 }, (_, i) => P(i / 7)), 0.02, 16, 4), '#3a2320', 'matte');
  [0.09, 0.165, 0.24, 0.31, 0.72, 0.79, 0.855, 0.92].forEach((t, i) => { const p = P(t); wash(k, (i * 3 + 1) % 4, p.x, p.y, C[(i * 5) % 6], i * 1.9); });
}, { cast: false });
/** 4 米一节波形护栏，沿 Z */
export const guardRail = () => build((k) => {
  if (lean) k.add(box(0.1, 0.4, 4.02, 0), '#d2cdbf', 'metal', { y: 0.66 });
  else { for (const y of [0.55, 0.78]) k.add(box(0.09, 0.17, 4.02, 0.04), '#d9d4c6', 'metal', { y }); k.add(box(0.05, 0.14, 4.02, 0), '#a9a498', 'metal', { y: 0.66 }); }
  for (const z of [-1, 1]) k.add(box(0.12, 0.8, 0.12, 0), '#8a8a82', 'satin', { x: 0.1, y: 0.4, z });
  k.add(box(0.03, 0.12, 0.12, 0), '#ff8a3a', 'warm', { x: -0.06, y: 0.67, z: 0 });
}, { cast: false });
/** 弯道导向牌，面朝 −Z（迎着来车），箭头指向 dir（1=右） */
export const chevron = (dir = 1) => build((k) => {
  k.add(box(1.5, 0.95, 0.1, 0.03), '#2a1d1a', 'satin', { y: 1.25 });
  for (const ox of [-0.35, 0.3]) for (const u of [1, -1]) k.add(box(0.2, 0.52, 0.04, 0.01), '#ffc23d', 'warm', { x: -dir * ox, y: 1.25 + u * 0.18, z: -0.07, rz: u * dir * -0.75 });
  for (const x of [-0.5, 0.5]) k.add(cyl(0.05, 0.05, 0.85, 6), '#8a8a82', 'satin', { x, y: 0.42 });
}, { cast: false });
/** 高速龙门架，跨 w；牌面朝 −Z */
export function gantry(w, lines, fast = 0, rise = 0) {
  const g = new THREE.Group();
  g.add(build((k) => {
    k.both((q, s) => q.add(box(0.4, 7.2 + rise, 0.5, 0.06), '#8d9a98', 'satin', { x: (s * w) / 2, y: 3.6 + rise / 2 }));
    for (const y of [6.3 + rise, 7.1 + rise]) k.add(box(w, 0.22, 0.3, 0.04), '#8d9a98', 'satin', { y });
    for (let i = 0; i < 14; i++) k.add(box(0.1, 0.95, 0.1, 0.02), '#7a8886', 'satin', { x: -w / 2 + 0.8 + (i * (w - 1.6)) / 13, y: 6.7 + rise, rz: i & 1 ? 0.7 : -0.7 });
  }));
  lines.forEach((t, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), new THREE.MeshStandardMaterial({ roughness: 0.6, map: textTex(384, 128, (c, W, H) => { c.fillStyle = i === fast ? '#c8412a' : '#1f6f6b'; c.fillRect(0, 0, W, H); c.strokeStyle = '#fff3d6'; c.lineWidth = 6; c.strokeRect(9, 9, W - 18, H - 18); fitText(c, t, W / 2, H / 2 + 3, W - 50, 62, { color: '#fff3d6' }); }) }));
    m.position.set((i - (lines.length - 1) / 2) * -7.2, 6.7 + rise, -0.35); m.rotation.y = Math.PI; g.add(m);
  });
  return g;
}
/** 隧道顶灯条，一节 4 米 */
export const tunnelLamp = (c = '#ffd08a') => build((k) => { k.add(box(0.34, 0.1, 2.6, 0.03), c, 'hot', {}); k.add(box(0.5, 0.1, 2.9, 0.03), '#3b2c28', 'satin', { y: 0.08 }); }, { cast: false });
/** 隧道口：拱形门面，净宽 w（面朝 −Z） */
export const tunnelMouth = (w = 7) => build((k) => {
  const W = w + 1, C = '#d8c3a0', D = '#8a5a44';
  k.both((q, s) => { q.add(box(2.2, 5.2, 1.6, 0.1), C, 'matte', { x: s * (W + 1.1), y: 2.6 }); q.add(box(2.5, 0.5, 1.9, 0.08), D, 'matte', { x: s * (W + 1.1), y: 5.1 }); q.add(sphere(0.26, 10, 8), '#ffd08a', 'glow', { x: s * (W + 1.1), y: 4.2, z: -0.95 }); });
  const n = 11; for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, y = 7.5 - Math.abs(t) ** 2.4 * 2.1; k.add(box((W * 2) / n + 0.35, 2.5, 1.5, 0.08), i & 1 ? C : '#cbb28c', 'matte', { x: t * W, y: y + 0.5, rz: -t * 0.28 }); }
  k.add(box(W * 2 + 5, 0.6, 2, 0.1), D, 'matte', { y: 9.6 });
  k.add(box(W * 2 + 4.4, 1.8, 1.2, 0.05), C, 'matte', { y: 8.8 });
});
/** 限高杆式的窄巷门楼 */
export const archGate = (w, text) => {
  const g = new THREE.Group();
  g.add(build((k) => {
    k.both((q, s) => { q.add(cyl(0.28, 0.32, 5.6, 12), '#c8412a', 'gloss', { x: (s * w) / 2, y: 2.8 }); q.add(box(0.9, 0.5, 0.9, 0.08), '#8a7a68', 'matte', { x: (s * w) / 2, y: 0.25 }); });
    k.add(box(w + 2.4, 0.5, 0.8, 0.08), '#c8412a', 'gloss', { y: 5.5 }); k.add(box(w + 3.4, 0.22, 1.7, 0.08), '#1f6f6b', 'gloss', { y: 6.9 }); k.add(box(w + 1.2, 0.2, 1.1, 0.06), '#ffc23d', 'gloss', { y: 7.12 });
    for (let i = 0; i < 9; i++) k.add(sphere(0.125, 7, 4), '#ffd98a', 'glow', { x: -w / 2 + (i * w) / 8, y: 5.12, z: -0.42 });
  }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshStandardMaterial({ emissive: '#ffffff', emissiveIntensity: 0.5, map: textTex(384, 96, (c, W, H) => { c.fillStyle = '#ffc23d'; c.fillRect(0, 0, W, H); c.strokeStyle = '#8c2417'; c.lineWidth = 8; c.strokeRect(6, 6, W - 12, H - 12); fitText(c, text, W / 2, H / 2 + 3, W - 40, 66, { color: '#8c2417', spacing: 10 }); }) }));
  m.material.emissiveMap = m.material.map; m.position.set(0, 6.2, -0.45); m.rotation.y = Math.PI; g.add(m);
  return g;
};
/** 斜拉桥塔（跨路面），半宽 w */
export const pylon = (w = 9) => build((k) => {
  const C = '#d6452c', D = '#a8331f';
  k.both((q, s) => { q.add(taper(1.5, 34, 2.2, 1.0, 1.4, 0.12), C, 'satin', { x: s * (w + 0.6), y: 13 }); q.add(sphere(0.35, 10, 8), '#ff5a3a', 'hot', { x: s * (w + 0.6), y: 30.3 }); });
  for (const [y, h] of [[8.2, 1.2], [18, 1], [27.5, 1.3]]) k.add(box(w * 2 + 1.6, h, 1.3, 0.1), y < 9 ? D : C, 'satin', { y });
});
/** 一侧的斜拉索扇面：从塔顶到路边，长 L（沿 ±Z 对称） */
export const cables = (L = 72) => build((k) => {
  for (let i = 1; i <= 7; i++) for (const s of [-1, 1]) {
    const a = V(0, 29 - (7 - i) * 1.5, 0), b = V(0, 0.4, (s * L * i) / 14);
    k.add(tube([a, b], 0.07, 1, 5), '#f2dfc0', 'satin');
  }
}, { cast: false });
export const bin = () => build((k) => { k.add(cyl(0.3, 0.34, 0.85, 12), '#1f6f6b', 'satin', { y: 0.43 }); k.add(cyl(0.38, 0.36, 0.12, 12), '#164e4c', 'satin', { y: 0.9 }); k.add(box(0.36, 0.12, 0.05, 0.01), '#f8edd2', 'satin', { y: 0.55, z: 0.33 }); });
export const hydrant = () => build((k) => { k.add(cyl(0.16, 0.2, 0.6, 10), '#ef4a2a', 'gloss', { y: 0.3 }); k.add(sphere(0.18, 10, 7), '#ef4a2a', 'gloss', { y: 0.62 }); k.add(cyl(0.08, 0.08, 0.5, 8), '#ffc23d', 'gloss', { y: 0.42, rz: Math.PI / 2 }); });
export const mailbox = () => build((k) => { k.add(box(0.6, 0.9, 0.55, 0.12), '#c8412a', 'gloss', { y: 0.75 }); for (const x of [-0.2, 0.2]) k.add(box(0.08, 0.35, 0.4, 0.01), '#6b2a20', 'satin', { x, y: 0.17 }); k.add(box(0.4, 0.05, 0.05, 0.01), '#2a1d1a', 'satin', { y: 0.95, z: 0.28 }); });
export const boulder = (v = 0) => build((k) => { const g = new THREE.IcosahedronGeometry(0.95, 0); /* 正多面体本来就是不带索引的 */ const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = 0.86 + 0.26 * Math.sin(x * 5.1 + v) * Math.cos(z * 4.3 + y * 3); P.setXYZ(i, x * f, y * f * 0.85, z * f); } g.computeVertexNormals(); k.add(g, v ? '#b5673f' : '#a2563a', 'matte', { y: 0.75 }); });
/** 撞下来的零件（各车通用）：镀铬保险杠、白圈轮子、瘪掉的车门板 */
export const carBumper = () => build((k) => { k.add(box(1.5, 0.15, 0.13, 0.05), '#d9d6cc', 'metal', { y: 0.12 }); for (const x of [-0.72, 0.72]) k.add(box(0.13, 0.15, 0.32, 0.04), '#d9d6cc', 'metal', { x, y: 0.12, z: -0.14 }); for (const x of [-0.42, 0.42]) k.add(box(0.12, 0.24, 0.1, 0.03), '#3a2e2c', 'satin', { x, y: 0.14, z: 0.05 }); });
export const carWheel = () => build((k) => { k.add(cyl(0.34, 0.34, 0.22, 16, 0.05), '#2b2528', 'rubber', { y: 0.12 }); k.add(cyl(0.21, 0.21, 0.24, 14, 0.02), '#fff3d6', 'satin', { y: 0.12 }); k.add(cyl(0.09, 0.09, 0.27, 10, 0.02), '#c94a2c', 'gloss', { y: 0.12 }); });
export const carPanel = () => build((k) => { k.add(box(1.0, 0.07, 0.72, 0.03), '#e9d3a8', 'gloss', { y: 0.06, rx: 0.1 }); k.add(box(0.7, 0.09, 0.3, 0.02), '#4a5a5c', 'satin', { y: 0.07, z: 0.18, rx: 0.1 }); k.add(box(0.2, 0.05, 0.05, 0.01), '#d9d6cc', 'metal', { x: -0.3, y: 0.12, z: -0.14 }); });
export const bollard = () => build((k) => { k.add(cyl(0.24, 0.28, 0.5, 10), '#2a3a3a', 'satin', { y: 0.25 }); k.add(cyl(0.38, 0.3, 0.18, 10), '#ffc23d', 'satin', { y: 0.58 }); });
export const waterBarrier = (v = 0) => build((k) => { k.add(taper(1.9, 0.95, 0.55, 1.7, 0.24, 0.06), v ? '#fff3d6' : '#ef4a2a', 'satin', { y: 0.48 }); k.add(box(1.5, 0.14, 0.4, 0.02), v ? '#ef4a2a' : '#fff3d6', 'satin', { y: 0.62 }); });
export const arrowBoard = (dir = 1) => build((k) => {
  k.add(box(2.3, 1.3, 0.14, 0.05), '#2a1d1a', 'satin', { y: 1.75 });
  k.add(box(1.2, 0.16, 0.05, 0.01), '#ffb52e', 'hot', { x: dir * 0.1, y: 1.75, z: -0.1 });
  for (const u of [1, -1]) k.add(box(0.7, 0.16, 0.05, 0.01), '#ffb52e', 'hot', { x: -dir * 0.55, y: 1.75 + u * 0.22, z: -0.1, rz: dir * u * 0.72 });
  k.both((q, s) => q.add(box(0.1, 1.15, 0.1, 0.02), '#8a8a82', 'satin', { x: s * 0.8, y: 0.56 }));
});
/** 氮气瓶（可拾取） */
export const nitroBottle = () => build((k) => {
  k.add(lathe([[0, 0], [0.34, 0.02], [0.36, 0.3], [0.36, 1.0], [0.16, 1.24], [0.13, 1.34], [0, 1.36]], 14, 0.03), '#089eff', 'paint', { ao: 0 });
  k.add(cyl(0.37, 0.37, 0.24, 14), '#ffffff', 'glow', { y: 0.62 }); k.add(cyl(0.2, 0.2, 0.16, 10), '#ffc23d', 'glow', { y: 1.42 });
}, { cast: false });
/** 扳手补给（修车） */
export const repairKit = () => build((k) => {
  k.add(box(0.95, 0.66, 0.42, 0.08), '#06c55a', 'gloss', { y: 0.45 }); k.add(box(0.5, 0.16, 0.44, 0.02), '#ffffff', 'glow', { y: 0.45 }); k.add(box(0.16, 0.5, 0.44, 0.02), '#ffffff', 'glow', { y: 0.45 });
  k.add(tube([V(-0.22, 0.78, 0), V(-0.18, 0.98, 0), V(0.18, 0.98, 0), V(0.22, 0.78, 0)], 0.05, 10, 6), '#155c48', 'satin');
}, { cast: false });
/** 行人的衣服留白（灰阶），实例色只染这些地方；皮肤、头发、裤子保持本色 */
class PegMaterial extends ToyMaterial {
  onBeforeCompile(sh) { sh.toyCast = true; super.onBeforeCompile(sh); sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  #if defined(USE_INSTANCING_COLOR) || defined(USE_BATCHING_COLOR)
  if (max(abs(color.r - color.g), abs(color.g - color.b)) > .012) vColor.rgb = color.rgb;
  #endif`); }
  customProgramCacheKey() { return super.customProgramCacheKey() + '-peg'; }
}
export const pegMat = new PegMaterial(); pegMat.userData.shared = true;
// 木偶的身体和道具烘焙在一个网格里，末尾留一段简化的影子。实例池只切换绘制范围。
export function streetFigure(draw, shade = true) {
  if (!neighbour('milk')) return build(draw, { material: pegMat });
  const k = new Kit(); withDetail(LEAN, () => draw(k)); const n = k.idx.length;
  if (shade) stillShadow(k);
  const m = k.mesh({ material: pegMat }); m.geometry.setDrawRange(0, n);
  if (shade) m.userData.figureShade = [n, k.idx.length - n]; return m;
}
/** 行人（木偶人，面朝 +Z，约 1.75 米）。look：0 戴礼帽穿外套的先生 1 盘发穿裙子的女士 2 戴鸭舌帽穿背带裤的工人；scared：抬手护脸、重心后仰、一脚后撤 */
export const pegPerson = (look = 0, scared = false) => streetFigure((k) => {
  const W = '#ffffff', SKIN = ['#eebb92', '#f6cda6', '#b87a52'][look], HAIR = ['#4a3026', '#8a4326', '#2c211e'][look], LEG = ['#54606c', '#f0cfae', '#2f6c78'][look], SHOE = ['#4a2c22', '#b8392a', '#5a3a26'][look], S = 'satin';
  const limb = (p, r, c, n = 2) => k.add(tube(p, r, n, 5), c, S), step = scared ? 0.2 : 0;
  // 腿脚
  for (const s of [-1, 1]) { const z = s < 0 ? -step : step * 0.4, x = s * (scared ? 0.15 : 0.1); if (look !== 1) limb([[s * 0.1, 0.78, 0], [x, 0.42, z * 0.3 + (scared ? 0.07 : 0)], [x, 0.08, z]], 0.085, LEG); else limb([[s * 0.08, 0.6, 0], [x, 0.08, z]], 0.05, LEG, 1); k.add(box(0.15, 0.1, 0.28, 0.03), SHOE, S, { x, y: 0.05, z: z + 0.05 }); }
  // 身子
  if (look === 1) { k.add(cyl(0.34, 0.16, 0.56, 9, 0), W, 'cloth', { y: 0.76 }); k.add(taper(0.34, 0.42, 0.24, 0.4, 0.24, 0.07), W, 'cloth', { y: 1.17 }); k.add(cyl(0.18, 0.18, 0.06, 9, 0), '#7a2e28', S, { y: 1.02 }); }
  else { k.add(taper(0.36, 0.62, 0.25, 0.46, 0.28, 0.08), W, 'cloth', { y: 1.07 }); if (look) { k.add(box(0.34, 0.34, 0.29, 0.03), LEG, 'cloth', { y: 0.92 }); for (const s of [-1, 1]) k.add(box(0.06, 0.32, 0.31, 0), LEG, 'cloth', { x: s * 0.12, y: 1.22 }); } else { k.add(box(0.1, 0.46, 0.02, 0), '#c8412a', 'cloth', { y: 1.13, z: 0.146 }); k.add(box(0.44, 0.12, 0.3, 0.03), W, 'cloth', { y: 0.76 }); } }
  // 手臂：平时自然下垂，受惊时一手护脸、一手前推
  for (const s of [-1, 1]) { const A = [s * 0.21, 1.31, 0], P = scared ? (s < 0 ? [A, [-0.36, 1.32, 0.2], [-0.1, 1.55, 0.34]] : [A, [0.4, 1.14, 0.12], [0.36, 1.36, 0.42]]) : [A, [s * 0.31, 1.06, -0.02], [s * 0.28, 0.82, 0.1]]; limb(P, 0.06, W); k.add(sphere(0.075, 6, 4), SKIN, S, { x: P[2][0], y: P[2][1], z: P[2][2] }); }
  // 头
  k.at({ y: 1.55, rx: scared ? -0.12 : 0 }, () => {
    if (stillHead(k, ['uncle', 'sales', 'milk'][look], 'road', !look && 'straw', SKIN, HAIR, scared)) return;
    k.add(sphere(0.2, 10, 7), SKIN, S, { sy: 1.05 }); k.add(sphere(0.215, 10, 6), HAIR, S, { y: 0.035, z: -0.045 });
    for (const s of [-1, 1]) k.add(box(0.035, scared ? 0.07 : 0.05, 0.02, 0), '#2a1d1a', S, { x: s * 0.075, y: 0.01, z: 0.19 }); if (scared) k.add(box(0.07, 0.07, 0.02, 0), '#7a2420', S, { y: -0.1, z: 0.18 });
    if (look === 1) { k.add(sphere(0.1, 7, 5), HAIR, S, { y: 0.24, z: -0.08 }); k.add(box(0.05, 0.05, 0.05, 0), '#ffc23d', S, { x: 0.14, y: 0.2, z: 0.02 }); }
    else if (look) { k.add(sphere(0.215, 10, 5), '#c8412a', 'cloth', { y: 0.085, sy: 0.75 }); k.add(box(0.26, 0.03, 0.18, 0.01), '#a83222', 'cloth', { y: 0.1, z: 0.2, rx: 0.15 }); }
    else { k.add(cyl(0.31, 0.31, 0.03, 12, 0), '#5c4636', 'cloth', { y: 0.13 }); k.add(cyl(0.19, 0.16, 0.19, 10, 0.02), '#5c4636', 'cloth', { y: 0.22 }); k.add(cyl(0.195, 0.192, 0.05, 10, 0), '#ffc23d', 'cloth', { y: 0.16 }); }
  });
});
/** 给路灯罩上一束看得见的光（夜雾、雨幕里才有）。灯头在 (0, 5.3, 1.2) */
export function lampCone(lamp, k = 0.25) {
  const g = new THREE.Group(), h = 5.2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 2.7, h, 18, 1, true).translate(0, 5.25 - h / 2, 1.2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { k: { value: k }, c: { value: new THREE.Color('#ffc983') } },
    vertexShader: `varying float vH; varying vec3 vN, vV; void main(){ vec4 p = vec4(position, 1.); vec3 n = normal;
      #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      vH = uv.y; vec4 q = modelViewMatrix * p; vN = normalMatrix * n; vV = -q.xyz; gl_Position = projectionMatrix * q; }`,
    fragmentShader: 'varying float vH; varying vec3 vN, vV; uniform float k; uniform vec3 c; void main(){ float d = length(vV), f = abs(dot(normalize(vN), vV / d)); gl_FragColor = vec4(c * k * f * f * (vH * vH * .9 + .1 * vH) * exp(-d * .012) * smoothstep(1.5, 9., d), 1.); }',
  })); c.castShadow = c.receiveShadow = false; g.add(lamp, c); return g;
}
/** 地面光斑（路灯、霓虹、探照灯） */
export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 63);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
export function lightPool(color, size = 9, opacity = 0.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, map: glowTexture(), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.castShadow = false; m.receiveShadow = false;
  return m;
}
/** 斑马线贴花，跨 w 米 */
export function crosswalk(w = 14) {
  const n = Math.floor(w / 1.1), g = new THREE.BufferGeometry(), P = [], I = [];
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.55 + i * 1.1, b = P.length / 3; P.push(x - 0.27, 0, -1.6, x + 0.27, 0, -1.6, x - 0.27, 0, 1.6, x + 0.27, 0, 1.6); I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.receiveShadow = true;
  return m;
}
/** 码头木箱的省料版（远看与 props.js 的木箱一样）：箱体 + 四面边框 */
export const woodCrate = () => build((k) => { const S = 0.88; k.add(box(S - 0.06, S - 0.06, S - 0.06, 0), '#8f5f35', 'wood', { y: S / 2 }); for (const y of [0.06, S - 0.06]) k.add(box(S, 0.12, S, 0), '#b07a45', 'wood', { y }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(box(0.12, S - 0.2, 0.12, 0), '#b07a45', 'wood', { x: x * (S / 2 - 0.055), y: S / 2, z: z * (S / 2 - 0.055) }); });
/** 夜里给不发光的障碍物贴的反光条（自发光，都收在模型外框以内，碰撞尺寸不变）：木箱一圈、货摊台沿、集装箱两端的框和底边 */
const RIM = {
  crate: (k) => k.add(box(0.902, 0.07, 0.902, 0), '#ffb62e', 'warm', { y: 0.7 }),
  stall: (k) => { k.add(box(2.54, 0.12, 1.16, 0), '#ffb62e', 'warm', { y: 0.76 }); for (let i = 0; i < 5; i++) k.add(sphere(0.07, 6, 4), '#ffd98a', 'glow', { x: -1.05 + i * 0.525, y: 2.1, z: -0.6 }); },
  cont: (k) => { for (const z of [-3.02, 3.02]) { for (const y of [0.16, 2.44]) k.add(box(2.4, 0.09, 0.05, 0), '#ffb62e', 'warm', { y, z }); for (const x of [-1.17, 1.17]) k.add(box(0.09, 2.3, 0.05, 0), '#ffb62e', 'warm', { x, y: 1.3, z }); } for (const x of [-1.2, 1.2]) k.add(box(0.05, 0.08, 5.9, 0), '#ffb62e', 'warm', { x, y: 0.2 }); },
};
export const rimmed = (kind, m) => { if (!RIM[kind]) return m; const g = new THREE.Group(); g.add(m, build(RIM[kind], { cast: false })); return g; };
/** 铁路边的砖墙，沿 Z 长 1 米，用时按长度拉伸 */
export const railWall = () => cityMesh((k) => { k.add(box(0.36, 2.3, 1, 0), '#a4543f', 'matte', { y: 1.15 }); k.add(box(0.56, 0.18, 1, 0), '#e0c7a0', 'satin', { y: 2.36 }); }, { '#a4543f': D.concrete });
