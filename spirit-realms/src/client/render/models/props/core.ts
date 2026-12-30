/** 物件建模核心：共享着色材质 + 顶点色几何拼装器(Geo)。所有静态物件由少量共享材质绘制，发光/摇曳/光泽写在顶点属性 fx 里。 */
import * as THREE from 'three';
import { type Cell, cellUV, groundTexture, leafAtlas } from '../../world/paint';
import { SEE, SEE_GLSL } from '../../world/shading';
import { stone } from '../../world/stone';
import { hash2 } from '../../../../shared/math';

/** 共享环境量：t=时间 night=夜色 0..1 wind=风强 snow=积雪 wet=雨湿 */
export const env = { t: { value: 0 }, night: { value: 0.35 }, wind: { value: 1 }, snow: { value: 0 }, wet: { value: 0 } };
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
/**
 * fx = (发光, 摇曳幅度, 光泽)。发光为负表示仅夜间点亮；光泽为负表示这是朝镜头的叶簇，绝对值为边长。
 * 双面材质(LEAF)带叶片图集：cuv 为 0 的顶点按实心处理，所以普通构件无需写坐标。叶簇四角叠在中心点，阴影里自动消失，只由树冠内核投影。
 */
const paint = { get value() { return groundTexture(); } }, atlas = { get value() { return leafAtlas(); } };
function patch(m: THREE.Material, key: string) {
  const leaf = m.side === THREE.DoubleSide && !m.transparent; if (leaf) m.defines = { ...m.defines, LEAF: 1 };
  m.onBeforeCompile = s => {
    if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));   // 叶片背面按正面受光（透光感）
    Object.assign(s.uniforms, { uT: env.t, uNight: env.night, uWind: env.wind, uSnow: env.snow, uWet: env.wet, uPaint: paint, uLeaf: atlas, ...SEE });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
varying vec2 vYard;attribute vec3 fx;uniform float uT,uWind;varying vec2 vFx;varying float vSw;varying vec3 vBr;
#ifdef LEAF
attribute vec2 cuv;varying vec3 vUvc;
#endif`)
      .replace('#include <color_vertex>', `#include <color_vertex>
vYard=vec2(0.);
#ifdef USE_INSTANCING_COLOR
if(instanceColor.r<0.){vYard=instanceColor.gb;vColor.rgb=color.rgb;}
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFx=vec2(fx.x,max(0.,fx.z));vSw=fx.y;
#ifdef USE_INSTANCING
mat4 iM=modelMatrix*instanceMatrix;
#else
mat4 iM=modelMatrix;
#endif
{vec3 an=abs(objectNormal);vBr=an.y>max(an.x,an.z)?vec3(transformed.xz*.55,.5):an.x>an.z?vec3(transformed.y*.3,transformed.z*1.1,1.):vec3(transformed.y*.3,transformed.x*1.1,1.);}
vec3 ip=(iM*vec4(transformed,1.)).xyz;
#ifdef LEAF
vUvc=cuv.x>0.?vec3(cuv,1.):vec3(.875,.875,0.);
if(fx.z<0.){mat3 iR=mat3(iM);vec3 F=normalize(normalize(cameraPosition-ip)+normalize(iR*objectNormal)*.6),R=normalize(cross(vec3(.01,1.,0.),F)),U=cross(F,R);
float an=dot(position,vec3(12.9,7.3,9.1))+sin(uT*1.9+ip.x+ip.z)*.05*uWind;vec2 q=(fract(cuv*4.)-.5)*-fx.z;q=mat2(cos(an),sin(an),-sin(an),cos(an))*q;
transformed+=transpose(iR)*(R*q.x+U*q.y)/length(iM[0].xyz);}
#endif
if(fx.y!=0.){float a=uT*1.7+ip.x*.45+ip.z*.35;transformed+=fx.y*uWind*vec3(sin(a)+.45*sin(a*2.3+ip.y),.25*sin(a*1.4+ip.y*2.),.7*cos(a*.85+ip.y*.6));}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vYard;uniform float uNight,uSnow,uWet;uniform sampler2D uPaint;varying vec2 vFx;varying float vSw;varying vec3 vBr;
#ifdef LEAF
uniform sampler2D uLeaf;varying vec3 vUvc;
#endif
${SEE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float br=texture2D(uPaint,vBr.xy).g-.5;
#ifdef LEAF
vec4 tx=texture2D(uLeaf,vUvc.xy);if(tx.a<.5)discard;diffuseColor.rgb*=mix(1.+br*(.5+.5*step(.75,vBr.z))*(1.-vFx.y),.42+1.24*tx.r,vUvc.z);
#else
diffuseColor.rgb*=1.+br*(.5+.5*step(.75,vBr.z))*(1.-vFx.y);
#endif
srSee(-vViewPosition,.1,step(.004,vSw));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
diffuseColor.rgb*=1.-uWet*.16;
if(uSnow>.01&&vSw>5e-6){float up=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.87,.96),smoothstep(.5,.78,uSnow*.55+up*.5+br*.45)*.94);}
float gl=vFx.x>=0.?vFx.x*(.75+.75*uNight):-vFx.x*smoothstep(.12,.7,uNight)*1.7;totalEmissiveRadiance+=diffuseColor.rgb*gl;`)
      .replace('#include <opaque_fragment>', `
{vec3 V=normalize(vViewPosition),N=normalize(normal);float fr=pow(1.-clamp(dot(N,V),0.,1.),3.);
float hs=smoothstep(.62,.97,dot(N,normalize(vec3(-.32,.72,.62))));
outgoingLight+=(diffuseColor.rgb*.85+.03)*fr*(.2+vFx.y*.6)*(1.-.55*uNight)+mix(vec3(1.),diffuseColor.rgb,.6)*hs*vFx.y*.42*(1.-.5*uNight);
if(vYard.x>0.)outgoingLight=mix(outgoingLight,outgoingLight*vec3(.48,.8,1.)+vec3(.19,.64,1.)*(.09+fr*.62+hs*hs*.51),vYard.x*.72);
if(vYard.x<0.)outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.3,.42,.22)+vec3(.76,.046,.006)*(.49+fr),-vYard.x);
if(vYard.y>0.)outgoingLight+=vec3(1.,.8,.38)*(.05+smoothstep(.16,.55,fr)*1.28);
#ifdef USE_COLOR_ALPHA
diffuseColor.a=min(1.,diffuseColor.a+fr*.35+hs*vFx.y*.3);
#endif
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key; return m;
}
const mk = (o: THREE.MeshLambertMaterialParameters, key: string) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), key);
/** 不透明 / 不透明双面(叶片) / 半透明的背面与正面。半透明若只用一份双面材质，three 每帧画每件都要把它来回改成背面、正面，各重算一遍程序键；拆成两份结果一样，省下这笔 */
export const MAT = { o: mk({}, 'prop-o'), d: mk({ side: THREE.DoubleSide }, 'prop-d'), tb: mk({ transparent: true, depthWrite: false, side: THREE.BackSide }, 'prop-t'), tf: mk({ transparent: true, depthWrite: false }, 'prop-t') };

// ───── 几何拼装 ─────
/** p 平移 r 旋转 s 缩放 | c2 顶端渐变色 top 朝上面的颜色(苔/雪) | g 发光 g2 顶端发光 | w 摇曳 wv 按高度递增摇曳 | m 光泽 a 透明度 | n 表面起伏幅度 nf 频率 | flat 平面着色 | nc 法线中心(树冠柔光) | j 色彩抖动 */
export interface O { p?: V3; r?: V3; s?: number | V3; c2?: string; top?: string; g?: number; g2?: number; w?: number; wv?: number; m?: number; a?: number; a2?: number; n?: number; nf?: number; flat?: boolean; nc?: V3; j?: number }
interface Buf { p: number[]; n: number[]; c: number[]; f: number[]; /** 图集坐标 */ u: number[]; cut: boolean }
const buf = (): Buf => ({ p: [], n: [], c: [], f: [], u: [], cut: false });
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
    const layer = o.a !== undefined ? this.t : this.o, K = g.attributes.k?.array, U = g.attributes.cuv?.array, M = this.st[this.st.length - 1]; compose(o, m4).premultiply(M); m3.getNormalMatrix(m4); const flip = m4.determinant() < 0;
    const A = rgb(c), B = rgb(o.c2 ?? c), T = o.top ? rgb(o.top) : null, jit = o.j ?? (o.flat ? 0.07 : 0.03), nc = o.nc ? V(...o.nc).applyMatrix4(M) : null;
    for (let i = 0; i < cnt; i++) {
      const e = flip ? i - i % 3 + [0, 2, 1][i % 3] : i, x = pos[e * 3], y = pos[e * 3 + 1], z = pos[e * 3 + 2], h = (y - y0) / H;
      v.set(x, y, z).applyMatrix4(m4); nv.set(nor[e * 3], nor[e * 3 + 1], nor[e * 3 + 2]).applyMatrix3(m3).normalize();
      const J = (K ? K[e] : 1) + (hash2(o.flat ? Math.floor(i / 3) : Math.round(x * 40 + z * 71), o.flat ? 3 : Math.round(y * 40), sd) - 0.5) * 2 * (K ? 0 : jit); let r = (A[0] + (B[0] - A[0]) * h) * J, gg = (A[1] + (B[1] - A[1]) * h) * J, b = (A[2] + (B[2] - A[2]) * h) * J;
      if (T) { const t = Math.min(1, Math.max(0, (nv.y - 0.45) * 3.2)); r += (T[0] * J - r) * t; gg += (T[1] * J - gg) * t; b += (T[2] * J - b) * t; }
      if (nc) { sc.copy(v).sub(nc).normalize(); nv.lerp(sc, 0.65).normalize(); }
      layer.p.push(v.x, v.y, v.z); layer.n.push(nv.x, nv.y, nv.z); layer.c.push(r, gg, b); if (o.a !== undefined) layer.c.push(o.a + ((o.a2 ?? o.a) - o.a) * h);
      layer.u.push(U ? U[e * 2] : 0, U ? U[e * 2 + 1] : 0); layer.f.push((o.g ?? 0) + ((o.g2 ?? o.g ?? 0) - (o.g ?? 0)) * h, (o.w ?? 0) + (o.wv ?? 0) * h * h, o.m ?? 0);
    }
    if (U) layer.cut = true; if (g !== geo) g.dispose(); geo.dispose(); return this;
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
  puff(r: number, c: string, o: O = {}) { return this.add(new THREE.IcosahedronGeometry(r, this.lo || r < 0.4 ? 1 : 2), c, { n: r * 0.16, nf: 1.6 / r, j: 0.05, ...o }); }
  /** 朝镜头的叶簇：中心 p、边长 z；nc 为树冠球心（法线朝外），明暗由 c 决定 */
  fluff(cell: Cell, p: V3, z: number, c: string, o: { nc?: V3; w?: number; g?: number; k?: number } = {}) {
    this.ds = true; const L = this.o, M = this.st[this.st.length - 1], C = rgb(c), k = o.k ?? 1, sz = z * Math.cbrt(Math.abs(M.determinant())); v.set(...p).applyMatrix4(M); nv.copy(v).sub(sc.set(...(o.nc ?? [p[0], p[1] - 1, p[2]])).applyMatrix4(M)).normalize(); L.cut = true;
    for (const [a, b] of QUAD) { const uv = cellUV(cell, a, b); L.p.push(v.x, v.y, v.z); L.n.push(nv.x, nv.y, nv.z); L.c.push(C[0] * k, C[1] * k, C[2] * k); L.f.push(o.g ?? 0, o.w ?? 0, -sz); L.u.push(uv[0], uv[1]); } return this;
  }
  /** 固定朝向的叶片卡：自底边中点沿 +y 生长、向 +z 弯垂 bend；c2 为尖端色 */
  card(cell: Cell, w: number, h: number, c: string, o: O = {}, bend = 0, seg = 1) {
    this.ds = true; if (this.lo) seg = Math.min(seg, 2); const p: number[] = [], u: number[] = [], n: number[] = []; let y = 0, z = 0, a = 0;
    for (let i = 0; i < seg; i++) { const L = h / seg, y1 = y + Math.cos(a) * L, z1 = z + Math.sin(a) * L; for (const [s, t] of QUAD) { p.push((s - 0.5) * w, t ? y1 : y, t ? z1 : z); u.push(...cellUV(cell, s, (i + t) / seg)); n.push(0, 0.78 - Math.sin(a) * 0.3, 0.62); } y = y1; z = z1; a += bend; }
    const g = raw(p); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('cuv', new THREE.BufferAttribute(new Float32Array(u), 2)); return this.add(g, c, { j: 0, ...o });
  }
  /** 树冠团块：暗色内核撑住体积与投影，外面一层朝镜头的叶簇，上亮下暗、轮廓毛茸茸 */
  bush(r: number, c: string, o: O = {}, n = 24, cell: Cell = 'leaf', z = 0.94) {
    const S = Array.isArray(o.s) ? o.s : [1, 1, 1], P = o.p ?? [0, 0, 0], nc = o.nc ?? P, top = o.c2 ?? c, D = dark(c, 0.3);
    this.add(new THREE.IcosahedronGeometry(r * (this.lo ? 0.78 : 0.7), this.lo ? 0 : 1), D, { ...o, c2: mix(D, top, 0.3), n: r * 0.1, nf: 1.6 / r, nc, j: 0.03 }); if (this.lo) { n = Math.ceil(n * 0.55); z *= 1.3; }
    for (let i = 0; i < n; i++) { const y = 0.96 - 1.7 * (i + 0.5) / n, a = i * 2.4 + r * 7 + P[0] * 3, k = Math.sqrt(1 - y * y), h = hash2(i, 3, 11), t = 0.36 + y * 0.46 + (h - 0.5) * 0.36, R = r * (0.66 + 0.16 * h); this.fluff(cell, [P[0] + Math.sin(a) * k * R * S[0], P[1] + y * R * S[1], P[2] + Math.cos(a) * k * R * S[2]], r * z * (0.86 + 0.3 * hash2(i, 9, 11)), mix(c, top, Math.max(0, Math.min(1, t))), { nc, w: o.w, g: (o.g ?? 0) + ((o.g2 ?? o.g ?? 0) - (o.g ?? 0)) * Math.max(0, y), k: 0.74 + 0.42 * Math.max(0, (y + 0.7) / 1.7) }); }
    return this;
  }
  /** 岩石：切割多面体 + 亮棱倒角；d 细致程度 0..2 */
  rock(r: number, c: string, o: O = {}, d = 1) { const s = stone(this.seed % 23 + d * 31, this.lo ? 6 : [6, 9, 14][d], this.lo || !d ? 0 : 0.11), g = raw(s.p); g.scale(r, r, r); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(s.n), 3)); g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(s.k), 1)); return this.add(g, c, { ...o, n: undefined, flat: false }); }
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
  /** 露天的草木岩石：标记为会积雪（借摇曳通道记一个看不出位移的极小值） */
  outdoors() { for (const b of [this.o, this.t]) for (let i = 1; i < b.f.length; i += 3) if (b.f[i] < 1e-5) b.f[i] = 1e-5; return this; }
  get empty() { return !this.o.p.length && !this.t.p.length; }
  /** 收尾：贴地变暗(ao=渐变高度) 并输出两层 */
  done(ao = 0.45): Built { const out: Built = { ds: this.ds }; if (ao) for (let i = 0, a = this.o; i < a.p.length; i += 3) { const k = 0.62 + 0.38 * Math.min(1, Math.max(0, a.p[i + 1] / ao)); if (k < 1 && a.f[i] === 0) { a.c[i] *= k; a.c[i + 1] *= k; a.c[i + 2] *= k; } } if (this.o.p.length) out.o = pack(this.o, 3); if (this.t.p.length) out.t = pack(this.t, 4); return out; }
}
export interface Built { o?: THREE.BufferGeometry; t?: THREE.BufferGeometry; ds: boolean }
function pack(b: Buf, cs: number) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.c), cs)); g.setAttribute('fx', new THREE.BufferAttribute(new Float32Array(b.f), 3)); if (b.cut) g.setAttribute('cuv', new THREE.BufferAttribute(new Float32Array(b.u), 2)); return g; }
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
const QUAD = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const;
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
