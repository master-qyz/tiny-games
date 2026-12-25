/** 物件建模核心：共享着色材质 + 顶点色几何拼装器(Geo)。所有静态物件由少量共享材质绘制，发光/摇曳/光泽写在顶点属性 fx 里。 */
import * as THREE from 'three';
import { SEE, SEE_GLSL } from '../../world/shading';
import { hash2 } from '../../../../shared/math';

/** 共享环境量：t=时间 night=夜色 0..1 wind=风强 */
export const env = { t: { value: 0 }, night: { value: 0.35 }, wind: { value: 1 } };
export type V3 = [number, number, number];
const TAU = Math.PI * 2;

// ───── 颜色（字符串为 sRGB，运算在 sRGB 空间，写入顶点时转线性） ─────
const lin = new Map<string, V3>(), tc = new THREE.Color();
export const rgb = (c: string): V3 => { let v = lin.get(c); if (!v) { tc.set(c); lin.set(c, v = [tc.r, tc.g, tc.b]); } return v; };
const parse = (c: string) => { const n = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mix = (a: string, b: string, k: number) => { const x = parse(a), y = parse(b); return '#' + x.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (y[i] - v) * k))).toString(16).padStart(2, '0')).join(''); };
export const lite = (c: string, k: number) => mix(c, '#fff8e8', k);
export const dark = (c: string, k: number) => mix(c, '#1a1830', k);

// ───── 材质 ─────
/** fx = (发光, 摇曳幅度, 光泽)。发光为负表示仅夜间点亮 */
function patch(m: THREE.Material, key: string) {
  m.onBeforeCompile = s => {
    if (m.side === THREE.DoubleSide && !m.transparent) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));   // 叶片背面按正面受光（透光感）
    Object.assign(s.uniforms, { uT: env.t, uNight: env.night, uWind: env.wind, ...SEE });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fx;uniform float uT,uWind;varying vec2 vFx;varying float vSw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFx=fx.xz;vSw=fx.y;
if(fx.y!=0.){
#ifdef USE_INSTANCING
vec3 ip=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
#else
vec3 ip=(modelMatrix*vec4(transformed,1.)).xyz;
#endif
float a=uT*1.7+ip.x*.45+ip.z*.35;transformed+=fx.y*uWind*vec3(sin(a)+.45*sin(a*2.3+ip.y),.25*sin(a*1.4+ip.y*2.),.7*cos(a*.85+ip.y*.6));}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;varying vec2 vFx;varying float vSw;' + SEE_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\nsrSee(-vViewPosition,.1,step(.004,vSw));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float gl=vFx.x>=0.?vFx.x*(.75+.75*uNight):-vFx.x*smoothstep(.12,.7,uNight)*1.7;totalEmissiveRadiance+=diffuseColor.rgb*gl;`)
      .replace('#include <opaque_fragment>', `
{vec3 V=normalize(vViewPosition),N=normalize(normal);float fr=pow(1.-clamp(dot(N,V),0.,1.),3.);
float hs=smoothstep(.62,.97,dot(N,normalize(vec3(-.32,.72,.62))));
outgoingLight+=(diffuseColor.rgb*.85+.03)*fr*(.2+vFx.y*.6)*(1.-.55*uNight)+mix(vec3(1.),diffuseColor.rgb,.6)*hs*vFx.y*.42*(1.-.5*uNight);
#ifdef USE_COLOR_ALPHA
diffuseColor.a=min(1.,diffuseColor.a+fr*.35+hs*vFx.y*.3);
#endif
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key; return m;
}
const mk = (o: THREE.MeshLambertMaterialParameters, key: string) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), key);
/** 不透明 / 不透明双面(叶片) / 半透明 */
export const MAT = { o: mk({}, 'prop-o'), d: mk({ side: THREE.DoubleSide }, 'prop-d'), t: mk({ transparent: true, depthWrite: false, side: THREE.DoubleSide }, 'prop-t') };

// ───── 几何拼装 ─────
/** p 平移 r 旋转 s 缩放 | c2 顶端渐变色 top 朝上面的颜色(苔/雪) | g 发光 g2 顶端发光 | w 摇曳 wv 按高度递增摇曳 | m 光泽 a 透明度 | n 表面起伏幅度 nf 频率 | flat 平面着色 | nc 法线中心(树冠柔光) | j 色彩抖动 */
export interface O { p?: V3; r?: V3; s?: number | V3; c2?: string; top?: string; g?: number; g2?: number; w?: number; wv?: number; m?: number; a?: number; a2?: number; n?: number; nf?: number; flat?: boolean; nc?: V3; j?: number }
interface Buf { p: number[]; n: number[]; c: number[]; f: number[] }
const buf = (): Buf => ({ p: [], n: [], c: [], f: [] });
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v = V(0, 0, 0), nv = V(0, 0, 0), sc = V(1, 1, 1);
const compose = (o: O, out: THREE.Matrix4) => out.compose(v.set(...(o.p ?? [0, 0, 0])), q.setFromEuler(eu.set(...(o.r ?? [0, 0, 0]), 'YXZ')), typeof o.s === 'number' ? sc.setScalar(o.s) : sc.set(...(o.s ?? [1, 1, 1])));
/** 连续三维值噪声 -1..1（起伏形变用，重合顶点结果一致） */
const n3 = (x: number, y: number, z: number, s: number) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = x - xi, w = y - yi, t = z - zi, h = (a: number, b: number, c: number) => hash2(xi + a, (yi + b) * 57 + (zi + c) * 131, s), l = (a: number, b: number, k: number) => a + (b - a) * k * k * (3 - 2 * k); return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), w), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), w), t) * 2 - 1; };

export class Geo {
  private o = buf(); private t = buf(); private ds = false; private st: THREE.Matrix4[] = [new THREE.Matrix4()]; private seed = 7;
  /** lo=远景低模：圆周分段减半 */
  constructor(public lo = false) {}
  private seg(n: number, min = 4) { return this.lo ? Math.max(min, Math.round(n * 0.55)) : n; }
  /** 在局部变换内绘制 */
  at(o: O, f: () => void): this { const top = this.st[this.st.length - 1]; this.st.push(top.clone().multiply(compose(o, new THREE.Matrix4()))); f(); this.st.pop(); return this; }
  /** 绕 y 轴阵列 */
  ring(n: number, f: (i: number, a: number) => void, a0 = 0): this { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; this.at({ r: [0, a, 0] }, () => f(i, a)); } return this; }
  /** 写入任意几何体 */
  add(geo: THREE.BufferGeometry, c: string, o: O = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position.array as Float32Array, N = g.attributes.normal?.array as Float32Array | undefined, cnt = P.length / 3, sd = this.seed++;
    const pos = Float32Array.from(P), nor = N ? Float32Array.from(N) : new Float32Array(P.length); let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < pos.length; i += 3) { if (pos[i] < y0) y0 = pos[i]; if (pos[i] > y1) y1 = pos[i]; } const H = y1 - y0 || 1;
    if (o.n) { const f = o.nf ?? 1.7; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2], k = n3(x * f + 9, y * f, z * f, sd) * o.n, l = Math.hypot(x, y, z) || 1; pos[i] += x / l * k; pos[i + 1] += y / l * k; pos[i + 2] += z / l * k; } }
    if (o.flat || o.n || !N) facet(pos, nor, !o.flat && !!N);
    const k = 1, layer = o.a !== undefined ? this.t : this.o, M = this.st[this.st.length - 1]; compose(o, m4).premultiply(M); m3.getNormalMatrix(m4); const flip = m4.determinant() < 0;
    const A = rgb(c), B = rgb(o.c2 ?? c), T = o.top ? rgb(o.top) : null, jit = o.j ?? (o.flat ? 0.07 : 0.03), nc = o.nc ? V(...o.nc).applyMatrix4(M) : null;
    for (let i = 0; i < cnt; i++) {
      const e = flip ? i - i % 3 + [0, 2, 1][i % 3] : i, x = pos[e * 3], y = pos[e * 3 + 1], z = pos[e * 3 + 2], h = (y - y0) / H;
      v.set(x, y, z).applyMatrix4(m4); nv.set(nor[e * 3], nor[e * 3 + 1], nor[e * 3 + 2]).applyMatrix3(m3).normalize();
      const J = 1 + (hash2(o.flat ? Math.floor(i / 3) : Math.round(x * 40 + z * 71), o.flat ? 3 : Math.round(y * 40), sd) - 0.5) * 2 * jit; let r = (A[0] + (B[0] - A[0]) * h) * J, gg = (A[1] + (B[1] - A[1]) * h) * J, b = (A[2] + (B[2] - A[2]) * h) * J;
      if (T) { const t = Math.min(1, Math.max(0, (nv.y - 0.45) * 3.2)); r += (T[0] * J - r) * t; gg += (T[1] * J - gg) * t; b += (T[2] * J - b) * t; }
      if (nc) { sc.copy(v).sub(nc).normalize(); nv.lerp(sc, 0.65).normalize(); }
      layer.p.push(v.x, v.y, v.z); layer.n.push(nv.x, nv.y, nv.z); layer.c.push(r, gg, b); if (o.a !== undefined) layer.c.push(o.a + ((o.a2 ?? o.a) - o.a) * h);
      layer.f.push((o.g ?? 0) + ((o.g2 ?? o.g ?? 0) - (o.g ?? 0)) * h, (o.w ?? 0) + (o.wv ?? 0) * h * h, o.m ?? 0);
    }
    if (g !== geo) g.dispose(); geo.dispose(); void k; return this;
  }
  // ── 基本体（原点在底面中心，ball/ico/rock 在球心） ──
  /** 倒角方盒：b=倒角 */
  box(w: number, h: number, d: number, c: string, o: O = {}, b = Math.min(w, h, d) * 0.16) { return this.add(this.lo || b <= 0 ? new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0) : chamfer(w, h, d, b), c, { j: 0.03, ...o }); }
  cyl(r0: number, r1: number, h: number, c: string, o: O = {}, n = 10, open = false) { return this.add(new THREE.CylinderGeometry(r1, r0, h, this.seg(n), 1, open).translate(0, h / 2, 0), c, o); }
  cone(r: number, h: number, c: string, o: O = {}, n = 8) { return this.add(new THREE.ConeGeometry(r, h, this.seg(n)).translate(0, h / 2, 0), c, o); }
  ball(r: number, c: string, o: O = {}, n = 12) { return this.add(new THREE.SphereGeometry(r, this.seg(n, 6), this.seg(Math.max(4, Math.round(n * 0.65)), 4)), c, o); }
  /** 上半球 */
  dome(r: number, h: number, c: string, o: O = {}, n = 12) { return this.add(new THREE.SphereGeometry(1, this.seg(n, 6), this.seg(Math.max(3, n >> 1), 3), 0, TAU, 0, Math.PI / 2).scale(r, h, r), c, o); }
  /** 圆润团块（树冠、云、苔） */
  puff(r: number, c: string, o: O = {}) { return this.add(new THREE.IcosahedronGeometry(r, this.lo ? 1 : 2), c, { n: r * 0.16, nf: 1.6 / r, j: 0.05, ...o }); }
  /** 树冠团块：圆润底形 + 表面外翘的叶片，轮廓毛茸茸 */
  bush(r: number, c: string, o: O = {}, n = 38, leaf = 0.34) {
    this.puff(r, c, o); if (this.lo) { n = Math.min(14, n); leaf *= 1.45; } const top = o.c2 ?? c, sy = Array.isArray(o.s) ? o.s : [1, 1, 1], P = o.p ?? [0, 0, 0];
    // 叶片像鳞片一样顺着球面垂覆，尖端微微翘起
    for (let i = 0; i < n; i++) { const y = 0.97 - 1.6 * (i + 0.5) / n, a = i * 2.4 + r * 7 + P[0] * 3, k = Math.sqrt(1 - y * y), h = hash2(i, 3, 11), l = r * leaf * (0.85 + 0.5 * h), t = 0.4 + y * 0.42 + (h - 0.5) * 0.3; this.add(leafGeo(l * 1.3, l * 0.95, -0.35, 0.16, this.lo ? 1 : 2), mix(c, top, t), { p: [P[0] + Math.sin(a) * k * r * sy[0] * 0.98, P[1] + y * r * sy[1] * 0.98, P[2] + Math.cos(a) * k * r * sy[2] * 0.98], r: [Math.acos(y) + 1.571 - 0.36 - 0.3 * hash2(i, 9, 11), a, (hash2(i, 5, 11) - 0.5) * 0.7], c2: lite(mix(c, top, t + 0.25), 0.06), nc: o.nc ?? P, w: o.w, wv: 0.025, g: o.g, g2: o.g2 }); }
    this.ds = true; return this;
  }
  rock(r: number, c: string, o: O = {}, d = 1) { return this.add(new THREE.IcosahedronGeometry(r, this.lo ? Math.min(d, 1) : d), c, { flat: true, n: r * 0.42, nf: 1.25 / r, j: 0.09, ...o }); }
  tor(R: number, r: number, c: string, o: O = {}, n = 24, k = 6, arc = TAU) { return this.add(new THREE.TorusGeometry(R, r, k, this.seg(n, 10), arc), c, o); }
  /** 旋转体；pts=[半径,高]... */
  lathe(pts: [number, number][], c: string, o: O = {}, n = 14) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), this.seg(n, 6)), c, o); }
  /** 沿折线的渐细圆管 */
  tube(pts: V3[], r0: number, r1: number, c: string, o: O = {}, n = 6, steps = 0) { return this.add(tubeGeo(pts.map(p => V(...p)), r0, r1, this.lo ? 4 : n, steps || (this.lo ? pts.length : pts.length * 2 - 1)), c, o); }
  /** 六棱晶体 */
  crystal(h: number, r: number, c: string, o: O = {}, n = 6) { return this.add(crystalGeo(h, r, n), c, { flat: true, m: 0.8, j: 0.1, ...o }); }
  /** 平面轮廓拉伸（XY 平面，厚 d，居中） */
  ext(pts: [number, number][], d: number, c: string, o: O = {}, bevel = 0) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); return this.add(new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 }).translate(0, 0, -d / 2 + bevel), c, { flat: true, j: 0.02, ...o }); }
  gear(R: number, d: number, teeth: number, c: string, o: O = {}, hole = 0.32) { const s = new THREE.Shape(); for (let i = 0; i < teeth; i++) for (const [k, r] of [[-0.3, 0.8], [-0.2, 1], [0.2, 1], [0.3, 0.8]] as const) { const a = (i + k) / teeth * TAU; s[i || k !== -0.3 ? 'lineTo' : 'moveTo'](Math.cos(a) * R * r, Math.sin(a) * R * r); } if (hole) { const h = new THREE.Path(); h.absarc(0, 0, R * hole, 0, TAU, true); s.holes.push(h); } return this.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -d / 2), c, { flat: true, j: 0.03, m: 0.35, ...o }); }
  /** 叶片：长 l 宽 w，沿 +y 生长、向 +z 弯垂 bend */
  leaf(l: number, w: number, c: string, o: O = {}, bend = 0.3, fold = 0.18) { this.ds = true; return this.add(leafGeo(l, w, bend, fold, this.lo ? 2 : 4), c, o); }
  quad(w: number, h: number, c: string, o: O = {}) { this.ds = true; return this.add(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), c, o); }
  disc(r: number, c: string, o: O = {}, n = 20) { return this.add(new THREE.CircleGeometry(r, this.seg(n, 8)).rotateX(-Math.PI / 2), c, o); }
  /** 发光符文：在 XY 平面写一个由短笔画组成的符 */
  rune(id: number, s: number, c: string, o: O = {}) { return this.at(o, () => { const R = (i: number) => hash2(id, i, 91), L = (x0: number, y0: number, x1: number, y1: number) => this.box(Math.hypot(x1 - x0, y1 - y0) * s + s * 0.09, s * 0.1, s * 0.05, c, { p: [(x0 + x1) / 2 * s, (y0 + y1) / 2 * s, 0], r: [0, 0, Math.atan2(y1 - y0, x1 - x0)], g: o.g ?? 1, j: 0 }, 0); L(0, -0.5, 0, 0.5); for (let i = 0; i < 3; i++) { const y = -0.32 + i * 0.32, k = R(i); if (k < 0.3) L(-0.3, y, 0.3, y); else if (k < 0.55) { L(0, y, 0.32, y + 0.16); L(0, y, -0.32, y + 0.16); } else if (k < 0.8) { L(-0.3, y - 0.12, 0, y); L(0, y, 0.3, y - 0.12); } else L(R(i + 5) < 0.5 ? -0.3 : 0.3, y - 0.14, R(i + 5) < 0.5 ? -0.3 : 0.3, y + 0.14); } }); }
  get empty() { return !this.o.p.length && !this.t.p.length; }
  /** 收尾：贴地变暗(ao=渐变高度) 并输出两层 */
  done(ao = 0.45): Built { const out: Built = { ds: this.ds }; if (ao) for (let i = 0, a = this.o; i < a.p.length; i += 3) { const k = 0.62 + 0.38 * Math.min(1, Math.max(0, a.p[i + 1] / ao)); if (k < 1 && a.f[i] === 0) { a.c[i] *= k; a.c[i + 1] *= k; a.c[i + 2] *= k; } } if (this.o.p.length) out.o = pack(this.o, 3); if (this.t.p.length) out.t = pack(this.t, 4); return out; }
}
export interface Built { o?: THREE.BufferGeometry; t?: THREE.BufferGeometry; ds: boolean }
function pack(b: Buf, cs: number) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.c), cs)); g.setAttribute('fx', new THREE.BufferAttribute(new Float32Array(b.f), 3)); return g; }
/** 由三角面重算法线；soft=按重合顶点平滑 */
function facet(p: Float32Array, n: Float32Array, soft: boolean) {
  const acc = soft ? new Map<string, V3>() : null, keys: string[] = [];
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    if (acc) for (let k = 0; k < 9; k += 3) { const key = `${Math.round(p[i + k] * 500)},${Math.round(p[i + k + 1] * 500)},${Math.round(p[i + k + 2] * 500)}`; keys.push(key); const a = acc.get(key); if (a) { a[0] += x; a[1] += y; a[2] += z; } else acc.set(key, [x, y, z]); }
    else { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; for (let k = 0; k < 9; k += 3) { n[i + k] = x; n[i + k + 1] = y; n[i + k + 2] = z; } }
  }
  if (acc) keys.forEach((k, i) => { const a = acc.get(k)!, l = Math.hypot(...a) || 1; n[i * 3] = a[0] / l; n[i * 3 + 1] = a[1] / l; n[i * 3 + 2] = a[2] / l; });
}
const raw = (p: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return g; };
function chamfer(w: number, h: number, d: number, b: number) {
  b = Math.min(b, w / 2.01, h / 2.01, d / 2.01); const X = w / 2, Z = d / 2, p: number[] = [], Q = (a: V3, bb: V3, c: V3, e: V3) => { p.push(...a, ...bb, ...c, ...a, ...c, ...e); };
  // 8 角各 3 点：fx/fy/fz 表示该点落在哪个面上
  const P = (sx: number, sy: number, sz: number, f: 0 | 1 | 2): V3 => [sx * (f === 0 ? X : X - b), (sy > 0 ? (f === 1 ? h : h - b) : f === 1 ? 0 : b), sz * (f === 2 ? Z : Z - b)];
  for (const s of [1, -1]) {
    const o = (a: V3, bb: V3, c: V3, e: V3) => s > 0 ? Q(a, bb, c, e) : Q(e, c, bb, a);
    o(P(s, -1, 1, 0), P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0)); o(P(1, s, 1, 1), P(1, s, -1, 1), P(-1, s, -1, 1), P(-1, s, 1, 1)); o(P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2));
  }
  const E = (a: V3, bb: V3, c: V3, e: V3) => { const nx = (bb[1] - a[1]) * (c[2] - a[2]) - (bb[2] - a[2]) * (c[1] - a[1]), ny = (bb[2] - a[2]) * (c[0] - a[0]) - (bb[0] - a[0]) * (c[2] - a[2]), nz = (bb[0] - a[0]) * (c[1] - a[1]) - (bb[1] - a[1]) * (c[0] - a[0]); if (nx * a[0] + ny * (a[1] - h / 2) + nz * a[2] > 0) Q(a, bb, c, e); else Q(e, c, bb, a); };
  for (const a of [1, -1]) for (const c of [1, -1]) { E(P(a, c, 1, 0), P(a, c, -1, 0), P(a, c, -1, 1), P(a, c, 1, 1)); E(P(a, 1, c, 0), P(a, -1, c, 0), P(a, -1, c, 2), P(a, 1, c, 2)); E(P(1, a, c, 1), P(-1, a, c, 1), P(-1, a, c, 2), P(1, a, c, 2)); for (const e of [1, -1]) { const t = [P(a, c, e, 0), P(a, c, e, 1), P(a, c, e, 2)]; p.push(...(a * c * e > 0 ? [...t[0], ...t[1], ...t[2]] : [...t[2], ...t[1], ...t[0]])); } }
  return raw(p);
}
function crystalGeo(h: number, r: number, n: number) {
  const p: number[] = [], pt = (a: number, R: number, y: number): V3 => [Math.cos(a / n * TAU) * R, y, Math.sin(a / n * TAU) * R], tip: V3 = [r * 0.18, h, r * 0.1];
  for (let i = 0; i < n; i++) { const k = (j: number) => 0.68 + 0.09 * ((j % n) % 2), a = pt(i, r * 0.72, 0), b = pt(i + 1, r * 0.72, 0), c = pt(i + 1, r, h * k(i + 1)), d = pt(i, r, h * k(i)); p.push(...a, ...c, ...b, ...a, ...d, ...c, ...d, ...tip, ...c); }
  return raw(p);
}
function leafGeo(l: number, w: number, bend: number, fold: number, n: number) {
  const p: number[] = [], at = (t: number, s: number): V3 => { const ww = w / 2 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.8 * (t >= 1 ? 0 : 1), a = t * bend * 1.6; return [s * ww, l * (a ? Math.sin(a) / (bend * 1.6) : t), l * (a ? (1 - Math.cos(a)) / (bend * 1.6) : 0) + Math.abs(s) * ww * fold * 2]; };
  if (n === 1) { const a = at(0, 0), b = at(0.45, 1), c = at(1, 0), d = at(0.45, -1); p.push(...a, ...b, ...c, ...a, ...c, ...d); } // 远景：两面菱形
  else for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = at(i / n, 0), b = at(i / n, s), c = at((i + 1) / n, s), d = at((i + 1) / n, 0); if (s > 0) p.push(...a, ...b, ...c, ...a, ...c, ...d); else p.push(...a, ...c, ...b, ...a, ...d, ...c); }
  const g = raw(p), N = new Float32Array(p.length); facet(g.attributes.position.array as Float32Array, N, true); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
function tubeGeo(pts: THREE.Vector3[], r0: number, r1: number, n: number, steps: number) {
  const cv = new THREE.CatmullRomCurve3(pts), p: number[] = [], nn: number[] = [], idx: number[] = [], up = V(0, 0, 0), t = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, c = cv.getPoint(u), r = r0 + (r1 - r0) * u; cv.getTangent(u, t); if (!i) up.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0); a.copy(up).addScaledVector(t, -up.dot(t)).normalize(); up.copy(a); b.crossVectors(t, a);
    for (let j = 0; j <= n; j++) { const w = j / n * TAU, cs = Math.cos(w), sn = Math.sin(w), x = a.x * cs + b.x * sn, y = a.y * cs + b.y * sn, z = a.z * cs + b.z * sn; p.push(c.x + x * r, c.y + y * r, c.z + z * r); nn.push(x, y, z); if (i < steps && j < n) { const k = i * (n + 1) + j; idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); } }
  }
  const e = cv.getPoint(1), et = cv.getTangent(1), k = p.length / 3; p.push(e.x + et.x * r1 * 0.6, e.y + et.y * r1 * 0.6, e.z + et.z * r1 * 0.6); nn.push(et.x, et.y, et.z); for (let j = 0; j < n; j++) idx.push(steps * (n + 1) + j, k, steps * (n + 1) + j + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nn), 3)); g.setIndex(idx); return g;
}
export { hash2, TAU };
