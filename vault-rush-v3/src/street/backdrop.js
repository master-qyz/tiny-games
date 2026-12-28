// 远处的 17 栋楼合成一个网格，一次绘制。每回街一次，多亮一扇窗；后排在大厦前面留一道楼缝。
import { THREE, H, makeRng } from './kit.js';
import { buildingGeo, cityMat } from '../art/buildings.js';
import { CELL, AW, AH, setCityLook, cityTier } from '../art/facade.js';
import { matsOf } from './chunk.js';
import { timeOf } from '../art/times.js';

/** [街区, 变体, x, z, 缩放, 压到几米以下] */
const BACK = [['market', 3, -26.5, -23.5, 1.05, 4.6], ['market', 0, -16, -22, 0.95, 5.4], ['market', 3, -5, -21, 0.95, 5.8], ['market', 1, 5.5, -21, 0.95], ['market', 4, 16, -21, 0.95], ['market', 2, 27, -20, 0.95], ['downtown', 3, -22, -36, 0.8, 3.6], ['downtown', 0, -9, -36, 0.8, 5], ['downtown', 6, 6, -36, 0.8], ['downtown', 1, 18, -37, 0.8], ['downtown', 4, 30, -36, 0.8], ['market', 5, 25, -11.5, 0.85]];
const WEST = [['market', 1, -22, -9, 0.95], ['market', 5, -22, 2.5, 0.95], ['market', 0, -22, 13, 0.95], ['downtown', 2, -35, -14, 0.8, 7], ['downtown', 7, -35, 0, 0.8, 9]];
const litU = [CELL.lit(0)[1], CELL.lit(0)[1] + CELL.lit(0)[3]];

export function backdrop(tier) {
  const T = timeOf('night'), was = cityTier(), own = cityMat().map.userData, k0 = own.k; own.k = 0.5; setCityLook(T, 1); own.k = k0; // 先按精简版取楼的模型，马上改回来。k 先垫成一样的，免得它以为画质真变了、把整张楼面图集重画两遍
  const P = [], N = [], C = [], B = [], U = [], I = []; const glass = []; let base = 0;
  try {
    for (const [list, ry] of [[BACK, 0], [WEST, H]]) for (const [key, i, x, z, s, cap] of list) {
      const { geometry: g } = buildingGeo(i, { key, time: 'night' }), top = g.boundingBox.max.y * s, sy = cap && top > cap ? (s * cap) / top : s, m = new THREE.Matrix4().compose(new THREE.Vector3(x, cap && top > cap * 1.6 ? -(top - cap) : 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, cap && top > cap * 1.6 ? s : sy, s)), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), a = g.attributes, n = a.position.count;
      for (let k = 0; k < n; k++) { v.fromBufferAttribute(a.position, k).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, k).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(a.color.getX(k), a.color.getY(k), a.color.getZ(k)); B.push(a.pbr.getX(k), a.pbr.getY(k), a.pbr.getZ(k)); U.push(a.uv.getX(k), a.uv.getY(k)); }
      const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const a0 = ix[k] + base, b0 = ix[k + 1] + base, c0 = ix[k + 2] + base; if (P[a0 * 3 + 1] < -2 && P[b0 * 3 + 1] < -2 && P[c0 * 3 + 1] < -2) continue; if (ry === 0 ? N[a0 * 3 + 2] < -0.9 : N[a0 * 3] < -0.9) continue; I.push(a0, b0, c0); } // 埋在地下的、背对着街的不要
      for (let k = 0; k + 3 < n; k += 1) if (a.pbr.getZ(k) > 0.4 && a.uv.getX(k) < 1.5) { const vy = (1 - a.uv.getY(k)) * AH; if (vy >= litU[0] - 2 && vy <= litU[1] + 2) { glass.push(base + k); } } base += n;
    }
  } finally { setCityLook(T, was); }
  void AW; const g = new THREE.BufferGeometry(); for (const [k, d, n] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['pbr', B, 3], ['uv', U, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, n)); g.setIndex(I);
  // 亮着的窗：四个顶点一扇。先全灭，再按回街次数一扇扇点
  const wins = []; for (let i = 0; i + 3 < glass.length; i += 4) wins.push(glass[i]); const r = makeRng(77), order = wins.map((w) => [w, Math.hypot(P[w * 3] + 26, P[w * 3 + 2] + 40) * 0.012 + r()]).sort((a, b) => a[1] - b[1]).map((e) => e[0]), full = wins.length ? B[wins[0] * 3 + 2] : 0.6;
  const mats = matsOf('backdrop'), mesh = new THREE.Mesh(g, mats.city); mesh.castShadow = mesh.receiveShadow = false; mesh.name = 'backdrop'; mesh.renderOrder = 4; mesh.frustumCulled = false; const pbr = g.attributes.pbr, col = g.attributes.color, keep = Float32Array.from(col.array);
  return { mesh, mats, tris: I.length / 3, windows: order.length, fall: [], 
    /** 亮几扇（0..1 或者扇数） */
    lit(n) { const k = n <= 1 ? Math.round(order.length * n) : Math.min(order.length, n); order.forEach((w, i) => { const on = i < k; for (let j = 0; j < 4; j++) { pbr.setZ(w + j, on ? full : 0); for (const q of [0, 1, 2]) col.array[(w + j) * 3 + q] = keep[(w + j) * 3 + q] * (on ? 1 : 0.34); } }); pbr.needsUpdate = col.needsUpdate = true; },
    dispose() { g.dispose(); } };
}
