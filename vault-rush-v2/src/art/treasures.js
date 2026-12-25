// 巨像与六件镇馆之宝
import * as THREE from 'three';
import { box, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, horn, torus, capsule, deform, cachedMesh, cachedGeo } from './kit.js';
import { toyMat, texMat, textTex, fitText } from './materials.js';
import { smooth, clamp } from '../core/util.js';

const AU = '#ffc23a', LAPIS = '#1f7f8a', RED = '#d8341c', INK = '#2a1d1a', CREAM = '#fff3d8';
const plinth = (k, w, h, d) => { k.add(box(w, h * 0.55, d, 0.03), '#7a2a20', 'satin', { y: h * 0.275 }); k.add(box(w * 0.92, h * 0.5, d * 0.92, 0.025), AU, 'gold', { y: h * 0.75 }); };

/** 猫神坐像，高约 2.2 */
export function statueCat(k) {
  plinth(k, 1.05, 0.24, 1.2);
  k.at({ y: 0.24 }, () => {
    // 身躯：坐姿的水滴形
    k.add(deform(sphere(1, 18, 14), (v) => { const t = clamp((v.y + 1) / 2, 0, 1), w = 0.4 - smooth(t) * 0.13; v.x *= w; v.z = v.z * (w + 0.04) - (1 - t) * 0.13 + t * 0.09; v.y = 0.03 + t * 1.3; }), AU, 'gold');
    k.both((q, s) => {
      q.add(deform(sphere(1, 12, 9), (v) => { v.x *= 0.2; v.y = v.y * 0.28 + 0.27; v.z = v.z * 0.36 - 0.02; }), AU, 'gold', { x: 0.27 * s }); // 后腿
      q.add(soft(0.17, 0.1, 0.34, 0.045, 1), AU, 'gold', { x: 0.3 * s, y: 0.055, z: 0.28 });
      q.add(deform(capsule(0.09, 0.72, 3, 9, 3), (v) => { v.z += 0.02 - Math.max(0, v.y + 0.1) * 0.3; v.x *= 1 + Math.max(0, v.y) * 0.6; }), AU, 'gold', { x: 0.115 * s, y: 0.46, z: 0.33 }); // 前腿
      q.add(soft(0.18, 0.1, 0.24, 0.045, 1), AU, 'gold', { x: 0.125 * s, y: 0.055, z: 0.37 });
      q.add(torus(0.1, 0.022, 5, 14), LAPIS, 'gloss', { x: 0.125 * s, y: 0.24, z: 0.29, rx: Math.PI / 2 });
    });
    k.add(tube([[0, 0.1, -0.42], [0.3, 0.06, -0.46], [0.47, 0.06, -0.2], [0.47, 0.06, 0.15], [0.4, 0.07, 0.38]], 0.055, 14, 7), AU, 'gold'); // 尾巴盘到身前
    k.add(lathe([[0.18, 0], [0.29, -0.07], [0.31, -0.03], [0.2, 0.05]], 18, 0.012, { closed: true }), LAPIS, 'gloss', { y: 1.2, z: 0.07, rx: 0.12 }); k.add(torus(0.245, 0.017, 5, 20), AU, 'gold', { y: 1.225, z: 0.07, rx: Math.PI / 2 + 0.12 }); k.add(torus(0.285, 0.02, 5, 20), RED, 'gloss', { y: 1.15, z: 0.075, rx: Math.PI / 2 + 0.12 });
    k.add(cyl(0.075, 0.075, 0.035, 14, 0.01), AU, 'gold', { y: 1.06, z: 0.37, rx: Math.PI / 2 - 0.3 }); k.add(sphere(0.038, 8, 6), RED, 'gloss', { y: 1.065, z: 0.385 });
    k.at({ y: 1.36, z: 0.07 }, () => k.at({ s: 1.24 }, () => k.at({ y: -1.36, z: -0.07 }, () => { k.both((q, s) => {
      // 尖耳
      q.at({ x: 0.155 * s, y: 1.73, z: 0.05, rz: -0.2 * s, rx: -0.06 }, () => { q.add(taper(0.2, 0.36, 0.1, 0.03, 0.03, 0.02), AU, 'gold'); q.add(taper(0.12, 0.25, 0.03, 0.015, 0.012, 0.008), LAPIS, 'gloss', { y: -0.035, z: 0.045, ao: 0 }); });
      q.add(sphere(0.047, 10, 7), '#7dffe6', [0.2, 0, 1.6], { x: 0.112 * s, y: 1.495, z: 0.3, sx: 1.35, sy: 0.8, sz: 0.5, rz: 0.4 * s, ry: 0.4 * s }); // 发光的眼
      q.add(box(0.13, 0.02, 0.02, 0.006), INK, 'gloss', { x: 0.185 * s, y: 1.525, z: 0.265, rz: 0.4 * s, ry: 0.75 * s });
      q.add(torus(0.045, 0.012, 5, 12), RED, 'gloss', { x: 0.225 * s, y: 1.7, z: 0.06, ry: 1.2 * s });
    });
    k.add(deform(sphere(0.27, 18, 12), (v) => { v.y *= 0.88; const t = clamp(-v.y / 0.2, 0, 1); v.x *= 1.02 - t * 0.3; }), AU, 'gold', { y: 1.47, z: 0.07 }); k.add(deform(sphere(0.12, 10, 8), (v) => { v.y *= 0.7; }), AU, 'gold', { y: 1.39, z: 0.245 }); k.add(taper(0.05, 0.035, 0.03, 0.075, 0.03, 0.01), INK, 'gloss', { y: 1.425, z: 0.355 });
    k.add(extrude([[0, 0.12], [-0.05, 0.02], [0, -0.05], [0.05, 0.02]], 0.03, 0.008), LAPIS, 'gloss', { y: 1.61, z: 0.27, rx: -0.5 });
    })));
  });
}
/** 冲锋金牛，高约 2.2（含底座） */
export function statueBull(k) {
  plinth(k, 1.15, 0.26, 1.9);
  k.at({ y: 0.26, z: -0.1 }, () => {
    k.add(deform(sphere(1, 18, 13), (v) => { const t = (v.z + 1) / 2; const r = 0.34 + smooth(t) * 0.13; v.x *= r; v.y = v.y * (r + 0.05) + 0.98 + smooth(t) * 0.17; v.z = v.z * 0.8; }), AU, 'gold'); // 躯干，前高后低
    k.add(deform(sphere(1, 14, 10), (v) => { v.x *= 0.33; v.y = v.y * 0.36 + 1.34; v.z = v.z * 0.36 + 0.46; }), AU, 'gold'); // 肩峰
    k.at({ y: 1.13, z: 0.98, rx: 0.35 }, () => { // 低头
      k.add(deform(sphere(1, 14, 10), (v) => { const t = clamp((v.z + 1) / 2, 0, 1); v.x *= 0.29 - t * 0.09; v.y = v.y * (0.29 - t * 0.08); v.z = v.z * 0.36; }), AU, 'gold'); k.add(soft(0.31, 0.2, 0.16, 0.07, 2), AU, 'gold', { y: -0.04, z: 0.3 });
      k.both((q, s) => { q.add(sphere(0.03, 7, 5), INK, 'gloss', { x: 0.075 * s, y: 0.0, z: 0.375 }); q.add(sphere(0.036, 8, 6), '#e8240c', [0.2, 0, 0.6], { x: 0.2 * s, y: 0.1, z: 0.09 }); q.add(horn([[0.17 * s, 0.2, -0.05], [0.38 * s, 0.24, -0.02], [0.52 * s, 0.36, 0.1], [0.5 * s, 0.6, 0.24]], 0.075, 0.012, 10, 8), '#fff0c8', 'gold'); q.add(taper(0.2, 0.05, 0.12, 0.1, 0.06, 0.018), AU, 'gold', { x: 0.33 * s, y: 0.09, z: -0.1, rz: -0.35 * s }); q.add(cyl(0.075, 0.075, 0.05, 10, 0.012), RED, 'gloss', { x: 0.18 * s, y: 0.2, z: -0.05, rz: 1.35 * s }); });
      k.add(torus(0.07, 0.016, 6, 14), '#fff0c8', 'gold', { y: -0.13, z: 0.37 });
    });
    k.both((q, s) => { const F = s > 0 ? 0.14 : -0.06; // 前后腿错开，有冲劲
      q.add(deform(capsule(0.12, 0.62, 3, 9, 3), (v) => { const t = v.y / 0.4; v.x *= 0.85 + Math.max(0, t) * 0.6; v.z = v.z * (0.85 + Math.max(0, t) * 0.7) - t * F; }), AU, 'gold', { x: 0.27 * s, y: 0.47, z: 0.48 }); q.add(taper(0.21, 0.13, 0.25, 0.16, 0.18, 0.025), '#8a4a1a', 'gold', { x: 0.27 * s, y: 0.065, z: 0.48 + F });
      q.add(deform(capsule(0.13, 0.56, 3, 9, 3), (v) => { const t = v.y / 0.4; v.x *= 0.75 + Math.max(0, t) * 0.8; v.z = v.z * (0.75 + Math.max(0, t) * 1.0) + t * F * 1.4; }), AU, 'gold', { x: 0.24 * s, y: 0.45, z: -0.5 }); q.add(taper(0.2, 0.13, 0.24, 0.15, 0.17, 0.025), '#8a4a1a', 'gold', { x: 0.24 * s, y: 0.065, z: -0.5 - F * 1.4 }); });
    k.add(tube([[0, 1.18, -0.76], [0.03, 1.42, -0.95], [0.16, 1.6, -0.86], [0.26, 1.52, -0.7]], 0.035, 12, 6), AU, 'gold'); k.add(sphere(0.085, 8, 6), AU, 'gold', { x: 0.28, y: 1.47, z: -0.66, sy: 1.5 });
    k.at({ y: 1.045, z: -0.12, rx: Math.PI / 2 - 0.12 }, () => { k.add(ring(1.03, 0.94, 0.36, 24, 0.03), RED, 'satin', { sx: 0.402, sz: 0.452 }); for (const y of [-0.18, 0.18]) k.add(torus(1.03, 0.035, 5, 24), '#fff0c8', 'gold', { y, rx: Math.PI / 2, sx: 0.405, sy: 0.455 }); }); // 披挂
  });
}

// ---------------------------------------------------------------- 镇馆之宝
/** 圆形底座 + 光圈 */
const stand = (k, c = '#7a1f2a') => { k.add(cyl(0.24, 0.21, 0.07, 20, 0.012), '#5b3a2e', 'gloss', { y: 0.035 }); k.add(cyl(0.2, 0.2, 0.022, 20, 0.006), c, 'matte', { y: 0.078 }); k.add(torus(0.222, 0.01, 4, 26), '#ffd56b', 'glow', { y: 0.072, rx: Math.PI / 2 }); };
/** 环绕的十字星芒：按系统时间旋转与闪烁，仅视觉 */
function sparkles(g, r = 0.34, y = 0.38) {
  const m = new THREE.Mesh(cachedGeo('trophy_spark' + r, (k) => { for (let i = 0; i < 5; i++) { const a = i * 1.257, R = r * (0.9 + (i % 2) * 0.2); k.add(extrude(starPts(0.034 + (i % 3) * 0.008, 0.008, 4), 0.008, 0.002), '#fff0b8', 'hot', { x: Math.cos(a) * R, y: Math.sin(i * 2.3) * 0.2, z: Math.sin(a) * R, ry: -a + Math.PI / 2 }); } }), toyMat);
  m.position.y = y; m.castShadow = false; m.onBeforeRender = () => { const t = performance.now() / 1000; m.rotation.y = t * 0.7; m.scale.y = 1 + Math.sin(t * 3) * 0.12; }; g.add(m); return g;
}
const trophy = (key, build, extra) => () => { const g = new THREE.Group(); g.add(cachedMesh('trophy_' + key, build)); extra?.(g); sparkles(g); return g; };
const decal = (g, key, w, h, tw, th, draw, o = {}) => { const m = new THREE.Mesh(cachedGeo('dq' + w + 'x' + h, () => new THREE.PlaneGeometry(w, h)), texMat(key, () => textTex(tw, th, draw), { rough: 0.35, transparent: true, polygonOffset: true, ...o.mat })); m.position.set(o.x || 0, o.y || 0, o.z || 0); m.rotation.set(o.rx || 0, o.ry || 0, 0); g.add(m); return m; };

export const TROPHIES = {
  // 第一枚金币
  0: trophy('coin', (k) => {
    stand(k); k.add(taper(0.2, 0.09, 0.12, 0.13, 0.09, 0.015), '#5b3a2e', 'gloss', { y: 0.12 });
    k.at({ y: 0.39 }, () => { k.add(cyl(0.225, 0.225, 0.055, 30, 0.012), AU, 'gold', { rx: Math.PI / 2 }); k.add(ring(0.225, 0.19, 0.075, 30, 0.01), '#fff0c8', 'gold', { rx: Math.PI / 2 }); for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; k.add(sphere(0.009, 5, 4), '#fff0c8', 'gold', { x: Math.cos(a) * 0.168, y: Math.sin(a) * 0.168, z: 0.029 }); }
      for (const s of [1, -1]) k.at({ ry: s > 0 ? 0 : Math.PI }, () => { k.add(tube([[0.065, 0.07, 0.03], [0.035, 0.105, 0.03], [-0.02, 0.112, 0.03], [-0.062, 0.08, 0.03], [-0.05, 0.03, 0.03], [0.015, -0.005, 0.03], [0.06, -0.04, 0.03], [0.055, -0.09, 0.03], [0, -0.115, 0.03], [-0.045, -0.1, 0.03], [-0.07, -0.06, 0.03]], 0.02, 18, 5), '#d98a10', 'gold'); k.add(box(0.022, 0.29, 0.024, 0.006), '#d98a10', 'gold', { z: 0.03 }); }); });
  }),
  // 行长的怀表
  1: trophy('watch', (k) => {
    stand(k, '#1f5f5b'); k.add(tube([[0.13, 0.09, -0.05], [0.14, 0.4, -0.08], [0.08, 0.6, -0.05], [0, 0.63, 0.02]], 0.014, 12, 6), '#5b3a2e', 'gloss');
    k.at({ y: 0.335, z: 0.035 }, () => { k.add(cyl(0.175, 0.175, 0.06, 28, 0.018), AU, 'gold', { rx: Math.PI / 2 }); k.add(ring(0.178, 0.143, 0.075, 28, 0.012), '#fff0c8', 'gold', { rx: Math.PI / 2 }); k.add(cyl(0.143, 0.143, 0.012, 28, 0.002), '#fffaf0', [0.4, 0, 0.12], { rx: Math.PI / 2, z: 0.029, ao: 0 });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.add(box(i % 3 ? 0.007 : 0.013, i % 3 ? 0.018 : 0.032, 0.006, 0), INK, 'matte', { x: Math.sin(a) * 0.115, y: Math.cos(a) * 0.115, z: 0.037, rz: -a, ao: 0 }); }
      k.add(box(0.014, 0.075, 0.006, 0.002), INK, 'matte', { x: 0.023, y: 0.025, z: 0.041, rz: -0.75, ao: 0 }); k.add(box(0.01, 0.11, 0.006, 0.002), RED, 'matte', { x: -0.02, y: 0.045, z: 0.044, rz: 0.42, ao: 0 }); k.add(cyl(0.012, 0.012, 0.02, 8, 0.003), AU, 'gold', { z: 0.044, rx: Math.PI / 2 });
      k.add(cyl(0.02, 0.026, 0.045, 10, 0.006), '#fff0c8', 'gold', { y: 0.195 }); k.add(torus(0.042, 0.01, 5, 14), AU, 'gold', { y: 0.245 }); });
    for (let i = 0; i < 9; i++) { const t = i / 8; k.add(torus(0.018, 0.0055, 4, 8), AU, 'gold', { x: -0.05 - t * 0.12, y: 0.56 - t * 0.42 - Math.sin(t * 3) * 0.04, z: 0.03 + t * 0.09, ry: i % 2 ? 0 : 1.57, rz: 0.4 }); }
  }),
  // 人鱼之泪
  2: trophy('tear', (k) => {
    stand(k, '#24474a');
    k.add(deform(lathe([[0, 0], [0.12, 0], [0.1, 0.06], [0.065, 0.14], [0.1, 0.27], [0.15, 0.34], [0.12, 0.42], [0.06, 0.5], [0.055, 0.56], [0, 0.56]], 16, 0, { smooth: true }), (v) => { if (v.y > 0.2 && v.y < 0.48) v.x *= 1.3; }), '#3a2a44', 'matte', { y: 0.085 }); // 丝绒胸像
    for (let i = 0; i < 15; i++) { const a = -0.35 + (i / 14) * (Math.PI + 0.7); const c = Math.cos(a), s = Math.sin(a); k.add(sphere(0.0165, 7, 5), '#fff6ea', 'gloss', { x: c * 0.125, y: 0.535 - Math.max(0, s) * 0.13, z: s > 0 ? 0.05 + s * 0.075 : s * 0.04, ao: 0 }); }
    k.at({ y: 0.3, z: 0.145, rx: -0.12 }, () => { const g = lathe([[0, -0.085], [0.05, -0.066], [0.072, -0.025], [0.052, 0.03], [0.02, 0.075], [0, 0.1]], 9, 0).toNonIndexed(); g.computeVertexNormals(); k.add(g, '#5ff0ff', [0.05, 0, 1.25], { sz: 0.7, ao: 0 }); k.add(torus(0.078, 0.009, 5, 18), AU, 'gold', { y: -0.018, sy: 1.12 }); k.add(cyl(0.012, 0.022, 0.035, 8, 0.004), AU, 'gold', { y: 0.1 }); });
  }),
  // 零号钞版
  3: trophy('plate', (k) => {
    stand(k, '#2b5a3a'); k.both((q, s) => q.add(taper(0.05, 0.16, 0.13, 0.04, 0.07, 0.012), '#5b3a2e', 'gloss', { x: 0.16 * s, y: 0.155 })); k.at({ y: 0.36, rx: -0.14 }, () => { k.add(box(0.52, 0.32, 0.05, 0.012), '#8fa0a4', 'metal'); k.add(box(0.47, 0.27, 0.06, 0.006), '#cfd8da', 'chrome'); k.both((q, s) => { for (const y of [-0.128, 0.128]) q.add(cyl(0.014, 0.014, 0.075, 8, 0.004), AU, 'gold', { x: 0.24 * s, y, rx: Math.PI / 2 }); }); });
  }, (g) => { const t = new THREE.Group(); t.position.y = 0.36; t.rotation.x = -0.14; g.add(t); decal(t, 'plate0', 0.45, 0.25, 360, 200, (c, w, h) => { c.fillStyle = '#d9efd4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2b6b3d'; c.lineWidth = 10; c.strokeRect(12, 12, w - 24, h - 24); c.lineWidth = 2; for (let i = 0; i < 9; i++) c.strokeRect(22 + i * 4, 22 + i * 4, w - 44 - i * 8, h - 44 - i * 8); c.fillStyle = '#2b6b3d'; c.beginPath(); c.ellipse(w / 2, h / 2, 56, 66, 0, 0, 7); c.fill(); fitText(c, '$', w / 2, h / 2 + 4, 100, 110, { color: '#e9f7e2', weight: 700, font: '"Barlow Condensed",Arial' }); fitText(c, 'No.000', 78, h - 40, 90, 30, { color: '#d8341c', weight: 700, font: '"Barlow Condensed",Arial' }); fitText(c, '100', w - 62, 44, 80, 40, { color: '#2b6b3d', weight: 700, font: '"Barlow Condensed",Arial' }); }, { z: 0.0312, mat: { emissive: 0.12 } }); }),
  // 猫神面具
  4: trophy('mask', (k) => {
    stand(k, '#1f4f52'); k.add(cyl(0.022, 0.03, 0.16, 10, 0.005), '#5b3a2e', 'gloss', { y: 0.15, z: -0.05 });
    k.at({ y: 0.4, z: -0.02, rx: -0.08 }, () => {
      k.add(deform(sphere(0.225, 20, 14), (v) => { if (v.z < -0.02) v.z = -0.02; const t = clamp(-v.y / 0.22, 0, 1); v.x *= 1.05 - t * 0.35; v.z *= 0.72; }), AU, 'gold');
      k.both((q, s) => { q.at({ x: 0.135 * s, y: 0.225, z: 0.02, rz: -0.18 * s }, () => { q.add(taper(0.15, 0.2, 0.05, 0.02, 0.02, 0.014), AU, 'gold'); q.add(taper(0.085, 0.13, 0.02, 0.012, 0.01, 0.005), LAPIS, 'gloss', { y: -0.018, z: 0.022, ao: 0 }); });
        q.add(sphere(0.042, 10, 7), '#7dffd8', [0.2, 0, 2], { x: 0.085 * s, y: 0.035, z: 0.142, sx: 1.25, sy: 0.7, sz: 0.4, rz: 0.4 * s }); q.add(torus(0.05, 0.009, 5, 14), INK, 'gloss', { x: 0.085 * s, y: 0.035, z: 0.143, sx: 1.2, sy: 0.72, rz: 0.4 * s });
        for (let i = 0; i < 3; i++) q.add(capsule(0.009, 0.075 - i * 0.012, 2, 5), LAPIS, 'gloss', { x: (0.17 - i * 0.02) * s, y: -0.035 - i * 0.045, z: 0.095 - i * 0.01, rz: (1.35 - i * 0.15) * s, ry: 0.9 * s });
        q.add(torus(0.026, 0.007, 4, 10), RED, 'gloss', { x: 0.235 * s, y: 0.0, z: 0.0 }); });
      k.add(taper(0.045, 0.03, 0.03, 0.065, 0.03, 0.008), INK, 'gloss', { y: -0.045, z: 0.168 }); for (let i = 0; i < 3; i++) k.add(box(0.024, 0.075 - Math.abs(i - 1) * 0.025, 0.016, 0.004), LAPIS, 'gloss', { x: (i - 1) * 0.04, y: 0.145, z: 0.115 - Math.abs(i - 1) * 0.004, rx: -0.75 });
      k.add(extrude(rrect(0.05, 0.07, 0.024, 3), 0.03, 0.006), RED, [0.1, 0, 0.5], { y: 0.1, z: 0.146, rx: -0.45 });
    });
  }),
  // 世界第一金砖
  5: trophy('brick', (k) => {
    k.add(soft(0.62, 0.1, 0.42, 0.045, 2), '#a8241c', 'matte', { y: 0.05 }); k.both((q, s) => { for (const z of [-0.19, 0.19]) { q.add(sphere(0.028, 7, 5), AU, 'gold', { x: 0.3 * s, y: 0.05, z }); q.add(cyl(0.022, 0.012, 0.06, 7, 0.004), AU, 'gold', { x: 0.325 * s, y: 0.02, z: z * 1.12 }); } });
    k.add(taper(0.58, 0.25, 0.36, 0.47, 0.25, 0.022), AU, 'gold', { y: 0.225 }); k.add(taper(0.34, 0.016, 0.16, 0.32, 0.14, 0.005), '#fff0c8', 'gold', { y: 0.354 });
    k.add(torus(0.3, 0.01, 4, 28), '#ffd56b', 'glow', { y: 0.1, rx: Math.PI / 2, sx: 1.05, sy: 0.72 });
    // 小皇冠
    k.at({ y: 0.362 }, () => { k.add(ring(0.1, 0.082, 0.05, 18, 0.006), AU, 'gold', { y: 0.025 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.add(taper(0.055, 0.075, 0.018, 0.012, 0.012, 0.004), AU, 'gold', { x: Math.sin(a) * 0.092, y: 0.082, z: Math.cos(a) * 0.092, ry: a }); k.add(sphere(0.014, 6, 5), i % 2 ? '#ff4b2b' : '#5ff0ff', [0.1, 0, 0.9], { x: Math.sin(a) * 0.092, y: 0.128, z: Math.cos(a) * 0.092 }); } });
  }, (g) => decal(g, 'brick1', 0.4, 0.15, 320, 120, (c, w, h) => { fitText(c, 'No.1', w / 2, h / 2 + 4, w, 104, { color: '#8a4a08', weight: 800, font: '"Barlow Condensed","Arial Narrow",Arial' }); }, { y: 0.215, z: 0.157, rx: -0.215 })),
};
