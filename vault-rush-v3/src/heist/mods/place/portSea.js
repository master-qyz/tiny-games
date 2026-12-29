// 吞金港图外的海：码头东边和南边原来是街和邻居的房子，这里把那一片从布景里裁掉，换成低一截的黑水面、石头岸壁和一条条慢慢挪的浪。
// 只在搭场景时裁一次：路面是一块块平铺的长方形，直接减掉海的那几块；房子和小品按三角形的中心裁。水面和岸壁是 toyMat 的普通网格，浪是一次实例化绘制。没有默认导出，不会被当成插件。
import * as THREE from 'three';
import { box, cachedGeo, cyl, quad, torus } from '../../../art/kit.js';
import { toyInst, toyMat } from '../../../art/materials.js';
import { makeRng } from '../../../core/util.js';

const PI = Math.PI, H = PI / 2, FAR = 46, N = 64, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
/** 水面比码头低多少米 */
export const LEVEL = -0.95;
/** 海是哪几块 [x0, z0, x1, z1]：东边一整片、船的左右两条、船尾往南。G 是关卡格子 */
export function seaOf(G) {
  const x0 = G.ox, x1 = -G.ox, quay = G.oz + 26.6, z1 = -G.oz + 0.5, za = G.oz - 2.4, shore = x1 + 3; // quay：船身从第 13 行起；shore：正门前那条街走到头，就是水
  return { quay, shore, north: za - 5, za, ship: [x0, quay - 0.6, x1, z1 - 0.5], boxes: [[shore, za - 5, FAR, FAR], [x1 + 0.2, quay, shore, FAR], [x0 - 2.4, z1, x1 + 0.2, FAR], [x0 - 2.4, quay, x0 - 0.2, z1], [-FAR, z1 + 2, x0 - 2.4, FAR]] };
}
const inside = (B, x, z) => B.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
/** 一块长方形减去另一块，剩下最多四块 */
export function minus(a, b) { const x0 = Math.max(a[0], b[0]), z0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), z1 = Math.min(a[3], b[3]); if (x0 >= x1 || z0 >= z1) return [a]; return [[a[0], a[1], a[2], z0], [a[0], z1, a[2], a[3]], [a[0], z0, x0, z1], [x1, z0, a[2], z1]].filter((q) => q[2] - q[0] > 1e-3 && q[3] - q[1] > 1e-3); }

/** 把海那几块从一个布景网格里裁掉。返回 false = 一点都不剩 */
export function carve(m, B) {
  const g = m.geometry, P = g.attributes.position; if (!g.index) { // 路面：六个点一块
    const out = []; for (let i = 0; i < P.count; i += 6) { const y = P.getY(i); let L = [[P.getX(i), P.getZ(i), P.getX(i + 2), P.getZ(i + 2)]]; for (const b of B) L = L.flatMap((a) => minus(a, b)); for (const [x0, z0, x1, z1] of L) out.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.computeBoundingSphere(); g.boundingBox = null; return out.length > 0;
  }
  g.computeBoundingBox(); const b = g.boundingBox; if (!B.some((q) => b.max.x > q[0] && b.min.x < q[2] && b.max.z > q[1] && b.min.z < q[3])) return true; const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2; if (B.some((q) => b.min.x > q[0] - 1 && b.max.x < q[2] + 12 && b.min.z > q[1] - 0.5 && b.max.z < q[3] + 12) && inside(B, Math.min(cx, FAR - 1), Math.min(cz, FAR - 1))) return false; // 整块都在水里
  const I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { const x = (P.getX(I[i]) + P.getX(I[i + 1]) + P.getX(I[i + 2])) / 3, z = (P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2])) / 3; if (!inside(B, x, z)) keep.push(I[i], I[i + 1], I[i + 2]); } if (keep.length < I.length) g.setIndex(keep); return keep.length > 0;
}

/** 箱子会被吊走，画死在地砖上的那圈暗影得擦掉（每只箱子脚下的影子由 portView.js 的 _feet 跟着走）。spots = [[x0, z0, x1, z1], …]。痕迹贴图藏在地砖材质的 uniform 里，拿个空壳问一声就给 */
export function wipe(S, spots) {
  const seen = new Set(); S.level.floor?.group.traverse((m) => {
    const q = m.material; if (!q?.userData?.tint || !q.onBeforeCompile) return; const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' }; q.onBeforeCompile(sh); const t = sh.uniforms.fD?.value, b = sh.uniforms.fBox?.value, g = t?.image?.getContext?.('2d'); if (!g || seen.has(t)) return; seen.add(t); const kx = b.z * t.image.width, kz = b.w * t.image.height;
    g.save(); g.globalCompositeOperation = 'destination-out'; for (const [x0, z0, x1, z1] of spots) for (let i = 0; i < 9; i++) { const e = 1.5 - i * 0.15; g.fillStyle = `rgba(0,0,0,${i === 8 ? 1 : 0.3})`; g.fillRect((x0 - e - b.x) * kx, (z0 - e - b.y) * kz, (x1 - x0 + e * 2) * kx, (z1 - z0 + e * 2) * kz); } g.restore(); t.needsUpdate = true;
  });
}
/** 码头不铺迎宾红毯：把正门里那条从地面嵌花里裁掉。只认贴着地 5–14 毫米的那几层，车位线和黄框不动 */
export function bare(S) {
  const F = S.grid.front, box = [[F.x - 1.45, F.z, F.x + 1.45, F.z + 20]]; S.level.floor?.group.traverse((m) => {
    if (!m.isMesh || !m.geometry.index || !m.geometry.attributes.color) return; const P = m.geometry.attributes.position, I = m.geometry.index.array, low = (i) => P.getY(i) > 0.0045 && P.getY(i) < 0.0136, keep = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; if (low(a) && low(b) && low(c) && inside(box, (P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3)) continue; keep.push(a, b, c); }
    if (keep.length < I.length) m.geometry.setIndex(keep);
  });
}

const waveGeo = () => cachedGeo('pt_wave', (k) => { for (let i = 0; i < 5; i++) { const a = (i - 2) / 2; k.add(box(0.36, 0.02, 0.1 * (1.25 - Math.abs(a)), 0), '#7fb2bd', [0.5, 0, 0.08], { x: a * 0.64, y: 0.012, z: a * a * 0.16, ry: a * -0.42, ao: 0, cast: false }); } });
/** 岸壁、护舷轮胎、缆桩和船底：一次并成一块，跟着关卡大小走 */
function shoreGeo(q) {
  return cachedGeo('pt_shore' + q.quay + q.shore, (k) => {
    const STONE = '#6f7076', TOPC = '#8d8c8c', wall = (x0, z0, x1, z1) => { const w = Math.max(0.36, x1 - x0), d = Math.max(0.36, z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; k.add(box(w, 1.3, d, 0.02), STONE, 'matte', { x, y: -0.62, z }); k.add(box(w + 0.14, 0.16, d + 0.14, 0.03), TOPC, 'satin', { x, y: 0.03, z }); };
    const xs = q.ship[0], xe = q.ship[2], south = q.ship[3], n = q.north; wall(q.shore, n, q.shore, q.quay); wall(q.shore, n, FAR, n); wall(xe + 0.2, q.quay, q.shore, q.quay); wall(xs - 2.4, q.quay, xs - 0.2, q.quay); wall(xs - 2.4, q.quay, xs - 2.4, south + 2.5); wall(-FAR, south + 2.5, xs - 2.4, south + 2.5);
    for (let z = n + 2.4; z < q.quay - 1; z += 4.6) { k.add(torus(0.34, 0.13, 6, 12), '#2a2a30', 'rubber', { x: q.shore + 0.26, y: -0.42, z, ry: H }); k.add(cyl(0.13, 0.17, 0.44, 10, 0.03), '#2f3a44', 'paint', { x: q.shore - 0.5, y: 0.24, z: z + 2.3 }); k.add(cyl(0.21, 0.21, 0.1, 10, 0.03), '#e0a32c', 'paint', { x: q.shore - 0.5, y: 0.48, z: z + 2.3 }); }
    for (let x = q.shore + 3; x < FAR; x += 5.2) k.add(torus(0.34, 0.13, 6, 12), '#2a2a30', 'rubber', { x, y: -0.42, z: n + 0.26 });
    // 船底：黑船身露出水面一截，红水线
    const L = xe - xs, zc = (q.quay + south) / 2, D = south - q.quay + 0.9; for (const [x, z, w, d] of [[(xs + xe) / 2, south + 0.12, L + 0.5, 0.3], [xs - 0.16, zc, 0.3, D], [xe + 0.16, zc, 0.3, D]]) { k.add(box(w, 1.2, d, 0.03), '#232c38', 'paint', { x, y: -0.5, z }); k.add(box(w + 0.05, 0.3, d + 0.05, 0.02), '#a8371f', 'paint', { x, y: -0.86, z }); k.add(box(w + 0.1, 0.14, d + 0.1, 0.03), '#d9cfae', 'satin', { x, y: 0.1, z }); }
  });
}

export class Sea {
  constructor(S) {
    const G = S.grid, q = (this.q = seaOf(G)), r = makeRng(77), st = S.level.street?.group; this.S = S; this.t = 0; this.tick = 0; if (st) { const L = []; st.traverse((o) => { if (o.isMesh) L.push(o); }); for (const m of L) if (!carve(m, q.boxes)) m.visible = false; }
    const water = (this.water = new THREE.Mesh(cachedGeo('pt_sea', (k) => k.add(quad(FAR * 2, FAR * 2), '#12303a', [0.16, 0, 0.02], { rx: -H, ao: 0, cast: false })), toyMat)); water.position.y = LEVEL; water.receiveShadow = true; const rim = (this.rim = new THREE.Mesh(shoreGeo(q), toyMat)); rim.receiveShadow = true; for (const m of [water, rim]) { S.scene.add(m); S.rf.hide.push(m); }
    this.wave = new THREE.InstancedMesh(waveGeo(), toyInst, N); this.wave.frustumCulled = false; this.wave.count = 0; this.wave.name = 'waves'; S.scene.add(this.wave); S.rf.hide.push(this.wave); // 浪只撒在镜头照得到的地方：每条在自己的格子里慢慢往西挪，涨一下落一下
    this.list = Array.from({ length: N * 6 }, () => { let x, z; do { x = q.ship[0] - 2 + r() * (FAR - q.ship[0] + 2); z = q.north + r() * (FAR - q.north); } while (!inside(q.boxes, x - 1.6, z) || !inside(q.boxes, x + 1.6, z)); return { x, z, p: r() * 6.28, s: 0.7 + r() * 0.7 }; });
  }
  /** (x, z) 是不是水面 */
  at(x, z) { return inside(this.q.boxes, x, z); }
  update(dt) {
    this.t += dt; if ((this.tick += dt) < 0.05) return; this.tick = 0; const c = this.S.cam.t, W = this.wave, t = this.t; let n = 0; for (const w of this.list) { if (n >= N) break; if (Math.abs(w.x - c.x) > 21 || Math.abs(w.z - c.z) > 17) continue; const u = t * 0.8 + w.p, k = Math.max(0, Math.sin(u)); if (k < 0.08) continue; W.setMatrixAt(n++, _m.compose(_p.set(w.x + Math.cos(u) * 0.8, LEVEL + 0.02, w.z), _q.setFromEuler(_e.set(0, Math.sin(w.p) * 0.2, 0)), _s.set(w.s * (0.5 + k * 0.5), 1, w.s * k))); }
    W.count = n; W.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.wave.dispose(); }
}
