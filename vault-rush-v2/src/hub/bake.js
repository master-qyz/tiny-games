// 小型光照烘焙器：灯罩投下的光池、窗口斜射的夕阳、墙角和家具底下的暗处，进场前算好一次，运行时零开销，任何画质档都有。
// 地面和墙用光照贴图（plane），家具用逐顶点颜色（geo + litMat）。
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { run } from './surfaces.js';

const half = THREE.DataUtils.toHalfFloat, st = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const L = new Float64Array(3);

/** 盒子有没有可能挡住这盏灯照亮的地方：外接球完全在光锥之外的不用查 */
const inCone = (b, p, d, a, far) => { const x = (b[0] + b[3]) / 2 - p[0], y = (b[1] + b[4]) / 2 - p[1], z = (b[2] + b[5]) / 2 - p[2], l = Math.hypot(x, y, z), r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 + 0.2; if (l < r) return true; if (l - r > far) return false; return !d || Math.acos(clamp((x * d.x + y * d.y + z * d.z) / l, -1, 1)) - Math.asin(r / l) < a; };

export class Baker {
  /**
   * soft: 光照贴图每点取几条影子线；skip: 灯光每隔几个像素算一次，中间插值；lamps: [{ p:[x,y,z], to:[x,y,z]|null 照射目标（null = 四面发光）, a 半角(弧度), soft 边缘柔度, c 颜色, k 强度, r 灯体半径(影子软硬), far }]
   * boxes: 挡光的家具 [x0,y0,z0,x1,y1,z1]；sun: { dir 光前进方向, c, k, win:[{ x 墙的位置, z0,z1,y0,y1, nz,ny 窗格数 }] }；amb: [r,g,b] 底光
   */
  constructor({ soft = 4, skip = 2, lamps, boxes = [], sun = null, amb = [0, 0, 0] }) {
    this.soft = soft; this.skip = skip; this.boxes = boxes; this.amb = amb; this.sun = sun && { ...sun, d: new THREE.Vector3(...sun.dir).normalize(), rgb: new THREE.Color(sun.c).multiplyScalar(sun.k) };
    this.lamps = lamps.map((o) => { const d = o.to ? new THREE.Vector3(o.to[0] - o.p[0], o.to[1] - o.p[1], o.to[2] - o.p[2]).normalize() : null, a = o.a ?? 0.9; return { p: o.p, d, c0: Math.cos(a), c1: Math.cos(a * (1 - (o.soft ?? 0.35))), rgb: new THREE.Color(o.c).multiplyScalar(o.k), r: o.r ?? 0.12, far2: (o.far ?? 9) ** 2, box: boxes.filter((b) => inCone(b, o.p, d, a, o.far ?? 9)) }; });
  }
  /** 线段是否被家具挡住；起点在盒子里（或贴着）的那个盒子不算 */
  hit(x, y, z, X, Y, Z, boxes = this.boxes) {
    const dx = X - x, dy = Y - y, dz = Z - z, ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9), e = 0.05;
    for (const b of boxes) {
      if (x > b[0] - e && x < b[3] + e && y > b[1] - e && y < b[4] + e && z > b[2] - e && z < b[5] + e) continue;
      let a = (b[0] - x) * ix, c = (b[3] - x) * ix, lo = a < c ? a : c, hi = a < c ? c : a; a = (b[1] - y) * iy; c = (b[4] - y) * iy; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); a = (b[2] - z) * iz; c = (b[5] - z) * iz; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c));
      if (hi > Math.max(lo, 0.02) && lo < 0.98) return true;
    }
    return false;
  }
  /** 某点朝 n 方向收到的光，写进 L。n0 = 1 只取一条影子线（顶点用），更多则影子边缘变软 */
  at(x, y, z, nx, ny, nz, n0 = 1, seed = 0) { this.glow(x, y, z, nx, ny, nz, n0, seed); return this.beam(x, y, z, nx, ny, nz); }
  /** 各盏灯的光（变化平缓，光照贴图里可以隔几个像素算一次） */
  glow(x, y, z, nx, ny, nz, n0, seed) {
    L[0] = this.amb[0]; L[1] = this.amb[1]; L[2] = this.amb[2];
    for (const l of this.lamps) {
      const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.far2) continue;
      const q = 1 / Math.sqrt(d2), nl = (dx * nx + dy * ny + dz * nz) * q, fade = 1 - d2 / l.far2; let cone = 1; if (l.d) { cone = st(l.c0, l.c1, -(dx * l.d.x + dy * l.d.y + dz * l.d.z) * q); }
      let v = 0; if (nl > 0 && cone > 0.002) { let s = 0; for (let i = 0; i < n0; i++) { const a = seed + (i / n0) * 6.2832, r = n0 > 1 ? l.r : 0; if (!this.hit(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02, l.p[0] + Math.cos(a) * r, l.p[1], l.p[2] + Math.sin(a) * r, l.box)) s++; } v = (nl * cone * s) / n0 / (d2 + 0.12); }
      v += 0.045 * (nl * 0.4 + 0.6) * fade * fade / (d2 * 0.4 + 1.2); // 被照亮的地方再弹一点光出来
      L[0] += l.rgb.r * v; L[1] += l.rgb.g * v; L[2] += l.rgb.b * v;
    }
    return L;
  }
  /** 窗口射进来的夕阳：窗格影子很细，逐像素算 */
  beam(x, y, z, nx, ny, nz) {
    const S = this.sun; if (S) { const nl = -(S.d.x * nx + S.d.y * ny + S.d.z * nz); if (nl > 0) for (const w of S.win) {
      const t = (x - w.x) / S.d.x; if (t < 0.05) continue; const zz = z - S.d.z * t, yy = y - S.d.y * t, e = 0.015 + t * 0.012; if (zz < w.z0 - e || zz > w.z1 + e || yy < w.y0 - e || yy > w.y1 + e) continue;
      const bar = (v, a, b, n) => { const f = ((v - a) / (b - a)) * n, c = Math.abs(f - Math.round(f)) * ((b - a) / n); return st(0.03, 0.03 + e * 2, c); }; let m = bar(zz, w.z0, w.z1, w.nz) * bar(yy, w.y0, w.y1, w.ny); if (m < 0.01 || this.hit(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02, w.x + 0.1, yy, zz)) continue;
      m *= nl; L[0] += S.rgb.r * m; L[1] += S.rgb.g * m; L[2] += S.rgb.b * m;
    } }
    return L;
  }
  /** 平面某点离家具、墙角有多近 → 0~1 的遮蔽（1 = 开阔）。walls: 额外的距离列表 */
  ao(x, y, z, nx, ny, nz, corner = 9) {
    let a = 1 - 0.5 * Math.exp(-corner / 0.42);
    for (const b of this.boxes) {
      const gap = nx ? Math.max(b[0] - x, x - b[3], 0) : ny ? Math.max(b[1] - y, 0) : Math.max(b[2] - z, z - b[5], 0); if (gap > 0.7) continue; // 离这个平面太高就没有接触阴影
      const dx = nx ? 0 : Math.max(b[0] - x, x - b[3], 0), dy = ny ? 0 : Math.max(b[1] - y, y - b[4], 0), dz = nz ? 0 : Math.max(b[2] - z, z - b[5], 0), d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > 1.4) continue;
      a *= 1 - 0.62 * Math.exp(-d / 0.24) * (1 - gap / 0.7);
    }
    return a;
  }
  /**
   * 给一块矩形平面烤光照贴图。o 左下角，u / v 两条边（世界坐标，长度即尺寸），n 法线，res 每米几个像素；corner(s,t) 到墙角的距离
   * 返回 { lightMap, aoMap }，直接塞进 MeshStandardMaterial
   */
  *plane(o, u, v, n, res = 12, corner = () => 9) {
    const W = Math.max(8, Math.round(Math.hypot(...u) * res)), H = Math.max(8, Math.round(Math.hypot(...v) * res)), D = new Uint16Array(W * H * 4), A = new Uint8Array(W * H * 4), one = half(1), q = this.skip;
    const w = Math.ceil(W / q) + 1, G = new Float32Array(w * (Math.ceil(H / q) + 1) * 3), px = (s, t, i) => o[i] + u[i] * s + v[i] * t;
    for (let j = 0, i = 0; j * w * 3 < G.length; j++, j % 8 || (yield)) for (let k = 0; k < w; k++, i += 3) { const s = Math.min(1, (k * q + 0.5) / W), t = Math.min(1, (j * q + 0.5) / H); this.glow(px(s, t, 0), px(s, t, 1), px(s, t, 2), n[0], n[1], n[2], this.soft, (k * 7 + j * 13) * 0.37); G[i] = L[0]; G[i + 1] = L[1]; G[i + 2] = L[2]; }
    for (let j = 0, i = 0; j < H; j++, j % 16 || (yield)) for (let k = 0; k < W; k++, i += 4) {
      const s = (k + 0.5) / W, t = (j + 0.5) / H, x = px(s, t, 0), y = px(s, t, 1), z = px(s, t, 2), kq = (k / q) | 0, jq = (j / q) | 0, fa = k / q - kq, fb = j / q - jq, g = (jq * w + kq) * 3, h = g + w * 3;
      for (let c = 0; c < 3; c++) { const a = G[g + c] + (G[g + 3 + c] - G[g + c]) * fa, b = G[h + c] + (G[h + 3 + c] - G[h + c]) * fa; L[c] = a + (b - a) * fb; } this.beam(x, y, z, n[0], n[1], n[2]);
      D[i] = half(L[0]); D[i + 1] = half(L[1]); D[i + 2] = half(L[2]); D[i + 3] = one; const a = this.ao(x, y, z, n[0], n[1], n[2], corner(s, t)) * 255; A[i] = A[i + 1] = A[i + 2] = a; A[i + 3] = 255;
    }
    const mk = (d, ty) => { const m = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, ty); m.minFilter = m.magFilter = THREE.LinearFilter; m.needsUpdate = true; return m; };
    return { lightMap: mk(D, THREE.HalfFloatType), aoMap: mk(A, THREE.UnsignedByteType) };
  }
  /** 给合并好的几何体逐顶点烤光，写进 lit 属性。M：几何体摆放矩阵（缺省已在世界坐标） */
  geo(g, M = null) { return run(this.geoSteps(g, M)); }
  *geoSteps(g, M = null) {
    const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3), p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++, i % 3000 || (yield)) { p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); if (M) { p.applyMatrix4(M); n.transformDirection(M); } this.at(p.x, p.y, p.z, n.x, n.y, n.z); const k = Math.min(1, 4.5 / Math.max(L[0], L[1], L[2])); a[i * 3] = L[0] * k; a[i * 3 + 1] = L[1] * k; a[i * 3 + 2] = L[2] * k; } // 灯罩自己离灯太近，封顶免得爆成白块
    g.setAttribute('lit', new THREE.BufferAttribute(a, 3)); return g;
  }
}

/** 烘焙光的整体调色（白 = 原样）。切换场景气氛时改它，地面、墙、家具一起变 */
export const litK = { value: new THREE.Color(1, 1, 1) };
/** 让一种材质吃 lit 属性里的烘焙光 */
export function litMat(m) {
  return hook(m, '|lit', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lit; varying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLit = lit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit; uniform vec3 uLit;').replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined(RE_IndirectDiffuse)\n irradiance += vLit * uLit;\n#endif');
  });
}
/** 让材质的光照贴图也跟着 litK 调色 */
export const litMap = (m) => hook(m, '|litmap', (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLit;').replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('lightMapTexel.rgb * lightMapIntensity', 'lightMapTexel.rgb * lightMapIntensity * uLit'));
});
function hook(m, tag, fn) {
  const prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.uniforms.uLit = litK; fn(sh); };
  m.customProgramCacheKey = function () { return pk.call(this) + tag; }; return m;
}
