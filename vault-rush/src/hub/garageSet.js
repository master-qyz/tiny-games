// 安全屋的静态布景：旧车库房间、作战照片板、工作台、休息角、入案墙、奖杯柜、生意沙盘。
// 房间：x -9.5..9.5，z -7..7，正面（+Z）敞开；墙是单面的，从外面看是透明的。
import * as THREE from 'three';
import { Kit, box, cyl, lathe, quad, soft, sphere, torus, tube, cachedGeo } from '../art/kit.js';
import { toyMat, mat, textTex, fitText, DISPLAY } from '../art/materials.js';
import { BANKS } from '../data/config.js';
import { drawBank } from '../ui/bankart.js';
import { money } from '../core/util.js';

export const ROOM = { x: 9.5, z: 7, h: 5.8 };
/** 各角落的位置，供镜头与角色走位使用 */
export const SPOT = {
  board: [-1.3, 3.15, -6.9], bench: [-8.6, 1.1, -1.9], mug: [-6.9, 0, -6.1], lounge: [-6.6, 0, 3.4], cabinet: [7.4, 0, -6.55], table: [7.3, 0, -2.0], pile: [7.0, 0, 2.7], van: [2.4, 0, 1.7],
};
const C = { cream: '#efdcb4', teal: '#1f6f6b', tealD: '#14504f', ink: '#2a1d1a', red: '#ef4a2a', orange: '#f58a2c', gold: '#ffc23d', wood: '#a9703f', woodD: '#7a4c2c', concrete: '#c9ad86', steel: '#8d9a98' };

function room() {
  const k = new Kit({ ao: 0.05 }), { x: X, z: Z, h: H } = ROOM;
  // 地面：水泥大板 + 屋外沥青
  k.add(quad(60, 30), '#8f6f58', 'matte', { rx: -Math.PI / 2, y: -0.03, z: Z + 14.9 });
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) k.add(quad(3.76, 3.46), (i + j) % 2 ? '#cfb48c' : '#c7aa81', 'satin', { rx: -Math.PI / 2, x: -7.6 + i * 3.8, z: -5.25 + j * 3.5 });
  k.add(quad(X * 2, Z * 2), '#a3835f', 'matte', { rx: -Math.PI / 2, y: -0.006 });
  k.add(box(X * 2 + 0.6, 0.12, 0.3), C.gold, 'matte', { y: -0.03, z: Z + 0.12 });
  // 停车位框线
  k.at({ x: SPOT.van[0], z: SPOT.van[2], ry: -0.62 }, (q) => { for (const s of [-1, 1]) q.add(quad(0.12, 6.4), '#fff3d2', 'matte', { rx: -Math.PI / 2, x: s * 1.75, y: 0.008 }); q.add(quad(3.62, 0.12), '#fff3d2', 'matte', { rx: -Math.PI / 2, z: -3.2, y: 0.008 }); });
  // 三面墙：上奶油、下青绿、中间三色腰线
  const wall = (w, o, holes = []) => k.at(o, (q) => {
    q.add(quad(w, 1.5), C.teal, 'satin', { y: 0.75 });
    q.add(quad(w, H - 1.5), C.cream, 'matte', { y: 1.5 + (H - 1.5) / 2 });
    [C.red, C.orange, C.gold].forEach((c, i) => q.add(box(w, 0.13, 0.03, 0.004), c, 'satin', { y: 1.57 + i * 0.13, z: 0.01 }));
    q.add(box(w, 0.2, 0.08, 0.02), C.tealD, 'satin', { y: 0.1, z: 0.03 });
    q.add(box(w, 0.22, 0.2, 0.03), C.woodD, 'satin', { y: H - 0.1, z: 0.08 });
    for (const [hx, hy, hw, hh] of holes) { // 工业窗：暖色天光
      q.add(box(hw + 0.26, hh + 0.26, 0.1, 0.03), C.tealD, 'satin', { x: hx, y: hy, z: 0.03 });
      q.add(quad(hw, hh), (x, y) => (y > hy + hh * 0.1 ? '#ffcf86' : '#ff9d5c'), 'warm', { x: hx, y: hy, z: 0.1 });
      for (let i = 1; i < 4; i++) q.add(box(0.05, hh, 0.05, 0.01), C.tealD, 'satin', { x: hx - hw / 2 + (hw * i) / 4, y: hy, z: 0.12 });
      for (let i = 1; i < 3; i++) q.add(box(hw, 0.05, 0.05, 0.01), C.tealD, 'satin', { x: hx, y: hy - hh / 2 + (hh * i) / 3, z: 0.12 });
    }
  });
  wall(X * 2, { z: -Z }, [[-8.0, 4.55, 2.2, 1.2], [3.75, 3.95, 2.1, 2.1]]);
  wall(Z * 2, { x: -X, ry: Math.PI / 2 }, [[-4.0, 3.95, 3.2, 2.1]]);
  wall(Z * 2, { x: X, ry: -Math.PI / 2 }, [[2.2, 3.95, 3.2, 2.1]]);
  // 屋架与吊灯
  for (const z of [-4.2, 0.2]) k.add(box(X * 2, 0.26, 0.24, 0.03), C.woodD, 'satin', { y: H + 0.04, z });
  for (const [x, z, y] of [[-6.4, 2.6, 4.4], [3.4, -2.2, 5.1], [3.4, 3.0, 5.2]]) {
    k.add(cyl(0.02, 0.02, H - y, 6), C.ink, 'matte', { x, y: y + (H - y) / 2, z });
    k.add(lathe([[0.1, 0.3], [0.16, 0.2], [0.55, -0.12], [0.5, -0.12], [0.1, 0.16]], 18, 0.01), C.red, 'gloss', { x, y, z });
    k.add(sphere(0.15, 10, 8), '#ffe0a0', 'glow', { x, y: y - 0.04, z });
  }
  return k.mesh({ cast: false });
}

/** 工作台：洞洞板挂满工具 */
function bench() {
  const k = new Kit();
  k.at({ x: -ROOM.x, z: SPOT.bench[2], ry: Math.PI / 2 }, (q) => {
    q.add(box(4.4, 0.14, 0.95, 0.03), C.wood, 'satin', { y: 0.95, z: 0.55 });
    for (const x of [-2, -0.7, 0.7, 2]) q.add(box(0.14, 0.9, 0.8, 0.02), C.woodD, 'satin', { x, y: 0.45, z: 0.5 });
    q.add(box(1.15, 0.62, 0.78, 0.03), C.red, 'paint', { x: 1.35, y: 0.55, z: 0.52 }); for (let i = 0; i < 3; i++) q.add(box(0.5, 0.05, 0.06, 0.02), C.gold, 'gold', { x: 1.35, y: 0.38 + i * 0.19, z: 0.94 });
    q.add(box(4.3, 1.75, 0.07, 0.02), C.wood, 'matte', { y: 2.2 + 0.05, z: 0.05 }); q.add(box(4.5, 0.12, 0.13, 0.02), C.woodD, 'satin', { y: 3.16, z: 0.07 });
    // 挂具：扳手、锤子、断线钳、绳盘、锯
    const wrench = (x, y, s) => { q.add(box(0.09 * s, 0.72 * s, 0.05), C.steel, 'metal', { x, y, z: 0.13 }); q.add(torus(0.12 * s, 0.045 * s, 6, 12, 4.6), C.steel, 'metal', { x, y: y + 0.42 * s, z: 0.13, rz: 2.5 }); };
    wrench(-1.9, 2.25, 1.1); wrench(-1.55, 2.2, 0.9); wrench(-1.26, 2.16, 0.72);
    q.add(box(0.08, 0.8, 0.07), C.wood, 'satin', { x: -0.72, y: 2.15, z: 0.13 }); q.add(box(0.42, 0.18, 0.16, 0.03), C.steel, 'metal', { x: -0.72, y: 2.58, z: 0.14 });
    q.both((r, s) => { r.add(box(0.09, 0.62, 0.06), C.red, 'gloss', { x: 0.1 + 0.11 * s, y: 1.98, z: 0.13, rz: -0.16 * s }); }); q.add(cyl(0.1, 0.1, 0.08, 10), C.steel, 'metal', { x: 0.1, y: 2.34, z: 0.13, rx: Math.PI / 2 }); q.both((r, s) => r.add(box(0.09, 0.32, 0.05), C.steel, 'metal', { x: 0.1 + 0.05 * s, y: 2.52, z: 0.13, rz: 0.2 * s }));
    q.add(torus(0.3, 0.075, 8, 22), '#e9c98a', 'cloth', { x: 0.95, y: 2.3, z: 0.14 }); q.add(torus(0.3, 0.075, 8, 22), '#d9b877', 'cloth', { x: 0.97, y: 2.27, z: 0.24 });
    q.add(box(0.75, 0.24, 0.02), C.steel, 'metal', { x: 1.75, y: 2.45, z: 0.12, rz: -0.1 }); q.add(box(0.26, 0.3, 0.07, 0.03), C.orange, 'gloss', { x: 1.3, y: 2.5, z: 0.12, rz: -0.1 });
    // 桌上：台灯、喷枪罐、图纸卷、台钳
    q.add(cyl(0.2, 0.2, 0.05, 16), C.ink, 'satin', { x: -1.8, y: 1.05, z: 0.55 }); q.add(cyl(0.025, 0.025, 0.55, 6), C.ink, 'satin', { x: -1.72, y: 1.3, z: 0.55, rz: -0.3 }); q.add(lathe([[0.04, 0.14], [0.2, -0.08], [0.17, -0.08], [0.03, 0.1]], 14, 0.01), C.gold, 'gloss', { x: -1.55, y: 1.58, z: 0.55, rz: 0.6 }); q.add(sphere(0.07, 8, 6), '#ffe9b8', 'glow', { x: -1.52, y: 1.52, z: 0.55 });
    q.add(cyl(0.06, 0.06, 0.8, 10), '#f4efe0', 'matte', { x: -0.85, y: 1.09, z: 0.6, rz: Math.PI / 2, ry: 0.3 }); q.add(cyl(0.05, 0.05, 0.7, 10), '#9fc3c0', 'matte', { x: -0.8, y: 1.08, z: 0.76, rz: Math.PI / 2, ry: -0.1 });
    q.add(box(0.34, 0.2, 0.24, 0.04), C.teal, 'metal', { x: 1.75, y: 1.13, z: 0.6 }); q.add(box(0.12, 0.2, 0.3, 0.03), C.teal, 'metal', { x: 1.9, y: 1.3, z: 0.6 }); q.add(cyl(0.02, 0.02, 0.4, 6), C.steel, 'metal', { x: 1.75, y: 1.2, z: 0.82, rz: Math.PI / 2 });
    for (let i = 0; i < 3; i++) q.add(cyl(0.09, 0.09, 0.26, 12), [C.red, C.gold, C.teal][i], 'gloss', { x: 0.55 + i * 0.22, y: 1.15, z: 0.42 });
  });
  // 地上：轮胎堆、油桶
  for (let i = 0; i < 3; i++) k.add(torus(0.34, 0.15, 8, 20), '#3a2c28', 'rubber', { x: -8.7 + i * 0.03, y: 0.16 + i * 0.29, z: 0.95, rx: Math.PI / 2 });
  k.add(cyl(0.36, 0.36, 1.05, 18), C.orange, 'paint', { x: -8.85, y: 0.53, z: -4.85 }); for (const y of [0.3, 0.76]) k.add(torus(0.36, 0.03, 6, 20), '#c96a1c', 'paint', { x: -8.85, y, z: -4.85, rx: Math.PI / 2 });
  return k.mesh();
}

/** 休息角：沙发、地毯、茶几、收音机、落地灯 */
function lounge() {
  const k = new Kit(), [lx, , lz] = SPOT.lounge;
  k.add(cyl(2.25, 2.25, 0.03, 40), C.red, 'cloth', { x: lx, y: 0.012, z: lz, ao: 0 }); k.add(cyl(1.75, 1.75, 0.035, 40), C.orange, 'cloth', { x: lx, y: 0.016, z: lz, ao: 0 }); k.add(cyl(1.2, 1.2, 0.04, 36), C.gold, 'cloth', { x: lx, y: 0.02, z: lz, ao: 0 });
  k.at({ x: -8.35, z: lz - 0.1, ry: Math.PI / 2 }, (q) => { // 长沙发，面朝 +X
    q.add(soft(3.3, 0.42, 1.05, 0.12), '#c8652c', 'cloth', { y: 0.35 }); q.add(soft(3.3, 0.85, 0.36, 0.14), '#b95724', 'cloth', { y: 0.78, z: -0.42 });
    q.both((r, s) => r.add(soft(0.36, 0.66, 1.08, 0.14), '#b95724', 'cloth', { x: 1.62 * s, y: 0.5 })); for (let i = -1; i <= 1; i++) q.add(soft(0.92, 0.2, 0.84, 0.08), '#df7f3e', 'cloth', { x: i * 0.96, y: 0.6, z: 0.06 });
    q.add(soft(0.48, 0.44, 0.16, 0.08), C.gold, 'cloth', { x: -1.12, y: 0.88, z: -0.14, rx: -0.25, rz: 0.2 }); q.both((r, s) => { r.add(cyl(0.05, 0.04, 0.16, 8), C.woodD, 'satin', { x: 1.45 * s, y: 0.08, z: 0.4 }); });
  });
  k.add(cyl(0.62, 0.62, 0.07, 28), C.wood, 'gloss', { x: lx + 0.1, y: 0.46, z: lz }); k.add(cyl(0.1, 0.24, 0.42, 12), C.woodD, 'satin', { x: lx + 0.1, y: 0.22, z: lz });
  k.add(box(0.42, 0.05, 0.3), '#fff3d2', 'matte', { x: lx, y: 0.52, z: lz + 0.2, ry: 0.4 }); k.add(cyl(0.07, 0.06, 0.15, 10), C.red, 'gloss', { x: lx + 0.42, y: 0.57, z: lz - 0.16 }); k.add(cyl(0.07, 0.06, 0.15, 10), C.cream, 'gloss', { x: lx - 0.2, y: 0.57, z: lz - 0.3 });
  // 收音机柜
  k.at({ x: -8.85, z: 6.15, ry: Math.PI / 2 }, (q) => { q.add(box(1.1, 0.7, 0.6, 0.04), C.wood, 'satin', { y: 0.45 }); q.both((r, s) => r.add(cyl(0.17, 0.17, 0.03, 18), C.ink, 'cloth', { x: 0.3 * s, y: 0.45, z: 0.31, rx: Math.PI / 2 })); q.add(box(0.7, 0.34, 0.34, 0.06), C.cream, 'gloss', { y: 0.97 }); q.add(cyl(0.1, 0.1, 0.03, 14), C.red, 'gloss', { x: 0.2, y: 0.97, z: 0.18, rx: Math.PI / 2 }); q.add(box(0.26, 0.12, 0.02), '#ffdf9a', 'warm', { x: -0.14, y: 1.0, z: 0.18 }); });
  // 落地灯
  k.add(cyl(0.24, 0.24, 0.05, 18), C.ink, 'satin', { x: -8.8, y: 0.03, z: 1.35 }); k.add(cyl(0.025, 0.025, 1.7, 8), C.gold, 'gold', { x: -8.8, y: 0.88, z: 1.35 }); k.add(lathe([[0.2, 0.42], [0.36, 0], [0.33, 0], [0.18, 0.4]], 20, 0.01), '#ffd58a', 'warm', { x: -8.8, y: 1.62, z: 1.35 });
  return k.mesh();
}

/** 入案墙：身高刻度，技能页背景 */
function mugWall() {
  const [x, , z] = SPOT.mug, g = new THREE.Group();
  const t = textTex(512, 512, (c, w, h) => {
    c.fillStyle = '#f7ecd0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { const y = h - 40 - i * 60; c.fillStyle = i % 2 ? '#2a1d1a' : '#ef4a2a'; c.fillRect(0, y - 2, w, i % 2 ? 4 : 7); fitText(c, String(100 + i * 15), 44, y - 22, 80, 34, { font: '"Barlow Condensed",Arial', weight: 700 }); fitText(c, String(100 + i * 15), w - 44, y - 22, 80, 34, { font: '"Barlow Condensed",Arial', weight: 700 }); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); m.position.set(x, 1.78, -ROOM.z + 0.06); m.receiveShadow = true;
  const k = new Kit(); k.add(box(2.95, 2.95, 0.05, 0.02), C.ink, 'satin', { x, y: 1.78, z: -ROOM.z + 0.02 }); k.add(cyl(0.75, 0.8, 0.12, 28), C.ink, 'satin', { x, y: 0.06, z }); k.add(torus(0.74, 0.03, 6, 32), C.gold, 'gold', { x, y: 0.12, z, rx: Math.PI / 2 });
  g.add(m, k.mesh()); return g;
}

/** 奖杯柜：3x2 六格，返回格子中心 */
function cabinet() {
  const [x, , z] = SPOT.cabinet, k = new Kit(), slots = [];
  const W = 3.5, H = 3.1;
  k.add(box(W + 0.3, H + 0.2, 0.08, 0.02), C.woodD, 'satin', { x, y: 0.5 + H / 2, z: z - 0.36 }); k.add(box(W + 0.36, 0.42, 0.95, 0.04), C.woodD, 'satin', { x, y: 0.21, z });
  for (let i = 0; i <= 3; i++) k.add(box(0.11, H, 0.74, 0.02), C.wood, 'satin', { x: x - W / 2 + (W * i) / 3, y: 0.45 + H / 2, z });
  for (let i = 0; i <= 2; i++) k.add(box(W + 0.12, 0.11, 0.78, 0.02), C.wood, 'satin', { x, y: 0.47 + (H * i) / 2, z });
  k.add(box(W + 0.5, 0.18, 0.95, 0.04), C.woodD, 'satin', { x, y: 0.5 + H + 0.1, z });
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const sx = x - W / 3 + (W * c) / 3, sy = 0.53 + (H * (1 - r)) / 2; slots.push(new THREE.Vector3(sx, sy, z)); k.add(quad(W / 3 - 0.12, H / 2 - 0.12), '#2f8178', 'satin', { x: sx, y: sy + H / 4 - 0.05, z: z - 0.3 }); k.add(box(0.5, 0.04, 0.1, 0.01), '#ffe0a0', 'glow', { x: sx, y: sy + H / 2 - 0.14, z: z + 0.22 }); k.add(cyl(0.28, 0.3, 0.09, 20), C.cream, 'gloss', { x: sx, y: sy + 0.045, z }); }
  return { mesh: k.mesh(), slots };
}

/** 生意沙盘桌；slots 为六栋小楼位置 */
function tableTop() {
  const [x, , z] = SPOT.table, k = new Kit(), slots = [];
  k.add(box(3.3, 0.16, 2.1, 0.04), C.woodD, 'satin', { x, y: 0.86, z }); k.add(box(3.1, 0.06, 1.9, 0.02), '#7fae7a', 'cloth', { x, y: 0.95, z });
  for (const [a, b] of [[-1.45, -0.85], [1.45, -0.85], [-1.45, 0.85], [1.45, 0.85]]) k.add(cyl(0.07, 0.05, 0.8, 8), C.woodD, 'satin', { x: x + a, y: 0.4, z: z + b });
  k.add(box(3.1, 0.02, 0.24, 0.004), '#7b6a66', 'matte', { x, y: 0.985, z }); for (let i = 0; i < 9; i++) k.add(box(0.18, 0.02, 0.03, 0.004), '#fff3d2', 'matte', { x: x - 1.36 + i * 0.34, y: 0.988, z });
  for (let i = 0; i < 6; i++) slots.push(new THREE.Vector3(x - 1.0 + (i % 3) * 1.0, 0.98, z + (i < 3 ? -0.52 : 0.52)));
  return { mesh: k.mesh(), slots };
}

/** 六门生意的小楼模型（约 0.7m） */
const SHOP = [
  (k) => { k.add(box(0.7, 0.5, 0.56, 0.04), '#8fcac4', 'satin', { y: 0.25 }); k.add(box(0.78, 0.1, 0.64, 0.03), '#fff3d2', 'satin', { y: 0.53 }); k.add(cyl(0.17, 0.17, 0.04, 20), C.ink, 'satin', { y: 0.27, z: 0.29, rx: Math.PI / 2 }); k.add(cyl(0.13, 0.13, 0.05, 20), '#dff6f4', 'warm', { y: 0.27, z: 0.295, rx: Math.PI / 2 }); k.add(box(0.5, 0.16, 0.06, 0.02), C.red, 'gloss', { y: 0.66, z: 0.2 }); },
  (k) => { k.add(box(0.66, 0.42, 0.52, 0.03), C.red, 'satin', { y: 0.21 }); k.add(box(0.9, 0.08, 0.72, 0.03), C.ink, 'satin', { y: 0.46 }); k.add(box(0.6, 0.12, 0.44, 0.03), C.ink, 'satin', { y: 0.55 }); k.add(box(0.34, 0.2, 0.03), '#ffdf9a', 'warm', { y: 0.2, z: 0.265 }); k.both((q, s) => q.add(sphere(0.07, 10, 8), '#ff7a4a', 'glow', { x: 0.34 * s, y: 0.36, z: 0.34 })); k.add(lathe([[0.05, 0], [0.18, 0.12], [0.16, 0.12]], 16, 0.01), C.cream, 'gloss', { y: 0.62 }); },
  (k) => { k.both((q, s) => q.add(box(0.12, 0.42, 0.6, 0.03), C.cream, 'satin', { x: 0.32 * s, y: 0.21 })); for (let i = 0; i < 5; i++) k.add(box(0.8, 0.1, 0.13, 0.02), i % 2 ? '#fff3d2' : '#3f9aa0', 'satin', { y: 0.46, z: -0.26 + i * 0.13 }); k.add(cyl(0.1, 0.1, 0.42, 12), C.red, 'cloth', { x: -0.18, y: 0.2 }); k.add(cyl(0.1, 0.1, 0.42, 12), C.gold, 'cloth', { x: 0.18, y: 0.2, z: -0.1 }); k.add(box(0.5, 0.18, 0.05, 0.02), C.gold, 'warm', { y: 0.62 }); },
  (k) => { k.add(box(0.7, 0.56, 0.56, 0.05), '#8e2f45', 'satin', { y: 0.28 }); for (let i = 0; i < 4; i++) k.add(box(0.05, 0.4, 0.02, 0.005), i % 2 ? '#ff9d5c' : '#ffcf6b', 'glow', { x: -0.27 + i * 0.18, y: 0.32, z: 0.29 }); k.add(cyl(0.02, 0.02, 0.14, 6), C.ink, 'satin', { y: 0.62 }); k.add(sphere(0.16, 12, 9), '#dfe6e8', 'chrome', { y: 0.8 }); },
  (k) => { k.add(box(0.78, 0.07, 0.6, 0.02), C.cream, 'satin', { y: 0.035 }); k.add(box(0.62, 0.4, 0.42, 0.02), '#e9d8b4', 'satin', { y: 0.27, z: -0.05 }); for (let i = 0; i < 4; i++) k.add(cyl(0.04, 0.045, 0.4, 10), '#fff8e6', 'satin', { x: -0.27 + i * 0.18, y: 0.27, z: 0.2 }); k.add(box(0.76, 0.08, 0.6, 0.02), C.gold, 'gold', { y: 0.5 }); k.add(box(0.44, 0.08, 0.4, 0.02), C.cream, 'satin', { y: 0.58 }); k.add(box(0.2, 0.24, 0.02), C.red, 'satin', { y: 0.24, z: 0.17 }); },
  (k) => { k.add(cyl(0.42, 0.44, 0.05, 26), '#4fa5a8', 'gloss', { y: 0.025 }); k.add(cyl(0.26, 0.33, 0.12, 20), '#f1d79a', 'matte', { y: 0.09 }); k.add(tube([[0.05, 0.12, 0], [0.1, 0.35, 0], [0.02, 0.58, 0]], 0.035, 8, 7), C.wood, 'satin'); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.add(sphere(1, 8, 6), '#3f8f55', 'satin', { x: 0.02 + Math.cos(a) * 0.15, y: 0.57, z: Math.sin(a) * 0.15, ry: -a, rz: -0.45, sx: 0.18, sy: 0.02, sz: 0.06 }); } k.add(box(0.2, 0.15, 0.16, 0.02), C.cream, 'satin', { x: -0.14, y: 0.21, z: 0.03 }); k.add(box(0.24, 0.05, 0.2, 0.02), C.red, 'satin', { x: -0.14, y: 0.31, z: 0.03 }); },
];
export function shopModel(i, owned) {
  const g = new THREE.Mesh(owned ? cachedGeo('hub_shop' + i, SHOP[i]) : cachedGeo('hub_lot', (k) => { k.add(box(0.66, 0.05, 0.5, 0.01), '#9fb98a', 'matte', { y: 0.025 }); k.add(cyl(0.015, 0.015, 0.3, 5), C.woodD, 'satin', { y: 0.18 }); k.add(box(0.3, 0.17, 0.03, 0.01), C.cream, 'satin', { y: 0.3 }); k.add(box(0.18, 0.03, 0.02, 0.004), C.red, 'satin', { y: 0.3, z: 0.02 }); }), toyMat);
  g.castShadow = g.receiveShadow = true; return g;
}

/** 作战照片板：六张照片 + 红线 + 图钉。redraw(state) 刷新 */
function planBoard() {
  const W = 1400, H = 660, bw = 6.7, bh = 3.16, [x, y] = SPOT.board;
  let st = null;
  const at = (i) => [160 + i * 216, i % 2 ? 430 : 210];
  const tex = textTex(W, H, (g) => {
    g.fillStyle = '#c99a5f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1500; i++) { g.fillStyle = i % 3 ? 'rgba(122,76,44,.22)' : 'rgba(255,236,196,.25)'; g.fillRect((i * 7919) % W, (i * 104729) % H, 4, 3); }
    // 便签与地图碎片
    g.save(); g.translate(1170, 110); g.rotate(0.07); g.fillStyle = '#ffe08a'; g.fillRect(-90, -56, 180, 112); fitText(g, '警报响后再贪十秒？', 0, -14, 160, 24); fitText(g, '不要！', 0, 24, 160, 30, { color: '#b92f17' }); g.restore();
    g.save(); g.translate(120, 520); g.rotate(-0.06); g.fillStyle = '#dcebd8'; g.fillRect(-88, -62, 176, 124); g.strokeStyle = '#1f6f6b'; g.lineWidth = 6; g.beginPath(); g.moveTo(-80, 30); g.lineTo(-20, 20); g.lineTo(0, -50); g.moveTo(-20, 20); g.lineTo(80, 40); g.stroke(); g.strokeStyle = '#ef4a2a'; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(-80, 46); g.lineTo(40, 8); g.lineTo(60, -40); g.stroke(); g.setLineDash([]); g.restore();
    const top = st ? st.topBank() : 0;
    // 红线
    g.strokeStyle = '#d8321a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); BANKS.forEach((_, i) => { const [px, py] = at(i); i ? g.lineTo(px, py - 92) : g.moveTo(px, py - 92); }); g.stroke();
    BANKS.forEach((b, i) => {
      const [px, py] = at(i), open = i <= top;
      g.save(); g.translate(px, py); g.rotate([-0.05, 0.04, -0.03, 0.05, -0.04, 0.03][i]);
      g.fillStyle = 'rgba(42,29,26,.35)'; g.fillRect(-98, -100, 206, 216); g.fillStyle = '#fffaf0'; g.fillRect(-104, -108, 208, 216);
      const c = document.createElement('canvas'); c.width = 188; c.height = 146; drawBank(c.getContext('2d'), 188, 146, b, { locked: !open }); g.drawImage(c, -94, -98);
      fitText(g, open || i === top + 1 ? b.name : '？？？', 0, 72, 190, 28); if (!open && i === top + 1) fitText(g, money(b.unlock), 0, -24, 170, 46, { color: '#ffc23d', stroke: '#2a1d1a', sw: 9, font: '"Barlow Condensed",' + DISPLAY, weight: 800 });
      if (st && st.bank(i).wins > 0) { g.rotate(-0.2); g.strokeStyle = '#d8321a'; g.lineWidth = 6; g.strokeRect(-72, -46, 144, 52); fitText(g, '搬空过', 0, -19, 130, 40, { color: '#d8321a' }); }
      g.restore();
    });
    BANKS.forEach((_, i) => { const [px, py] = at(i); g.fillStyle = 'rgba(42,29,26,.4)'; g.beginPath(); g.arc(px + 4, py - 87, 13, 0, 7); g.fill(); g.fillStyle = '#ef4a2a'; g.beginPath(); g.arc(px, py - 92, 13, 0, 7); g.fill(); g.fillStyle = '#ffb3a0'; g.beginPath(); g.arc(px - 4, py - 96, 4, 0, 7); g.fill(); });
  });
  tex.anisotropy = 8;
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.12 }));
  m.position.set(x, y, -ROOM.z + 0.13); m.receiveShadow = true;
  const k = new Kit(); const f = 0.17; k.add(box(bw + f * 2, bh + f * 2, 0.1, 0.03), C.woodD, 'satin', { x, y, z: -ROOM.z + 0.05 }); for (const s of [-1, 1]) { k.add(box(bw + f * 2, f, 0.2, 0.04), C.wood, 'gloss', { x, y: y + s * (bh / 2 + f / 2), z: -ROOM.z + 0.12 }); k.add(box(f, bh, 0.2, 0.04), C.wood, 'gloss', { x: x + s * (bw / 2 + f / 2), y, z: -ROOM.z + 0.12 }); }
  for (const s of [-1, 0, 1]) { k.add(lathe([[0.05, 0.12], [0.17, -0.06], [0.14, -0.06], [0.03, 0.08]], 14, 0.01), C.ink, 'satin', { x: x + s * 2.2, y: y + bh / 2 + 0.5, z: -ROOM.z + 0.5, rx: 0.5 }); k.add(sphere(0.07, 8, 6), '#ffe9b8', 'glow', { x: x + s * 2.2, y: y + bh / 2 + 0.44, z: -ROOM.z + 0.5 }); k.add(cyl(0.02, 0.02, 0.5, 6), C.ink, 'satin', { x: x + s * 2.2, y: y + bh / 2 + 0.6, z: -ROOM.z + 0.26, rx: 1.3 }); }
  g.add(m, k.mesh({ cast: false }));
  const pos = (i) => { const [px, py] = at(i); return new THREE.Vector3(x + (px / W - 0.5) * bw, y - (py / H - 0.5) * bh, -ROOM.z + 0.2); };
  return { group: g, pos, redraw(s) { st = s; tex.redraw(); } };
}

/** 点钞桌与保险柜，摆在现金堆旁 */
function vaultCorner() {
  const k = new Kit();
  k.at({ x: 8.7, z: 5.75, ry: -Math.PI / 2 }, (q) => { q.add(box(1.5, 1.7, 1.2, 0.08), C.tealD, 'paint', { y: 0.87 }); q.add(box(1.26, 1.44, 0.08, 0.04), C.teal, 'paint', { y: 0.87, z: 0.61 }); q.add(cyl(0.24, 0.24, 0.1, 20), C.gold, 'gold', { x: -0.15, y: 0.95, z: 0.69, rx: Math.PI / 2 }); for (let i = 0; i < 3; i++) q.add(box(0.6, 0.05, 0.05, 0.02), C.gold, 'gold', { x: -0.15, y: 0.95, z: 0.76, rz: (i * Math.PI) / 3 }); q.add(cyl(0.09, 0.09, 0.08, 14), C.cream, 'gloss', { x: 0.36, y: 1.05, z: 0.68, rx: Math.PI / 2 }); });
  // 现金堆底下的木托盘
  const [px, , pz] = SPOT.pile;
  for (let i = 0; i < 9; i++) k.add(box(3.5, 0.05, 0.26, 0.01), i % 2 ? C.wood : '#b57d49', 'matte', { x: px, y: 0.125, z: pz - 1.24 + i * 0.31 }); for (const s of [-1, 0, 1]) k.add(box(0.16, 0.1, 2.75, 0.01), C.woodD, 'matte', { x: px + s * 1.6, y: 0.05, z: pz });
  return k.mesh();
}

/** 搭好全部静态布景 */
export function buildSet() {
  const g = new THREE.Group(), cab = cabinet(), tab = tableTop(), board = planBoard();
  g.add(room(), bench(), lounge(), mugWall(), cab.mesh, tab.mesh, board.group, vaultCorner());
  return { group: g, trophySlots: cab.slots, shopSlots: tab.slots, board };
}
/** 未获得的镇馆之宝用的剪影材质 */
export const shadowMat = () => mat('#0d3937', { rough: 1 });
