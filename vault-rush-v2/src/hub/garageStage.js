// 镇馆之宝特写用的小舞台：丝绒幕布、跑马灯泡圈、聚光灯柱、抛光展台。放在远离房间的高处（y = 40）。
import * as THREE from 'three';
import { Kit, cyl, lathe, torus, box } from '../art/kit.js';
import { sunburst } from './rig.js';
import { glow, motes } from './surfaces.js';
import { lightCones } from './garageRoom.js';

const HALF = Math.PI / 2, BULBS = 34;
export function prizeStage() {
  const g = new THREE.Group(); g.position.set(0, 40, 0); g.visible = false;
  // 幕布：一整块起伏的丝绒，褶子用顶点推出来；明暗直接画进顶点色（脚灯从下往上打亮，褶谷发黑），不受实时灯影响
  const cur = new THREE.PlaneGeometry(26, 15, 260, 8), p = cur.attributes.position, col = new Float32Array(p.count * 3), hi = new THREE.Color('#d8402c'), lo = new THREE.Color('#2a0a12'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 4.3, w = Math.sin(x * 4.4 + Math.sin(x * 0.9) * 1.4); p.setZ(i, w * 0.22 + x * x * 0.035); const up = 0.16 + 0.62 * Math.exp(-Math.max(0, y) / 1.7) + 0.2 * Math.exp(-((x * 0.22) ** 2)); c.copy(lo).lerp(hi, Math.min(1, up * (0.3 + 0.7 * (w * 0.5 + 0.5) ** 1.6))); col.set([c.r, c.g, c.b], i * 3); }
  cur.setAttribute('color', new THREE.BufferAttribute(col, 3)); const back = new THREE.Mesh(cur, new THREE.MeshBasicMaterial({ vertexColors: true })); back.position.set(0, 4.3, -5.2);
  // 舞台与展台
  const k = new Kit({ ao: 0.1 }); k.add(cyl(9, 9, 0.3, 72, 0.05), '#24100e', [0.42, 0, 0], { y: -0.27, z: 3.1 }); k.add(torus(8.96, 0.05, 6, 120), '#ffb52e', 'brass', { y: -0.13, z: 3.1, rx: HALF }); k.add(cyl(1.75, 1.85, 0.12, 64, 0.03), '#2f1614', 'gloss', { y: -0.05 }); k.add(torus(1.76, 0.03, 8, 72), '#ffb52e', 'gold', { y: 0.01, rx: HALF });
  k.add(lathe([[0, 0], [0.8, 0], [0.82, 0.07], [0.7, 0.12], [0.64, 0.2], [0.62, 0.62], [0.68, 0.7], [0.78, 0.74], [0.78, 0.82], [0, 0.82]], 48, 0.012), '#f3e6cc', 'polished', {}); for (const [r, y, w] of [[0.8, 0.09, 0.022], [0.655, 0.21, 0.018], [0.65, 0.64, 0.018], [0.785, 0.78, 0.026]]) k.add(torus(r, w, 8, 56), '#ffb52e', 'gold', { y, rx: HALF }); k.add(cyl(0.7, 0.7, 0.03, 48, 0.008), '#7a1c2c', 'velvet', { y: 0.83 });
  k.add(box(0.62, 0.2, 0.03, 0.012), '#ffb52e', 'gold', { y: 0.42, z: 0.635, rx: 0 });
  // 灯泡圈
  k.at({ y: 1.75, z: -4.1 }, (q) => { q.add(torus(2.55, 0.17, 10, 80), '#c93a22', 'paint', { sz: 0.8 }); q.add(torus(2.74, 0.03, 6, 80), '#ffb52e', 'gold', { z: 0.08 }); q.add(torus(2.36, 0.03, 6, 80), '#ffb52e', 'gold', { z: 0.08 }); });
  const body = k.mesh({ cast: true }); body.receiveShadow = true;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), BULBS), m = new THREE.Matrix4(); for (let i = 0; i < BULBS; i++) { const a = (i / BULBS) * 6.2832; m.makeTranslation(Math.sin(a) * 2.55, 1.75 + Math.cos(a) * 2.55, -3.94); bulbs.setMatrixAt(i, m); bulbs.setColorAt(i, c.set('#ffb850')); }
  const rays = sunburst(2.38, '#1a5c57', 14); rays.material.toneMapped = true; rays.position.set(0, 1.75, -4.22); const plate = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.MeshBasicMaterial({ color: '#0d3f3e' })); plate.position.set(0, 1.75, -4.26);
  const cones = lightCones([{ p: [2.2, 6.2, 1.2], to: [0, 1, 0], r: 1.25, len: 6.2, c: '#ffd9a0', k: 0.12 }, { p: [-3.2, 6.6, -1.6], to: [0.2, 0.6, -0.4], r: 1.3, len: 7.2, c: '#ff8a40', k: 0.1 }]), dust = motes(60, [[-2.4, 0.4, -2], [2.4, 3.6, 2]], { color: '#ffd090', size: 0.013, k: 1.1 }), halo = glow('#ffb060', 5.0, 0.12); halo.position.set(0, 1.75, -3.6);
  const spin = new THREE.Group(); spin.position.y = 0.85; g.add(back, plate, rays, body, bulbs, halo, cones, dust, spin);
  return { group: g, spin, tick(t, h) { // 灯泡两两错开跑动
    rays.rotation.z = t * 0.12; dust.userData.tick(t, h); cones.material.uniforms.t.value = t; for (let i = 0; i < BULBS; i++) { const on = 0.35 + 1.9 * Math.max(0, Math.sin(t * 5 - (i / BULBS) * 6.2832 * 6)) ** 2; bulbs.setColorAt(i, c.setRGB(1.3 * on, 0.78 * on, 0.3 * on)); } bulbs.instanceColor.needsUpdate = true;
  } };
}
