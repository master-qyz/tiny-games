// 巨像与六件镇馆之宝
import * as THREE from 'three';
import { box, quad, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, horn, torus, capsule, deform, cachedMesh, cachedGeo, withDetail } from './kit.js';
import { toyTier } from './toyShader.js';
import { toyMat, texMat, textTex, fitText, drawBill } from './materials.js';
import { Loft, Ball, skin, decal, ellipse, almond, stud, hoop, pipe } from './sculpt.js';
import { smooth, clamp } from '../core/util.js';

const AU = '#ffc23a', LAPIS = '#1f7f8a', RED = '#d8341c', INK = '#2a1d1a', CREAM = '#fff3d8';
/** 石座：深红漆面 + 金线脚 + 铭牌 */
const plinth = (k, w, h, d) => { k.add(box(w, h * 0.5, d, 0.03), '#6b1f1a', 'paint', { y: h * 0.25 }); k.add(box(w * 0.97, h * 0.1, d * 0.98, 0.01), AU, 'gold', { y: h * 0.53 }); k.add(box(w * 0.92, h * 0.42, d * 0.94, 0.02), '#3d1a18', 'paint', { y: h * 0.76 }); k.add(box(w * 0.955, h * 0.08, d * 0.97, 0.008), AU, 'gold', { y: h * 0.96 }); k.add(box(w * 0.42, h * 0.24, 0.02, 0.005), AU, 'brass', { y: h * 0.25, z: d / 2 }); for (const s of [-1, 1]) k.add(sphere(0.011, 6, 4), CREAM, 'gold', { x: s * w * 0.185, y: h * 0.25, z: d / 2 + 0.01, ao: 0 }); };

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
    k.add(lathe([[0.18, 0], [0.29, -0.07], [0.31, -0.03], [0.2, 0.05]], 18, 0.012, { closed: true }), AU, 'gold', { y: 1.2, z: 0.07, rx: 0.12 }); k.at({ y: 1.2, z: 0.07, rx: 0.12 }, () => { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; k.add(taper(0.066, 0.115, 0.012, 0.05, 0.01, 0), [LAPIS, RED, '#1b55a8', LAPIS][i % 4], 'paint', { x: Math.sin(a) * 0.262, y: 0.016, z: Math.cos(a) * 0.262, ry: a, rx: -0.93, order: 'YXZ', ao: 0 }); } }); k.add(torus(0.245, 0.017, 5, 20), AU, 'gold', { y: 1.225, z: 0.07, rx: Math.PI / 2 + 0.12 }); k.add(torus(0.285, 0.02, 5, 20), RED, 'gloss', { y: 1.15, z: 0.075, rx: Math.PI / 2 + 0.12 });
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
const V0 = { ao: 0 }, AUL = '#ffe08a';
/** 圆形展座：胡桃木台 + 金线脚 + 丝绒面 + 一圈暖光 */
const stand = (k, c = '#7a1f2a') => {
  k.add(lathe([[0, 0], [0.24, 0], [0.24, 0.02], [0.222, 0.034], [0.212, 0.056], [0.218, 0.068]], 24, 0), '#5a2d1a', 'polished'); k.add(torus(0.2215, 0.0095, 4, 22), AU, 'gold', { y: 0.066, rx: Math.PI / 2, ...V0 });
  k.add(lathe([[0.206, 0.066], [0.2, 0.082], [0.17, 0.0885], [0, 0.0885]], 22, 0, { smooth: true }), c, 'velvet'); k.add(torus(0.231, 0.0062, 3, 24), '#ffd56b', 'glow', { y: 0.027, rx: Math.PI / 2, ...V0 });
};
/** 切面宝石：断面绕 Y 旋转，平直法线 */
const facet = (pts, seg) => { const g = lathe(pts, seg, 0).toNonIndexed(); g.computeVertexNormals(); return g; };
const spark = (r) => facet([[r, 0], [r * 0.6, r * 0.45], [0, r * 0.45]], 6);
/** 猫头浮雕轮廓 */
const catPts = (s) => [[-0.92, 1.0], [-0.42, 0.62], [0.42, 0.62], [0.92, 1.0], [1.08, 0.2], [0.9, -0.38], [0.45, -0.78], [0, -0.88], [-0.45, -0.78], [-0.9, -0.38], [-1.08, 0.2]].reverse().map(([x, y]) => [x * s, y * s]);
/** 环绕的十字星芒：按系统时间旋转与闪烁，仅视觉 */
function sparkles(g, r = 0.34, y = 0.38) {
  const m = new THREE.Mesh(cachedGeo('trophy_spark' + r, (k) => { for (let i = 0; i < 5; i++) { const a = i * 1.257, R = r * (0.9 + (i % 2) * 0.2); k.add(extrude(starPts(0.034 + (i % 3) * 0.008, 0.006, 4), 0.006, 0), '#fff0b8', 'hot', { x: Math.cos(a) * R, y: Math.sin(i * 2.3) * 0.2, z: Math.sin(a) * R, ry: -a + Math.PI / 2 }); } }), toyMat);
  m.position.y = y; m.castShadow = false; m.onBeforeRender = () => { const t = performance.now() / 1000; m.rotation.y = t * 0.7; m.scale.y = 1 + Math.sin(t * 3) * 0.12; }; g.add(m); return g;
}
const trophy = (key, build, extra) => () => { const g = new THREE.Group(), low = !toyTier.hi && toyTier.lod < 0.6; g.add(low ? cachedMesh('trophy0_' + key, (k) => withDetail({ e: 0.008, k: 0.6, lite: 1 }, () => build(k))) : cachedMesh('trophy_' + key, build)); extra?.(g); sparkles(g); return g; };
const plate = (g, key, w, h, tw, th, draw, o = {}) => { const m = new THREE.Mesh(cachedGeo('dq' + w + 'x' + h, () => new THREE.PlaneGeometry(w, h)), texMat(key, () => textTex(tw, th, draw), { rough: 0.35, transparent: true, polygonOffset: true, ...o.mat })); m.position.set(o.x || 0, o.y || 0, o.z || 0); m.rotation.set(o.rx || 0, o.ry || 0, 0); g.add(m); return m; };

export const TROPHIES = {
  // 第一枚金币：猫头浮雕、桂枝、齿边
  0: trophy('coin', (k) => {
    stand(k); k.add(taper(0.2, 0.075, 0.12, 0.14, 0.085, 0.015), '#5a2d1a', 'polished', { y: 0.122 }); k.add(box(0.1, 0.026, 0.006, 0.002), AU, 'brass', { y: 0.12, z: 0.054, rx: -0.2, ...V0 });
    k.at({ y: 0.39 }, () => {
      k.add(lathe([[0, -0.018], [0.186, -0.018], [0.198, -0.034], [0.219, -0.034], [0.226, -0.026], [0.226, 0.026], [0.219, 0.034], [0.198, 0.034], [0.186, 0.018], [0, 0.018]], 32, 0), AU, 'gold', { rx: Math.PI / 2 });
      for (let i = 0; i < 32; i++) { const a = ((i + 0.5) / 32) * Math.PI * 2; k.add(box(0.008, 0.006, 0.046, 0), AUL, 'gold', { x: Math.cos(a) * 0.2265, y: Math.sin(a) * 0.2265, rz: a - Math.PI / 2, ...V0 }); }
      for (const s of [1, -1]) k.at({ ry: s > 0 ? 0 : Math.PI }, () => {
        for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + 0.1; k.add(stud(0.0085), AUL, 'gold', { x: Math.cos(a) * 0.17, y: Math.sin(a) * 0.17, z: 0.018, ...V0 }); }
        k.add(extrude(catPts(0.088), 0.022, 0.007, { back: false }), AUL, 'gold', { y: 0.03, z: 0.024, ...V0 });
        k.both((q, e) => { q.add(extrude(ellipse(0.017, 0.022, 10), 0.006, 0.001, { back: false }), '#9a5410', 'gold', { x: 0.037 * e, y: 0.036, z: 0.037, rz: 0.35 * e, ...V0 }); for (const w of [0.12, -0.12]) q.add(box(0.05, 0.005, 0.004, 0), '#9a5410', 'gold', { x: 0.062 * e, y: 0.0 + w * 0.09, z: 0.036, rz: w * e, ...V0 }); q.add(taper(0.03, 0.034, 0.004, 0.004, 0.003, 0), '#c97a18', 'gold', { x: 0.063 * e, y: 0.093, z: 0.036, rz: -0.35 * e, ...V0 });
          for (let i = 0; i < 6; i++) { const a = -1.32 + i * 0.27; q.add(sphere(1, 4, 3), AUL, 'gold', { sx: 0.0085, sy: 0.022, sz: 0.007, x: Math.cos(a) * 0.137 * e, y: Math.sin(a) * 0.137, z: 0.02, rz: (a + 0.35) * e, ...V0 }); } });
        k.add(extrude([[0.011, 0.006], [-0.011, 0.006], [0, -0.009]], 0.006, 0.001, { back: false }), '#9a5410', 'gold', { y: 0.006, z: 0.037, ...V0 });
      });
    });
  }),
  // 行长的怀表：珐琅表盘、小秒针、雕花壳
  1: trophy('watch', (k) => {
    stand(k, '#1f5f5b'); k.add(tube([[0, 0.085, -0.1], [0, 0.38, -0.115], [0, 0.6, -0.085], [0, 0.645, -0.02], [0, 0.61, 0.035]], 0.0125, 14, 7), AU, 'brass'); k.add(sphere(0.022, 8, 6), AU, 'gold', { y: 0.605, z: 0.036 }); k.add(cyl(0.035, 0.045, 0.02, 14, 0.005), AU, 'gold', { y: 0.095, z: -0.1 });
    k.at({ y: 0.33, z: 0.035 }, () => {
      k.add(lathe([[0, -0.034], [0.13, -0.03], [0.165, -0.012], [0.176, 0.0], [0.176, 0.016], [0.166, 0.034], [0.152, 0.038], [0.146, 0.027]], 30, 0, { smooth: true }), AU, 'gold', { rx: Math.PI / 2 }); k.add(torus(0.1735, 0.0055, 4, 28), AUL, 'gold', { z: 0.008, ...V0 });
      k.add(new THREE.CircleGeometry(0.147, 30), '#fffaf0', 'paint', { z: 0.028, ...V0 }); k.add(new THREE.RingGeometry(0.093, 0.0965, 30, 1), '#c79a4a', 'gold', { z: 0.0288, ...V0 });
      for (let i = 0; i < 60; i++) if (i % 5) { const a = (i / 30) * Math.PI; k.add(quad(0.0024, 0.007), INK, 'matte', { x: Math.sin(a) * 0.134, y: Math.cos(a) * 0.134, z: 0.029, rz: -a, ...V0 }); }
      for (let i = 0; i < 12; i++) { const a = (i / 6) * Math.PI, w = i % 3 ? 1 : 2; for (let j = 0; j < w; j++) { const o = (j - (w - 1) / 2) * 0.012; k.add(quad(0.0062, i % 3 ? 0.024 : 0.03), INK, 'satin', { x: Math.sin(a) * 0.112 + Math.cos(a) * o, y: Math.cos(a) * 0.112 - Math.sin(a) * o, z: 0.029, rz: -a, ...V0 }); } }
      k.at({ y: -0.055, z: 0.029 }, () => { k.add(new THREE.RingGeometry(0.029, 0.0325, 18, 1), AU, 'gold', V0); k.add(quad(0.003, 0.024), RED, 'matte', { x: 0.006, y: 0.009, z: 0.001, rz: -0.6, ...V0 }); });
      const hand = (l, w, rz, c) => k.at({ rz, z: 0.034 }, () => { k.add(extrude([[-w * 0.5, 0], [w * 0.5, 0], [w * 0.5, l * 0.55], [w * 1.3, l * 0.66], [0, l], [-w * 1.3, l * 0.66], [-w * 0.5, l * 0.55]], 0.004, 0, { back: false }), c, 'paint', V0); }); hand(0.082, 0.011, -0.9, '#1b2a55'); hand(0.122, 0.009, 0.55, '#1b2a55'); k.add(stud(0.011, 10), AU, 'gold', { z: 0.036, ...V0 });
      k.add(lathe([[0.026, 0], [0.03, 0.012], [0.02, 0.026], [0.024, 0.036], [0.022, 0.052], [0, 0.056]], 12, 0.002), AUL, 'gold', { y: 0.17 }); k.add(torus(0.043, 0.0085, 6, 18), AU, 'gold', { y: 0.25 });
    });
    for (let i = 0; i < 12; i++) { const t = i / 11; k.add(torus(0.0165, 0.005, 3, 7), AU, 'gold', { x: 0.045 + Math.sin(t * 1.5) * 0.15, y: 0.555 - t * 0.445, z: 0.03 + t * 0.1, ry: i & 1 ? 0 : 1.57, rx: i & 1 ? 0.3 : 0, sy: 1.35, ...V0 }); }
  }),
  // 人鱼之泪：梨形海蓝宝，一圈碎钻
  2: trophy('tear', (k) => {
    stand(k, '#24474a');
    const B1 = new Loft([[0.085, 0.115, 0.1], [0.1, 0.12, 0.105], [0.14, 0.09, 0.08], [0.21, 0.07, 0.062], [0.3, 0.11, 0.086, 0, 0.006], [0.385, 0.166, 0.104, 0, 0.012, 2.3], [0.44, 0.176, 0.096, 0, 0.004, 2.3], [0.49, 0.15, 0.076, 0, -0.004, 2.2], [0.525, 0.082, 0.062, 0, -0.004], [0.57, 0.056, 0.054], [0.625, 0.054, 0.052], [0.64, 0.044, 0.042], [0.642, 0.0005, 0.0005]]);
    skin(k, B1, '#3a2347', 'velvet', { na: 22, nv: 13 }); k.add(cyl(0.05, 0.05, 0.012, 16, 0.004), '#5a2d1a', 'polished', { y: 0.644 }); k.add(sphere(0.017, 8, 6), AU, 'gold', { y: 0.662 });
    for (let i = 0; i < 17; i++) { const a = -1.72 + (i / 16) * 3.44, d = Math.cos(a / 1.72 * 1.5708), p = B1.at(a, B1.vy(0.512 - d * 0.1), 0.012); k.add(sphere(0.0125 + d * 0.006, 7, 4), '#fff4e6', 'paint', { x: p.x, y: p.y, z: p.z, ...V0 }); }
    k.at({ y: 0.318, z: 0.148, rx: -0.1 }, () => {
      k.add(facet([[0, -0.066], [0.036, -0.06], [0.066, -0.03], [0.072, -0.004], [0.062, 0.03], [0.034, 0.07], [0, 0.1]], 10), '#49d8ff', 'gem', { sz: 0.55, ...V0 });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, c = Math.cos(a), r = 0.084 + Math.max(0, c) ** 3 * 0.034; k.add(spark(0.0135), '#eefcff', 'gem', { x: Math.sin(a) * r * (1 - Math.max(0, c) * 0.3), y: c * r - 0.002, z: 0.004, rx: Math.PI / 2, ...V0 }); } k.add(torus(0.079, 0.0075, 5, 22), AU, 'gold', { sy: 1.14, y: 0.006, z: -0.008, ...V0 }); k.add(torus(0.013, 0.0045, 4, 10), AU, 'gold', { y: 0.128, z: -0.002, ry: 1.2, ...V0 });
    });
  }),
  // 零号钞版：雕版钢板 + 印样
  3: trophy('plate', (k) => {
    stand(k, '#2b5a3a'); k.both((q, s) => { q.add(taper(0.05, 0.16, 0.13, 0.036, 0.07, 0.012), '#5a2d1a', 'polished', { x: 0.16 * s, y: 0.16 }); q.add(cyl(0.012, 0.012, 0.006, 8, 0), AU, 'gold', { x: 0.16 * s, y: 0.15, z: 0.062, rx: Math.PI / 2 - 0.2, ...V0 }); });
    k.at({ y: 0.36, rx: -0.14 }, () => { k.add(box(0.53, 0.33, 0.044, 0.012), '#7d8c94', 'brushed'); k.add(box(0.482, 0.282, 0.058, 0.006), '#dfe7ea', 'chrome'); k.add(box(0.545, 0.03, 0.058, 0.01), AU, 'gold', { y: -0.158 }); k.both((q, s) => { for (const y of [-0.13, 0.142]) { q.add(cyl(0.015, 0.015, 0.066, 10, 0.004), AU, 'gold', { x: 0.246 * s, y, rx: Math.PI / 2 }); q.add(box(0.018, 0.004, 0.003, 0), '#7a4a10', 'matte', { x: 0.246 * s, y, z: 0.0335, rz: 0.6 * s, ...V0 }); } }); });
  }, (g) => { const t = new THREE.Group(); t.position.y = 0.36; t.rotation.x = -0.14; g.add(t); plate(t, 'plate0', 0.455, 0.255, 512, 288, (c, w, h) => { drawBill(c, 0, 0, w, h); c.fillStyle = '#e2f3cd'; c.fillRect(w * 0.5 - 74, h * 0.81, 148, 46); fitText(c, 'No.000', w * 0.5, h * 0.895, 140, 42, { color: '#d8341c', weight: 700, font: '"Barlow Condensed",Arial' }); }, { z: 0.0302, mat: { emissive: 0.1 } }); }),
  // 猫神面具
  4: trophy('mask', (k) => {
    stand(k, '#1f4f52'); k.add(lathe([[0.05, 0.08], [0.05, 0.095], [0.02, 0.11], [0.017, 0.16], [0.026, 0.2], [0, 0.22]], 12, 0.003), AU, 'brass', { z: -0.03 });
    k.at({ y: 0.4, z: -0.02, rx: -0.08 }, () => {
      const F = new Ball(0.225, 0.225, 0.16, { e: 2.1, mod: (p) => { const t = clamp(-p.y / 0.22, 0, 1); p.x *= 1.05 - t * t * 0.4; if (p.z > 0) p.z += Math.exp(-(((p.y + 0.05) / 0.07) ** 2) - ((p.x / 0.05) ** 2)) * 0.035; } });
      skin(k, F, AU, 'gold', { na: 20, nv: 14, a0: -1.7, a1: 1.7 }); k.add(hoop(F, 0.5, 0.001, { n: 4, rad: 3 }), AU, 'gold');
      // 头巾：青金石与金相间的竖条，两侧垂下来
      const N = new Ball(0.262, 0.246, 0.17, { y: 0.004, z: -0.012, e: 2.3 }); skin(k, N, LAPIS, 'paint', { na: 30, nv: 9, v0: 0.42, zones: [{ a: [-1.2, 1.2], v: [0, 0.74], c: null }, ...[0.25, 0.75, 1.35, 1.85, 2.35, 2.85].map((a) => ({ a: [a, a + 0.24], c: AU, s: 'gold', both: true })), { a: [-1.35, 1.35], v: [0.74, 0.79], c: AU, s: 'gold' }] }); k.add(pipe(N, [[-1.2, 0.42], [-1.2, 0.6], [-1.15, 0.72], [-0.7, 0.755], [0, 0.765], [0.7, 0.755], [1.15, 0.72], [1.2, 0.6], [1.2, 0.42]], 0.0085, { seg: 24, rad: 5 }), AU, 'gold', V0);
      k.both((q, s) => { for (let i = 0; i < 4; i++) q.add(box(0.05 - i * 0.004, 0.044, 0.024, 0.006), i & 1 ? AU : LAPIS, i & 1 ? 'gold' : 'paint', { x: (0.243 - i * 0.012) * s, y: -0.05 - i * 0.043, z: 0.012 + i * 0.004, rz: -0.16 * s }); });
      k.both((q, s) => {
        q.at({ x: 0.135 * s, y: 0.222, z: 0.0, rz: -0.2 * s, ry: 0.15 * s }, () => { q.add(taper(0.145, 0.21, 0.055, 0.016, 0.018, 0.012), AU, 'gold'); q.add(taper(0.088, 0.135, 0.02, 0.01, 0.01, 0.004), RED, 'paint', { y: -0.018, z: 0.024, ...V0 }); });
        const E = 0.4 * s, ev = Ball.el(0.17); q.add(decal(F, E, ev, s > 0 ? almond(0.058, 0.034, 0.2, 0.75, 16) : almond(0.058, 0.034, 0.75, 0.2, 16), { t: 0.006, rot: 0.32 * s }), '#14323a', 'paint', V0); q.add(decal(F, E, ev, s > 0 ? almond(0.044, 0.025, 0.1, 0.6, 14) : almond(0.044, 0.025, 0.6, 0.1, 14), { t: 0.004, h: 0.006, dome: 0.007, rot: 0.32 * s }), '#63ffc9', [0.12, 0, 0.7], V0); q.add(decal(F, E, ev, ellipse(0.0065, 0.021, 8), { t: 0.003, h: 0.014 }), INK, 'gloss', V0);
        for (let i = 0; i < 3; i++) q.add(decal(F, (0.86 - i * 0.07) * s, Ball.el(-0.12 - i * 0.2), almond(0.05 - i * 0.006, 0.0085, 0.7, 0.7, 8), { t: 0.005, rot: (0.12 - i * 0.12) * s }), LAPIS, 'paint', V0);
        q.add(torus(0.028, 0.007, 5, 12), AU, 'gold', { x: 0.262 * s, y: 0.0, z: 0.045, ry: 0.5 * s }); q.add(facet([[0, -0.028], [0.014, -0.012], [0, 0.012]], 6), RED, 'gem', { x: 0.262 * s, y: -0.04, z: 0.045, ...V0 });
      });
      k.add(decal(F, 0, Ball.el(-0.2), [[-0.026, 0.012], [0.026, 0.012], [0.008, -0.014], [-0.008, -0.014]], { t: 0.008, dome: 0.004 }), INK, 'gloss', V0); k.both((q, s) => q.add(pipe(F, [[0, Ball.el(-0.3)], [0.1 * s, Ball.el(-0.42)], [0.26 * s, Ball.el(-0.38)]], 0.0045, { seg: 6, rad: 4 }), '#8a4a10', 'gold', V0));
      k.at({ y: 0.165, z: 0.122, rx: -0.52 }, () => { k.add(torus(0.032, 0.007, 5, 16), AUL, 'gold', { sy: 1.3, ...V0 }); k.add(facet([[0, -0.01], [0.03, 0], [0.019, 0.014], [0, 0.014]], 10), RED, 'gem', { rx: Math.PI / 2, sz: 1.3, ...V0 }); });
    });
  }),
  // 世界第一金砖：丝绒垫 + 小皇冠
  5: trophy('brick', (k) => {
    const C = new Ball(0.325, 0.062, 0.225, { y: 0.056, e: 3.4, ev: 2.2 }); skin(k, C, '#a81f26', 'velvet', { na: 28, nv: 8 }); k.add(hoop(C, 0.5, 0.0095, { n: 28, rad: 5 }), AU, 'gold', V0);
    k.both((q, s) => { for (const z of [-0.19, 0.19]) q.at({ x: 0.3 * s, y: 0.05, z, ry: Math.atan2(s, Math.sign(z)) }, () => { q.add(sphere(0.02, 8, 6), AUL, 'gold', { z: 0.01 }); q.add(cyl(0.013, 0.027, 0.055, 9, 0), AU, 'gold', { z: 0.036, y: -0.018, rx: -0.9 }); }); });
    const T = 0.105; k.add(taper(0.58, 0.245, 0.36, 0.47, 0.25, 0.026, 0, 0, 0.3), AU, 'gold', { y: T + 0.122 }); k.at({ y: T + 0.245, rx: -Math.PI / 2 }, () => { k.add(box(0.415, 0.195, 0.006, 0.002), '#e79a1e', 'gold', V0); for (const [w, h, l, x, y] of [[0.43, 0.012, 0, 0, 0.1], [0.43, 0.012, 0, 0, -0.1], [0.012, 0.21, 0, 0.21, 0], [0.012, 0.21, 0, -0.21, 0]]) k.add(box(w, h, 0.012, 0.003), AUL, 'gold', { x, y, ...V0 }); });
    k.add(torus(0.3, 0.008, 4, 30), '#ffd56b', 'glow', { y: 0.11, rx: Math.PI / 2, sx: 1.06, sy: 0.735 });
    k.at({ y: 0.352 }, () => {
      k.add(ring(0.1, 0.086, 0.036, 24, 0.005), AU, 'gold', { y: 0.02 }); k.add(torus(0.1, 0.006, 4, 24), AUL, 'gold', { y: 0.004, rx: Math.PI / 2, ...V0 }); k.add(torus(0.1, 0.005, 4, 24), AUL, 'gold', { y: 0.037, rx: Math.PI / 2, ...V0 }); k.add(sphere(0.083, 14, 8), '#b0202a', 'velvet', { y: 0.034, sy: 0.72 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); k.add(taper(0.058, 0.07, 0.014, 0.01, 0.012, 0.003), AU, 'gold', { x: x * 0.095, y: 0.072, z: z * 0.095, ry: a, order: 'YXZ', rx: 0.12 }); k.add(sphere(0.0115, 8, 6), '#fff6ea', 'paint', { x: x * 0.1, y: 0.113, z: z * 0.1, ...V0 }); k.add(facet([[0, -0.004], [0.0125, 0], [0.008, 0.007], [0, 0.007]], 7), ['#ff2646', '#2a8cf0', '#12c07a'][i % 3], 'gem', { x: x * 0.101, y: 0.021, z: z * 0.101, order: 'YXZ', ry: a, rx: Math.PI / 2, ...V0 }); }
      k.add(sphere(0.012, 8, 6), AU, 'gold', { y: 0.098 }); k.add(spark(0.017), '#eefcff', 'gem', { y: 0.114, ...V0 });
    });
  }, (g) => plate(g, 'brick1', 0.42, 0.15, 512, 184, (c, w, h) => { const o = { weight: 800, font: '"Barlow Condensed","Arial Narrow",Arial' }; fitText(c, 'No.1', w / 2 + 3, h / 2 + 9, w, 150, { color: 'rgba(255,236,170,.95)', ...o }); fitText(c, 'No.1', w / 2, h / 2 + 5, w, 150, { color: '#7a3d06', ...o }); c.strokeStyle = '#8a4a08'; c.lineWidth = 5; for (const x of [60, w - 60]) { c.beginPath(); c.arc(x, h / 2, 26, 0, 7); c.stroke(); } }, { y: 0.226, z: 0.155, rx: -0.222 })),
};
