// 圆形金库门：三级台阶的厚钢门塞、一圈锁栓、露在玻璃后面的黄铜齿轮和红色转轮。
import * as THREE from 'three';
import { box, cyl, ring, sphere, lathe, extrude, torus, starPts, cachedMesh, taper, detail } from './kit.js';
import { toyTier } from './toyShader.js';
import { clamp } from '../core/util.js';

const PI = Math.PI, Z = { rx: PI / 2 }, BRASS = '#dba43c', GOLD = '#ffc23a', RED = '#e23c20', STEEL = '#b4c3c6', DARK = '#4b5a60', INK = '#23282b';
const TURNED = [0.3, 1, 0], CAST = [0.5, 0.8, 0], SATIN = [0.4, 0.9, 0];
export const VAULT_R = 1.42;
const polar = (k, n, r, fn, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + (i / n) * PI * 2; k.at({ rz: a }, () => k.at({ x: r }, () => fn(k, i, a))); } };
/** 按画质收细分：允许的弦高误差（米），高档看不出、低档省到四分之一 */
const lod = () => (toyTier.hi ? 2 : toyTier.lod < 0.6 ? 0 : 1), lean = (fn) => (k) => { const { e, lite } = detail, l = lod(); detail.e = [0.014, 0.007, 0.0032][l]; detail.lite = l < 2 ? 1 : 0; try { fn(k); } finally { detail.e = e; detail.lite = lite; } };
/** 齿轮：外径 R，厚 t，n 齿 */
const gear = (R, n, t, hub = 0.35) => { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, e = PI / n; for (const [o, r] of [[-0.5, 0.87], [-0.28, 1], [0.28, 1], [0.5, 0.87]]) p.push([Math.cos(a + e * o * 1) * R * r, Math.sin(a + e * o * 1) * R * r]); } void hub; return extrude(p, t, 0.008); };

/** 门扇。原点在圆心，朝 +Z 的是装着机构的内侧面，厚约 0.5。返回 { group, wheel } */
export function vaultLeaf() {
  const R = VAULT_R, g = new THREE.Group();
  g.add(cachedMesh('p_vaultleaf2' + lod(), lean((k) => {
    const L = lod();
    // 门塞：一级比一级小的台阶，侧面抛光
    k.add(lathe([[0, -0.28], [R - 0.2, -0.28], [R - 0.17, -0.2], [R - 0.1, -0.2], [R - 0.07, -0.1], [R, -0.1], [R + 0.03, 0.02], [R + 0.1, 0.02], [R + 0.1, 0.16], [R + 0.04, 0.2], [R - 0.13, 0.2], [R - 0.15, 0.15], [R - 0.36, 0.15], [R - 0.38, 0.22], [0, 0.22]], 48, 0.014), STEEL, TURNED, { ...Z, ao: 0.3 });
    k.add(ring(R + 0.12, R + 0.02, 0.07, 48, 0.02), BRASS, 'brass', { z: 0.09, ...Z }); k.add(ring(R - 0.14, R - 0.18, 0.05, 48, 0.012), BRASS, 'brass', { z: 0.19, ...Z });
    // 外圈凹槽里的十二根锁栓：黄铜导座 + 镀铬栓
    polar(k, 12, R - 0.25, (q) => { q.add(cyl(0.062, 0.062, 0.44, 14, 0.018), '#eef3f3', 'chrome', { x: 0.1, z: 0.235, rz: PI / 2 }); q.add(box(0.13, 0.2, 0.13, 0.025), BRASS, 'brass', { x: 0.03, z: 0.2 }); if (L) for (const y of [0.07, -0.07]) q.add(cyl(0.035, 0.035, 0.03, 8, 0.008), DARK, CAST, { x: 0.03, y, z: 0.272, ...Z }); }, PI / 12);
    if (L) polar(k, 24, R + 0.02, (q) => q.add(cyl(0.028, 0.028, 0.03, 7, 0.008), DARK, CAST, { x: -0.03, z: 0.21, ...Z }), PI / 24);
    // 机构盘：深色底 + 放射筋 + 齿轮组 + 连杆
    k.add(cyl(R - 0.42, R - 0.42, 0.04, 44, 0.01), '#2f3b40', [0.46, 0.7, 0], { z: 0.225, ...Z }); k.add(ring(R - 0.38, R - 0.47, 0.09, 44, 0.02), STEEL, SATIN, { z: 0.24, ...Z });
    polar(k, 6, 0.62, (q) => { q.add(box(0.62, 0.085, 0.05, 0.015), '#7f9196', SATIN, { z: 0.255 }); q.add(cyl(0.05, 0.05, 0.05, 10, 0.012), BRASS, 'brass', { x: 0.25, z: 0.285, ...Z }); }, PI / 6);
    for (const [a, r, R2, n] of [[0.35, 0.6, 0.25, 16], [2.35, 0.62, 0.21, 14], [3.75, 0.6, 0.27, 18], [5.35, 0.63, 0.2, 13]]) { const x = Math.cos(a) * r, y = Math.sin(a) * r; k.add(gear(R2, n, 0.05), BRASS, 'brass', { x, y, z: 0.29 }); k.add(ring(R2 * 0.72, R2 * 0.6, 0.02, 24, 0.005), '#8a5c18', 'brass', { x, y, z: 0.32, ...Z }); k.add(cyl(0.05, 0.05, 0.09, 12, 0.012), '#eef3f3', 'chrome', { x, y, z: 0.31, ...Z }); }
    k.add(gear(0.34, 24, 0.055), '#c98f2c', 'brass', { z: 0.3 }); k.add(cyl(0.24, 0.2, 0.12, 26, 0.02), STEEL, TURNED, { z: 0.35, ...Z });
    // 左侧铰链臂：两只厚叉
    for (const y of [-0.62, 0.62]) { k.add(taper(0.62, 0.24, 0.2, 0.5, 0.16, 0.035), DARK, CAST, { x: -R + 0.06, y, z: 0.06 }); k.add(cyl(0.13, 0.13, 0.34, 18, 0.03), STEEL, TURNED, { x: -R - 0.24, y, z: 0.06 }); k.add(cyl(0.075, 0.075, 0.4, 12, 0.02), BRASS, 'brass', { x: -R - 0.24, y, z: 0.06 }); }
    // 背面（关着时朝外的一侧）：同心环 + 徽章 + 两只密码盘
    k.add(ring(R - 0.32, R - 0.42, 0.05, 44, 0.015), BRASS, 'brass', { z: -0.28, ...Z }); k.add(ring(0.7, 0.62, 0.05, 36, 0.015), DARK, CAST, { z: -0.28, ...Z }); k.add(cyl(0.44, 0.44, 0.06, 32, 0.02), '#7a2a1c', [0.3, 0, 0], { z: -0.29, ...Z }); k.add(extrude(starPts(0.3, 0.13), 0.05, 0.015), GOLD, 'gold', { z: -0.33, ry: PI }); polar(k, 16, R - 0.54, (q) => q.add(sphere(0.035, 7, 5), DARK, CAST, { z: -0.28, sz: 0.6 }));
  })));
  const wheel = new THREE.Group(); wheel.position.z = 0.5; g.add(wheel);
  wheel.add(cachedMesh('p_vaultwheel2' + lod(), lean((k) => {
    k.add(torus(0.4, 0.04, 9, 34), RED, 'paint'); k.add(cyl(0.12, 0.15, 0.18, 20, 0.03), BRASS, 'brass', { rx: PI / 2, z: -0.02 }); k.add(cyl(0.07, 0.07, 0.04, 16, 0.012), RED, 'paint', { rx: PI / 2, z: 0.085 }); k.add(cyl(0.055, 0.055, 0.2, 12, 0.01), '#eef3f3', 'chrome', { rx: PI / 2, z: -0.12 });
    for (let i = 0; i < 5; i++) k.at({ rz: (i / 5) * PI * 2 }, () => { k.add(cyl(0.03, 0.022, 0.46, 10, 0.006), '#eef3f3', 'chrome', { y: 0.27 }); k.add(sphere(0.062, 12, 9), RED, 'paint', { y: 0.55 }); k.add(cyl(0.028, 0.028, 0.08, 9, 0.008), BRASS, 'brass', { y: 0.46 }); });
  })));
  return { group: g, wheel };
}

/**
 * 整座金库门，占 4m 宽（两格），门洞朝 ±Z，净宽约 2.4m。open(t) 0..1：转轮 → 门扇向 +Z 外开。
 * wheel: 转轮；leaf: 门扇
 */
export function vaultDoor() {
  const R = VAULT_R, CY = 1.18, g = new THREE.Group();
  g.add(cachedMesh('p_vaultframe2' + lod(), lean((k) => {
    const seg = 9, outer = 2.0, top = 2.86, c = '#5c7076';
    const half = (s) => { const p = [[0, top], [s * outer, top], [s * outer, 0]], a0 = Math.asin(-CY / (R + 0.12)), pts = []; for (let i = 0; i <= seg * 2; i++) { const a = a0 + (PI / 2 - a0) * (i / (seg * 2)); pts.push([s * Math.cos(a) * (R + 0.12), CY + Math.sin(a) * (R + 0.12)]); } return p.concat(pts); };
    for (const s of [1, -1]) k.add(extrude(half(s), 0.5, 0.03), c, CAST);
    k.add(ring(R + 0.22, R + 0.02, 0.62, 44, 0.03), STEEL, TURNED, { y: CY, ...Z, ao: 0.4 }); k.add(ring(R + 0.28, R + 0.2, 0.56, 44, 0.02), BRASS, 'brass', { y: CY, ...Z }); for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2, y = CY + Math.sin(a) * (R + 0.12); if (y < 0.08) continue; for (const s of [1, -1]) k.add(cyl(0.035, 0.035, 0.04, 8, 0.01), DARK, CAST, { x: Math.cos(a) * (R + 0.12), y, z: 0.32 * s, ...Z }); }
    k.both((q, s) => { q.add(box(0.24, 2.86, 0.58, 0.03), DARK, CAST, { x: 1.92 * s, y: 1.43 }); for (const y of [0.4, 1.4, 2.4]) q.add(box(0.26, 0.1, 0.62, 0.02), BRASS, 'brass', { x: 1.92 * s, y }); }); k.add(box(4.08, 0.18, 0.62, 0.04), DARK, CAST, { y: 2.86 }); k.add(taper(1.1, 0.26, 0.64, 0.9, 0.64, 0.03), BRASS, 'brass', { y: 2.72 }); for (const s of [1, -1]) k.add(extrude(starPts(0.09, 0.042), 0.05, 0.01), INK, 'gloss', { y: 2.72, z: 0.32 * s });
    k.add(box(2.6, 0.03, 0.9, 0.01), '#7d9196', 'metal', { y: 0.015 });
  })));
  const hinge = new THREE.Group(); hinge.position.set(-1.66, CY, 0.36); const { group: leaf, wheel } = vaultLeaf(); leaf.position.set(1.66, 0, -0.18); hinge.add(leaf); g.add(hinge); g.userData.leaf = hinge; g.userData.wheel = wheel;
  g.userData.open = (t) => { t = clamp(t, 0, 1); wheel.rotation.z = -Math.min(1, t / 0.35) * PI * 2.2; const u = clamp((t - 0.22) / 0.78, 0, 1); hinge.rotation.y = -(1 - (1 - u) ** 3) * 1.95; };
  return g;
}
