// 金库陈设。原点在底部中心，正面朝 +Z，占地贴合 2m 网格。userData 字段见各函数注释。
import * as THREE from 'three';
import { box, taper, soft, cyl, ring, sphere, lathe, extrude, starPts, tube, torus, capsule, deform, quad, hexa, cachedMesh, cachedGeo } from './kit.js';
import { mat, glassMat, toyMat, texMat, textTex, fitText } from './materials.js';
import { clamp, smooth } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23a', TEAL = '#1f6f6b', STEEL = '#9db0b4', STEEL2 = '#c9d6d8', WOOD = '#8a4e2c', WOOD2 = '#a9683c', BRASS = '#e0a63a';
const grp = (key, build, o) => { const g = new THREE.Group(); g.add(cachedMesh('p_' + key, build, o)); return g; };
const rivets = (k, pts, r = 0.014, c = STEEL2, o = {}) => { for (const [x, y, z] of pts) k.add(sphere(r, 5, 4), c, 'metal', { x, y, z, sz: 0.7, ao: 0, ...o }); };

/** 钞票货架 1.8×0.6×1.9。slots: 48 个 Vector3（从最下层往上，取货时从末尾往前拿最自然） */
export function cashShelf() {
  const g = grp('shelf', (k) => {
    k.both((q, s) => { for (const z of [-0.26, 0.26]) q.add(box(0.06, 1.62, 0.06, 0.012), TEAL, 'satin', { x: 0.87 * s, y: 0.81, z }); q.add(box(0.03, 0.05, 0.5, 0.008), '#17524f', 'satin', { x: 0.87 * s, y: 1.5 }); q.add(box(0.035, 0.6, 0.03, 0.006), '#17524f', 'satin', { x: 0.87 * s, y: 0.95, rx: 0.85 }); for (const z of [-0.26, 0.26]) q.add(cyl(0.05, 0.05, 0.03, 10, 0.008), INK, 'rubber', { x: 0.87 * s, y: 0.015, z }); });
    for (const y of [0.24, 0.79, 1.34]) { k.add(box(1.76, 0.045, 0.58, 0.012), STEEL, 'metal', { y }); k.add(box(1.8, 0.07, 0.03, 0.01), RED, 'satin', { y: y - 0.005, z: 0.29 }); k.add(box(0.16, 0.05, 0.012, 0.004), CREAM, 'matte', { x: -0.62, y: y - 0.005, z: 0.306, ao: 0 }); }
    k.add(box(1.72, 0.03, 0.02, 0.006), '#17524f', 'satin', { y: 0.5, z: -0.27, rz: 0.24 }); k.add(box(1.72, 0.03, 0.02, 0.006), '#17524f', 'satin', { y: 1.06, z: -0.27, rz: -0.24 });
  });
  const s = (g.userData.slots = []);
  for (let t = 0; t < 3; t++) for (let l = 0; l < 2; l++) for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) s.push(V(-0.63 + c * 0.42 + ((c * 7 + r * 3 + l * 5) % 3 - 1) * 0.008, 0.265 + t * 0.55 + l * 0.122, -0.115 + r * 0.225));
  return g;
}
/** 阶梯金条架 1.7×0.9。slots: 18 个 Vector3（同样从末尾往前拿） */
export function goldRack() {
  const g = grp('rack', (k) => {
    k.add(box(1.72, 0.12, 0.94, 0.02), INK, 'satin', { y: 0.06 });
    [[0.2, 0.3], [0.44, 0], [0.68, -0.3]].forEach(([y, z]) => { k.add(box(1.66, y, 0.3, 0.018), '#7a2a24', 'satin', { y: 0.1 + y / 2, z }); k.add(box(1.6, 0.02, 0.27, 0.006), '#a8362a', 'matte', { y: 0.11 + y, z }); k.add(box(1.68, 0.035, 0.02, 0.006), BRASS, 'gold', { y: 0.09 + y, z: z + 0.152 }); });
    k.both((q, s) => { q.add(extrude([[0.46, 0.08], [0.46, 0.36], [0.16, 0.6], [-0.14, 0.84], [-0.46, 0.84], [-0.46, 0.08]], 0.05, 0.012), INK, 'satin', { x: 0.855 * s, ry: -PI / 2 }); });
    k.add(box(0.5, 0.12, 0.02, 0.01), BRASS, 'gold', { y: 0.2, z: 0.46 }); for (let i = 0; i < 3; i++) k.add(box(0.08, 0.05, 0.01, 0.004), INK, 'satin', { x: -0.12 + i * 0.12, y: 0.2, z: 0.472, ao: 0 });
  });
  const s = (g.userData.slots = []);
  [[0.32, 0.3], [0.56, 0], [0.8, -0.3]].forEach(([y, z]) => { for (let c = 0; c < 3; c++) s.push(V(-0.5 + c * 0.5, y, z)); for (let c = 0; c < 3; c++) s.push(V(-0.5 + c * 0.5, y + 0.133, z)); });
  return g;
}
/** 钱袋堆底座（木托盘+散落硬币）。slots: 5 个 Vector3 */
export function coinPile() {
  const g = grp('coinpile', (k) => {
    for (const x of [-0.58, 0, 0.58]) k.add(box(0.12, 0.08, 1.3, 0.01), WOOD, 'matte', { x, y: 0.04 }); for (let i = 0; i < 6; i++) k.add(box(1.36, 0.04, 0.19, 0.008), i % 2 ? '#c08a52' : '#b07a45', 'matte', { y: 0.1, z: -0.57 + i * 0.228 });
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.18 + (i % 5) * 0.115; k.add(cyl(0.052, 0.052, 0.016, 10, 0.004), i % 4 ? GOLD : STEEL2, i % 4 ? 'gold' : 'metal', { x: Math.cos(a) * r, y: 0.13 + (i % 3) * 0.013, z: Math.sin(a) * r, rx: ((i % 5) - 2) * 0.09, rz: ((i % 3) - 1) * 0.12 }); }
  });
  g.userData.slots = [V(-0.33, 0.12, -0.32), V(0.34, 0.12, -0.3), V(-0.34, 0.12, 0.33), V(0.33, 0.12, 0.34), V(0, 0.52, 0.02)];
  return g;
}

/** 保管箱墙 1.8×2.1，正面朝 +Z。doors[6]: {mesh, open(t), pos:Vector3(门前)}，编号从左下起一行两个 */
export function depositWall() {
  const D = 0.5, X = [-0.43, 0.43], Y = [0.42, 1.03, 1.64], W = 0.8, H = 0.56;
  const g = grp('deposit', (k) => {
    k.add(box(1.8, 0.1, D, 0.015), '#4a5a60', 'metal', { y: 0.05 }); k.add(box(1.86, 0.1, D + 0.05, 0.02), BRASS, 'gold', { y: 2.05 }); k.add(box(1.78, 2.0, 0.06, 0.005), '#3a4a50', 'satin', { y: 1.05, z: -D / 2 + 0.03 });
    for (const x of [-0.88, 0, 0.88]) k.add(box(x ? 0.06 : 0.07, 1.92, D, 0.01), '#7d9196', 'metal', { x, y: 1.05 }); for (const y of [0.115, 0.725, 1.335, 1.95]) k.add(box(1.76, 0.055, D - 0.01, 0.008), '#7d9196', 'metal', { y });
    for (const x of X) for (const y of Y) { k.add(box(W - 0.02, H - 0.02, 0.02, 0), '#2a2226', 'matte', { x, y, z: -D / 2 + 0.08, ao: 0 }); k.add(box(W - 0.1, 0.02, D - 0.14, 0), '#7a2230', 'matte', { x, y: y - H / 2 + 0.02, z: -0.02 }); }
    for (let i = 0; i < 7; i++) k.add(sphere(0.018, 6, 4), CREAM, 'gloss', { x: -0.78 + i * 0.26, y: 2.05, z: D / 2 + 0.028 });
  });
  const doors = (g.userData.doors = []);
  for (const y of Y) X.forEach((x, c) => {
    const h = new THREE.Group(), side = c ? 1 : -1; // 铰链在外侧
    h.position.set(x + (side * W) / 2, y, D / 2 - 0.02);
    const m = cachedMesh('p_depdoor' + c, (k) => {
      const cx = -side * W / 2; k.add(box(W - 0.02, H - 0.02, 0.05, 0.014), '#b9c8cb', 'metal', { x: cx }); k.add(box(W - 0.13, H - 0.13, 0.03, 0.012), '#d9e3e4', 'metal', { x: cx, z: 0.018 });
      k.add(box(0.22, 0.1, 0.012, 0.006), CREAM, 'matte', { x: cx, y: 0.12, z: 0.036, ao: 0 }); for (let i = 0; i < 3; i++) k.add(box(0.035, 0.05, 0.006, 0), RED, 'matte', { x: cx - 0.055 + i * 0.055, y: 0.12, z: 0.044, ao: 0 });
      for (const o of [-0.11, 0.11]) { k.add(cyl(0.055, 0.055, 0.03, 12, 0.008), BRASS, 'gold', { x: cx + o, y: -0.08, z: 0.044, rx: PI / 2 }); k.add(box(0.014, 0.05, 0.01, 0), INK, 'matte', { x: cx + o, y: -0.08, z: 0.06, ao: 0 }); }
      for (const o of [-0.17, 0.17]) k.add(cyl(0.022, 0.022, 0.09, 8, 0.006), '#7d9196', 'metal', { x: side * 0.0, y: o, z: 0.015 });
    });
    h.add(m); g.add(h);
    doors.push({ mesh: h, open(t) { h.rotation.y = side * smooth(clamp(t, 0, 1)) * 1.95; }, pos: V(x, y - 0.1, D / 2 + 0.15) });
  });
  return g;
}

/** 玻璃展柜 1×1。glass: Mesh；top: Vector3 摆放点；cut(t) 圆形切割进度 0..1；shatter() 砸碎；reset() */
export function displayCase() {
  const g = grp('case', (k) => {
    k.add(box(1.04, 0.1, 1.04, 0.02), INK, 'satin', { y: 0.05 }); k.add(taper(0.94, 0.72, 0.94, 0.88, 0.88, 0.03), '#8e2f45', 'satin', { y: 0.45 }); k.add(box(1.02, 0.08, 1.02, 0.018), BRASS, 'gold', { y: 0.84 }); k.add(soft(0.82, 0.05, 0.82, 0.02, 1), '#fbe9d0', 'matte', { y: 0.885 });
    for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => { k.add(box(0.62, 0.42, 0.02, 0.01), '#a53b54', 'satin', { y: 0.45, z: 0.462, rx: -0.04 }); k.add(box(0.28, 0.02, 0.02, 0.006), BRASS, 'gold', { y: 0.45, z: 0.478 }); });
    k.add(box(0.24, 0.09, 0.02, 0.008), CREAM, 'matte', { y: 0.72, z: 0.462, ao: 0 });
  });
  const TOP = 1.52, frame = cachedMesh('p_caseframe', (k) => { k.both((q, s) => { for (const z of [-0.45, 0.45]) q.add(box(0.03, 0.62, 0.03, 0.006), BRASS, 'gold', { x: 0.45 * s, y: 1.2, z }); }); for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => k.add(box(0.93, 0.03, 0.03, 0.006), BRASS, 'gold', { y: TOP - 0.005, z: 0.45 })); });
  const glass = new THREE.Mesh(cachedGeo('p_caseglass', () => { const b = new THREE.BoxGeometry(0.88, 0.62, 0.88); b.translate(0, 1.2, 0); return b; }), glassMat); glass.renderOrder = 3;
  const shine = cachedMesh('p_caseshine', (k) => { for (const [x, w] of [[-0.18, 0.09], [-0.04, 0.035]]) k.add(hexa([[x - w, 0.94, 0.443], [x, 0.94, 0.443], [x - w + 0.22, 1.46, 0.443], [x + 0.22, 1.46, 0.443], [x - w, 0.94, 0.444], [x, 0.94, 0.444], [x - w + 0.22, 1.46, 0.444], [x + 0.22, 1.46, 0.444]], 0), '#ffffff', 'lit'); }, { material: shineMat(), cast: false }); shine.renderOrder = 4;
  // 切割：前面板上的圆形光圈
  const cutG = new THREE.Group(); cutG.position.set(0, 1.18, 0.45); cutG.visible = false;
  const N = 28, arc = new THREE.Mesh(cachedGeo('p_cutring', (k) => { for (let i = 0; i < N; i++) { const a = PI / 2 - ((i + 0.5) / N) * PI * 2; k.add(box(0.05, 0.02, 0.02, 0), '#fff2c0', 'hot', { x: Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, rz: a + PI / 2 }); } }), toyMat);
  const tool = new THREE.Mesh(cachedGeo('p_cuttip', (k) => k.add(sphere(0.035, 8, 6), '#fff8e0', 'hot')), toyMat);
  const plug = new THREE.Mesh(cachedGeo('p_cutplug', () => { const c = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 24); c.rotateX(PI / 2); return c; }), glassMat); plug.visible = false; cutG.add(arc, tool, plug); arc.userData.own = true;
  arc.geometry = arc.geometry.clone(); const full = arc.geometry.index.count; // 每个柜子独立 drawRange
  const shards = cachedMesh('p_caseshards', (k) => { // 碎后残留的尖角
    for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => { for (let j = 0; j < 6; j++) { const x = -0.37 + j * 0.148, h = 0.05 + ((j * 5 + i * 3) % 4) * 0.045; k.add(taper(0.14, h, 0.012, 0.015, 0.008, 0, ((j + i) % 3 - 1) * 0.04), '#d9f4ee', 'lit', { x, y: 0.89 + h / 2, z: 0.45, ao: 0 }); } });
    for (let j = 0; j < 12; j++) { const a = j * 2.1; k.add(taper(0.08, 0.012, 0.06, 0.02, 0.03, 0), '#d9f4ee', 'lit', { x: Math.cos(a) * (0.6 + (j % 3) * 0.07), y: 0.01, z: Math.sin(a) * (0.6 + (j % 4) * 0.05), ry: a, ao: 0 }); }
  }, { cast: false }); shards.visible = false;
  g.add(frame, glass, shine, cutG, shards);
  Object.assign(g.userData, {
    glass, top: V(0, 0.91, 0), state: 'whole',
    cut(t) { t = clamp(t, 0, 1); const u = g.userData; if (u.state === 'broken') return; cutG.visible = t > 0; arc.geometry.setDrawRange(0, Math.floor(N * t) * (full / N)); const a = PI / 2 - t * PI * 2; tool.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.012); tool.visible = t < 1; plug.visible = t >= 1; if (t >= 1) { u.state = 'cut'; plug.position.set(0.32, -0.27, 0.12); plug.rotation.set(-1.2, 0.3, 0); } },
    shatter() { this.state = 'broken'; glass.visible = shine.visible = cutG.visible = frame.visible = false; shards.visible = true; },
    reset() { this.state = 'whole'; glass.visible = shine.visible = frame.visible = true; shards.visible = cutG.visible = plug.visible = false; },
  });
  g.userData.shatter = g.userData.shatter.bind(g.userData); g.userData.reset = g.userData.reset.bind(g.userData);
  return g;
}
let _shine; const shineMat = () => (_shine ||= (() => { const m = toyMat.clone(); m.transparent = true; m.opacity = 0.32; m.depthWrite = false; m.userData.shared = true; return m; })());

/** 画架。top: 画框底边中心的局部坐标；tilt: 画应有的 rotation.x */
export function easel() {
  const g = grp('easel', (k) => {
    k.both((q, s) => { q.add(box(0.055, 1.75, 0.045, 0.012), WOOD2, 'satin', { x: 0.27 * s, y: 0.85, z: 0.04, rz: 0.17 * s, rx: -0.13 }); q.add(cyl(0.035, 0.035, 0.03, 8, 0.008), INK, 'rubber', { x: 0.42 * s, y: 0.015, z: 0.15 }); });
    k.add(box(0.05, 1.7, 0.04, 0.012), WOOD, 'satin', { y: 0.8, z: -0.29, rx: 0.33 }); k.add(box(1.0, 0.05, 0.12, 0.014), WOOD2, 'satin', { y: 0.5, z: 0.14 }); k.add(box(0.96, 0.04, 0.025, 0.01), WOOD, 'satin', { y: 0.54, z: 0.2 }); k.add(box(0.5, 0.045, 0.04, 0.01), WOOD, 'satin', { y: 1.32, z: -0.01 }); k.add(cyl(0.03, 0.03, 0.05, 10, 0.008), BRASS, 'gold', { y: 0.45, z: 0.12, rx: PI / 2 }); k.add(soft(0.12, 0.09, 0.09, 0.03, 1), RED, 'matte', { y: 1.66, z: -0.07 });
  });
  g.userData.top = V(0, 0.53, 0.13); g.userData.tilt = -0.13; return g;
}
/** 墙面挂画位：木饰板 + 画灯 + 铭牌。top / tilt 同上 */
export function paintingMount() {
  const g = grp('mount', (k) => {
    k.add(box(1.6, 1.42, 0.05, 0.02), '#7a2f38', 'matte', { y: 0.98, z: -0.05 }); k.both((q, s) => q.add(box(0.04, 1.42, 0.03, 0.01), BRASS, 'gold', { x: 0.8 * s, y: 0.98, z: -0.03 })); for (const y of [0.27, 1.69]) k.add(box(1.64, 0.04, 0.03, 0.01), BRASS, 'gold', { y, z: -0.03 });
    k.add(tube([[0, 1.72, -0.04], [0, 1.82, 0.06], [0, 1.8, 0.2]], 0.014, 8, 6), BRASS, 'gold'); k.add(cyl(0.045, 0.045, 0.56, 12, 0.012), BRASS, 'gold', { y: 1.78, z: 0.22, rz: PI / 2 }); k.add(box(0.48, 0.02, 0.05, 0.008), '#fff0c0', 'glow', { y: 1.735, z: 0.215 }); k.add(box(0.34, 0.09, 0.02, 0.008), BRASS, 'gold', { y: 0.35, z: -0.015 }); k.add(box(0.24, 0.02, 0.006, 0), INK, 'matte', { y: 0.36, z: -0.003, ao: 0 });
  });
  g.userData.top = V(0, 0.5, 0.035); g.userData.tilt = 0; return g;
}
/** 展示台座（放镇馆之宝）。top: Vector3 */
export function pedestal() {
  const g = grp('pedestal', (k) => {
    k.add(box(1.1, 0.12, 1.1, 0.03), '#c9b48a', 'satin', { y: 0.06 }); k.add(box(0.9, 0.1, 0.9, 0.025), CREAM, 'satin', { y: 0.16 }); k.add(cyl(0.34, 0.31, 0.52, 16, 0.01), CREAM, 'satin', { y: 0.46 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.add(capsule(0.032, 0.4, 2, 5), '#efdfb8', 'satin', { x: Math.sin(a) * 0.325, y: 0.46, z: Math.cos(a) * 0.325 }); }
    k.add(torus(0.35, 0.03, 6, 22), GOLD, 'gold', { y: 0.23, rx: PI / 2 }); k.add(torus(0.34, 0.03, 6, 22), GOLD, 'gold', { y: 0.7, rx: PI / 2 }); k.add(box(0.84, 0.1, 0.84, 0.03), CREAM, 'satin', { y: 0.77 }); k.add(box(0.72, 0.02, 0.72, 0.006), RED, 'matte', { y: 0.83 });
    k.add(box(0.3, 0.1, 0.03, 0.01), GOLD, 'gold', { y: 0.16, z: 0.455 });
    // 四角金柱与红丝绒绳
    for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2, x = Math.cos(a) * 0.68, z = Math.sin(a) * 0.68; k.add(cyl(0.025, 0.025, 0.55, 8, 0.004), GOLD, 'gold', { x, y: 0.38, z }); k.add(sphere(0.045, 8, 6), GOLD, 'gold', { x, y: 0.68, z }); }
    for (const [a, b] of [[1, 2], [3, 0], [2, 3]]) { const p = (i) => { const t = PI / 4 + (i * PI) / 2; return [Math.cos(t) * 0.68, Math.sin(t) * 0.68]; }, A = p(a), B = p(b); k.add(tube([[A[0], 0.62, A[1]], [(A[0] + B[0]) / 2, 0.48, (A[1] + B[1]) / 2], [B[0], 0.62, B[1]]], 0.02, 8, 5), '#c2301c', 'matte'); }
  });
  g.userData.top = V(0, 0.84, 0); return g;
}

/**
 * 巨型圆金库门，占 4m 宽（两格），门洞朝 ±Z，净宽约 2.4m。open(t) 0..1：转轮 → 门扇向 +Z 外开。
 * wheel: 转轮；leaf: 门扇
 */
export function vaultDoor() {
  const R = 1.42, CY = 1.18, g = grp('vaultframe', (k) => {
    // 方形外框 + 圆洞：四块带圆弧的角板
    const seg = 7, z = 0.5; const outer = 2.0, top = 2.86;
    const half = (s) => { const p = [[0, top], [s * outer, top], [s * outer, 0]], a0 = Math.asin(-CY / (R + 0.12)), pts = []; for (let i = 0; i <= seg * 2; i++) { const a = a0 + (PI / 2 - a0) * (i / (seg * 2)); pts.push([s * Math.cos(a) * (R + 0.12), CY + Math.sin(a) * (R + 0.12)]); } return p.concat(pts); };
    for (const s of [1, -1]) k.add(extrude(half(s), z, 0.03), '#5f7a80', 'satin');
    k.add(ring(R + 0.2, R + 0.02, 0.62, 30, 0.03), STEEL2, 'metal', { y: CY, rx: PI / 2, ao: 0.4 }); k.add(ring(R + 0.26, R + 0.18, 0.56, 30, 0.02), BRASS, 'gold', { y: CY, rx: PI / 2 });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2; const y = CY + Math.sin(a) * (R + 0.11); if (y < 0.08) continue; for (const s of [1, -1]) k.add(sphere(0.04, 5, 4), '#7d9196', 'metal', { x: Math.cos(a) * (R + 0.11), y, z: 0.315 * s, sz: 0.6 }); }
    k.both((q, s) => { q.add(box(0.22, 2.86, 0.56, 0.03), '#4a636a', 'satin', { x: 1.92 * s, y: 1.43 }); for (const y of [0.4, 1.4, 2.4]) q.add(box(0.24, 0.1, 0.6, 0.02), BRASS, 'gold', { x: 1.92 * s, y }); }); k.add(box(4.06, 0.16, 0.6, 0.04), '#4a636a', 'satin', { y: 2.86 });
    k.add(taper(1.1, 0.26, 0.62, 0.9, 0.62, 0.03), BRASS, 'gold', { y: 2.72 }); k.add(extrude(starPts(0.09, 0.042), 0.05, 0.01), '#7a4a08', 'gold', { y: 2.72, z: 0.31 }); k.add(extrude(starPts(0.09, 0.042), 0.05, 0.01), '#7a4a08', 'gold', { y: 2.72, z: -0.31 });
    k.add(box(2.6, 0.03, 0.9, 0.01), '#7d9196', 'metal', { y: 0.015 }); // 门槛
    for (const y of [0.62, 1.74]) k.add(cyl(0.11, 0.11, 0.36, 12, 0.02), '#7d9196', 'metal', { x: -1.62, y, z: 0.36 });
  });
  const hinge = new THREE.Group(); hinge.position.set(-1.62, CY, 0.36);
  const leaf = new THREE.Group(); leaf.position.set(1.62, 0, -0.18); hinge.add(leaf); g.add(hinge);
  leaf.add(cachedMesh('p_vaultleaf', (k) => {
    const Z = { rx: PI / 2 };
    k.add(lathe([[0, -0.2], [R - 0.12, -0.2], [R - 0.02, 0.1], [R + 0.06, 0.1], [R + 0.06, 0.26], [0, 0.26]], 30, 0.025), '#a9babd', 'metal', { ...Z, ao: 0.4 });
    k.add(ring(R - 0.06, R - 0.2, 0.1, 30, 0.02), BRASS, 'gold', { z: 0.26, ...Z }); k.add(cyl(R - 0.34, R - 0.34, 0.1, 26, 0.03), STEEL2, 'metal', { z: 0.28, ...Z }); k.add(ring(0.62, 0.52, 0.09, 22, 0.02), '#7d9196', 'metal', { z: 0.33, ...Z });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; k.add(sphere(0.045, 5, 4), '#7d9196', 'metal', { x: Math.cos(a) * (R - 0.27), y: Math.sin(a) * (R - 0.27), z: 0.27, sz: 0.6 }); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; k.at({ rz: a }, () => { k.add(cyl(0.06, 0.06, 0.62, 10, 0.015), STEEL2, 'chrome', { x: R - 0.38, z: 0.36, rz: PI / 2 }); k.add(box(0.16, 0.2, 0.09, 0.02), BRASS, 'gold', { x: R - 0.42, z: 0.35 }); k.add(cyl(0.075, 0.075, 0.2, 10, 0.02), BRASS, 'gold', { x: R - 0.02, z: -0.02, rz: PI / 2 }); }); }
    for (const y of [-0.56, 0.56]) k.add(box(0.5, 0.2, 0.12, 0.03), '#7d9196', 'metal', { x: -R + 0.02, y, z: 0.28 });
    k.add(ring(R - 0.3, R - 0.42, 0.06, 24, 0.015), BRASS, 'gold', { z: -0.2, ...Z }); k.add(cyl(0.5, 0.5, 0.05, 20, 0.02), '#7d9196', 'metal', { z: -0.21, ...Z });
  }));
  const wheel = new THREE.Group(); wheel.position.z = 0.5; leaf.add(wheel);
  wheel.add(cachedMesh('p_vaultwheel', (k) => { k.add(torus(0.36, 0.035, 6, 22), RED, 'gloss'); k.add(cyl(0.12, 0.14, 0.16, 16, 0.025), BRASS, 'gold', { rx: PI / 2 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.at({ rz: a }, () => { k.add(cyl(0.024, 0.024, 0.44, 8, 0.005), STEEL2, 'chrome', { y: 0.24 }); k.add(sphere(0.055, 8, 6), RED, 'gloss', { y: 0.47 }); }); } }));
  g.userData.leaf = hinge; g.userData.wheel = wheel;
  g.userData.open = (t) => { t = clamp(t, 0, 1); wheel.rotation.z = -Math.min(1, t / 0.35) * PI * 2.2; const u = clamp((t - 0.22) / 0.78, 0, 1); hinge.rotation.y = -(1 - (1 - u) ** 3) * 1.95; };
  return g;
}

/** 栅栏闸门 2m 宽。open(t) 沉入地下；burn(t) 熔切进度（0 关闭光点），heat: 当前熔点局部坐标 Vector3 */
export function gate() {
  const g = grp('gateframe', (k) => {
    k.both((q, s) => { q.add(box(0.16, 1.75, 0.34, 0.025), '#4a636a', 'satin', { x: 0.93 * s, y: 0.875 }); q.add(box(0.2, 0.14, 0.38, 0.02), BRASS, 'gold', { x: 0.93 * s, y: 1.72 }); q.add(cyl(0.06, 0.06, 0.05, 12, 0.012), '#ff1602', [0.6, 0, 0.42], { x: 0.93 * s, y: 1.82 }); for (let i = 0; i < 4; i++) q.add(hexa([[-0.075, -0.05, 0], [0.075, 0.03, 0], [-0.075, 0.03, 0], [0.075, 0.11, 0], [-0.075, -0.05, 0.01], [0.075, 0.03, 0.01], [-0.075, 0.03, 0.01], [0.075, 0.11, 0.01]], 0), i % 2 ? INK : GOLD, 'satin', { x: 0.93 * s, y: 0.35 + i * 0.09, z: 0.168, ao: 0 }); });
    k.add(box(1.72, 0.03, 0.3, 0.01), '#3a4a50', 'metal', { y: 0.012 });
  });
  const leaf = new THREE.Group(); g.add(leaf);
  leaf.add(cachedMesh('p_gateleaf', (k) => {
    for (let i = 0; i < 7; i++) { const x = -0.72 + i * 0.24; k.add(cyl(0.034, 0.034, 1.56, 9, 0.008), '#8fa3a8', 'metal', { x, y: 0.8 }); k.add(taper(0.075, 0.13, 0.075, 0.01, 0.01, 0.01), BRASS, 'gold', { x, y: 1.64 }); }
    for (const y of [0.16, 0.8, 1.42]) k.add(box(1.7, 0.09, 0.09, 0.02), '#6f858b', 'metal', { y }); k.add(box(0.44, 0.44, 0.17, 0.035), BRASS, 'gold', { y: 0.8 }); k.add(box(0.34, 0.34, 0.2, 0.02), '#5a4a3a', 'satin', { y: 0.8 }); k.both((q, s) => { q.add(cyl(0.075, 0.075, 0.05, 14, 0.012), STEEL2, 'chrome', { y: 0.83, z: 0.11 * s, rx: PI / 2 }); q.add(box(0.025, 0.07, 0.02, 0.004), INK, 'matte', { y: 0.81, z: 0.135 * s, ao: 0 }); });
  }));
  // 熔痕：沿锁盒四周一圈逐段点亮
  const N = 24, burnGeo = cachedGeo('p_burn', (k) => { for (let i = 0; i < N; i++) { const u = i / N, s = Math.floor(u * 4), f = u * 4 - s, h = 0.27, p = [[-h + 2 * h * f, h], [h, h - 2 * h * f], [h - 2 * h * f, -h], [-h, -h + 2 * h * f]][s]; k.add(box(0.06, 0.06, 0.24, 0.015), i % 3 ? '#ff4806' : '#ffa020', [0.6, 0, 0.6], { x: p[0], y: 0.8 + p[1] }); } }).clone();
  burnGeo.userData = {}; const burn = new THREE.Mesh(burnGeo, toyMat); burn.visible = false; const per = burnGeo.index.count / N; leaf.add(burn);
  const tip = new THREE.Mesh(cachedGeo('p_burntip', (k) => k.add(sphere(0.075, 9, 7), '#fff2c8', 'hot')), toyMat); tip.visible = false; leaf.add(tip);
  Object.assign(g.userData, {
    leaf, heat: V(0, 0.8, 0.15),
    open(t) { t = smooth(clamp(t, 0, 1)); leaf.position.y = -1.72 * t; leaf.visible = t < 0.995; if (t > 0) tip.visible = false; },
    burn(t) { t = clamp(t, 0, 1); burn.visible = t > 0; tip.visible = t > 0 && t < 1; burnGeo.setDrawRange(0, Math.ceil(t * N) * per); const s = Math.min(3, Math.floor(t * 4)), f = t * 4 - s, h = 0.27, p = [[-h + 2 * h * f, h], [h, h - 2 * h * f], [h - 2 * h * f, -h], [-h, -h + 2 * h * f]][s]; tip.position.set(p[0], 0.8 + p[1], 0.13); tip.scale.setScalar(0.85 + 0.35 * Math.sin(t * 400)); g.userData.heat.copy(tip.position); },
  });
  return g;
}

/** 摄像头（立杆高 h，可装在墙顶）。head: rotation.y 扫描（镜头朝 +Z，已下俯）；led: Mesh；setLed('red'|'green'|'amber'|'off')；lens: 镜头局部节点 */
export function securityCam({ h = 0.55 } = {}) {
  const g = grp('campost' + h, (k) => { k.add(cyl(0.13, 0.11, 0.05, 14, 0.012), '#4a636a', 'satin', { y: 0.025 }); k.add(cyl(0.035, 0.035, h, 10, 0.004), STEEL, 'metal', { y: h / 2 }); k.add(sphere(0.07, 10, 7), '#4a636a', 'satin', { y: h }); });
  const head = new THREE.Group(); head.position.y = h + 0.13; g.add(head);
  const tilt = new THREE.Group(); tilt.rotation.x = 0.38; head.add(tilt);
  tilt.add(cachedMesh('p_camhead', (k) => {
    k.add(box(0.25, 0.23, 0.44, 0.035), CREAM, 'gloss'); k.add(box(0.29, 0.03, 0.54, 0.012), RED, 'gloss', { y: 0.135, z: 0.04 }); k.add(cyl(0.095, 0.095, 0.1, 16, 0.02), INK, 'satin', { z: 0.25, rx: PI / 2 }); k.add(cyl(0.07, 0.07, 0.02, 16, 0.006), '#4fd0c0', [0.05, 0, 0.25], { z: 0.3, rx: PI / 2 }); k.add(sphere(0.018, 6, 4), '#fff', 'lit', { x: 0.025, y: 0.03, z: 0.312 }); k.add(tube([[0, -0.05, -0.2], [0, -0.1, -0.3], [0, -0.24, -0.22]], 0.014, 7, 5), INK, 'rubber'); k.add(box(0.18, 0.05, 0.012, 0.004), TEAL, 'satin', { y: -0.02, z: -0.224 }); k.both((q, s) => q.add(cyl(0.05, 0.05, 0.03, 10, 0.008), '#4a636a', 'satin', { x: 0.135 * s, y: -0.04, rz: PI / 2 }));
  }));
  const LM = { red: mat('#5a0a04', { emissive: '#ff1200', glow: 1.15 }), green: mat('#3fdc7a', { glow: 1.8 }), amber: mat('#ffb02a', { glow: 2 }), off: mat('#4a2a28', {}) };
  const led = new THREE.Mesh(cachedGeo('p_led', () => new THREE.SphereGeometry(0.035, 8, 6)), LM.green); led.position.set(0.075, 0.06, 0.232); tilt.add(led);
  const lens = new THREE.Object3D(); lens.position.set(0, 0, 0.31); tilt.add(lens);
  Object.assign(g.userData, { head, led, lens, setLed(c) { led.material = LM[c] || LM.off; } });
  return g;
}
/** 激光发射柱，发射面朝 +Z。heights: 发射孔高度；setOn(bool) */
export function laserPost() {
  const HS = [0.35, 0.75, 1.15];
  const g = grp('laserpost', (k) => { k.add(box(0.32, 0.08, 0.32, 0.02), INK, 'satin', { y: 0.04 }); k.add(box(0.2, 1.3, 0.2, 0.03), '#4a636a', 'satin', { y: 0.7 }); k.add(box(0.24, 0.07, 0.24, 0.02), BRASS, 'gold', { y: 1.37 }); for (const y of HS) { k.add(cyl(0.065, 0.075, 0.06, 12, 0.014), STEEL2, 'chrome', { y, z: 0.115, rx: PI / 2 }); k.add(box(0.21, 0.025, 0.21, 0.004), RED, 'satin', { y: y + 0.1 }); } });
  const on = mat('#5a0a04', { emissive: '#ff1200', glow: 1.2 }), off = mat('#5a1f1a', {});
  const lens = new THREE.Mesh(cachedGeo('p_laserlens', (k) => { for (const y of HS) k.add(sphere(0.04, 8, 6), '#fff', 'matte', { y, z: 0.145, sz: 0.6 }); }), on); g.add(lens);
  Object.assign(g.userData, { heights: HS, led: lens, setOn(v) { lens.material = v ? on : off; } });
  return g;
}
/** 热熔钻机，喷口朝 +Z。bit: 旋转钻头；tip: Vector3 火花点；spin(dt, on) 每帧推进 */
export function drillRig() {
  const g = grp('drill', (k) => {
    for (const [x, z] of [[-0.3, 0.12], [0.3, 0.12], [0, -0.42]]) { k.add(tube([[x * 0.2, 0.72, z * 0.2 - 0.05], [x, 0.03, z]], 0.028, 2, 7), INK, 'metal'); k.add(sphere(0.045, 7, 5), RED, 'rubber', { x, y: 0.03, z }); }
    k.add(box(0.28, 0.26, 0.5, 0.045), GOLD, 'gloss', { y: 0.84, z: -0.08 }); k.add(box(0.29, 0.07, 0.3, 0.01), INK, 'satin', { y: 0.84, z: -0.08 }); k.add(cyl(0.1, 0.12, 0.18, 14, 0.02), '#4a636a', 'metal', { y: 0.84, z: 0.23, rx: PI / 2 }); k.both((q, s) => q.add(cyl(0.062, 0.062, 0.42, 12, 0.03), s > 0 ? RED : TEAL, 'gloss', { x: 0.21 * s, y: 0.86, z: -0.12, rx: PI / 2 }));
    k.add(tube([[0.21, 0.86, 0.1], [0.2, 0.98, 0.2], [0.05, 0.94, 0.25]], 0.016, 8, 5), INK, 'rubber'); k.add(tube([[-0.21, 0.86, 0.1], [-0.2, 0.98, 0.2], [-0.05, 0.94, 0.25]], 0.016, 8, 5), INK, 'rubber'); k.add(cyl(0.05, 0.05, 0.03, 14, 0.008), CREAM, 'gloss', { y: 0.985, z: -0.02 }); k.add(box(0.008, 0.008, 0.045, 0), RED, 'matte', { y: 1.003, z: -0.02, ry: 0.6, ao: 0 }); k.add(torus(0.07, 0.016, 5, 12, PI), INK, 'rubber', { y: 0.97, z: -0.22, ry: PI / 2 });
  });
  const bit = new THREE.Group(); bit.position.set(0, 0.84, 0.36); g.add(bit);
  bit.add(cachedMesh('p_drillbit', (k) => { k.add(cyl(0.05, 0.05, 0.12, 10, 0.01), STEEL2, 'chrome', { rx: PI / 2 }); for (let i = 0; i < 5; i++) k.add(box(0.1 - i * 0.012, 0.03, 0.03, 0.006), STEEL2, 'chrome', { z: 0.07 + i * 0.032, rz: i * 0.9 }); k.add(cyl(0.035, 0.004, 0.09, 8, 0.004), GOLD, 'gold', { z: 0.25, rx: PI / 2 }); }));
  const hot = new THREE.Mesh(cachedGeo('p_drillhot', (k) => k.add(sphere(0.05, 8, 6), '#ffd36b', 'hot')), toyMat); hot.position.set(0, 0, 0.3); hot.visible = false; bit.add(hot);
  let t = 0; Object.assign(g.userData, { bit, tip: V(0, 0.84, 0.68), spin(dt, on = true) { hot.visible = on; if (!on) { g.children[0].position.x = 0; return; } t += dt; bit.rotation.z += dt * 26; g.children[0].position.x = Math.sin(t * 70) * 0.006; hot.scale.setScalar(0.9 + 0.3 * Math.sin(t * 50)); } });
  return g;
}
/** 绞盘吊钩（钩口朝 +Z），约 0.4 高 */
export const winchHook = () => grp('hook', (k) => { k.add(torus(0.05, 0.018, 6, 14), STEEL2, 'chrome', { y: 0.36 }); k.add(box(0.12, 0.12, 0.09, 0.025), RED, 'gloss', { y: 0.27 }); k.add(box(0.124, 0.03, 0.094, 0.006), GOLD, 'satin', { y: 0.27 }); k.add(tube([[0, 0.22, 0], [0, 0.17, -0.02], [0, 0.1, -0.075], [0, 0.03, -0.03], [0, 0.035, 0.05], [0, 0.1, 0.085]], 0.024, 14, 7), STEEL2, 'chrome'); k.add(sphere(0.028, 7, 5), STEEL2, 'chrome', { y: 0.108, z: 0.088 }); });
export const flashbang = () => grp('flashbang', (k) => { k.add(cyl(0.06, 0.06, 0.18, 12, 0.012), '#4a636a', 'satin', { y: 0.1 }); k.add(cyl(0.063, 0.063, 0.03, 12, 0.006), GOLD, 'satin', { y: 0.12 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.add(cyl(0.012, 0.012, 0.008, 6, 0), INK, 'matte', { x: Math.cos(a) * 0.058, y: 0.06, z: Math.sin(a) * 0.058, rx: PI / 2, ry: PI / 2 - a }); } k.add(cyl(0.035, 0.03, 0.04, 10, 0.008), STEEL2, 'metal', { y: 0.21 }); k.add(box(0.03, 0.14, 0.012, 0.004), RED, 'satin', { x: 0.055, y: 0.17, rz: -0.15 }); k.add(torus(0.03, 0.007, 4, 10), STEEL2, 'chrome', { x: -0.055, y: 0.215 }); });
export const crate = (seed = 0) => grp('crate' + (seed % 2), (k) => { const c = seed % 2 ? '#c08a52' : '#b07a45', S = 0.88; k.add(box(S - 0.06, S - 0.06, S - 0.06, 0), '#8f5f35', 'matte', { y: S / 2 }); for (let i = 0; i < 4; i++) k.at({ y: S / 2, ry: (i * PI) / 2 }, () => { for (const y of [-1, 1]) k.add(box(S, 0.12, 0.05, 0), c, 'matte', { y: y * (S / 2 - 0.06), z: S / 2 - 0.02 }); for (const x of [-1, 1]) k.add(box(0.12, S - 0.2, 0.05, 0), c, 'matte', { x: x * (S / 2 - 0.06), z: S / 2 - 0.022 }); k.add(box(0.11, S * 1.02, 0.03, 0), c, 'matte', { z: S / 2 - 0.03, rz: 0.78, k: 0.93 }); for (const x of [-1, 1]) for (const y of [-1, 1]) k.add(box(0.03, 0.03, 0.012, 0), STEEL2, 'metal', { x: x * (S / 2 - 0.06), y: y * (S / 2 - 0.06), z: S / 2 + 0.006 }); }); for (let i = 0; i < 5; i++) k.add(box(S - 0.03, 0.035, 0.155, 0), i % 2 ? c : '#a06c3c', 'matte', { y: S - 0.02, z: -0.34 + i * 0.17 }); });
export const plant = (seed = 0) => grp('plant' + (seed % 2), (k) => { k.add(lathe([[0, 0], [0.18, 0], [0.24, 0.32], [0.27, 0.32], [0.27, 0.4], [0.2, 0.4], [0.2, 0.34], [0, 0.34]], 14, 0.014), seed % 2 ? CREAM : '#d2603a', 'satin'); k.add(ring(0.245, 0.2, 0.035, 14, 0.008), seed % 2 ? TEAL : CREAM, 'satin', { y: 0.2, s: 0.93 }); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.16 + (i % 4) * 0.085, h = 0.62 + ((i * 5) % 7) * 0.09, x = Math.cos(a) * r, z = Math.sin(a) * r; k.add(tube([[x * 0.2, 0.34, z * 0.2], [x * 0.7, h * 0.75, z * 0.7], [x * 1.15, h, z * 1.15]], 0.012, 4, 4), '#3a7a45', 'matte'); k.add(deform(sphere(1, 8, 5), (v) => { v.x *= 0.1 * (1 - Math.max(0, v.z) * 0.5); v.y = v.y * 0.022 - v.z * v.z * 0.05; v.z *= 0.2; }), ['#4f9a5c', '#3f8f55', '#6fb56a'][i % 3], 'satin', { x: x * 1.4, y: h + 0.02, z: z * 1.4, ry: PI / 2 - a, rx: 0.25 }); } });
export const desk = () => grp('desk', (k) => { k.add(box(1.75, 0.07, 0.8, 0.02), WOOD2, 'gloss', { y: 0.76 }); k.both((q, s) => { q.add(box(0.46, 0.7, 0.66, 0.02), WOOD, 'satin', { x: 0.6 * s, y: 0.37 }); for (const y of [0.18, 0.38, 0.58]) { q.add(box(0.4, 0.17, 0.02, 0.008), WOOD2, 'satin', { x: 0.6 * s, y, z: 0.332 }); q.add(sphere(0.02, 6, 5), BRASS, 'gold', { x: 0.6 * s, y, z: 0.35 }); } }); k.add(box(0.8, 0.45, 0.03, 0.008), WOOD, 'satin', { y: 0.5, z: -0.28 }); k.add(box(0.62, 0.012, 0.42, 0.004), '#2b6b5a', 'matte', { y: 0.8, z: 0.06, ao: 0 }); // 桌垫、文件、台灯、电话
  k.add(box(0.24, 0.03, 0.32, 0.004), CREAM, 'matte', { x: 0.05, y: 0.815, z: 0.08, ry: 0.15 }); k.add(box(0.2, 0.05, 0.28, 0.006), RED, 'satin', { x: 0.62, y: 0.82, z: -0.1, ry: -0.2 }); k.add(box(0.19, 0.045, 0.27, 0.006), TEAL, 'satin', { x: 0.62, y: 0.865, z: -0.1, ry: 0.1 }); k.add(cyl(0.09, 0.08, 0.03, 14, 0.008), BRASS, 'gold', { x: -0.6, y: 0.81, z: -0.1 }); k.add(tube([[-0.6, 0.82, -0.1], [-0.62, 1.05, -0.14], [-0.55, 1.18, -0.04]], 0.014, 8, 6), BRASS, 'gold'); k.add(lathe([[0.15, 0], [0.06, 0.1], [0, 0.11]], 14, 0.008), '#2f8f6a', 'gloss', { x: -0.53, y: 1.12, z: 0 }); k.add(sphere(0.045, 8, 6), '#fff0c0', 'glow', { x: -0.53, y: 1.12, z: 0 });
  k.add(box(0.2, 0.07, 0.17, 0.02), INK, 'gloss', { x: -0.32, y: 0.835, z: 0.05, ry: 0.2 }); k.add(capsule(0.028, 0.18, 3, 7), INK, 'gloss', { x: -0.32, y: 0.9, z: 0.0, rz: PI / 2, ry: 0.2 }); k.add(cyl(0.045, 0.045, 0.014, 12, 0.004), CREAM, 'gloss', { x: -0.315, y: 0.875, z: 0.075 }); });
export const lamp = () => grp('lamp', (k) => { k.add(cyl(0.2, 0.17, 0.05, 16, 0.014), BRASS, 'gold', { y: 0.025 }); k.add(cyl(0.022, 0.022, 1.4, 8, 0.004), BRASS, 'gold', { y: 0.74 }); k.add(sphere(0.045, 8, 6), BRASS, 'gold', { y: 0.55 }); k.add(lathe([[0.27, 0], [0.16, 0.3], [0.13, 0.3], [0.24, 0]], 16, 0.006, { closed: true }), '#f7c56b', [0.7, 0, 0.35], { y: 1.36, ao: 0 }); k.add(ring(0.275, 0.255, 0.03, 16, 0.006), RED, 'satin', { y: 1.37 }); k.add(sphere(0.085, 9, 7), '#fff2c8', 'glow', { y: 1.44 }); });
/** 挂牌/招牌：宽约 1.6，文字贴图。{color, w, h, stand:带立柱} */
export function sign(text, { color = RED, ink = CREAM, w = 1.6, h = 0.46, stand = false } = {}) {
  const y0 = stand ? 1.0 : 0, g = grp(`sign${w}x${h}${stand ? 's' : ''}${color}`, (k) => { k.add(box(w, h, 0.08, 0.025), BRASS, 'gold', { y: y0 + h / 2 }); k.add(box(w - 0.07, h - 0.07, 0.1, 0.02), color, 'satin', { y: y0 + h / 2 }); if (stand) k.both((q, s) => { q.add(cyl(0.03, 0.03, 1, 8, 0.004), STEEL, 'metal', { x: s * w * 0.36, y: 0.5 }); q.add(cyl(0.12, 0.12, 0.03, 12, 0.008), INK, 'satin', { x: s * w * 0.36, y: 0.015 }); }); });
  const m = new THREE.Mesh(cachedGeo(`signq${w}x${h}`, () => quad(w - 0.12, h - 0.1)), texMat('sign|' + text + color + w + h, () => textTex(512, Math.round((512 * (h - 0.1)) / (w - 0.12)), (c, W, H) => fitText(c, text, W / 2, H / 2 + H * 0.04, W * 0.94, H * 0.8, { color: ink, stroke: ink, sw: H * 0.025 })), { transparent: true, polygonOffset: true })); m.position.set(0, y0 + h / 2, 0.052); g.add(m); return g;
}
export const barrier = () => grp('barrier', (k) => { k.both((q, s) => { q.add(box(0.07, 0.95, 0.07, 0.015), CREAM, 'satin', { x: 0.68 * s, y: 0.48 }); q.add(box(0.1, 0.06, 0.5, 0.02), INK, 'satin', { x: 0.68 * s, y: 0.03 }); q.add(cyl(0.07, 0.07, 0.06, 12, 0.016), '#ffb02a', 'glow', { x: 0.68 * s, y: 1.0 }); }); for (const y of [0.76, 0.44]) { k.add(box(1.6, 0.2, 0.05, 0.015), CREAM, 'satin', { y, z: 0.05 }); for (let i = 0; i < 5; i++) { const x = -0.64 + i * 0.32, w = 0.08, h = 0.1; k.add(hexa([[x - w, y - h, 0.07], [x + w * 0.4, y - h, 0.07], [x - w * 0.4 + 0.06, y + h, 0.07], [x + w + 0.06, y + h, 0.07], [x - w, y - h, 0.082], [x + w * 0.4, y - h, 0.082], [x - w * 0.4 + 0.06, y + h, 0.082], [x + w + 0.06, y + h, 0.082]], 0), RED, 'satin', { ao: 0 }); } } });
