// 全部角色与道具的程序化模型。几何体按类型合并 + 顶点色，一个刚体部件一次 draw call。
import * as THREE from 'three';
import { HATS, COLORS } from '../shared/constants.js';

const { PI, sin, cos, atan2, hypot, abs, min, max, sign, acos, exp, sqrt, floor, round } = Math;
const TAU = PI * 2, DEG = PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt));
const wrap = (a) => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
const num = (v, d = 0) => (typeof v === 'number' && v === v ? v : d);
const rnd = (seed) => { let s = (seed * 2654435761 + 12345) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ── 调色板 ────────────────────────────────────────────────
const INK = 0x2a2622, DARK = 0x3b3733, STEEL = 0x6d6a6b, LSTEEL = 0xa9aaae, CREAM = 0xfff1d6, WHITE = 0xffffff;
const GLASS = 0x2f5570, YEL = 0xffb800, RED = 0xf2493d, GOLD = 0xffc629;

// ── 顶点色编码：r<0 表示“车漆”，-r 是明暗，g 是混白 ─────────
const P = (shade = 1, white = 0) => ({ p: [-shade, white, 0] });
const _c = new THREE.Color();
const _cc = new Map();
function encode(c, k) {
  if (c && c.p) return [c.p[0] * k, c.p[1], 0];
  let v = _cc.get(c);
  if (!v) { _c.set(c); _cc.set(c, v = [_c.r, _c.g, _c.b]); }
  return k === 1 ? v : [v[0] * k, v[1] * k, v[2] * k];
}
const mixHex = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// ── 材质工厂（按 key 缓存）──────────────────────────────────
const TIME = { value: 0 };
const now = () => { TIME.value = (performance.now() / 1000) % 3600; };
const MC = new Map();
/** o: {paint, kind:'toy'|'matte'|'metal'|'glass'|'glow', map, bump, shiny, wind, inst, side, op, tag} */
function mat(o = {}) {
  const kind = o.kind || 'toy';
  const key = [kind, o.paint ?? '', o.map ? o.map.uuid : '', o.bump ? o.bump.uuid : '', o.shiny ? 1 : 0, o.wind || 0, o.inst ? 1 : 0, o.side || 0, o.op ?? '', o.tag || ''].join('|');
  let m = MC.get(key);
  if (m) return m;
  if (kind === 'glow') {
    m = new THREE.MeshBasicMaterial({ vertexColors: true, map: o.map || null, side: o.side || THREE.FrontSide });
    if (o.op !== undefined) { m.transparent = true; m.opacity = o.op; m.depthWrite = false; }
    if (o.add) m.blending = THREE.AdditiveBlending;
    MC.set(key, m);
    return m;
  }
  const spec = kind === 'glass' && o.op < 0.2 ? 0x3a3a3a : { toy: 0x3a3a3a, matte: 0x0a0a0a, metal: 0x8a7a5a, glass: 0x909090 }[kind];
  m = new THREE.MeshPhongMaterial({
    vertexColors: true, specular: spec, shininess: { toy: 42, matte: 8, metal: 60, glass: 90 }[kind],
    map: o.map || null, side: o.side || THREE.FrontSide,
  });
  if (o.bump) { m.bumpMap = o.bump; m.bumpScale = o.bumpScale || 4; }
  if (kind === 'glass') { m.transparent = true; m.opacity = o.op ?? 0.35; m.depthWrite = false; }
  const paint = { value: new THREE.Color(o.paint ?? YEL) };
  const rim = { toy: 0.55, matte: 0.35, metal: 0.8, glass: 1.4 }[kind];
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = paint;
    sh.uniforms.uTime = TIME;
    sh.vertexShader = 'uniform vec3 uPaint;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n if (color.r < 0.0) vColor = mix(uPaint, vec3(1.0), color.g) * -color.r;');
    if (o.wind) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec2 wp = modelMatrix[3].xz; float wk = max(0.0, transformed.y - ${o.wind === 2 ? '0.2' : '1.5'}); wk *= wk * ${o.wind === 2 ? '0.05' : '0.012'};
        transformed.x += sin(uTime * 1.6 + wp.x * 0.3 + transformed.z * 0.5) * wk; transformed.z += cos(uTime * 1.3 + wp.y * 0.3 + transformed.x * 0.5) * wk; }`);
    // 边缘光：按环境光强度走，夜里不会自己发亮
    let f = `{ vec3 vv = normalize(vViewPosition); float ndv = saturate(dot(normal, vv)); float fr = pow(1.0 - ndv, 3.0);
      vec3 amb = min(reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.05)), vec3(1.5));`;
    if (kind === 'metal') f += `
      vec3 rw = inverseTransformDirection(reflect(-vv, normal), viewMatrix);
      float e = 0.55 + 0.45 * smoothstep(-0.35, 0.05, rw.y) + 0.75 * smoothstep(0.18, 0.42, rw.y) * (1.0 - smoothstep(0.62, 0.8, rw.y)) - 0.12 * smoothstep(0.02, 0.1, rw.y) * (1.0 - smoothstep(0.1, 0.2, rw.y));
      outgoingLight *= e; outgoingLight += diffuseColor.rgb * amb * 0.30;`;
    if (o.shiny) f += `
      vec3 ir = 0.5 + 0.5 * cos(6.2832 * (ndv * 1.4 + uTime * 0.25 + vec3(0.0, 0.33, 0.67)));
      outgoingLight = mix(outgoingLight, outgoingLight * 0.75 + ir * amb * 0.75, 0.22 + 0.6 * pow(1.0 - ndv, 1.5));
      outgoingLight += vec3(1.0, 0.85, 0.4) * amb * 0.10;`;
    f += ` outgoingLight += fr * ${rim.toFixed(2)} * amb * mix(vec3(1.0), diffuseColor.rgb, 0.45);`;
    if (kind === 'glass') f += ' diffuseColor.a = clamp(mix(diffuseColor.a, 0.92, pow(1.0 - ndv, 2.2)) + dot(reflectedLight.directSpecular, vec3(0.4)), 0.0, 1.0);';
    f += ' }\n#include <opaque_fragment>';
    sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', f);
  };
  m.customProgramCacheKey = () => 'htd|' + kind + '|' + (o.shiny ? 1 : 0) + '|' + (o.wind || 0);
  if (o.wind || o.shiny) m.onBeforeRender = now;
  MC.set(key, m);
  return m;
}

// ── 几何体工具 ─────────────────────────────────────────────
const GC = new Map();
let Q = 1;                                           // 曲面细分系数，按类别省面
const QK = { 'it.gtoilet': 0.6, 'it.mole': 0.56, 'it.ufo': 0.6, 'pt.alien': 0.62, 'eye.small': 0.8, it: 0.7, pt: 0.7, ex: 0.78, eye: 1, hat: 0.85, frog: 0.82, mole: 0.8, shop: 0.72, well: 0.8, hook: 0.85, gull: 0.85, dyn: 0.75, fx: 0.8, blow: 0.9 };
const sg = (n, lo = 5) => max(lo, round(n * Q));
const geo = (key, fn) => { let g = GC.get(key); if (!g) { const q = Q; Q = QK[key] || QK[key.slice(0, key.indexOf('.'))] || 1; g = fn(); Q = q; GC.set(key, g); } return g; };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** 按折痕角重算法线（圆的地方圆，棱的地方棱） */
function crease(g, deg = 38) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position.array, n = p.length / 9, fn = new Float32Array(n * 3), map = new Map();
  const key = (i) => round(p[i] * 2000) + ',' + round(p[i + 1] * 2000) + ',' + round(p[i + 2] * 2000);
  for (let f = 0; f < n; f++) {
    const i = f * 9;
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    fn[f * 3] = ay * bz - az * by; fn[f * 3 + 1] = az * bx - ax * bz; fn[f * 3 + 2] = ax * by - ay * bx;
    for (let k = 0; k < 3; k++) { const s = key(i + k * 3); let l = map.get(s); if (!l) map.set(s, l = []); l.push(f); }
  }
  const out = new Float32Array(p.length), c = cos(deg * DEG);
  for (let f = 0; f < n; f++) {
    const x = fn[f * 3], y = fn[f * 3 + 1], z = fn[f * 3 + 2], L = hypot(x, y, z) || 1;
    for (let k = 0; k < 3; k++) {
      let nx = 0, ny = 0, nz = 0;
      for (const o of map.get(key(f * 9 + k * 3))) {
        const a = fn[o * 3], b = fn[o * 3 + 1], d = fn[o * 3 + 2], M = hypot(a, b, d) || 1;
        if ((a * x + b * y + d * z) / (L * M) > c) { nx += a; ny += b; nz += d; }
      }
      const N = hypot(nx, ny, nz) || 1, j = (f * 3 + k) * 3;
      out[j] = nx / N; out[j + 1] = ny / N; out[j + 2] = nz / N;
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}
/** 顶点变形 */
function warp(g, fn, deg = 50) {
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { _v.fromBufferAttribute(a, i); fn(_v); a.setXYZ(i, _v.x, _v.y, _v.z); }
  return deg ? crease(g, deg) : g;
}
/** 倒角盒：44 个三角形，法线圆滑过渡，看起来是圆角 */
function chamfer(x, y, z, r) {
  const p = [], n = [], idx = [], id = (i, a) => i * 3 + a, S = (i, a) => ((i >> a) & 1 ? 1 : -1), H = [x, y, z];
  for (let i = 0; i < 8; i++) for (let a = 0; a < 3; a++) for (let k = 0; k < 3; k++) { p.push(S(i, k) * (k === a ? H[k] : H[k] - r)); n.push(k === a ? S(i, k) : 0); }
  const tri = (a, b, c) => { const q = (v, k) => p[v * 3 + k], ux = q(b, 0) - q(a, 0), uy = q(b, 1) - q(a, 1), uz = q(b, 2) - q(a, 2), vx = q(c, 0) - q(a, 0), vy = q(c, 1) - q(a, 1), vz = q(c, 2) - q(a, 2);
    const d = (uy * vz - uz * vy) * q(a, 0) + (uz * vx - ux * vz) * q(a, 1) + (ux * vy - uy * vx) * q(a, 2); if (d > 0) idx.push(a, b, c); else idx.push(a, c, b); };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(b, d, c); };
  for (let a = 0; a < 3; a++) { const b = 1 << ((a + 1) % 3), c = 1 << ((a + 2) % 3); for (const s of [0, 1 << a]) quad(id(s, a), id(s | b, a), id(s | c, a), id(s | b | c, a)); }
  for (let a = 0; a < 3; a++) { const A = 1 << a, u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [0, 1 << u, 1 << v, (1 << u) | (1 << v)]) quad(id(s, u), id(s | A, u), id(s, v), id(s | A, v)); }
  for (let i = 0; i < 8; i++) tri(id(i, 0), id(i, 1), id(i, 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx); return g;
}
/** 圆角盒 */
function rbox(w, h, d, r = 0.08, seg = 1) {
  r = min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  if (seg === 1) return chamfer(w / 2, h / 2, d / 2, r * 0.72);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), a = g.attributes.position, b = g.attributes.normal, hs = 0.5 / n;
  const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    _v.set(x - sign(x) * hs, y - sign(y) * hs, z - sign(z) * hs);
    if (abs(_v.x) < 1e-6) _v.x = 0; if (abs(_v.y) < 1e-6) _v.y = 0; if (abs(_v.z) < 1e-6) _v.z = 0;
    _v.normalize();
    a.setXYZ(i, bx * sign(x) + _v.x * r, by * sign(y) + _v.y * r, bz * sign(z) + _v.z * r);
    b.setXYZ(i, _v.x, _v.y, _v.z);
  }
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const sph = (r = 1, w = 18, h = 12, ...a) => new THREE.SphereGeometry(r, sg(w, 6), sg(h, 4), ...a);
const cyl = (r1, r2, h, s = 16, open = false) => new THREE.CylinderGeometry(r1, r2, h, sg(s, min(s, 5)), 1, open);
const cone = (r, h, s = 12) => new THREE.ConeGeometry(r, h, sg(s, min(s, 5)));
const tor = (R, r, a = 8, b = 24, arc = TAU) => new THREE.TorusGeometry(R, r, sg(a), sg(b, 8), arc);
/** 带倒角的圆柱（轴向 Y） */
const drum = (r, h, b = 0.04, s = 18) => crease(new THREE.LatheGeometry([[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, h / 2 - b], [r - b, h / 2], [0, h / 2]].map(([x, y]) => new THREE.Vector2(x, y)), sg(s, 8)), 50);
const lathe = (pts, s = 24, deg = 50) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sg(s, 8)); return deg ? crease(g, deg) : g; };
/** 侧面轮廓 (z,y) 沿 X 挤出 */
function slab(shape, w, b = 0.05, seg = 6, deg = 40) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - 2 * b, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: b < 0.02 ? 1 : 2, curveSegments: seg });
  g.translate(0, 0, -(w - 2 * b) / 2).rotateY(-PI / 2);
  return crease(g, deg);
}
const poly = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
/** 变半径管子 */
function tube(pts, rad, seg = 16, rs = 8, closed = false) {
  seg = sg(seg, min(seg, 3)); rs = sg(rs, min(rs, 4));
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const g = new THREE.TubeGeometry(c, seg, 1, rs, closed), a = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i <= seg; i++) {
    const r = typeof rad === 'function' ? rad(i / seg) : rad;
    c.getPointAt(i / seg, _v2);
    for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; a.setXYZ(k, _v2.x + n.getX(k) * r, _v2.y + n.getY(k) * r, _v2.z + n.getZ(k) * r); }
  }
  return g;
}
/** 球面上的一条带子（螺旋/嘴线等），pts: [yaw,pitch] 弧度 */
function ribbon(R, pts, w) {
  const n = pts.length, pos = [], idx = [];
  const at = (a, b) => [R * sin(a) * cos(b), R * sin(b), R * cos(a) * cos(b)];
  for (let i = 0; i < n; i++) {
    const p = pts[max(0, i - 1)], q = pts[min(n - 1, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1], L = hypot(dx, dy) || 1;
    const ww = (typeof w === 'function' ? w(i / (n - 1)) : w) / 2, ox = -dy / L * ww, oy = dx / L * ww;
    pos.push(...at(pts[i][0] + ox, pts[i][1] + oy), ...at(pts[i][0] - ox, pts[i][1] - oy));
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry(), nor = [];
  for (let i = 0; i < pos.length; i += 3) { const L = hypot(pos[i], pos[i + 1], pos[i + 2]); nor.push(pos[i] / L, pos[i + 1] / L, pos[i + 2] / L); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
const spiralPts = (turns, R, n = 34, dir = 1) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = t * TAU * turns * dir; return [cos(a) * R * t, sin(a) * R * t]; });
const arcPts = (cx, cy, rx, ry, a0, a1, n = 10) => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (n - 1)); return [cx + cos(a) * rx, cy + sin(a) * ry]; });

const same = (p, a, b) => abs(p[a * 3] - p[b * 3]) + abs(p[a * 3 + 1] - p[b * 3 + 1]) + abs(p[a * 3 + 2] - p[b * 3 + 2]) < 1e-7;
/** 合并器：add(几何体, 颜色|函数, 位置, 旋转, 缩放) */
class Build {
  constructor() { this.l = []; }
  add(g, c, p, r, s, mirror) {
    _e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
    const S = s === undefined ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(_e), new THREE.Vector3(...S));
    if (mirror) m.premultiply(_m.makeScale(-1, 1, 1));
    this.l.push({ g, c, m });
    return this;
  }
  /** 左右各一份 */
  pair(g, c, p, r, s) { return this.add(g, c, p, r, s).add(g, c, p, r, s, true); }
  build({ ao = null, uv = false } = {}) {
    let nv = 0, ni = 0;
    for (const { g } of this.l) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), uvs = uv ? new Float32Array(nv * 2) : null;
    const nm = new THREE.Matrix3();
    let o = 0, k = 0;
    for (const { g, c, m } of this.l) {
      const a = g.attributes.position, b = g.attributes.normal, u = g.attributes.uv, flip = m.determinant() < 0;
      nm.getNormalMatrix(m);
      for (let i = 0; i < a.count; i++) {
        _v.fromBufferAttribute(a, i).applyMatrix4(m); _v2.fromBufferAttribute(b, i).applyMatrix3(nm).normalize();
        const j = (o + i) * 3;
        pos[j] = _v.x; pos[j + 1] = _v.y; pos[j + 2] = _v.z; nor[j] = _v2.x; nor[j + 1] = _v2.y; nor[j + 2] = _v2.z;
        const e = encode(typeof c === 'function' ? c(_v.x, _v.y, _v.z, _v2.x, _v2.y, _v2.z) : c, ao ? ao(_v.x, _v.y, _v.z, _v2.y) : 1);
        col[j] = e[0]; col[j + 1] = e[1]; col[j + 2] = e[2];
        if (uvs && u) { uvs[(o + i) * 2] = u.getX(i); uvs[(o + i) * 2 + 1] = u.getY(i); }
      }
      const n = g.index ? g.index.count : a.count;
      for (let i = 0; i < n; i += 3) {
        const x = g.index ? g.index.getX(i) : i, y = g.index ? g.index.getX(i + 1) : i + 1, z = g.index ? g.index.getX(i + 2) : i + 2;
        if (same(pos, o + x, o + y) || same(pos, o + y, o + z) || same(pos, o + x, o + z)) continue;
        idx[k++] = o + x; idx[k++] = o + (flip ? z : y); idx[k++] = o + (flip ? y : z);
      }
      o += a.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    out.setIndex(new THREE.BufferAttribute(k < ni ? idx.slice(0, k) : idx, 1));
    out.computeBoundingSphere();
    return out;
  }
}
const B = () => new Build();
function mesh(g, m, cast = true, recv = false) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast; o.receiveShadow = recv;
  return o;
}
const node = (parent, x = 0, y = 0, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };

const TC = new Map();
function canvasTex(key, w, h, draw, data) {
  let t = TC.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  t = new THREE.CanvasTexture(c);
  if (!data) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping;
  TC.set(key, t);
  return t;
}

// ════════════════════════════════════════════════════════════
//  挖掘机
// ════════════════════════════════════════════════════════════
const L1 = 3.6, L2 = 3.2, REACH_MAX = L1 + L2 - 0.03, REACH_MIN = 0.55;
const BK_Z = -0.5, BK_Y = -0.22;                    // 铲斗挂点（铲斗局部，销轴为原点）
const TRK_A = 1.08, TRK_R = 0.37, TRK_Y = 0.43, TRK_X = 0.86, TRK_N = 24, TRK_P = 4 * TRK_A + TAU * TRK_R;
const UP_Y = 0.86, ARM_Y = 0.24, ARM_Z = 1.02, EYE_R = 0.42, EYE_X = 0.52, EYE_Y = 1.17, EYE_Z = 0.82;

const lowerGeo = () => geo('ex.lower', () => {
  const b = B(), st = new THREE.Shape(), r = TRK_R - 0.035;
  st.absarc(TRK_A, 0, r, -PI / 2, PI / 2, false); st.absarc(-TRK_A, 0, r, PI / 2, PI * 1.5, false);
  b.pair(slab(st, 0.46, 0.03, 8), 0x26231f, [TRK_X, TRK_Y, 0]);
  b.pair(rbox(0.5, 0.2, 1.7, 0.07), P(0.92), [TRK_X, TRK_Y + 0.04, 0]);
  b.add(rbox(1.2, 0.34, 1.9, 0.1), DARK, [0, 0.5, 0]);
  b.add(rbox(1.5, 0.2, 0.5, 0.08), DARK, [0, 0.46, 0.55]).add(rbox(1.5, 0.2, 0.5, 0.08), DARK, [0, 0.46, -0.55]);
  b.add(drum(0.78, 0.22, 0.05, 22), STEEL, [0, 0.76, 0]);
  b.add(rbox(0.5, 0.16, 0.12, 0.05), P(0.85), [0, 0.52, 0.96]);
  return b.build({ ao: (x, y) => lerp(0.62, 1, smooth(y / 0.6)) });
});
const linkGeo = () => geo('ex.link', () => B()
  .add(new THREE.BoxGeometry(0.52, 0.07, 0.25), 0x4a4540).add(warp(new THREE.BoxGeometry(0.54, 0.08, 0.1), (v) => { if (v.y > 0) v.z *= 0.55; }, 20), 0x67605a, [0, 0.055, 0]).build());
const wheelGeo = () => geo('ex.wheel', () => {
  const b = B(), pl = (r, x, s) => lathe([[r, x - 0.12], [r * 0.9, x], [0, x]], s, 50), Z = [0, 0, -PI / 2];
  b.pair(pl(1, 0.25, 14), 0x4b4641, null, Z).pair(pl(0.66, 0.31, 12), P(1), null, Z).pair(pl(0.26, 0.38, 8), CREAM, null, Z);
  for (let i = 0; i < 5; i++) b.pair(new THREE.CircleGeometry(0.1, 6), INK, [0.315, cos(i / 5 * TAU) * 0.46, sin(i / 5 * TAU) * 0.46], [0, PI / 2, 0]);
  return b.build();
});
const upperGeo = () => geo('ex.upper', () => {
  const b = B();
  // 甲板与配重（圆滚滚的屁股）
  b.add(rbox(1.72, 0.14, 1.9, 0.05), DARK, [0, 0.03, -0.12]);
  b.add(rbox(2.06, 0.3, 2.34, 0.13), P(0.94), [0, 0.2, -0.2]);
  b.add(warp(rbox(2.1, 0.86, 1.14, 0.3, 2), (v) => { const k = clamp(-v.z / 0.57, 0, 1); v.x *= 1 - 0.1 * k * k; v.y -= 0.05 * k * max(0, v.y); }, 0), P(1), [0, 0.68, -0.92]);
  // 屁股上的警示条
  b.add(rbox(1.5, 0.24, 0.09, 0.04), INK, [0, 0.5, -1.475]);
  for (let i = 0; i < 6; i++) b.add(warp(box(0.12, 0.17, 0.05), (v) => { v.x += v.y * 0.75; }, 0), 0xffd23a, [-0.6 + i * 0.24, 0.5, -1.51]);
  b.pair(rbox(0.2, 0.18, 0.08, 0.04), 0xff3b30, [0.74, 0.8, -1.45]);
  b.pair(box(0.11, 0.08, 0.09), 0xffe0a0, [0.74, 0.8, -1.465]);
  // 引擎盖散热条
  for (let i = 0; i < 4; i++) b.pair(box(0.05, 0.07, 0.56), INK, [1.035, 0.5 + i * 0.13, -0.9]);
  for (let i = 0; i < 3; i++) b.add(box(0.62, 0.05, 0.09), INK, [-0.18, 1.105, -0.86 - i * 0.16]);
  // 排气管
  b.add(cyl(0.1, 0.12, 0.2, 12), DARK, [0.68, 1.14, -0.95]).add(cyl(0.075, 0.075, 0.42, 12), LSTEEL, [0.68, 1.4, -0.95]).add(tor(0.075, 0.025, 6, 12), INK, [0.68, 1.61, -0.95], [PI / 2, 0, 0]);
  b.add(cyl(0.06, 0.06, 0.02, 10), 0x111111, [0.68, 1.61, -0.95]);
  // 驾驶室
  b.add(warp(rbox(1.5, 1.14, 1.24, 0.22, 2), (v) => { const k = (v.y + 0.57) / 1.14; v.x *= 1 - 0.07 * k; }, 0), P(1), [0, 0.8, 0.1]);
  b.add(rbox(1.5, 0.14, 1.3, 0.07), CREAM, [0, 1.38, 0.08]);
  b.pair(box(0.06, 0.52, 0.78), GLASS, [0.725, 0.98, 0.1], [0, 0, 0.04]);
  b.pair(warp(box(0.02, 0.4, 0.09), (v) => { v.z += v.y * 0.5; }, 0), 0x9fd4ea, [0.75, 0.98, 0.2], [0, 0, 0.04]);
  b.pair(warp(box(0.02, 0.4, 0.04), (v) => { v.z += v.y * 0.5; }, 0), 0x9fd4ea, [0.75, 0.98, 0.06], [0, 0, 0.04]);
  b.add(box(1.0, 0.18, 0.06), GLASS, [0, 1.2, -0.52]);
  b.pair(box(0.05, 0.05, 0.22), CREAM, [0.77, 0.6, -0.12]);
  b.add(box(1.16, 0.34, 0.06), GLASS, [0, 0.66, 0.71]);
  b.add(warp(box(0.1, 0.26, 0.02), (v) => { v.x += v.y * 0.5; }, 0), 0x9fd4ea, [-0.36, 0.66, 0.742]);
  // 眼眶
  b.pair(drum(0.45, 0.36, 0.06, 20), P(0.8), [EYE_X, EYE_Y, EYE_Z - 0.17], [PI / 2, 0, 0]);
  // 腮红
  b.pair(sph(0.13, 12, 8), 0xff9a8a, [0.62, 0.62, 0.7], null, [1, 0.62, 0.3]);
  // 车灯、后视镜（像耳朵）
  b.pair(drum(0.12, 0.1, 0.03, 14), CREAM, [0.84, 0.24, 0.97], [PI / 2, 0, 0]).pair(drum(0.145, 0.08, 0.03, 14), INK, [0.84, 0.24, 0.94], [PI / 2, 0, 0]);
  b.pair(cyl(0.022, 0.022, 0.26, 6), INK, [0.84, 1.12, 0.52], [0, 0, PI / 2 - 0.3]).pair(rbox(0.09, 0.3, 0.2, 0.045), INK, [0.99, 1.13, 0.52]);
  // 大臂支座
  b.pair(slab(poly([[-0.3, -0.2], [0.1, -0.2], [0.24, 0.02], [0.12, 0.24], [-0.3, 0.3]]), 0.1, 0.03), DARK, [0.27, ARM_Y, ARM_Z]);
  b.add(cyl(0.11, 0.11, 0.72, 14), LSTEEL, [0, ARM_Y, ARM_Z], [0, 0, PI / 2]);
  return b.build({ ao: (x, y, z, ny) => lerp(0.74, 1, smooth((y + 0.1) / 0.7)) * (ny < -0.5 ? 0.8 : 1) });
});
const boomGeo = () => geo('ex.boom', () => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.25); s.quadraticCurveTo(0.9, 0.62, 1.35, 0.92); s.quadraticCurveTo(1.62, 1.06, 1.95, 0.92); s.lineTo(L1 + 0.03, 0.23);
  s.absarc(L1, 0, 0.23, PI / 2, -PI / 2, true); s.lineTo(L1 - 0.1, -0.21); s.quadraticCurveTo(2.0, 0.5, 1.6, 0.42); s.quadraticCurveTo(0.9, 0.16, 0.05, -0.25); s.absarc(0, 0, 0.25, -PI / 2, PI / 2, true);
  const b = B().add(slab(s, 0.36, 0.055, 7), P(1));
  // 侧面白条纹 + 油管 + 销轴
  b.pair(slab(poly([[0.55, 0.2], [1.35, 0.62], [1.72, 0.7], [2.9, 0.28], [2.9, 0.2], [1.72, 0.58], [1.38, 0.5], [0.55, 0.1]]), 0.03, 0.008, 1), CREAM, [0.18, 0, 0]);
  b.pair(drum(0.17, 0.1, 0.03, 16), DARK, [0.17, 0, L1], [0, 0, PI / 2]).pair(drum(0.08, 0.14, 0.02, 10), LSTEEL, [0.18, 0, L1], [0, 0, PI / 2]);
  b.pair(tube([[0.1, 0.3, 0.1], [0.1, 0.66, 0.85], [0.1, 1.06, 1.5], [0.1, 1.05, 1.9], [0.1, 0.62, 2.9], [0.1, 0.34, 3.4]], 0.028, 14, 5), INK);
  b.pair(slab(poly([[1.45, 0.75], [1.95, 0.7], [1.82, 1.13], [1.66, 1.13]]), 0.07, 0.02), DARK, [0.1, 0, 0]);
  b.pair(slab(poly([[1.2, 0.14], [1.75, 0.3], [1.62, 0.55], [1.3, 0.5]]), 0.06, 0.02), DARK, [0.2, 0, 0]);
  return b.build();
});
const stickGeo = () => geo('ex.stick', () => {
  const s = new THREE.Shape();
  s.moveTo(-0.52, 0.28); s.quadraticCurveTo(-0.1, 0.36, 0.35, 0.3); s.lineTo(L2, 0.15); s.absarc(L2, 0, 0.15, PI / 2, -PI / 2, true); s.lineTo(0.3, -0.24); s.quadraticCurveTo(-0.1, -0.26, -0.62, 0.06); s.quadraticCurveTo(-0.7, 0.24, -0.52, 0.28);
  const b = B().add(slab(s, 0.3, 0.05, 7), P(0.97));
  b.pair(slab(poly([[0.5, 0.1], [2.5, 0.06], [2.5, -0.02], [0.5, 0]]), 0.03, 0.008, 1), CREAM, [0.15, 0, 0]);
  b.pair(slab(poly([[0.3, 0.22], [0.85, 0.2], [0.68, 0.48], [0.52, 0.48]]), 0.06, 0.02), DARK, [0.1, 0, 0]);
  b.pair(drum(0.1, 0.07, 0.02, 12), DARK, [0.16, 0.16, -0.5], [0, 0, PI / 2]);
  return b.build();
});
// 一铲：伸出去张开斗 → 斗齿扎进土 → 往回拖着收斗 → 端起来 → 甩掉土再伸出去
// [进度, 前后（相对落点，正=往外）, 高低（相对地面）, 斗的角度（0=端平 90=牙朝下）, 往右甩多少度（镜头在车后面，甩到旁边才看得见）]
const DIG_KEYS = [[0, 0.45, 1.5, 122, 9], [0.14, 0.5, 0.62, 110, 0], [0.32, -0.2, 0.3, 78, 0], [0.5, -0.95, 0.34, 38, 2], [0.64, -1.15, 0.95, 6, 13], [0.76, -0.75, 1.65, 8, 27], [0.88, 0.05, 1.85, 74, 25]];
const DIG_T = 0.8, DIG_CUT = 0.14, DIG_FULL = 0.6, DIG_DUMP = 0.84;   // 一铲多少秒；入土、装满、倒土的时刻
function digPose(u, out) {   // 首尾相接的样条，整圈都顺滑
  const K = DIG_KEYS, n = K.length; let i = n - 1; while (i > 0 && K[i][0] > u) i--;
  const at = (j, c) => K[((j % n) + n) % n][c] + (c ? 0 : Math.floor(j / n)), t0 = at(i - 1, 0), t1 = at(i, 0), t2 = at(i + 1, 0), t3 = at(i + 2, 0), h = t2 - t1, k = (u - t1) / h, k2 = k * k, k3 = k2 * k;
  for (let c = 1; c < 5; c++) { const a = at(i, c), b = at(i + 1, c), ma = (b - at(i - 1, c)) / (t2 - t0) * h, mb = (at(i + 2, c) - a) / (t3 - t1) * h; out[c - 1] = (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * ma + (3 * k2 - 2 * k3) * b + (k3 - k2) * mb; }
  return out;
}
const BUCKET_PTS = [[0.07, 0.1], [0.13, -0.22], [0.0, -0.58], [-0.4, -0.8], [-0.84, -0.66], [-1.14, -0.16]];
const bucketGeo = () => geo('ex.bucket', () => {
  const b = B(), W = 1.3, T = 0.075;
  const crv = new THREE.CatmullRomCurve3(BUCKET_PTS.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const n = 16, out = [], inn = [];
  for (let i = 0; i <= n; i++) {
    const p = crv.getPointAt(i / n), t = crv.getTangentAt(i / n);
    out.push([p.z + t.y * -T, p.y + t.z * T]); inn.push([p.z, p.y]);         // 外侧加厚
  }
  const shell = new THREE.Shape(); out.forEach(([z, y], i) => (i ? shell.lineTo(z, y) : shell.moveTo(z, y))); inn.reverse().forEach(([z, y]) => shell.lineTo(z, y)); shell.closePath();
  const C = (x, y, z) => (z < -0.86 && y > -0.62 ? LSTEEL : 0x8b888c);
  b.add(slab(shell, W, 0.015, 1, 45), C);
  const side = new THREE.Shape(); out.forEach(([z, y], i) => (i ? side.lineTo(z, y) : side.moveTo(z, y))); side.quadraticCurveTo(-0.55, 0.02, 0.07, 0.14); side.closePath();
  b.pair(slab(side, 0.09, 0.025, 6), 0x6a6769, [W / 2, 0, 0]);
  b.pair(slab(poly([[-0.2, -0.12], [0.02, -0.42], [0.12, -0.3], [0.13, -0.06], [-0.1, 0.0]]), 0.03, 0.01), P(1), [W / 2 + 0.045, 0, 0]);
  for (const x of [-0.36, 0, 0.36]) b.add(slab(poly([[0.12, -0.3], [0.2, -0.34], [0.1, -0.66], [-0.36, -0.92], [-0.7, -0.84], [-0.68, -0.74], [-0.36, -0.8], [0, -0.58]]), 0.1, 0.02, 1), 0x6a6769, [x, 0, 0]);
  // 牙齿：露出来像在笑
  const tooth = warp(rbox(0.19, 0.4, 0.13, 0.04), (v) => { const k = (v.y + 0.2) / 0.4; v.x *= 1 - 0.42 * k; v.z *= 1 - 0.7 * k; }, 60);
  for (let i = 0; i < 5; i++) b.add(tooth, 0xf6efdc, [(i - 2) * 0.262, 0.02, -1.24], [-0.5, 0, 0]);
  b.add(rbox(W + 0.06, 0.12, 0.1, 0.035), 0x55524f, [0, -0.12, -1.18], [-0.5, 0, 0]);
  // 吊耳与销轴
  b.pair(slab(poly([[0.1, -0.3], [0.38, -0.12], [0.36, 0.06], [0.05, 0.15], [-0.14, 0.1], [-0.12, -0.05]]), 0.08, 0.025), DARK, [0.23, 0, 0]);
  b.add(cyl(0.085, 0.085, 0.62, 12), LSTEEL, null, [0, 0, PI / 2]).add(cyl(0.06, 0.06, 0.56, 10), LSTEEL, [0, -0.02, 0.28], [0, 0, PI / 2]);
  return b.build();
});
const lump = (r, det, seed, amp, sq = [1, 1, 1]) => { // 不规则土块
  const R = rnd(seed), g = new THREE.IcosahedronGeometry(r, det), mm = new Map();
  return warp(g, (v) => { const k = round(v.x * 99) + '_' + round(v.y * 99) + '_' + round(v.z * 99); if (!mm.has(k)) mm.set(k, 1 + (R() - 0.5) * 2 * amp); v.multiplyScalar(mm.get(k)); v.x *= sq[0]; v.y *= sq[1]; v.z *= sq[2]; }, 32);
};
const soilCol = (x, y, z, nx, ny) => (ny > 0.5 ? 0x9c6a3e : ny > 0 ? 0x8a5a34 : 0x74492a);
const soilGeo = () => geo('ex.soil', () => B().add(lump(1, 2, 7, 0.09, [0.57, 0.46, 0.5]), soilCol)
  .add(lump(0.16, 0, 3, 0.2), 0x74492a, [0.25, 0.38, 0.1]).add(lump(0.13, 0, 4, 0.2), 0xa87848, [-0.22, 0.4, -0.1]).add(lump(0.1, 0, 5, 0.2), 0x9b9690, [-0.02, 0.44, 0.16]).build());
const barrelGeo = (r) => geo('ex.barrel' + r, () => B().add(cyl(r, r, 1, 12), 0x504b47, [0, 0, 0.5], [PI / 2, 0, 0]).add(cyl(r * 1.22, r * 1.22, 0.07, 12), YEL, [0, 0, 0.965], [PI / 2, 0, 0]).add(sph(r * 1.05, 10, 6), DARK).build());
const barrel2Geo = () => geo('ex.barrel2', () => { const b = B(); for (const x of [-0.29, 0.29]) b.add(cyl(0.085, 0.085, 1, 12), 0x504b47, [x, 0, 0.5], [PI / 2, 0, 0]).add(cyl(0.105, 0.105, 0.07, 12), YEL, [x, 0, 0.965], [PI / 2, 0, 0]); return b.build(); });
const rodGeo = (r) => geo('ex.rod' + r, () => B().add(cyl(r, r, 1, 10), 0xe4e9ee, [0, 0, 0.5], [PI / 2, 0, 0]).build());
const rod2Geo = () => geo('ex.rod2', () => B().pair(cyl(0.05, 0.05, 1, 10), 0xe4e9ee, [0.29, 0, 0.5], [PI / 2, 0, 0]).build());

const eyeGeo = () => geo('eye.ball', () => B().add(sph(1, 22, 14), WHITE).build());
const pupilGeo = () => geo('eye.pupil', () => B().add(sph(1, 20, 5, 0, TAU, 0, PI / 2), 0x17130f, null, [PI / 2, 0, 0])
  .add(sph(0.3, 10, 6), 0xffffff, [-0.36, 0.4, 0.86], [-0.42, -0.4, 0], [1, 1, 0.35]).add(sph(0.14, 8, 5), 0xffffff, [0.38, -0.4, 0.84], [0.4, 0.4, 0], [1, 1, 0.4]).build());
// 瞳孔是一片贴着单位眼球的凸片：r 半径
function setPupil(o, a, b, r) {
  const z = sqrt(max(0.05, 1 - r * r)) - 0.015;
  o.position.set(sin(a) * cos(b) * z, sin(b) * z, cos(a) * cos(b) * z); o.rotation.set(-b, a, 0); o.scale.set(r, r, 1.03 - z);
}
const lidGeo = () => geo('eye.lid', () => B().add(sph(1.16, 20, 6, 0, TAU, 0, PI / 2), P(0.88)).add(tor(1.145, 0.045, 5, 22), P(0.42), null, [PI / 2, 0, 0]).build());
const spiralGeo = () => geo('eye.spiral', () => B().add(ribbon(1.03, spiralPts(2.6, 0.92, 44), (t) => 0.1 + 0.1 * t), 0x17130f).build());
const hornGeo = () => geo('ex.horn', () => B().add(lathe([[0, 0], [0.05, 0], [0.05, 0.2], [0.075, 0.3], [0.17, 0.42], [0.185, 0.43], [0.15, 0.41], [0.05, 0.3], [0, 0.28]], 14), GOLD, null, [PI / 2, 0, 0]).add(sph(0.095, 10, 8), 0xe2493d, [0, 0, -0.06]).build());
const antennaGeo = () => geo('ex.ant', () => B().add(cyl(0.012, 0.018, 1.0, 5), INK, [0, 0.5, 0]).add(cyl(0.045, 0.055, 0.12, 8), DARK, [0, 0.04, 0])
  .add(sph(0.085, 10, 8), RED, [0, 1.02, 0]).add(crease(new THREE.ExtrudeGeometry(poly([[0, 0], [-0.42, 0.13], [0, 0.27]]), { depth: 0.02, bevelEnabled: false }), 20).rotateY(-PI / 2), 0xff7a1a, [0.01, 0.7, 0]).build());
const dropGeo = () => geo('ex.drop', () => B().add(lathe([[0, -0.12], [0.07, -0.1], [0.1, -0.03], [0.07, 0.06], [0, 0.2]], 12, 0), 0x8fe0ff).build());
const ringGeo = () => geo('ex.ring', () => { // 游泳圈
  const b = B();
  b.add(tor(1.72, 0.36, 12, 40), (x, y, z) => (floor((atan2(x, z) / TAU + 1.0625) * 8) % 2 ? 0xff5f8a : 0xffffff), [0, 1.2, 0], [PI / 2, 0, 0], [1, 1.08, 0.9]);
  b.add(cyl(0.05, 0.06, 0.12, 8), 0xffd23a, [0.9, 1.5, -1.55]);
  // 小鸭头（歪在侧后方，免得挡大臂）
  b.add(sph(0.36, 16, 12), 0xffd23a, [-1.42, 1.86, -1.05]).add(sph(0.2, 12, 8), 0xff8a1f, [-1.62, 1.8, -1.3], [0, 0.65, 0], [1.1, 0.45, 1]);
  b.add(sph(0.06, 8, 6), INK, [-1.78, 1.96, -1.08]).add(sph(0.06, 8, 6), INK, [-1.42, 1.96, -1.39]);
  return b.build();
});
const moundGeo = () => geo('ex.mound', () => {
  const b = B(), R = rnd(9), pts = [[0, 0.6], [0.45, 0.58], [0.85, 0.42], [1.25, 0.24], [1.7, 0.08], [2.1, -0.14]];
  const g = new THREE.LatheGeometry(pts.reverse().map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const mm = new Map();
  b.add(warp(g, (v) => { const k = round(v.x * 50) + '_' + round(v.z * 50); if (!mm.has(k)) mm.set(k, [R(), R()]); const [p, q] = mm.get(k); v.x *= 0.93 + p * 0.14; v.z *= 0.93 + p * 0.14; v.y += (q - 0.5) * 0.12; }, 30), soilCol);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R(), d = 1.15 + R() * 0.6; b.add(lump(0.12 + R() * 0.14, 0, i + 20, 0.2), i % 4 ? 0x74492a : 0x9b9690, [sin(a) * d, 0.52 - d * 0.26, cos(a) * d]); }
  return b.build();
});
const PLATES = ['挖·A666', '挖·A250', '挖·A888', '挖·A233', '挖·A520', '挖·A007', '挖·A404', '挖·A996'];
function plateMat(hex) {
  const i = max(0, COLORS.indexOf(hex)), t = canvasTex('plate' + i, 256, 80, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f6fe0'; c.beginPath(); c.roundRect(5, 5, w - 10, h - 10, 12); c.fill();
    c.fillStyle = '#fff'; c.font = '900 52px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(PLATES[i], w / 2, h / 2 + 3, w - 30);
  });
  return mat({ map: t });
}
const plateGeo = () => geo('ex.plate', () => B().add(new THREE.PlaneGeometry(0.8, 0.25), WHITE).build({ uv: true }));

// 表情：上/下眼睑抬起角、眼睑倾斜、瞳孔大小、眼球大小、抖动
const MOODS = {
  normal: [46, -72, 0, 0.5, 1, 0],
  happy: [64, 16, -8, 0.58, 1.04, 0],
  scared: [84, -84, -16, 0.2, 1.16, 1],
  dizzy: [58, -62, 0, 0.5, 1.06, 0],
  strain: [15, -15, 20, 0.42, 0.98, 0.5],
  angry: [22, -48, 27, 0.4, 1, 0],
};
const TILT_AX = new THREE.Vector3();

export function createExcavator(colorHex, hatId) {
  const group = new THREE.Group();
  group.name = 'excavator';
  const painted = [];
  const pm = (g, parent, cast = true, recv = true, kind) => { const o = mesh(g, null, cast, recv); o.userData.kind = kind; painted.push(o); parent.add(o); return o; };

  const outer = node(group), sink = node(outer);                     // 倾斜/压扁 → 下沉
  const lowSq = node(sink), upper = node(sink, 0, UP_Y, 0), sq = node(upper);
  pm(lowerGeo(), lowSq);
  pm(upperGeo(), sq);
  // 履带与轮子（实例化）
  const inst = (g, n) => { const o = new THREE.InstancedMesh(g, null, n); o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; o.userData.inst = true; painted.push(o); lowSq.add(o); return o; };
  const links = inst(linkGeo(), TRK_N * 2), wheels = inst(wheelGeo(), 10);
  links.castShadow = true;
  // 机械臂：全部挂在 swing 平面内
  const arm = node(upper, 0, ARM_Y, ARM_Z), swing = node(arm);
  const boom = pm(boomGeo(), swing), stick = pm(stickGeo(), swing), bucket = pm(bucketGeo(), swing);
  const cylB = mesh(barrel2Geo(), mat(), false), rodB = mesh(rod2Geo(), mat({ kind: 'metal' }), false);
  const cylS = mesh(barrelGeo(0.1), mat(), false), rodS = mesh(rodGeo(0.055), mat({ kind: 'metal' }), false);
  const cylK = mesh(barrelGeo(0.085), mat(), false), rodK = mesh(rodGeo(0.045), mat({ kind: 'metal' }), false);
  swing.add(cylB, rodB, cylS, rodS, cylK, rodK);
  const soil = mesh(soilGeo(), mat({ kind: 'matte' }), false, true);
  soil.position.set(0, -0.36, -0.5); soil.visible = false; bucket.add(soil);
  const bucketAnchor = node(bucket, 0, BK_Y, BK_Z);
  // 眼睛
  const eyes = [1, -1].map((sd) => {
    const e = node(sq, EYE_X * sd, EYE_Y, EYE_Z);
    e.rotation.set(-0.06, 0.1 * sd, 0);
    const k = node(e); k.scale.setScalar(EYE_R);
    const ball = mesh(eyeGeo(), mat({ tag: 'eye' }), true), pupil = mesh(pupilGeo(), mat(), false), spiral = mesh(spiralGeo(), mat({ kind: 'matte', side: THREE.DoubleSide }), false);
    spiral.visible = false;
    k.add(ball, pupil, spiral);
    const top = pm(lidGeo(), k, false, false), bot = pm(lidGeo(), k, false, false);
    bot.scale.setScalar(0.97); top.rotation.order = bot.rotation.order = 'ZYX'; pupil.rotation.order = 'YXZ';
    return { sd, e, k, pupil, spiral, top, bot };
  });
  const horn = mesh(hornGeo(), mat({ kind: 'metal' }), false); horn.position.set(-0.66, 1.5, 0.36); sq.add(horn);
  const ant = mesh(antennaGeo(), mat(), false); ant.position.set(-0.78, 1.0, -1.05); sq.add(ant);
  const plate = mesh(plateGeo(), null, false); plate.position.set(0, 0.815, -1.487); plate.rotation.set(0.05, PI, 0); sq.add(plate);
  const drop = mesh(dropGeo(), mat(), false); drop.visible = false; sq.add(drop);
  const hatSlot = node(sq, 0, 1.44, 0.0); hatSlot.scale.setScalar(1.18);
  const ring = mesh(ringGeo(), mat(), true, true); ring.visible = false; sink.add(ring);
  const mound = mesh(moundGeo(), mat({ kind: 'matte' }), true, true); mound.visible = false; outer.add(mound);

  let hat = null, curHat = null, color = null;
  const setColor = (hex) => {
    const c = _c.set(hex ?? COLORS[0]).getHex();
    if (c === color) return;
    color = c;
    for (const o of painted) o.material = mat({ paint: c, inst: o.userData.inst, kind: o.userData.kind });
    plate.material = plateMat(c);
  };
  const setHat = (id) => {
    if (id === curHat) return;
    curHat = id;
    if (hat) hatSlot.remove(hat);
    hat = createHat(id);
    if (hat) hatSlot.add(hat);
  };
  setColor(colorHex); setHat(hatId || 'none');

  // ── 动画状态 ──
  let t = Math.random() * 100, prevYaw = null, prevSpeed = 0, prevY = 0, prevVy = 0, first = true;
  let scrollL = 0, scrollR = 0, acc = 0, lean = 0, leanV = 0, chTilt = 0, phi = 20 * DEG, phiGoal = phi, boomAbs = 0.6, elbowK = 0, elbowFwd = false, swingA = 0;
  let sinkK = 0, flatK = 0, flatV = 0, ringK = 0, sqK = 0, blink = 0, nextBlink = 1 + Math.random() * 3;
  let sideK = 1, loadK = 0, lift = 0, digFF = false, digWrap = false, digU = 0, digW = 0, digL = 0, digK = 1, grabW = 0; const dp = [0, 0, 0, 0], dig = { u: 0, w: 0, cut: false, dump: false, end: false };
  let pYaw = 0, pPitch = 0, pvY = 0, pvP = 0, dartT = 0, dartY = 0, antX = 0, antZ = 0, antVX = 0, antVZ = 0;
  const upS = new THREE.Vector3(0, 1, 0), lid = MOODS.normal.slice();
  let sy = 1, scrolled = NaN;

  function track(L, R) {
    const a = links.instanceMatrix.array;
    let o = 0;
    for (let sd = 1; sd >= -1; sd -= 2) {
      const off = sd > 0 ? L : R, x = TRK_X * sd, step = TRK_P / TRK_N;
      for (let i = 0; i < TRK_N; i++, o += 16) {
        let s = (off + i * step) % TRK_P; if (s < 0) s += TRK_P;
        let y, z, be;
        if (s < 2 * TRK_A) { be = 0; z = s - TRK_A; y = TRK_R; }
        else if (s < 2 * TRK_A + PI * TRK_R) { be = (s - 2 * TRK_A) / TRK_R; z = TRK_A + sin(be) * TRK_R; y = cos(be) * TRK_R; }
        else if (s < 4 * TRK_A + PI * TRK_R) { be = PI; z = TRK_A - (s - 2 * TRK_A - PI * TRK_R); y = -TRK_R; }
        else { be = PI + (s - 4 * TRK_A - PI * TRK_R) / TRK_R; z = -TRK_A + sin(be) * TRK_R; y = cos(be) * TRK_R; }
        const c = cos(be), n = sin(be);
        a[o] = 1; a[o + 5] = c; a[o + 6] = n; a[o + 9] = -n; a[o + 10] = c; a[o + 12] = x; a[o + 13] = y + TRK_Y; a[o + 14] = z; a[o + 15] = 1;
      }
    }
    links.instanceMatrix.needsUpdate = true;
    const w = wheels.instanceMatrix.array;
    o = 0;
    for (let sd = 1; sd >= -1; sd -= 2) for (let i = 0; i < 5; i++, o += 16) {
      const big = i < 2, r = big ? 0.29 : 0.15, z = i === 0 ? TRK_A : i === 1 ? -TRK_A : (i - 3) * 0.52, y = big ? TRK_Y : TRK_Y - 0.17;
      const an = (sd > 0 ? L : R) / (r + 0.06), c = cos(an) * r, n = sin(an) * r;
      w[o] = big ? 0.34 : 0.3; w[o + 5] = c; w[o + 6] = n; w[o + 9] = -n; w[o + 10] = c; w[o + 12] = (TRK_X + 0.17) * sd; w[o + 13] = y; w[o + 14] = z; w[o + 15] = 1;
    }
    wheels.instanceMatrix.needsUpdate = true;
  }
  // 在 swing 平面放一根油缸：(az,ay) → (bz,by)
  function ram(cyl, rod, az, ay, bz, by, len) {
    const dz = bz - az, dy = by - ay, d = hypot(dz, dy) || 0.01, r = -atan2(dy, dz);
    cyl.position.set(0, ay, az); cyl.rotation.x = r; cyl.scale.z = min(len, d * 0.86);
    rod.position.set(0, ay, az); rod.rotation.x = r; rod.scale.z = d;
  }

  const EMPTY = {};
  function update(dt, s) {
    s = s || EMPTY;
    dt = clamp(num(dt, 0.016), 0.0001, 0.05);
    t += dt;
    const yaw = num(s.yaw), aim = num(s.aim, yaw), speed = num(s.speed), charge = clamp(num(s.charge), 0, 1), fling = clamp(num(s.fling), 0, 1), honk = clamp(num(s.honk), 0, 1);
    const mode = s.digging || '', buried = !!s.buried, flat = !!s.flat, mood = MOODS[s.mood] ? s.mood : 'normal';
    const gp = group.position;
    // 挖土动作：连续点和按住一样是一铲接一铲；松手时已经下了斗，就把这一铲收完
    const strokes = mode === 'dig' || mode === 'trench';
    const busy = charge > 0.02 || fling > 0.05; digL = busy ? 0 : strokes ? 0.26 : max(0, digL - dt);
    if (s.held && strokes) { if (dig.end && digU > DIG_FULL) digFF = true; dig.end = digWrap = false; } if (digU < DIG_FULL || !strokes) digFF = false;
    if (strokes) { if (digW < 0.04) digU = 0; digK = damp(digK, mode === 'trench' ? 0.72 : 1, 8, dt); }
    const go = !busy && !dig.end && (digL > 0 || digW > 0.3);
    const u0 = digU; if (digW > 0.02 || go) digU = (digU + (digFF ? 3 : 1) * dt / (DIG_T * (0.4 + 0.6 * digK))) % 1;
    digW = go ? min(1, digW + dt * 9) : max(0, digW - dt * (busy ? 14 : 5)); if (!s.held || !strokes) { if (digU < u0) digWrap = true; if (digL < 0.2 && (digWrap || digU > DIG_FULL)) dig.end = true; }
    const dw = smooth(digW), hitU = (q) => (digU >= u0 ? u0 < q && digU >= q : u0 < q || digU >= q);
    dig.u = digU; dig.w = digW; dig.cut = dw > 0.3 && hitU(DIG_CUT); dig.dump = dw > 0.3 && hitU(DIG_DUMP);
    digPose(digU, dp);
    grabW = damp(grabW, mode === 'grab' ? 1 : 0, 18, dt); loadK = damp(loadK, s.loaded ? 1 : 0, 10, dt);
    if (first) { prevYaw = yaw; prevY = gp.y; prevSpeed = speed; }

    // 地面倾斜（平滑）
    if (s.up) _v.set(num(s.up.x), num(s.up.y, 1), num(s.up.z)); else _v.set(0, 1, 0);
    if (_v.lengthSq() < 0.01) _v.set(0, 1, 0);
    _v.normalize();
    upS.lerp(_v, first ? 1 : 1 - exp(-10 * dt)).normalize();

    // 加速度 → 惯性（大屁股会晃、眼珠会滚）
    acc = damp(acc, clamp((speed - prevSpeed) / dt, -30, 30), 8, dt); prevSpeed = speed;
    const vy = clamp((gp.y - prevY) / dt, -30, 30), ay = clamp((vy - prevVy) / dt, -200, 200); prevVy = vy;
    const yr = clamp(wrap(yaw - prevYaw) / dt, -9, 9);
    prevY = gp.y; prevYaw = yaw;

    // 履带
    scrollL += (speed - yr * TRK_X) * dt; scrollR += (speed + yr * TRK_X) * dt;
    const sc = scrollL * 7.13 + scrollR;
    if (sc !== scrolled) { track(scrollL, scrollR); scrolled = sc; }

    // 挤压拉伸：正=压扁 负=拉长
    sqK = damp(sqK, clamp(num(s.squash), -1, 1), 30, dt);
    const rumble = sin(t * 47) * (0.003 + min(0.004, abs(speed) * 0.0005)) + sin(t * 2.3) * 0.008;
    sy = 1 - sqK * 0.36 + rumble + honk * 0.13 * (0.6 + 0.4 * sin(t * 55)) + fling * 0.1 - charge * 0.1;
    const sx = 1 / sqrt(max(0.4, sy));
    sq.scale.set(sx, sy, sx);
    const ly = 1 - sqK * 0.16; lowSq.scale.set(1 + sqK * 0.08, ly, 1 + sqK * 0.08);

    // 后仰 / 前扑：上车体弹簧 + 底盘翘头
    const over = clamp(boomAbs - 82 * DEG, 0, 36 * DEG) * (1 - dw);   // 挖土时大臂起落不带着车身前仰后合
    const strain = mood === 'strain' ? 1 : 0;
    let goal = over * 0.45 + charge * 15 * DEG - fling * 20 * DEG + clamp(acc, -20, 20) * 0.006 - (dw * (1.6 + 0.6 * cos((digU - 0.36) * TAU)) + grabW * 2) * DEG + strain * 5 * DEG;
    if (charge > 0.85) goal += sin(t * 70) * 0.012;
    leanV += ((goal - lean) * 260 - leanV * 20) * dt; lean = clamp(lean + leanV * dt, -0.5, 0.45);
    let ct = over * 0.55 + charge * 9 * DEG - fling * 13 * DEG;
    if (s.claw) ct += (6 + sin(t * 16) * 5) * DEG;
    chTilt = damp(chTilt, ct, 16, dt);
    const aimRel = wrap(aim - yaw);

    // 压扁 / 下沉
    flatV += ((flat ? 1 : 0) - flatK) * 420 * dt - flatV * 17 * dt; flatK = clamp(flatK + flatV * dt, -0.12, 1.04);
    const fy = max(0.07, 1 - flatK * 0.9), fx = 1 + max(-0.05, flatK) * 0.42;
    outer.scale.set(fx, fy, fx);
    sinkK = damp(sinkK, buried ? 1 : 0, 14, dt); if (sinkK < 0.002) sinkK = 0;
    TILT_AX.set(-sin(aim + PI / 2), 0, -cos(aim + PI / 2));          // 绕瞄准方向的右轴翘头
    _q.setFromUnitVectors(UP, upS).multiply(_q2.setFromAxisAngle(TILT_AX, chTilt * (1 - flatK) * (1 - sinkK))).multiply(_q2.setFromAxisAngle(UP, yaw));
    outer.quaternion.copy(_q);
    outer.position.y = abs(sin(chTilt)) * 1.15 * (1 - flatK);
    sink.position.y = -1.78 * sinkK + (s.float ? sin(t * 2.1) * 0.05 : 0);
    sink.rotation.z = s.float ? sin(t * 1.7) * 0.05 : 0; sink.rotation.x = s.float ? cos(t * 1.3) * 0.04 : 0;
    mound.visible = sinkK > 0.02; if (mound.visible) { const k = smooth(sinkK); mound.scale.set(k, k * (1 + sin(t * 9) * 0.04 * abs(honk + strain)), k); mound.rotation.y = aim; }

    // 上车体
    upper.position.y = UP_Y * ly;
    upper.rotation.set(0, aimRel, 0);
    upper.rotateX(-lean * (1 - flatK));
    arm.position.set(0, ARM_Y * sy, ARM_Z);

    // ── IK ──
    const showArm = sinkK < 0.6; swing.visible = showArm;
    const bs = num(s.bucketScale, 1);
    let hx, hy, hz;
    const fixed = flatK > 0.5 || buried || !s.bucket;
    if (fixed) { hx = 0; hy = flatK > 0.5 ? 0.15 : buried ? -0.2 : 1.1; hz = flatK > 0.5 ? 4.4 : 2.6; arm.updateWorldMatrix(true, false); }
    else { _v.set(num(s.bucket.x), num(s.bucket.y), num(s.bucket.z)); arm.worldToLocal(_v); hx = _v.x; hy = _v.y; hz = _v.z; }
    let hd = hypot(hx, hz);
    if (hd > 0.3) { let a = atan2(hx, hz); if (abs(a) > PI * 0.56) { a = wrap(a + PI); hd = -hd; } swingA = a; } else hd = hx * sin(swingA) + hz * cos(swingA);
    if (dw > 0 && !fixed && s.ground) { // 旁边的坑沿比斗高太多就少甩一点，不然大臂得一下窜好几米
      const a = swingA - 26 * DEG; _v.set(hd * sin(a), 0, hd * cos(a)); arm.localToWorld(_v);
      sideK = damp(sideK, 1 - smooth((s.ground(_v.x, _v.z) - num(s.bucket.y) - 1.4) / 1.6), 10, dt);
    }
    const side = fixed ? 0 : -dp[3] * DEG * dw * digK * digK * sideK * (1 - loadK * 0.5);
    swing.rotation.y = swingA + side;

    // 铲斗姿态：0=端着 90°=牙朝下 150°=倒出去
    phiGoal = (24 - charge * 40) * DEG;
    if (mode === 'grab') phiGoal = 58 * DEG;                            // 去铲东西：斗口迎着它，铲到了再端平
    else if (s.claw) phiGoal = 100 * DEG;
    else if (fling > 0.02) phiGoal = lerp(24, 150, smooth(fling * 1.5)) * DEG;
    if (flat) phiGoal = 40 * DEG;
    const digA = fixed ? 0 : dw * (1 - loadK * 0.5);                 // 斗里有货时动作小一点，免得看着像要倒出来
    if (digA <= 0) lift = 0; else {
      const near = clamp((abs(hd) - 1.5) / 2, 0, 1), sg = hd < 0 ? -1 : 1;   // 挖脚边时别往自己肚子里拽
      hd += sg * digA * (dp[0] * digK * (dp[0] < 0 ? near : 1) + (1 - near) * 0.7); hy += digA * (dp[1] * (0.55 + 0.45 * digK) + 0.12);
      if (s.ground) { const a = swingA + side; _v.set(hd * sin(a), hy, hd * cos(a)); arm.localToWorld(_v); lift = max(s.ground(_v.x, _v.z) - 0.25 + smooth(-side / (22 * DEG)) - _v.y, lift - dt * 9, 0); hy += lift * dw; }   // 甩到旁边时要端出坑沿；落回去慢一点，别像砸地
      phiGoal = lerp(phiGoal, lerp(dp[2], 20 + dp[2] * 0.4, loadK) * DEG, dw);
    }
    let ex = 0, ey = 0, px = 0, py = 0, tb = 0, ts = -1, L = L2;
    const az = BK_Z * bs, ayy = BK_Y * bs;
    let ph = first ? phiGoal : phi + wrap(phiGoal - phi) * (1 - exp(-(dw > 0.1 || fling > 0.02 ? 34 : 14) * dt));
    const want = ph;
    for (let it = 0; it < 4; it++) {
      const c = cos(ph), n = sin(ph);                                  // (z,y) 平面逆时针
      px = hd - (az * c - ayy * n); py = hy - (az * n + ayy * c);
      px = max(px, 0.5 - 4 * smooth((py - 0.3) / 2) - 1.4 * smooth((-0.8 - py) / 1.5));                // 不许穿过自己的身体
      let d = hypot(px, py), dir = atan2(py, px);
      const dc = clamp(d, REACH_MIN, REACH_MAX);
      if (dc !== d) { px = cos(dir) * dc; py = sin(dir) * dc; d = dc; }
      const al = acos(clamp((d * d + L1 * L1 - L2 * L2) / (2 * d * L1), -1, 1));
      if (it === 0) {                                                  // 头顶/身后的目标改成“肘朝前”
        const absUp = dir + al + lean + chTilt;
        boomAbs = damp(boomAbs, elbowFwd ? 60 * DEG : absUp, 14, dt);
        if (absUp > 124 * DEG) elbowFwd = true; else if (absUp < 108 * DEG) elbowFwd = false;
        elbowK = first ? (elbowFwd ? 1 : 0) : clamp(elbowK + (elbowFwd ? dt : -dt) * 4, 0, 1);
      }
      tb = dir + al - 2 * al * smooth(elbowK);
      ex = cos(tb) * L1; ey = sin(tb) * L1;
      ts = atan2(py - ey, px - ex); L = hypot(py - ey, px - ex);
      const mid = ts + 125 * DEG;                                      // 相对斗杆的活动范围
      let np = mid + clamp(wrap(want - mid), -100 * DEG, 100 * DEG);
      if (!first) np = phi + clamp(wrap(np - phi), -26 * dt, 26 * dt);
      if (it === 3 || abs(wrap(np - ph)) < 1e-4) break;
      ph = np;
    }
    phi = wrap(ph);
    boom.rotation.x = -tb;
    stick.position.set(0, ey, ex); stick.rotation.x = -ts; stick.scale.z = L / L2;
    bucket.position.set(0, py, px); bucket.rotation.x = -ph; bucket.scale.setScalar(bs);
    // 油缸
    const cb = cos(tb), nb = sin(tb), cs = cos(ts), ns = sin(ts), cp = cos(ph), np = sin(ph);
    ram(cylB, rodB, -0.02, -0.2, 1.48 * cb - 0.33 * nb, 1.48 * nb + 0.33 * cb, 0.95);
    ram(cylS, rodS, 1.74 * cb - 1.09 * nb, 1.74 * nb + 1.09 * cb, ex - 0.5 * cs - 0.16 * ns, ey - 0.5 * ns + 0.16 * cs, 1.35);
    ram(cylK, rodK, ex + 0.6 * cs - 0.44 * ns, ey + 0.6 * ns + 0.44 * cs, px + (0.28 * cp + 0.02 * np) * bs, py + (0.28 * np - 0.02 * cp) * bs, 1.5);

    // 斗里的土
    const so = max(clamp(num(s.soil), 0, 1) * (1 - digA), digA * smooth((digU - DIG_CUT - 0.08) / (DIG_FULL - DIG_CUT - 0.08)) * (1 - smooth((digU - DIG_DUMP + 0.05) / 0.09)) * 0.9);   // 拖的时候越装越满，甩出去就空了
    soil.visible = so > 0.02;
    if (soil.visible) { const k = 0.62 + 0.42 * so; soil.scale.set(0.86 + 0.18 * so, k, 0.84 + 0.18 * so); soil.position.y = -0.56 + 0.3 * so; }

    // ── 眼睛 ──
    const M = MOODS[mood], lk = 1 - exp(-14 * dt);
    for (let i = 0; i < 6; i++) lid[i] += (M[i] - lid[i]) * lk;
    nextBlink -= dt;
    if (nextBlink < 0) { blink = 1; nextBlink = Math.random() < 0.2 ? 0.25 : 1.6 + Math.random() * 3.6; }
    blink = max(0, blink - dt * 6.5);
    let bl = mood === 'scared' || mood === 'dizzy' ? 0 : smooth(blink > 0.5 ? (1 - blink) * 2 : blink * 2);
    if (honk > 0.05) bl = max(bl, smooth(honk * 2) * 0.8);
    let gy, gpz;
    if (buried) { dartT -= dt; if (dartT < 0) { dartT = 0.5 + Math.random() * 0.8; dartY = (Math.random() - 0.5) * 1.5; } gy = dartY; gpz = 0.1; }
    else { gy = swingA + side * 0.7; gpz = atan2(hy - EYE_Y + ARM_Y, max(0.8, abs(hd))); }
    if (mood === 'happy' || mood === 'strain') gpz = max(gpz, mood === 'happy' ? 0.16 : -0.06);
    if (mood === 'scared') { gy = gy * 0.4 + sin(t * 31) * 0.05; gpz = gpz * 0.4 + cos(t * 37) * 0.05; }
    gy = clamp(gy, -0.62, 0.62); gpz = clamp(gpz, -0.36, 0.55);
    // 真·塑料活动眼珠：弹簧 + 惯性
    pvY += ((gy - pYaw) * 210 - pvY * 15) * dt - yr * dt * 2.2; pvP += ((gpz - pPitch) * 210 - pvP * 15) * dt - ay * dt * 0.05;
    pYaw = clamp(pYaw + pvY * dt, -0.75, 0.75); pPitch = clamp(pPitch + pvP * dt, -0.7, 0.7);
    const dizzy = mood === 'dizzy';
    for (const e of eyes) {
      const j = lid[5] * 0.02, r = lid[3] * (e.sd > 0 ? 1 : 0.94);
      e.k.scale.setScalar(EYE_R * lid[4] * (1 + honk * 0.12));
      e.k.position.set(sin(t * 51 + e.sd) * j, cos(t * 43) * j, 0);
      e.e.position.set(EYE_X * e.sd, EYE_Y + sinkK * 0.2 + flatK * 0.3, EYE_Z); e.e.rotation.x = -0.06 - flatK * 1.35;   // 压扁时眼睛朝天
      e.pupil.visible = !dizzy; e.spiral.visible = dizzy;
      if (dizzy) { e.spiral.rotation.z = -t * 5 * e.sd; } else {
        setPupil(e.pupil, pYaw - e.sd * 0.13, pPitch, r);
      }
      const lt = lerp(lid[0], -22, bl), lb = lerp(lid[1], -22, bl);      // 睁圆时眼睑贴紧眼球
      e.top.scale.setScalar(1 - 0.07 * smooth((lt - 50) / 30)); e.bot.scale.setScalar(0.97 - 0.06 * smooth((-lb - 60) / 22));
      e.top.rotation.set(-lt * DEG, 0, lid[2] * e.sd * DEG);
      e.bot.rotation.set(lb * DEG, 0, PI + lid[2] * -0.6 * e.sd * DEG);
    }
    // 汗滴
    drop.visible = mood === 'strain' || mood === 'scared';
    if (drop.visible) { const k = (t * 1.6) % 1; drop.position.set(0.94 + k * 0.12, 1.42 - k * 0.45, 0.62); drop.scale.setScalar(smooth(k * 5) * (1 - k * 0.3) * 1.2); }

    // 喇叭、天线、帽子、泳圈
    horn.scale.setScalar(1 + honk * (0.9 + 0.3 * sin(t * 60)));
    const tx = clamp(-acc * 0.02 - speed * 0.02, -0.7, 0.7), tz = clamp(yr * 0.12, -0.6, 0.6);
    antVX += ((tx - antX) * 130 - antVX * 5) * dt - ay * dt * 0.02; antVZ += ((tz - antZ) * 130 - antVZ * 5) * dt;
    antX = clamp(antX + antVX * dt, -1.1, 1.1); antZ = clamp(antZ + antVZ * dt, -1.1, 1.1);
    ant.rotation.set(antX + sin(t * 40) * 0.015, 0, antZ);
    if (hat) {
      hat.rotation.x = clamp(antX * 0.18, -0.2, 0.2); hat.rotation.z = clamp(antZ * 0.18, -0.2, 0.2);
      hat.position.y = max(0, -vy * 0.012) + honk * 0.12;
      if (hat.userData.animate) hat.userData.animate(t, speed + 4);
    }
    ringK = damp(ringK, s.float ? 1 : 0, 12, dt);
    ring.visible = ringK > 0.02;
    if (ring.visible) { ring.scale.set(ringK, ringK, ringK); ring.position.y = 1.2 * (1 - ringK); }
    first = false;
  }
  update(0.016, { bucket: null });
  first = true;

  return {
    group, bucketAnchor, setHat, setColor, update, dig,
    dispose() { group.removeFromParent(); links.dispose(); wheels.dispose(); },
  };
}

// ════════════════════════════════════════════════════════════
//  帽子（原点在帽底中心，宽约 1）
// ════════════════════════════════════════════════════════════
/** 往合并器里塞一只大眼珠：位置、半径、看向 [yaw,pitch]、瞳孔比例、眼皮颜色(可选) */
function addEye(b, x, y, z, r, yaw = 0, pitch = 0, pk = 0.5, lidC = null, lidUp = 40) {
  b.add(sph(r, 15, 11), WHITE, [x, y, z]);
  const d = (k, a, c) => [x + sin(yaw + a) * cos(pitch + c) * r * k, y + sin(pitch + c) * r * k, z + cos(yaw + a) * cos(pitch + c) * r * k];
  const dome = new THREE.SphereGeometry(1, 13, 2, 0, TAU, 0, PI / 2).rotateX(PI / 2), z0 = sqrt(1 - pk * pk) - 0.03, R = [-pitch, yaw, 0];
  b.add(dome, 0x17130f, d(z0, 0, 0), R, [r * pk, r * pk, r * (1.07 - z0)]);
  b.add(new THREE.SphereGeometry(1, 7, 2, 0, TAU, 0, PI / 2).rotateX(PI / 2), WHITE, d(1.0, -0.42 * pk, 0.42 * pk), R, [r * pk * 0.36, r * pk * 0.36, r * 0.09]);
  if (lidC !== null) b.add(sph(r * 1.09, 14, 5, 0, TAU, 0, PI / 2), lidC, [x, y, z], [-lidUp * DEG, 0, 0]);
  return b;
}
const starGeo = () => { // 四角星
  const g = new THREE.BufferGeometry(), p = [], idx = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 0.26 : 1; p.push(cos(a) * r, sin(a) * r, 0); }
  p.push(0, 0, 0.25, 0, 0, -0.25);
  for (let i = 0; i < 8; i++) idx.push(i, (i + 1) % 8, 8, (i + 1) % 8, i, 9);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  return crease(g, 10);
};
const star5 = (R = 1, r = 0.45, d = 0.3) => { // 鼓鼓的五角星
  const p = [], idx = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + PI / 2, q = i % 2 ? r : R; p.push(cos(a) * q, sin(a) * q, 0); } p.push(0, 0, d, 0, 0, -d);
  for (let i = 0; i < 10; i++) idx.push(i, (i + 1) % 10, 10, (i + 1) % 10, i, 11);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); return crease(g, 10);
};
const orbitStars = () => geo('fx.orbit', () => { const b = B(), g = star5(0.14, 0.066, 0.06); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; b.add(g, i % 2 ? 0xffe14a : 0xffffff, [sin(a) * 0.72, sin(i * 2.1) * 0.05, cos(a) * 0.72], [0, a, i]); } return b.build(); });
const shinyStars = () => geo('fx.shiny', () => { const b = B(), g = starGeo(), R = rnd(5); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, y = (R() - 0.5) * 1.5, r = sqrt(max(0.3, 1.45 - y * y)); b.add(g, i % 2 ? 0xfff6c0 : 0xffe14a, [sin(a) * r, y, cos(a) * r], [0, a, 0], 0.1 + R() * 0.13); } return b.build(); });

const HAT_GEO = {
  helmet: () => { const b = B(); b.add(sph(0.44, 22, 10, 0, TAU, 0, PI / 2), 0xff6a2b, [0, 0.07, 0], null, [1, 0.98, 1.1]).add(drum(0.5, 0.07, 0.03, 26), 0xf05a1e, [0, 0.06, 0.02], null, [1, 1, 1.12]).add(warp(drum(0.4, 0.05, 0.02, 26), (v) => { v.z = v.z * 0.85 + 0.42; v.y -= max(0, v.z - 0.4) * 0.16 + v.x * v.x * 0.12; }), 0xf05a1e, [0, 0.08, 0]);
    for (const x of [-0.16, 0, 0.16]) b.add(tor(0.45, 0.035, 5, 14, PI), x ? 0xf05a1e : WHITE, [x, 0.07, 0], [0, PI / 2, 0], [1.08, x ? 0.92 : 1, 1]);
    b.add(drum(0.1, 0.04, 0.015, 12), 0xffe14a, [0, 0.26, 0.45], [PI / 2 - 0.45, 0, 0]); return b; },
  straw: () => { const b = B(), c = (x, y, z) => (floor((hypot(x, z) + y * 0.6) * 26) % 2 ? 0xe9c46a : 0xdcb254); b.add(lathe([[0.72, 0.02], [0.7, 0.06], [0.4, 0.1], [0.36, 0.14], [0.3, 0.36], [0.2, 0.44], [0, 0.47]], 28, 45), c).add(lathe([[0, 0.05], [0.4, 0.05], [0.72, 0.02]], 28), 0xc99c45).add(cyl(0.345, 0.375, 0.1, 24, true), 0xe2493d, [0, 0.17, 0]).add(rbox(0.16, 0.1, 0.06, 0.03), 0xe2493d, [0.3, 0.17, 0.22], [0, 0.9, 0]);
    b.add(tube([[-0.1, 0.42, 0.1], [-0.2, 0.56, 0.12], [-0.16, 0.7, 0.2]], 0.015, 6, 4), 0x5fae3c).add(sph(0.05, 8, 6), 0xffe14a, [-0.16, 0.71, 0.2]); return b; },
  chef: () => { const b = B().add(cyl(0.36, 0.34, 0.34, 26), 0xffffff, [0, 0.17, 0]); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; b.add(sph(0.23, 12, 9), 0xffffff, [sin(a) * 0.3, 0.5 + sin(i * 2.4) * 0.03, cos(a) * 0.3]); } b.add(sph(0.33, 14, 9), 0xffffff, [0, 0.58, 0], null, [1, 0.72, 1]).add(cyl(0.365, 0.35, 0.05, 26, true), 0xff8fa3, [0, 0.05, 0]);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.add(box(0.015, 0.2, 0.01), 0xd9dde4, [sin(a) * 0.36, 0.2, cos(a) * 0.36], [0, a, 0]); } return b; },
  crown: () => crownBuild(1),
  plunger: () => B().add(lathe([[0.44, 0], [0.45, 0.04], [0.4, 0.1], [0.36, 0.22], [0.24, 0.32], [0.09, 0.37], [0.09, 0.45], [0, 0.45]], 24, 45), 0xe2493d).add(cyl(0.05, 0.055, 0.85, 10), 0xe2b877, [0, 0.82, 0]).add(sph(0.075, 10, 8), 0xd09f57, [0, 1.25, 0]).add(tube([[-0.36, 0.03, 0.27], [-0.4, -0.04, 0.31], [-0.4, -0.12, 0.33]], 0.03, 5, 5), 0x8fe0ff),
  duck: () => duckBuild(0.52, 0.42),
  cone: () => { const b = B().add(rbox(0.86, 0.09, 0.86, 0.04), 0xff6a1f, [0, 0.045, 0]); const prof = (y) => 0.33 - y * 0.29; for (const [a, c, w] of [[0.09, 0.32, 0], [0.32, 0.5, 1], [0.5, 0.66, 0], [0.66, 0.8, 1], [0.8, 0.98, 0]]) b.add(cyl(prof(c), prof(a), c - a, 22, true), w ? WHITE : 0xff6a1f, [0, (a + c) / 2, 0]); return b.add(cyl(prof(0.98), prof(0.98), 0.012, 12), 0xc94a10, [0, 0.98, 0]); },
  panda: () => { const b = B().add(sph(0.5, 22, 16), 0xffffff, [0, 0.4, 0], null, [1.04, 0.86, 0.92]).pair(sph(0.17, 12, 9), INK, [0.36, 0.76, 0], null, [1, 1, 0.6]).pair(sph(0.13, 12, 9), INK, [0.2, 0.44, 0.38], [0.1, 0.4, 0.5], [0.85, 1.25, 0.5]);
    for (const x of [-1, 1]) b.add(sph(0.055, 10, 8), WHITE, [x * 0.19, 0.47, 0.445]).add(sph(0.032, 8, 6), 0x111111, [x * 0.185, 0.465, 0.485]);
    return b.add(sph(0.13, 12, 8), 0xffffff, [0, 0.3, 0.42], null, [1.3, 0.8, 0.7]).add(sph(0.05, 10, 6), INK, [0, 0.345, 0.515], null, [1.3, 0.8, 0.7]).add(ribbon(0.51, arcPts(0, -0.2, 0.07, 0.05, PI, TAU, 7), 0.025), INK, [0, 0.36, 0.0], null, [1, 1, 1.0]).add(tube([[0.05, 0.2, 0.5], [0.3, 0.17, 0.62], [0.52, 0.24, 0.66]], 0.028, 6, 6), 0x5fae3c).add(warp(sph(0.09, 8, 5), (v) => { v.y *= 0.2; v.z *= 0.5; }), 0x7cc84a, [0.52, 0.3, 0.66], [0, 0, 0.6]); },
  wizard: () => { const b = B().add(lathe([[0, 0.03], [0.62, 0.0], [0.64, 0.04], [0.36, 0.1], [0.33, 0.12]], 26), 0x5b3fc0); b.add(warp(new THREE.CylinderGeometry(0.03, 0.35, 1.05, 22, 7), (v) => { const k = (v.y + 0.525) / 1.05; v.x += k * k * 0.26; v.z -= k * k * 0.12; v.y -= k * k * 0.1; const w = 1 + sin(k * 16) * 0.05; v.z *= w; }), 0x6a4be0, [0, 0.63, 0]).add(cyl(0.345, 0.365, 0.1, 24, true), 0xffc629, [0, 0.15, 0]).add(rbox(0.16, 0.14, 0.05, 0.02), 0xfff1a0, [0, 0.15, 0.36]);
    const st = star5(0.09, 0.04, 0.04); for (const [a, y, r] of [[0.2, 0.38, 0.28], [2.4, 0.5, 0.24], [4.2, 0.34, 0.29], [-0.9, 0.62, 0.18], [1.3, 0.74, 0.2]]) b.add(st, 0xffe14a, [sin(a) * r + (y > 0.6 ? 0.07 : 0.02), y, cos(a) * r], [-0.3, a, 0.3]); return b.add(sph(0.06, 10, 8), 0xffe14a, [0.27, 1.06, -0.13]); },
  propeller: () => { const cs = [0xff5a4e, 0xffd23a, 0x3ccf6d, 0x2fa8ff, 0xff7ad1, 0xff8a1f]; return B().add(sph(0.44, 24, 9, 0, TAU, 0, PI / 2), (x, y, z) => cs[floor(((atan2(x, z) / TAU + 1) % 1) * 6) % 6], [0, 0.02, 0], null, [1, 0.8, 1]).add(tor(0.44, 0.045, 6, 26), 0x2fa8ff, [0, 0.04, 0], [PI / 2, 0, 0]).add(cyl(0.025, 0.025, 0.24, 8), LSTEEL, [0, 0.47, 0]).add(sph(0.05, 8, 6), RED, [0, 0.38, 0]); },
  hotpot: () => { const b = B().add(lathe([[0, 0], [0.34, 0], [0.4, 0.05], [0.5, 0.28], [0.53, 0.29], [0.53, 0.33], [0.47, 0.33], [0.45, 0.24], [0, 0.24]], 26, 40), 0xc9a24a);
    b.add(new THREE.CircleGeometry(0.46, 26).rotateX(-PI / 2), 0xe2321d, [0, 0.268, 0]);
    const half = new THREE.Shape(); half.absarc(0, 0, 0.455, PI / 2, -PI / 2, false); half.absarc(0, -0.2275, 0.2275, -PI / 2, PI / 2, false); half.absarc(0, 0.2275, 0.2275, -PI / 2, PI / 2, true);
    b.add(new THREE.ShapeGeometry(half, 10).rotateX(-PI / 2), 0xfff2d6, [0, 0.276, 0]);
    b.add(tube([[0, 0.29, 0.46], [0.2, 0.29, 0.32], [0.2, 0.29, 0.1], [0, 0.29, 0], [-0.2, 0.29, -0.1], [-0.2, 0.29, -0.32], [0, 0.29, -0.46]], 0.022, 18, 5), 0xc9a24a);
    b.pair(tor(0.1, 0.03, 6, 12), 0xa67f2e, [0.56, 0.24, 0], [0, PI / 2, 0.3]);
    for (const [x, z, r, c] of [[0.22, -0.18, 0.075, 0xb5653a], [0.3, -0.02, 0.06, 0xb5653a], [-0.26, 0.2, 0.075, 0xfdf6ea], [-0.32, 0.04, 0.06, 0xffc9a0], [-0.12, 0.32, 0.06, 0xfdf6ea]]) b.add(sph(r, 9, 7), c, [x, 0.285, z]);
    b.add(warp(sph(0.13, 9, 5), (v) => { v.y = v.y * 0.25 + sin(v.x * 30) * 0.02; }), 0x6cc04a, [0.1, 0.31, 0.02]).add(sph(0.035, 7, 5), 0xff2a1a, [0.14, 0.29, -0.32], null, [2.2, 0.7, 0.8]).add(sph(0.035, 7, 5), 0xff2a1a, [0.34, 0.29, 0.14], [0, 1, 0], [2.2, 0.7, 0.8]);
    b.add(cyl(0.018, 0.013, 0.95, 6), 0xe2493d, [-0.38, 0.5, -0.22], [0.5, 0, 0.9]).add(cyl(0.018, 0.013, 0.95, 6), 0xe2493d, [-0.4, 0.5, -0.14], [0.42, 0, 0.92]); return b; },
};
function crownBuild(k) { // k=0 省面版
  const b = B(), g = new THREE.CylinderGeometry(0.47, 0.41, 0.42, k ? 30 : 20, 1, true), a = g.attributes.position, w = k ? 6 : 4;
  for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { const c = i % (w * 5 + 1) % w; const h = abs(c - w / 2) / (w / 2); a.setY(i, 0.21 - (1 - h) * 0.2 + (h > 0.9 ? 0.03 : 0)); }
  const inner = g.clone(); inner.scale(0.93, 1, 0.93); { const x = inner.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t; } inner.computeVertexNormals(); }
  b.add(crease(g, 60), GOLD, [0, 0.21, 0]).add(crease(inner, 60), 0xd99a12, [0, 0.21, 0]).add(tor(0.415, 0.045, k ? 6 : 4, k ? 28 : 18), 0xffd75a, [0, 0.045, 0], [PI / 2, 0, 0]);
  if (!k) return b;
  for (let i = 0; i < 5; i++) { const t = (i / 5) * TAU; b.add(sph(0.05, 8, 6), 0xfff1c0, [sin(t) * 0.465, 0.46, cos(t) * 0.465]); const u = t + TAU / 10; b.add(sph(0.058, 9, 6), [0xff3b5c, 0x35b5ff, 0x3ccf6d][i % 3], [sin(u) * 0.435, 0.14, cos(u) * 0.435], [0, u, 0], [1, 1.2, 0.6]); }
  return b;
}
function duckBuild(k, dy) { // 单位小黄鸭，k 缩放
  const Y = 0xffd42e, b = B(), t = (x, y, z) => [x * k, y * k + dy, z * k];
  const body = warp(sph(1, 20, 14), (v) => { v.y *= 0.62; v.x *= 0.74; v.z *= 0.86; if (v.z < -0.3) v.y += (-v.z - 0.3) * 0.75; if (v.y < -0.45) v.y = -0.45 + (v.y + 0.45) * 0.3; }, 0); body.computeVertexNormals();
  b.add(body, Y, t(0, -0.36, -0.06), null, k).add(sph(0.47, 18, 14), Y, t(0, 0.42, 0.3), null, k);
  b.pair(warp(sph(0.4, 12, 8), (v) => { v.x *= 0.35; v.y *= 0.62; if (v.z < 0) v.y += -v.z * 0.5; }, 0), 0xffc414, t(0.68, -0.28, -0.12), [0, 0.12, 0.1], k);
  b.add(warp(sph(0.24, 12, 8), (v) => { v.x *= 1.05; v.y = v.y * 0.36 + max(0, v.z) * 0.22; v.z *= 1.35; }, 0), 0xff8a1f, t(0, 0.4, 0.76), [0.02, 0, 0], k).add(warp(sph(0.2, 12, 6), (v) => { v.y *= 0.28; v.z *= 1.1; }, 0), 0xe8700e, t(0, 0.31, 0.72), [0.3, 0, 0], k);
  for (const s of [-1, 1]) b.add(sph(0.12, 10, 8), WHITE, t(s * 0.21, 0.58, 0.64), null, k).add(sph(0.075, 9, 7), 0x17130f, t(s * 0.2, 0.58, 0.72), null, k).add(sph(0.025, 6, 4), WHITE, t(s * 0.2 - 0.03, 0.62, 0.785), null, k).add(sph(0.08, 8, 5), 0xffa070, t(s * 0.36, 0.38, 0.58), null, [k, k * 0.6, k * 0.5]);
  b.add(tube([[0, 0.86, 0.26], [0.05, 1.0, 0.2], [0.14, 1.02, 0.1]].map((p) => t(...p)), 0.035 * k, 5, 5), 0xffc414);
  return b;
}
const propGeo = () => geo('hat.prop', () => { const b = B(), w = warp(rbox(0.5, 0.025, 0.14, 0.01), (v) => { v.y += v.z * 0.35 * sign(v.x + 0.001); }); return b.add(w, RED, [0.25, 0, 0]).add(w, 0x2fa8ff, [-0.25, 0, 0], [0, PI, 0]).add(sph(0.05, 8, 6), 0xffe14a).build(); });

export function createHat(id) {
  if (!id || id === 'none' || !HAT_GEO[id] || !HATS[id]) return null;
  const g = new THREE.Group();
  g.name = 'hat_' + id;
  g.add(mesh(geo('hat.' + id, () => HAT_GEO[id]().build()), mat({ kind: id === 'crown' ? 'metal' : 'toy', side: id === 'wizard' ? THREE.DoubleSide : 0 })));
  if (id === 'propeller') {
    const p = mesh(propGeo(), mat()); p.position.y = 0.6; g.add(p);
    g.userData.animate = (t, speed = 4) => { p.rotation.y = t * (3 + speed * 1.6); };
  }
  return g;
}

// ════════════════════════════════════════════════════════════
//  宝贝：以球心为原点，半径归一为 1，脸朝 +Z
// ════════════════════════════════════════════════════════════
const hash3 = (x, y, z) => { const s = sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - floor(s); };
const FU = [[[22, 8], [30, 17]], [[10, 27], [42, 27], [12, 60]], [[29, 46], [29, 95]], [[33, 54], [43, 66]], [[52, 11], [94, 11]], [[58, 24], [88, 24], [88, 42], [58, 42], [58, 24]], [[52, 55], [94, 55], [94, 94], [52, 94], [52, 55]], [[73, 55], [73, 94]], [[52, 74], [94, 74]]];
function drawFu(c, x, y, s, w) { c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; for (const st of FU) { c.beginPath(); st.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](x + (a - 52) * s, y + (b - 52) * s)); c.stroke(); } }
const goldDraw = (bump) => (c, w, h) => {
  c.fillStyle = bump ? '#707070' : '#ffc629'; c.fillRect(0, 0, w, h);
  if (!bump) for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? 'rgba(255,238,150,.18)' : 'rgba(214,136,10,.16)'; c.beginPath(); c.ellipse(hash3(i, 1, 0) * w, hash3(i, 2, 0) * h, 20, 12, i, 0, TAU); c.fill(); }
  const hi = bump ? '#ffffff' : '#ffe27a', lo = bump ? '#101010' : '#c47a08';
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * w / 4, y = h / 2, r = h * 0.19;
    c.strokeStyle = lo; c.lineWidth = 16; c.beginPath(); c.arc(x, y, r + 4, 0, TAU); c.stroke();
    c.strokeStyle = hi; c.lineWidth = 9; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    if (!bump) { c.strokeStyle = lo; drawFu(c, x + 3, y + 4, 1.18, 15); }
    c.strokeStyle = bump ? '#fff' : '#fff0b0'; drawFu(c, x, y, 1.18, 10);
  }
  for (const y of [h * 0.17, h * 0.83]) { c.strokeStyle = lo; c.lineWidth = 12; c.beginPath(); c.moveTo(0, y + 3); c.lineTo(w, y + 3); c.stroke(); c.strokeStyle = hi; c.lineWidth = 7; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  for (let i = 0; i < 24; i++) for (const y of [h * 0.235, h * 0.765]) { c.fillStyle = lo; c.beginPath(); c.arc((i + 0.5) * w / 24 + 2, y + 2, 9, 0, TAU); c.fill(); c.fillStyle = hi; c.beginPath(); c.arc((i + 0.5) * w / 24, y, 7, 0, TAU); c.fill(); }
};
const melonDraw = (c, w, h) => {
  c.fillStyle = '#86d14e'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 10; i++) for (const [ww, col] of [[34, '#4aa23a'], [22, '#23702f']]) {
    c.strokeStyle = col; c.lineWidth = ww; c.lineJoin = 'round'; c.beginPath();
    for (let y = -10; y <= h + 10; y += 22) c.lineTo((i + 0.5) * w / 10 + ((y / 22 | 0) % 2 ? 11 : -11) + sin(y * 0.02 + i) * 9, y); c.stroke();
  }
  // 咧嘴笑：切开的瓜瓤
  const x = w * 0.25, y = h * 0.55, m = (k) => { c.beginPath(); c.moveTo(x - 118 * k, y - 14 * k); c.quadraticCurveTo(x, y + 34 * k, x + 118 * k, y - 14 * k); c.quadraticCurveTo(x + 70 * k, y + 118 * k, x, y + 118 * k); c.quadraticCurveTo(x - 70 * k, y + 118 * k, x - 118 * k, y - 14 * k); c.closePath(); c.fill(); };
  c.fillStyle = '#1f5c28'; m(1.12); c.fillStyle = '#f2ffd6'; m(1.02); c.save(); c.translate(0, 5); c.fillStyle = '#ff4d5a'; m(0.88); c.restore();
  c.fillStyle = '#2a1712'; for (const [a, b] of [[-56, 28], [-28, 52], [2, 34], [30, 56], [58, 28], [0, 80], [-34, 82], [34, 84]]) { c.beginPath(); c.ellipse(x + a, y + b, 5, 9, a * 0.006, 0, TAU); c.fill(); }
};
const vaseDraw = (c, w, h) => {
  c.fillStyle = '#f7fafc'; c.fillRect(0, 0, w, h);
  const D = '#1f4fb0', L = '#6f9be0'; c.lineCap = 'round';
  const band = (y, t) => { c.fillStyle = D; c.fillRect(0, y, w, t); };
  // 口沿回纹
  band(0, h * 0.07); band(h * 0.12, 5); band(h * 0.3, 7); band(h * 0.72, 7); band(h * 0.95, h * 0.05);
  c.strokeStyle = '#f7fafc'; c.lineWidth = 3; for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x + 4, h * 0.055); c.lineTo(x + 4, h * 0.015); c.lineTo(x + 26, h * 0.015); c.lineTo(x + 26, h * 0.045); c.lineTo(x + 14, h * 0.045); c.stroke(); }
  // 肩部蕉叶、底部莲瓣
  for (let i = 0; i < 12; i++) { const x = (i + 0.5) * w / 12; c.fillStyle = L; c.beginPath(); c.moveTo(x - 19, h * 0.3); c.quadraticCurveTo(x - 14, h * 0.17, x, h * 0.145); c.quadraticCurveTo(x + 14, h * 0.17, x + 19, h * 0.3); c.fill(); c.strokeStyle = D; c.lineWidth = 4; c.stroke();
    c.beginPath(); c.moveTo(x - 20, h * 0.94); c.quadraticCurveTo(x - 20, h * 0.78, x, h * 0.755); c.quadraticCurveTo(x + 20, h * 0.78, x + 20, h * 0.94); c.fillStyle = '#dfeafb'; c.fill(); c.stroke(); c.fillStyle = D; c.beginPath(); c.ellipse(x, h * 0.87, 6, 18, 0, 0, TAU); c.fill(); }
  // 缠枝牡丹
  c.strokeStyle = D; c.lineWidth = 6; c.beginPath(); for (let x = -10; x <= w + 10; x += 6) c.lineTo(x, h * 0.51 + sin(x / w * TAU * 4) * h * 0.09); c.stroke();
  for (let i = 0; i < 8; i++) { const x = (i + 0.5) * w / 8, up = i % 2 ? 1 : -1, y = h * 0.51 + up * h * 0.055;
    if (i === 0 || i === 7) { c.lineWidth = 5; c.beginPath(); for (let a = 0; a < 14; a++) c.lineTo(x + cos(a * 0.6) * a * 2, y + sin(a * 0.6) * a * 2); c.stroke(); continue; }
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; c.fillStyle = k % 2 ? D : L; c.beginPath(); c.ellipse(x + cos(a) * 17, y + sin(a) * 17, 13, 9, a, 0, TAU); c.fill(); } c.fillStyle = '#f7fafc'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); c.fillStyle = D; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill();
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * 33, y - up * 34, 15, 7, s * up * 0.7, 0, TAU); c.fill(); } }
};
const bombDraw = (c, w, h) => { // v=1（画布顶端）是弹头；u=0/1 是肚皮
  c.fillStyle = '#5d7078'; c.fillRect(0, 0, w, h); c.fillStyle = '#4e6069'; c.fillRect(0, h * 0.62, w, h);
  c.fillStyle = '#ffc629'; c.fillRect(0, h * 0.6, w, 16); c.fillRect(0, h * 0.66, w, 7);
  const lip = (k, s) => { c.beginPath(); c.moveTo(s, h * 0.13 - k); c.lineTo(s + 235 + k, h * 0.23 - k); c.quadraticCurveTo(s + 268 + k * 2, h * 0.29, s + 225 + k, h * 0.35 + k); c.quadraticCurveTo(s + 110, h * 0.5 + k, s, h * 0.5 + k); c.quadraticCurveTo(s - 110, h * 0.5 + k, s - 225 - k, h * 0.35 + k); c.quadraticCurveTo(s - 268 - k * 2, h * 0.29, s - 235 - k, h * 0.23 - k); c.closePath(); c.fill(); };
  for (const s of [0, w]) { c.fillStyle = '#17130f'; lip(9, s); c.fillStyle = '#f03a35'; lip(0, s); c.fillStyle = '#ff9aa5'; c.beginPath(); c.ellipse(s, h * 0.37, 90, 26, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; for (let i = -5; i <= 5; i++) { const x = s + i * 42, y = h * 0.135 + abs(i) * h * 0.0185; c.beginPath(); c.moveTo(x - 20, y); c.lineTo(x + 20, y); c.lineTo(x, y + 46); c.fill(); const y2 = h * 0.497 - (i * i) * h * 0.0058; c.beginPath(); c.moveTo(x - 20, y2); c.lineTo(x + 20, y2); c.lineTo(x, y2 - 42); c.fill(); } }
};
// 马桶（白/金两用）
function toiletBuild(gold) {
  const W = gold ? 0xffc021 : 0xf8f9fd, W2 = gold ? 0xf0a512 : 0xe3e8f2, b = B();
  const bowl = warp(lathe([[0.3, -0.92], [0.34, -0.88], [0.26, -0.7], [0.24, -0.55], [0.42, -0.28], [0.5, -0.06], [0.5, 0], [0.38, 0], [0.33, -0.12], [0.16, -0.3], [0, -0.34]], 24, 0), (v) => { v.z *= 1.22; if (v.z < 0 && v.y < -0.5) v.z *= 1.15; }, 48);
  b.add(bowl, (x, y, z, nx, ny) => (hypot(x, z - 0.14) < 0.36 && ny > 0.1 && y < -0.06 ? (gold ? 0xffe9a0 : 0xffffff) : W), [0, 0, 0.14]);
  b.add(cyl(0.3, 0.3, 0.02, 18), 0x4fc3ff, [0, -0.13, 0.16], null, [1, 1, 1.15]);
  b.add(tor(0.44, 0.07, 7, 26), gold ? 0xffd75a : 0xffffff, [0, 0.035, 0.14], [PI / 2, 0, 0], [1, 1.2, 0.8]);
  b.add(rbox(1.08, 0.72, 0.34, 0.1), W, [0, 0.12, -0.66]).add(rbox(1.16, 0.1, 0.42, 0.045), W2, [0, 0.51, -0.66]).add(rbox(0.6, 0.6, 0.5, 0.12), W, [0, -0.5, -0.46]);
  b.add(drum(0.1, 0.06, 0.02, 14), gold ? 0xff3b5c : 0xc3cad6, [0.2, 0.575, -0.66]);
  // 掀开的盖子当脑门
  b.add(warp(drum(0.47, 0.09, 0.04, 26), (v) => { v.z *= 1.16; }, 0), gold ? 0xffd040 : 0xffffff, [0, 0.42, -0.36], [PI / 2 - 0.18, 0, 0]);
  addEye(b, -0.2, 0.52, -0.24, 0.19, 0.25, -0.5, 0.52); addEye(b, 0.2, 0.52, -0.24, 0.19, -0.35, -0.5, 0.52);
  // 舌头 = 一条手纸
  if (gold) b.add(crownBuild(0).build(), 0xffe07a, [0, 0.86, -0.42], [-0.18, 0, 0.12], 0.42);
  b.add(slab(poly([[0.28, -0.08], [0.46, 0.1], [0.68, 0.135], [0.8, 0.09], [0.83, -0.06], [0.79, -0.4], [0.75, -0.4], [0.77, -0.06], [0.74, 0.04], [0.64, 0.08], [0.48, 0.06], [0.32, -0.1]]), 0.3, 0.006, 1), gold ? 0xff6f86 : 0xff8fa3);
  return b;
}
// 地鼠脑袋身体（道具/怪物共用），高约 2，原点在脚底中心
function moleBody(b, king) {
  const F1 = king ? 0x5b4a78 : 0x8a6248, F2 = king ? 0x8b76ad : 0xc79a72;
  const g = warp(sph(1, king ? 24 : 19, king ? 18 : 13), (v) => { const k = (v.y + 1) / 2; v.x *= lerp(0.82, 0.6, k * k); v.z *= lerp(0.74, 0.56, k * k); }, 0); g.computeVertexNormals();
  b.add(g, (x, y, z) => (z > 0.32 && y < 1.02 && hypot(x / 0.52, (y - 0.62) / 0.55) < 1 ? F2 : F1), [0, 1, 0]);
  b.add(sph(0.36, 14, 10), F2, [0, 1.28, 0.42], null, [1.15, 0.78, 0.9]).add(sph(0.17, 14, 10), 0xff7f9c, [0, 1.42, 0.78], null, [1.15, 0.9, 0.9]).add(sph(0.05, 7, 5), 0xffc7d4, [-0.05, 1.49, 0.9]);
  b.pair(rbox(0.1, 0.17, 0.05, 0.02), 0xfff8e6, [0.054, 1.1, 0.74], [0.1, 0, 0]);
  b.pair(sph(0.14, 10, 8), F1, [0.47, 1.72, -0.05], null, [1, 1, 0.5]).pair(sph(0.08, 8, 6), 0xff9db0, [0.47, 1.73, 0.03], null, [1, 1, 0.4]);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.add(new THREE.CylinderGeometry(0.009, 0.009, 0.36, 3, 1, true), INK, [s * 0.44, 1.33 - i * 0.1, 0.62], [0, s * -0.5, PI / 2 + s * (0.16 - i * 0.3)]);
  b.pair(sph(0.2, 10, 7), 0xff9db0, [0.38, 0.07, 0.42], null, [0.9, 0.42, 1.3]);
  return b;
}
const pawGeo = (king) => geo('mole.paw' + (king ? 1 : 0), () => { const b = B().add(sph(0.15, 8, 6), king ? 0x5b4a78 : 0x8a6248, [0, 0.12, 0], null, [1, 1.5, 1]).add(sph(0.22, 11, 7), 0xff9db0, [0, 0.38, 0.02], null, [1.1, 0.95, 0.5]); for (let i = 0; i < 4; i++) b.add(cone(0.05, 0.2, 5), 0xfff8e6, [(i - 1.5) * 0.115, 0.6 - abs(i - 1.5) * 0.05, 0.03], [0.2, 0, -(i - 1.5) * 0.22]); return b.build(); });

const potatoDent = [[0.5, 0.2, 0.55], [-0.62, -0.25, 0.4], [0.2, 0.55, -0.4], [-0.3, 0.35, -0.62], [0.72, -0.2, -0.2]];
const ITEM_BUILD = {
  potato: () => { const b = B();
    b.add(warp(sph(1, 20, 14), (v) => { const n = 1 + 0.07 * sin(v.x * 3.1 + 1) + 0.06 * sin(v.y * 4.3 + v.z * 2.2) + 0.05 * cos(v.z * 4.7 - v.x * 2); v.multiplyScalar(n); v.x *= 0.92; v.y *= 0.76; v.z *= 0.74; }, 80), (x, y, z) => { const n = sin(x * 7 + z * 3) * sin(y * 8 - x * 2) * sin(z * 6 + 1); return n > 0.35 ? 0xb98545 : n < -0.4 ? 0xe0b876 : 0xd2a05c; });
    for (const [x, y, z] of potatoDent) b.add(sph(0.09, 8, 5), 0x9a6b38, [x * 0.92, y * 0.92, z * 0.92], [0, atan2(x, z), 0], [1.3, 0.6, 0.5]);
    b.add(tube([[0.18, 0.66, 0], [0.22, 0.84, 0.02], [0.32, 0.95, 0]], (k) => 0.05 * (1 - k * 0.5), 5, 6), 0xb7d86a).add(warp(sph(0.13, 8, 5), (v) => { v.y *= 0.25; v.z *= 0.55; }, 0), 0x7cc84a, [0.2, 0.96, 0], [0, 0, -0.5]).add(warp(sph(0.13, 8, 5), (v) => { v.y *= 0.25; v.z *= 0.55; }, 0), 0x7cc84a, [0.42, 0.98, 0], [0, 0, 0.5]);
    addEye(b, -0.27, 0.14, 0.6, 0.18, 0.1, -0.1, 0.5, 0xc08f4e, 8); addEye(b, 0.27, 0.12, 0.6, 0.18, -0.1, -0.1, 0.5, 0xc08f4e, 8);
    return b.add(tube([[-0.16, -0.2, 0.72], [0, -0.23, 0.76], [0.16, -0.19, 0.72]], 0.03, 5, 5), 0x6b431f); },
  duck: () => duckBuild(0.96, 0.02),
  radish: () => { const b = B();
    b.add(warp(lathe([[0, -0.95], [0.03, -0.9], [0.08, -0.74], [0.34, -0.55], [0.56, -0.25], [0.62, 0.02], [0.55, 0.28], [0.34, 0.44], [0, 0.48]], 22, 60), (v) => { if (v.y < -0.7) v.x += (-0.7 - v.y) * 0.5; }, 0), (x, y) => (y < -0.5 ? 0xfff3f0 : y < -0.3 ? 0xffb3c0 : 0xf2486e));
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4, o = i % 2 ? 0.42 : 0.26; b.add(warp(sph(0.17, 8, 6), (v) => { v.z *= 0.3; v.y *= 1.9; v.x *= 0.7 + (v.y > 0 ? 0.35 : -0.15); }, 0), i % 2 ? 0x55b83f : 0x74d052, [sin(a) * o * 0.55, 0.68, cos(a) * o * 0.55], [cos(a) * o * 1.3, 0, -sin(a) * o * 1.3]); }
    addEye(b, -0.22, 0.12, 0.47, 0.21, 0.12, 0.05, 0.3); addEye(b, 0.22, 0.12, 0.47, 0.21, -0.12, 0.05, 0.3);
    b.add(sph(0.17, 14, 10), 0x5a0f22, [0, -0.24, 0.52], null, [0.95, 1.2, 0.42]).add(sph(0.1, 10, 6), 0xff8fa3, [0, -0.33, 0.57], null, [1, 0.6, 0.4]).add(box(0.13, 0.05, 0.03), WHITE, [0, -0.09, 0.6]);
    for (const s of [-1, 1]) b.add(tube([[s * 0.33, 0.4, 0.44], [s * 0.2, 0.44, 0.52], [s * 0.1, 0.4, 0.53]].map(([x, y, z]) => [x, y + (abs(x) < 0.15 ? 0.04 : 0), z]), 0.028, 4, 5), 0x8a1734);
    return b.pair(sph(0.07, 8, 6), 0x8fe0ff, [0.5, 0.36, 0.36], null, [0.8, 1.3, 0.8]); },
  melon: () => { const b = B().add(sph(0.97, 36, 25), WHITE, null, null, [1, 0.96, 1]); return b; },
  toilet: () => { const b = toiletBuild(false); return { build: () => b.build().scale(0.93, 0.93, 0.93) }; },
  gtoilet: () => { const b = toiletBuild(true); return { build: () => b.build().scale(0.9, 0.9, 0.9) }; },
  slime: () => { const b = B(); addEye(b, -0.27, 0.16, 0.84, 0.2, 0.1, 0.1, 0.6); addEye(b, 0.27, 0.16, 0.84, 0.2, -0.1, 0.1, 0.6);
    b.add(sph(0.18, 14, 8), 0x14542a, [0, -0.17, 0.97], [0.1, 0, 0], [1.2, 0.75, 0.3]).add(sph(0.1, 10, 6), 0xff8fa3, [0, -0.22, 1.0], [0.1, 0, 0], [1.1, 0.6, 0.3]).pair(sph(0.1, 10, 6), 0xff9fb0, [0.56, -0.06, 0.82], [0, 0.6, 0], [1, 0.6, 0.3]);
    b.add(drum(0.2, 0.07, 0.02, 16), GOLD, [0.32, -0.15, -0.2], [1.1, 0.4, 0.4]).add(tube([[-0.42, 0.1, -0.1], [-0.3, -0.2, -0.2], [-0.2, -0.3, -0.1]], 0.045, 5, 5), 0xfff8e6).pair(sph(0.07, 7, 5), 0xfff8e6, [0.42, 0.14, -0.1]);
    return b.add(sph(0.1, 10, 8), 0xffffff, [-0.4, 0.58, 0.42], [0, 0, 0.6], [1.5, 0.8, 0.6]); },
  vase: () => B().add(lathe([[0.3, -0.98], [0.36, -0.95], [0.33, -0.84], [0.42, -0.62], [0.55, -0.38], [0.65, -0.12], [0.68, 0.1], [0.62, 0.32], [0.46, 0.5], [0.28, 0.62], [0.21, 0.74], [0.23, 0.86], [0.35, 0.97]], 28, 60), WHITE),
  bomb: () => B().add(warp(lathe([[0.14, -0.86], [0.24, -0.72], [0.34, -0.55], [0.42, -0.36], [0.48, -0.16], [0.51, 0.04], [0.51, 0.22], [0.47, 0.4], [0.39, 0.58], [0.27, 0.74], [0.12, 0.85], [0, 0.88]], 28, 70), (v) => { v.y *= 1.02; }, 0), WHITE, null, [PI / 2, 0, 0]),
  tire: () => { const b = B();
    b.add(warp(lathe([[0.44, -0.26], [0.5, -0.32], [0.72, -0.34], [0.86, -0.26], [0.89, 0], [0.86, 0.26], [0.72, 0.34], [0.5, 0.32], [0.44, 0.26], [0.42, 0], [0.44, -0.26]], 30, 40), () => {}, 0), (x) => (abs(x) > 0.31 ? 0x3a3734 : 0x2b2825), null, [0, 0, PI / 2]);
    b.pair(tor(0.6, 0.022, 5, 30), 0xf3ece0, [0.335, 0, 0], [0, PI / 2, 0]);
    const tr = new THREE.BoxGeometry(0.3, 0.12, 0.12); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; for (const s of [-1, 1]) { const q = a + (s > 0 ? TAU / 40 : 0); b.add(tr, 0x4a4642, [s * 0.17, cos(q) * 0.9, sin(q) * 0.9], [q, s * 0.35, 0]); } }
    // 创可贴 + 一颗钉子
    b.add(rbox(0.05, 0.42, 0.15, 0.02), 0xffc59a, [0.35, 0.42, 0.5], [0.85, 0, 0]).add(rbox(0.05, 0.42, 0.15, 0.02), 0xffd3b0, [0.352, 0.42, 0.5], [-0.72, 0, 0]);
    return b.add(cyl(0.03, 0.02, 0.24, 7), 0xc9ced6, [0, -0.2, 0.93], [PI / 2 - 0.2, 0, 0]).add(cyl(0.08, 0.08, 0.03, 10), 0xdfe4ea, [0, -0.225, 1.0], [PI / 2 - 0.2, 0, 0]); },
  skull: () => { const b = B(), C1 = 0xf4e6c4, C2 = 0xe2cc9c, col = (x, y, z, nx, ny) => (ny < -0.4 ? C2 : C1);
    b.add(warp(rbox(0.92, 0.78, 0.8, 0.26), (v) => { if (v.z > 0) v.x *= 0.92; }, 0), col, [0, 0.28, -0.42]);
    b.add(warp(rbox(0.72, 0.52, 1.05, 0.18), (v) => { const k = (v.z + 0.52) / 1.05; v.x *= 1 - 0.3 * k; v.y *= 1 - 0.22 * k; }, 0), col, [0, 0.2, 0.34]);
    b.pair(sph(0.24, 14, 9), 0x3a2a20, [0.36, 0.36, -0.22], [0, 0.3, 0], [0.5, 0.95, 1.05]);
    b.pair(sph(0.1, 10, 7), 0xffffff, [0.44, 0.35, -0.14]).pair(sph(0.055, 8, 5), 0x17130f, [0.5, 0.35, -0.08]);
    b.pair(sph(0.06, 8, 6), 0x3a2a20, [0.16, 0.36, 0.83], null, [1, 1.2, 0.6]).pair(sph(0.13, 10, 7), 0x3a2a20, [0.31, 0.24, 0.22], null, [0.35, 0.9, 1.3]);
    b.add(warp(rbox(0.72, 0.2, 1.3, 0.08), (v) => { const k = (v.z + 0.65) / 1.3; v.x *= 1 - 0.28 * k; v.y += k * -0.02; }, 0), C2, [0, -0.52, 0.12], [0.16, 0, 0]).pair(rbox(0.16, 0.56, 0.26, 0.07), C2, [0.34, -0.22, -0.46], [0.25, 0, 0]);
    const th = cone(0.075, 0.24, 5);
    for (let i = 0; i < 5; i++) { const z = 0.78 - i * 0.2, x = 0.24 + i * 0.026; b.pair(th, i === 1 ? 0xffc629 : i % 2 ? 0xe9d98a : 0xfff8df, [x, -0.1, z], [PI, 0, 0]); b.pair(th, i % 2 ? 0xfff8df : 0xdccb78, [x - 0.02, -0.34 - i * -0.03, z - 0.13], null, 0.9); }
    b.pair(th, 0xfff8df, [0.08, -0.1, 0.84], [PI, 0, 0]);
    // 卡在嘴里的牙刷
    return b.add(rbox(1.35, 0.06, 0.1, 0.025), 0x35b5ff, [0.32, -0.22, 0.52], [0, 0.25, 0.12]).add(rbox(0.34, 0.13, 0.1, 0.02), WHITE, [-0.2, -0.2, 0.63], [0, 0.25, 0.12]).add(rbox(0.34, 0.05, 0.11, 0.02), 0xff5f8a, [-0.2, -0.17, 0.63], [0, 0.25, 0.12]); },
  diamond: () => { const v = [], idx = [], ring = (r, y, n, o) => { const s = v.length / 3; for (let i = 0; i < n; i++) { const a = (i + o) / n * TAU; v.push(sin(a) * r, y, cos(a) * r); } return s; };
    const T = ring(0.52, 0.62, 8, 0), M = ring(0.8, 0.44, 8, 0.5), G = ring(0.98, 0.2, 8, 0), G2 = ring(0.98, 0.12, 8, 0), L = ring(0.52, -0.45, 8, 0.5), top = v.length / 3; v.push(0, 0.62, 0, 0, -0.98, 0);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, k = (i + 7) % 8; idx.push(top, T + i, T + j, T + i, M + i, T + j, T + i, M + k, M + i, M + k, G + i, M + i, M + i, G + i, G + j, M + i, G + j, T + j, G + i, G2 + i, G + j, G + j, G2 + i, G2 + j, G2 + i, L + i, G2 + j, L + k, L + i, G2 + i, L + k, top + 1, L + i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
    const cs = [0x66e0ff, 0xb8f4ff, 0x38bdf5, 0xe6fdff, 0x7fd0ff, 0x9ff0ff]; const b = B().add(crease(g, 4), (x, y, z, nx, ny, nz) => (ny > 0.95 ? 0xd8faff : cs[floor(hash3(round(nx * 20), round(ny * 20), round(nz * 20)) * 6)]));
    b.add(rbox(0.72, 0.17, 0.06, 0.03), INK, [0, 0.29, 0.95], [-0.5, 0, 0]).pair(rbox(0.3, 0.2, 0.07, 0.05), INK, [0.2, 0.25, 0.98], [-0.5, 0, 0]).pair(box(0.05, 0.12, 0.02), 0x9fd4ea, [0.25, 0.27, 1.02], [-0.5, 0, -0.4]); // 墨镜
    return b.add(tube([[-0.14, -0.1, 0.83], [0.02, -0.14, 0.82], [0.17, -0.05, 0.86]], 0.026, 5, 5), 0x1d5f8a); },
  ufo: () => { const b = B().add(lathe([[0, -0.36], [0.3, -0.36], [0.4, -0.3], [0.72, -0.16], [0.97, -0.02], [1, 0.03], [0.94, 0.09], [0.62, 0.2], [0.5, 0.24], [0, 0.24]], 24, 30), (x, y, z) => (y > 0.15 ? 0xb9a8ff : y > -0.05 ? 0xe8ecf5 : 0x8f86d8));
    b.add(tor(0.5, 0.05, 6, 26), 0xffd23a, [0, 0.24, 0], [PI / 2, 0, 0]).add(cyl(0.3, 0.36, 0.05, 18), 0x9ffcff, [0, -0.37, 0]);
    // 小外星人
    return b.add(sph(0.15, 12, 8), 0x58c94a, [0, 0.27, 0], null, [1, 1, 0.8]); },
  mammoth: () => { const b = B(), H = 0x9a5f38, H2 = 0x7a4526;
    b.add(warp(sph(0.42, 14, 10), (v) => { v.y *= 0.95; v.z *= 1.05; }, 0), H, [0, -0.02, -0.16]).add(sph(0.3, 14, 10), H, [0, 0.2, 0.2], null, [1, 1.05, 0.95]).add(sph(0.17, 9, 7), H2, [0, 0.46, 0.14], null, [1, 0.8, 1]);
    b.pair(rbox(0.17, 0.3, 0.17, 0.06), H2, [0.2, -0.42, 0.06]).pair(rbox(0.17, 0.3, 0.17, 0.06), H2, [0.2, -0.42, -0.36]).pair(sph(0.13, 8, 6), H2, [0.31, 0.2, 0.08], null, [0.35, 1, 0.8]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.add(cone(0.11, 0.26, 5), i % 2 ? H : H2, [sin(a) * 0.36, -0.2, -0.16 + cos(a) * 0.38], [PI, 0, 0]); }
    b.add(tube([[0, 0.14, 0.46], [0, -0.06, 0.54], [0, -0.2, 0.52], [0, -0.26, 0.42]], (k) => 0.1 - k * 0.045, 7, 7), H).pair(tube([[0.12, 0.02, 0.42], [0.2, -0.14, 0.5], [0.18, -0.16, 0.57], [0.12, -0.04, 0.6]], (k) => 0.045 * (1 - k * 0.7), 7, 6), 0xfff8e6);
    addEye(b, -0.12, 0.27, 0.45, 0.085, 0, 0.1, 0.35); addEye(b, 0.12, 0.27, 0.45, 0.085, 0, 0.1, 0.35);
    return b; },
  mole: () => { const m = moleBody(B(), false); return { build: () => m.build().scale(0.92, 0.92, 0.92).translate(0, -0.92, 0) }; },
  gold: () => B().add(sph(1, 45, 30), WHITE),
};
const itemGeo = (type) => geo('it.' + type, () => ITEM_BUILD[type]().build({ uv: type === 'melon' || type === 'vase' || type === 'bomb' || type === 'gold' }));
const part = (key, fn) => geo('pt.' + key, () => { const b = B(); fn(b); return b.build(); });

const ITEM_EXTRA = { // 需要额外部件或动画的
  radish(g, m) {
    const leg = part('radleg', (b) => b.add(cyl(0.05, 0.045, 0.3, 7), 0xf7a3b4, [0, -0.13, 0]).add(sph(0.12, 10, 6), 0xf2486e, [0, -0.28, 0.05], null, [0.85, 0.55, 1.35]));
    const armG = part('radarm', (b) => b.add(cyl(0.04, 0.04, 0.32, 7), 0xf7a3b4, [0, 0.15, 0]).add(sph(0.075, 8, 6), 0xf2486e, [0, 0.33, 0]));
    const L = [1, -1].map((s) => { const o = mesh(leg, m); o.position.set(s * 0.26, -0.55, 0); g.add(o); return o; });
    const A = [1, -1].map((s) => { const o = mesh(armG, m); o.position.set(s * 0.52, 0.02, 0.1); o.rotation.z = -s * 0.7; g.add(o); return o; });
    g.userData.animate = (t, sp = 0) => { const w = min(1, sp * 0.3), f = t * (12 + sp * 1.5); for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; L[i].rotation.x = sin(f + i * PI) * (0.15 + 0.95 * w); A[i].rotation.z = -s * (0.45 + 0.3 * sin(t * 26 + i * 2)); A[i].rotation.x = sin(t * 23 + i) * 0.35; } };
  },
  melon(g, m) {
    const s = part('melonx', (b) => { b.add(tube([[0, 0.9, 0], [0.02, 1.0, 0], [0.12, 1.06, 0.02], [0.2, 1.02, 0.04]], (k) => 0.055 * (1 - k * 0.5), 6, 6), 0x6b8f2f); b.add(rbox(1.0, 0.09, 0.08, 0.03), INK, [0, 0.36, 0.9], [-0.35, 0, 0]);
      for (const x of [-1, 1]) b.add(warp(rbox(0.42, 0.28, 0.07, 0.05), (v) => { if (v.y < 0) v.x *= 0.8; }, 0), INK, [x * 0.25, 0.25, 0.95], [-0.25, x * 0.22, 0]).add(warp(box(0.07, 0.16, 0.02), (v) => { v.x += v.y * 0.6; }, 0), 0x9fd4ea, [x * 0.25 + 0.05, 0.27, 0.995], [-0.25, x * 0.22, 0]).add(box(0.04, 0.05, 0.6), INK, [x * 0.68, 0.36, 0.65], [0, x * -0.75, 0]); });
    g.add(mesh(s, mat()));
  },
  vase(g) {
    g.add(mesh(part('vasex', (b) => { b.add(new THREE.CircleGeometry(0.24, 16).rotateX(-PI / 2), 0x16223a, [0, 0.87, 0]).add(tor(0.345, 0.022, 5, 24), 0x1f4fb0, [0, 0.97, 0], [PI / 2, 0, 0]);
      addEye(b, -0.17, 0.12, 0.6, 0.14, 0.15, -0.25, 0.36); addEye(b, 0.17, 0.12, 0.6, 0.14, -0.15, -0.25, 0.36);
      b.add(tube([[-0.1, -0.12, 0.655], [-0.04, -0.09, 0.665], [0.02, -0.13, 0.665], [0.08, -0.09, 0.66]], 0.02, 8, 5), 0x1f4fb0); for (const s of [-1, 1]) b.add(tube([[s * 0.28, 0.27, 0.6], [s * 0.2, 0.32, 0.62], [s * 0.11, 0.35, 0.62]], 0.02, 4, 5), 0x1f4fb0);
      // 易碎贴纸
      b.add(rbox(0.3, 0.38, 0.02, 0.008), 0xff3b30, [0.5, -0.12, 0.42], [0.18, 0.87, 0.14]).add(warp(cyl(0.075, 0.02, 0.1, 10), (v) => { v.z *= 0.3; }, 0), WHITE, [0.51, -0.05, 0.445], [0.18, 0.87, 0.14]).add(box(0.02, 0.11, 0.012), WHITE, [0.5, -0.14, 0.425], [0.18, 0.87, 0.14]).add(box(0.1, 0.02, 0.012), WHITE, [0.485, -0.2, 0.405], [0.18, 0.87, 0.14]);
    }), mat()));
  },
  bomb(g) {
    g.add(mesh(part('bombx', (b) => { b.add(sph(0.15, 12, 8), 0xf2493d, [0, 0, 0.84], null, [1, 1, 0.9]).add(cyl(0.05, 0.07, 0.1, 8), 0xffd23a, [0, 0, 0.99], [PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; b.add(slab(poly([[-0.98, 0.1], [-0.42, 0.18], [-0.62, 0.52], [-1.0, 0.56]]), 0.06, 0.015), 0xf2493d, null, [0, 0, a]); } b.add(tor(0.5, 0.035, 6, 24), 0x4e6069, [0, 0, -0.84]);
      addEye(b, -0.3, 0.34, 0.34, 0.16, -0.25, 0.1, 0.45, 0x4e6069, 24); addEye(b, 0.3, 0.34, 0.34, 0.16, 0.25, 0.1, 0.45, 0x4e6069, 24); }), mat()));
  },
  slime(g) {
    const o = mesh(part('slimebody', (b) => { const s = warp(sph(0.98, 27, 18), (v) => { if (v.y < 0) { v.y *= 0.72; const k = -v.y / 0.7; v.x *= 1 + 0.12 * k; v.z *= 1 + 0.12 * k; } else v.y *= 0.92; }, 0); s.computeVertexNormals(); b.add(s, (x, y) => mixHex(0x3fd45c, 0x9bf56a, clamp(y + 0.5, 0, 1))); }), mat({ kind: 'glass', op: 0.58 }));
    o.renderOrder = 1; g.add(o);
    g.userData.animate = (t, sp = 0) => { const w = sin(t * 7) * (0.05 + min(0.12, sp * 0.02)); g.children[0].position.y = w * 0.4; for (const c of g.children) if (c !== g.children[0] && !c.userData.star) c.scale.set(1 - w * 0.6, 1 + w, 1 - w * 0.6); };
  },
  diamond(g) {
    const st = [[0.62, 0.6, 0.42, 0.24], [-0.74, 0.32, 0.5, 0.16], [0.2, -0.5, 0.62, 0.14], [-0.3, 0.55, -0.6, 0.2]].map(([x, y, z, k]) => { const o = mesh(geo('gemstar', () => B().add(starGeo(), WHITE).build()), mat({ kind: 'glow' }), false); o.position.set(x, y, z); o.rotation.y = atan2(x, z); o.scale.setScalar(k); o.userData.k = k; g.add(o); return o; });
    g.userData.animate = (t) => { for (let i = 0; i < 4; i++) { const k = max(0.02, sin(t * 3.2 + i * 1.7)); st[i].scale.setScalar(st[i].userData.k * k * 1.2); st[i].rotation.z = t * 1.5 + i; } };
  },
  ufo(g, m) {
    const al = node(g, 0, 0.36, 0);
    al.add(mesh(part('alien', (b) => { b.add(warp(sph(0.24, 13, 9), (v) => { v.x *= v.y > 0 ? 1.12 : 0.9; v.z *= 0.85; }, 0), 0x6fe05a, [0, 0.16, 0]).pair(sph(0.095, 10, 8), 0x14101c, [0.105, 0.16, 0.16], [0, 0.3, 0.45], [0.8, 1.25, 0.5]).pair(sph(0.022, 6, 4), WHITE, [0.085, 0.205, 0.215]).add(sph(0.05, 8, 5), 0x1d6b33, [0, 0.025, 0.19], null, [1, 0.6, 0.4]).pair(cyl(0.012, 0.012, 0.16, 5), 0x58c94a, [0.1, 0.42, 0], [0, 0, -0.35]).pair(sph(0.035, 7, 5), 0xffd23a, [0.13, 0.5, 0]); }), m));
    const arm = mesh(part('alienarm', (b) => b.add(cyl(0.03, 0.03, 0.22, 6), 0x58c94a, [0, 0.1, 0]).add(sph(0.05, 7, 5), 0x6fe05a, [0, 0.22, 0])), m); arm.position.set(0.17, -0.02, 0.05); al.add(arm);
    const L = mesh(part('ufolights', (b) => { const cs = [0xff5a4e, 0xffe14a, 0x5dff7a, 0x4ad8ff]; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.add(sph(0.072, 7, 4), cs[i % 4], [sin(a) * 0.86, 0.1, cos(a) * 0.86]); } }), mat({ kind: 'glow' }), false); g.add(L);
    const dome = mesh(part('ufodome', (b) => b.add(sph(0.5, 22, 10, 0, TAU, 0, PI / 2), 0xbdf3ff, [0, 0.24, 0], null, [1, 1.32, 1])), mat({ kind: 'glass', op: 0.16 }), false); dome.renderOrder = 1; g.add(dome);
    g.userData.animate = (t) => { L.rotation.y = floor(t * 6) * TAU / 8; al.rotation.z = sin(t * 5) * 0.12; al.position.y = 0.36 + abs(sin(t * 5)) * 0.03; arm.rotation.z = -0.6 + sin(t * 14) * 0.5; };
  },
  mammoth(g) {
    const ice = mesh(part('ice', (b) => b.add(warp(rbox(1.3, 1.3, 1.3, 0.14, 1), (v) => { v.x += sin(v.y * 5 + v.z * 3) * 0.015; v.z += sin(v.x * 4 + 1) * 0.02; }, 45), 0xa8e6ff)), mat({ kind: 'glass', op: 0.3 })); ice.renderOrder = 1; g.add(ice);
    g.add(mesh(part('frost', (b) => { for (const [x, y, z, r, q] of [[0.3, 0.64, 0.25, 0.34, 0.2], [-0.25, 0.65, -0.2, 0.4, 0.18], [0.1, 0.66, -0.35, 0.26, 0.2]]) b.add(sph(r, 10, 6), 0xffffff, [x, y, z], null, [1, q, 0.9]); for (const [x, z, h] of [[0.45, 0.66, 0.3], [0.28, 0.67, 0.2], [0.6, 0.64, 0.16], [-0.4, -0.66, 0.24]]) b.add(cone(0.055, h, 6), 0xe9fbff, [x, 0.58 - h / 2, z], [PI, 0, 0]); for (const [x, y, z, h] of [[-0.45, 0.35, 0.655, 0.34], [-0.36, 0.28, 0.655, 0.2], [0.655, -0.2, 0.3, 0.3]]) b.add(box(0.025, h, 0.02), 0xffffff, [x, y, z], [0, x > 0.6 ? PI / 2 : 0, 0.6]); }), mat()));
  },
  mole(g) {
    const m = mat(), dz = [1, -1].map((s) => { const e = node(g, s * 0.2, 0.66, 0.42); e.scale.setScalar(0.2); e.rotation.y = s * 0.15; e.add(mesh(geo('eye.small', () => B().add(sph(1, 13, 8), WHITE).build()), mat({ tag: 'eye' }), false)); const p = mesh(spiralGeo(), mat({ kind: 'matte', side: THREE.DoubleSide }), false); e.add(p); return p; });
    for (const s of [1, -1]) { const a = mesh(pawGeo(false), m); a.position.set(s * 0.6, 0.02, 0.1); a.rotation.set(0.5, 0, -s * 0.9); a.scale.setScalar(0.85); g.add(a); }
    const st = mesh(orbitStars(), mat({ kind: 'glow' }), false); st.position.y = 0.86; st.scale.setScalar(0.85); st.userData.star = true; g.add(st);
    g.userData.animate = (t) => { dz[0].rotation.z = -t * 6; dz[1].rotation.z = t * 6; st.rotation.y = t * 3; st.rotation.x = sin(t * 2) * 0.12; };
  },
};
const ITEM_MAT = {
  melon: (o) => ({ ...o, map: canvasTex('melon', 1024, 512, melonDraw) }), vase: (o) => ({ ...o, map: canvasTex('vase', 512, 512, vaseDraw) }), bomb: (o) => ({ ...o, map: canvasTex('bomb', 1024, 512, bombDraw) }),
  gold: (o) => ({ ...o, kind: 'metal', map: canvasTex('gold', 1024, 512, goldDraw(false)), bump: canvasTex('goldb', 1024, 512, goldDraw(true), true), bumpScale: 6 }),
  gtoilet: (o) => ({ ...o, kind: 'metal' }), diamond: (o) => ({ ...o, kind: 'metal' }),
};

export function createItem(type, opts) {
  const shiny = !!(opts && opts.shiny), g = new THREE.Group();
  g.name = 'item_' + type;
  if (!ITEM_BUILD[type]) type = 'potato';
  const base = { shiny }, m = mat(ITEM_MAT[type] ? ITEM_MAT[type](base) : base);
  g.add(mesh(itemGeo(type), m, true, type === 'gold'));
  if (ITEM_EXTRA[type]) ITEM_EXTRA[type](g, mat({ shiny }));
  if (shiny) {
    const s = mesh(shinyStars(), mat({ kind: 'glow' }), false); s.userData.star = true; g.add(s);
    const prev = g.userData.animate;
    g.userData.animate = (t, sp) => { s.rotation.y = t * 1.6; s.rotation.z = sin(t * 0.9) * 0.4; s.scale.setScalar(1 + sin(t * 6) * 0.08); if (prev) prev(t, sp); };
  }
  return g;
}

/** 泥球 */
export function createClod() {
  const g = new THREE.Group();
  g.add(mesh(geo('clod', () => { const b = B().add(lump(0.95, 2, 31, 0.09), soilCol), R = rnd(4);
    for (let i = 0; i < 7; i++) { const a = R() * TAU, p = (R() - 0.5) * 2.4, d = 0.92; b.add(lump(0.1 + R() * 0.12, 0, i + 50, 0.2), [0x9b9690, 0xa87848, 0x5d3a20][i % 3], [sin(a) * cos(p) * d, sin(p) * d, cos(a) * cos(p) * d]); }
    for (let i = 0; i < 5; i++) b.add(cone(0.05, 0.34, 4), i % 2 ? 0x74c94a : 0x5fb03c, [-0.1 + i * 0.07, 1.0, (i % 2) * 0.08], [0.2 * (i % 3 - 1), 0, 0.25 * (2 - i)]);
    return b.add(tube([[0.72, 0.25, 0.5], [0.9, 0.36, 0.56], [0.98, 0.24, 0.66], [1.06, 0.34, 0.68]], 0.055, 8, 6), 0xff9db0).build(); }), mat({ kind: 'matte' })));
  return g;
}

// ════════════════════════════════════════════════════════════
//  蛤总
// ════════════════════════════════════════════════════════════
const FG = 0x5cc84a, FG2 = 0x3f9e3a, FY = 0xf6efb4, MOUTH_Y = 2.35, HEAD_Z = 0.15;
const irisGeo = () => geo('frog.iris', () => B().add(sph(1, 20, 5, 0, TAU, 0, PI / 2), 0xffb81f, null, [PI / 2, 0, 0]).add(sph(0.62, 14, 8), 0x17130f, [0, 0, 0.7], null, [1.05, 0.55, 0.57])
  .add(sph(0.2, 8, 6), WHITE, [-0.42, 0.4, 0.82], [-0.42, -0.4, 0], [1, 1, 0.4]).build());
const inside = (g) => { const x = g.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t; } const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; };
const frogLow = () => geo('frog.low', () => {
  const b = B(), belly = [2.15, 1.42, 1.8];
  const skin = (x, y, z) => (z > 0.55 && hypot(x / 1.55, (y - 1.05) / 1.35) < 1 ? FY : y < 0.5 ? FG2 : FG);
  b.add(sph(1, 34, 18, 0, TAU, 1.095, PI - 1.095), skin, [0, 1.25, 0], null, belly);
  b.add(sph(1, 34, 10, 0, TAU, PI / 2, PI / 2), (x, y, z) => (z > 0.6 && y < MOUTH_Y - 0.28 && abs(x) < 1.5 ? FY : FG), [0, MOUTH_Y, HEAD_Z], null, [2.25, 1.1, 1.98]);
  // 口腔
  b.add(inside(sph(1, 28, 10, 0, TAU, PI / 2, PI / 2)), (x, y, z) => mixHex(0x5a1026, 0xff7d8f, clamp((y - 1.1) / 1.2, 0, 1)), [0, MOUTH_Y, HEAD_Z], null, [2.02, 1.35, 1.75]);
  b.add(tor(1, 0.062, 8, 40), 0x86dd5f, [0, MOUTH_Y - 0.05, HEAD_Z], [PI / 2, 0, 0], [2.14, 1.87, 1.5]);
  b.add(rbox(0.26, 0.3, 0.12, 0.05), GOLD, [0.62, MOUTH_Y + 0.13, 1.88], [-0.1, 0.25, 0.06]).add(rbox(0.22, 0.2, 0.1, 0.04), 0xfffbea, [-0.72, MOUTH_Y + 0.1, 1.84], [-0.1, -0.3, 0]);
  // 腿脚
  b.pair(sph(1, 18, 12), FG, [1.92, 0.78, -0.35], [0, 0.25, -0.12], [0.72, 0.8, 1.15]);
  for (const s of [-1, 1]) {
    b.add(tube([[s * 1.72, 1.75, 0.95], [s * 2.05, 1.1, 1.45], [s * 1.62, 0.32, 1.95]], (k) => 0.36 - k * 0.12, 10, 10), FG);
    b.add(sph(0.36, 12, 8), FG, [s * 1.6, 0.2, 2.05], null, [1.15, 0.55, 1.1]);
    for (let i = 0; i < 3; i++) { const a = s * 0.15 + (i - 1) * 0.55, x = s * 1.6 + sin(a) * 0.62, z = 2.12 + cos(a) * 0.52; b.add(tube([[s * 1.6, 0.18, 2.1], [x, 0.12, z]], 0.11, 2, 7), FG).add(sph(0.16, 10, 7), 0xa6ec72, [x, 0.13, z], null, [1, 0.75, 1]); }
    for (let i = 0; i < 3; i++) { const a = s * 0.75 + (i - 1) * 0.45, x = s * 2.05 + sin(a) * 0.85, z = 0.45 + cos(a) * 0.8; b.add(tube([[s * 2.05, 0.16, 0.45], [x, 0.1, z]], (k) => 0.2 - k * 0.07, 3, 7), FG2).add(sph(0.17, 10, 7), 0xa6ec72, [x, 0.12, z], null, [1, 0.7, 1]); }
  }
  b.add(tor(0.17, 0.05, 6, 14), GOLD, [-1.97, 0.13, 2.36], [0.3, 0.6, 0]).add(sph(0.12, 10, 8), 0xff3b6c, [-2.04, 0.32, 2.42]);
  for (const [x, y, z, r] of [[1.32, 1.42, -1.38, 0.28], [-1.05, 1.5, -1.52, 0.34], [0.2, 1.15, -1.76, 0.26], [2.42, 1.1, -0.3, 0.24], [-2.44, 1.0, -0.5, 0.28], [-0.4, 0.75, -1.66, 0.2]]) b.add(sph(r, 10, 6), FG2, [x, y, z], [0, atan2(x, z), 0], [1, 0.9, 0.3]);
  return b.build({ ao: (x, y) => lerp(0.72, 1, smooth(y / 1.1)) });
});
const frogTop = () => geo('frog.top', () => { // 原点：下颌铰链 (0, MOUTH_Y, -1.5)
  const b = B(), Z = HEAD_Z + 1.5;
  b.add(sph(1, 34, 11, 0, TAU, 0, PI / 2), FG, [0, 0, Z], null, [2.25, 1.02, 1.98]);
  b.add(inside(sph(1, 26, 8, 0, TAU, 0, PI / 2)), (x, y, z) => mixHex(0xff8b9a, 0xc23c58, clamp(y * 3.6, 0, 1)), [0, 0.02, Z], null, [2.05, 0.27, 1.79]);
  b.add(tor(1, 0.062, 8, 40), 0x86dd5f, [0, 0.09, Z], [PI / 2, 0, 0], [2.14, 1.87, 1.5]);
  b.pair(sph(0.72, 18, 12), FG, [1.02, 1.0, Z + 0.1], null, [1, 0.94, 0.92]);
  b.pair(sph(0.07, 8, 6), 0x2f6f2a, [0.2, 0.62, Z + 1.55], null, [1.2, 0.8, 0.8]);
  for (const [x, y, z, r] of [[0.1, 0.98, -0.45, 0.3], [-0.55, 0.88, -0.75, 0.22], [1.55, 0.62, -0.5, 0.24], [-1.72, 0.5, -0.3, 0.26], [0.75, 0.8, -1.0, 0.18]]) b.add(sph(r, 10, 6), FG2, [x, y, Z + z], [-0.4, atan2(x, z), 0], [1, 1, 0.35]);
  // 推到额头上的小墨镜
  const gy = 1.2, gz = Z + 0.58, rx = -0.62;
  b.add(rbox(0.5, 0.07, 0.07, 0.03), INK, [0, gy + 0.05, gz], [rx, 0, 0]);
  b.pair(warp(rbox(0.56, 0.36, 0.09, 0.08), (v) => { if (v.y < 0) v.x *= 0.82; }, 0), INK, [0.36, gy, gz + 0.02], [rx, 0, 0]).pair(warp(box(0.09, 0.22, 0.02), (v) => { v.x += v.y * 0.6; }, 0), 0x8fd0ee, [0.44, gy + 0.02, gz + 0.07], [rx, 0, 0]);
  return b.build();
});
const frogChain = () => geo('frog.chain', () => {
  const b = B(), n = 25, P0 = (k) => { const a = lerp(-1.25, 1.25, k), x = sin(a) * 1.72, y = 2.02 - cos(a * 1.18) * 1.0; const q = 1 - (x / 2.15) ** 2 - ((y - 1.25) / 1.42) ** 2; return new THREE.Vector3(x, y, 1.8 * sqrt(max(0.02, q)) + 0.1); };
  for (let i = 0; i < n; i++) { const p = P0(i / (n - 1)), q = P0(min(1, i / (n - 1) + 0.01)), d = q.clone().sub(p); _q.setFromUnitVectors(_v3.set(1, 0, 0), i === n - 1 ? _v.set(0.4, 0.9, -0.2).normalize() : d.normalize()); _e.setFromQuaternion(_q); b.add(tor(0.115, 0.042, 6, 10), i % 2 ? 0xffd75a : GOLD, [p.x, p.y, p.z], [_e.x + (i % 2 ? 0.9 : -0.35), _e.y, _e.z], [1.25, 1, 1]); }
  const c = P0(0.5); b.add(drum(0.4, 0.13, 0.04, 26), GOLD, [0, c.y - 0.48, c.z + 0.03], [PI / 2 + 0.12, 0, 0]).add(tor(0.31, 0.03, 6, 26), 0xfff0a8, [0, c.y - 0.485, c.z + 0.1], [0.12, 0, 0]);
  const y = c.y - 0.49, z = c.z + 0.1; // ¥
  for (const [x, dy, l, r] of [[-0.075, 0.1, 0.2, 0.62], [0.075, 0.1, 0.2, -0.62]]) b.add(rbox(0.055, l, 0.05, 0.02), 0xa8650a, [x, y + dy, z], [0.12, 0, r]);
  b.add(rbox(0.055, 0.22, 0.05, 0.02), 0xa8650a, [0, y - 0.08, z], [0.12, 0, 0]).add(rbox(0.24, 0.045, 0.05, 0.015), 0xa8650a, [0, y - 0.005, z], [0.12, 0, 0]).add(rbox(0.24, 0.045, 0.05, 0.015), 0xa8650a, [0, y - 0.09, z], [0.12, 0, 0]);
  return b.build();
});

export function createFrog() {
  const group = new THREE.Group(); group.name = 'frog';
  const base = node(group); base.scale.setScalar(0.9);
  const skin = mat({ tag: 'frog' }), root = node(base), low = mesh(frogLow(), skin, true, true), chain = mesh(frogChain(), mat({ kind: 'metal' }));
  root.add(low, chain);
  const head = node(root, 0, MOUTH_Y, -1.5); head.add(mesh(frogTop(), skin, true, true));
  const mouth = node(base, 0, 2.35, 0.55);
  const sacG = geo('frog.sac', () => B().add(sph(1, 16, 12), 0xc7f08a).build()), sacs = [1, -1].map((s) => { const o = mesh(sacG, skin); o.position.set(s * 1.72, 2.02, 0.95); root.add(o); return o; });
  const lidG = geo('frog.lid', () => B().add(sph(1.14, 24, 7, 0, TAU, 0, PI / 2), 0x4db43f).add(tor(1.13, 0.05, 5, 24), 0x2f7d2b, null, [PI / 2, 0, 0]).build());
  const eyes = [1, -1].map((s) => {
    const k = node(head, 1.02 * s, 1.09, 1.95); k.scale.setScalar(0.6); k.rotation.y = s * 0.12;
    const iris = mesh(irisGeo(), mat(), false), top = mesh(lidG, skin, false), bot = mesh(lidG, skin, false);
    iris.rotation.order = 'YXZ'; top.rotation.order = bot.rotation.order = 'ZYX'; bot.scale.setScalar(0.965);
    k.add(mesh(eyeGeo(), mat({ tag: 'eye' }), true), iris, top, bot);
    return { s, k, iris, top, bot };
  });
  // 舌头：沿贝塞尔曲线每帧更新的小网格
  const TS = 12, TR = 9, tg = new THREE.BufferGeometry(), tp = new Float32Array((TS + 1) * TR * 3), tn = new Float32Array(tp.length), ti = [], tc = new Float32Array(tp.length);
  for (let i = 0; i <= TS; i++) for (let j = 0; j < TR; j++) { const e = encode(i > TS - 2 ? 0xff9fae : 0xf2566f, 1), o = (i * TR + j) * 3; tc[o] = e[0]; tc[o + 1] = e[1]; tc[o + 2] = e[2]; if (i < TS) { const a = i * TR + j, b = i * TR + (j + 1) % TR; ti.push(a, a + TR, b, b, a + TR, b + TR); } }
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('normal', new THREE.BufferAttribute(tn, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.setIndex(ti);
  const tongue = mesh(tg, mat({ side: THREE.DoubleSide, tag: 'tongue' })); tongue.frustumCulled = false; tongue.visible = false; base.add(tongue);
  const tip = mesh(geo('frog.tip', () => B().add(sph(0.46, 16, 12), 0xff8a9c, null, null, [1.1, 0.8, 1]).build()), mat()); tip.visible = false; base.add(tip);
  const rest = mesh(geo('frog.rest', () => B().add(warp(sph(1, 20, 12), (v) => { v.y *= 0.24; v.x *= 0.95 - 0.12 * v.z; v.z *= 1.05; v.y -= v.x * v.x * -0.06 + (abs(v.x) < 0.12 ? 0.03 : 0); }, 70), 0xf2667d).build()), mat()); rest.position.set(0, 1.98, 0.62); root.add(rest);

  let t = Math.random() * 10, open = 0, happy = 0, spit = 0, ex = 0, ey = 0, blink = 0, nb = 2, tk = 0, sac = 0, sq = 0, sqV = 0, lastSpit = 0;
  const T = new THREE.Vector3(0, 3, 4);
  function drawTongue(k) {
    const ax = 0, ay = 2.0, az = 0.35, bx = lerp(ax, T.x, k), by = lerp(ay, T.y, k), bz = lerp(az, T.z, k), len = hypot(bx - ax, by - ay, bz - az);
    const cx = (ax + bx) / 2 + sin(t * 30) * 0.05, cy = max(ay, by) * 0.5 + (ay + by) / 4 + 0.35 + len * 0.1, cz = lerp(az, bz, 0.42) + 0.25;
    for (let i = 0; i <= TS; i++) {
      const u = i / TS, w = 1 - u, x = w * w * ax + 2 * w * u * cx + u * u * bx, y = w * w * ay + 2 * w * u * cy + u * u * by, z = w * w * az + 2 * w * u * cz + u * u * bz;
      let dx = 2 * w * (cx - ax) + 2 * u * (bx - cx), dy = 2 * w * (cy - ay) + 2 * u * (by - cy), dz = 2 * w * (cz - az) + 2 * u * (bz - cz); const L = hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
      let sx = dz, sz = -dx; const S = hypot(sx, sz) || 1; sx /= S; sz /= S; if (S < 0.01) { sx = 1; sz = 0; }
      const ux = -sz * dy, uy = sz * dx - sx * dz, uz = sx * dy, r = 0.44 - 0.2 * u - 0.1 * sin(u * PI) * min(1, len * 0.12);
      for (let j = 0; j < TR; j++) { const a = j / TR * TAU, c = cos(a), n = sin(a) * 0.62, o = (i * TR + j) * 3, nx = sx * c + ux * n, ny = uy * n, nz = sz * c + uz * n; tp[o] = x + nx * r; tp[o + 1] = y + ny * r; tp[o + 2] = z + nz * r; tn[o] = nx; tn[o + 1] = ny; tn[o + 2] = nz; }
    }
    tg.attributes.position.needsUpdate = tg.attributes.normal.needsUpdate = true;
    tip.position.set(bx, by, bz);
  }
  const NONE = {};
  function update(dt, s) {
    s = s || NONE; dt = clamp(num(dt, 0.016), 0.0001, 0.05); t += dt;
    const sp = clamp(num(s.spit), 0, 1), hp = clamp(num(s.happy), 0, 1);
    happy = damp(happy, hp, 10, dt); spit = damp(spit, sp, sp > spit ? 30 : 9, dt);
    if (sp > lastSpit + 0.2) sqV -= 7; lastSpit = sp;
    const out = s.tongue ? 1 : 0;
    open = damp(open, max(clamp(num(s.mouthOpen), 0, 1), out * 0.75, spit * 0.42), 16, dt);
    // 身体：呼吸、开心蹦、吐人后坐
    sqV += (-sq * 170 - sqV * 9) * dt; sq += sqV * dt;
    const br = sin(t * 1.9) * 0.012, hop = abs(sin(t * 9)) * happy, y = 1 + br + sq * 0.22 + (hop - 0.4 * happy) * 0.09;
    root.scale.set(1 / sqrt(max(0.5, y)), y, 1 / sqrt(max(0.5, y))); root.position.y = hop * 0.16;
    root.rotation.x = -spit * 0.12 - open * 0.05; root.rotation.z = sin(t * 9) * happy * 0.045;
    head.rotation.x = -open * 62 * DEG - (happy > 0.3 ? abs(sin(t * 18)) * happy * 0.1 : 0);
    // 声囊：平时呱呱鼓，开心/吐人时鼓爆
    const rb = max(0, sin(t * 0.7) - 0.86) * 7 * abs(sin(t * 14)); sac = damp(sac, max(happy * (0.6 + 0.4 * sin(t * 18)), spit, rb), 20, dt);
    for (const o of sacs) o.scale.setScalar(0.16 + sac * 0.66);
    // 眼睛
    let gx = 0, gy = -0.1;
    if (s.lookAt) { _v.set(num(s.lookAt.x), num(s.lookAt.y), num(s.lookAt.z)); head.worldToLocal(_v); _v.y -= 1.09; _v.z -= 1.95; gx = atan2(_v.x, max(0.5, _v.z)); gy = atan2(_v.y, hypot(_v.x, _v.z)); if (_v.z < 0) gx = sign(_v.x || 1) * 0.7; }
    ex = damp(ex, clamp(gx, -0.65, 0.65), 12, dt); ey = damp(ey, clamp(gy, -0.5, 0.6), 12, dt);
    nb -= dt; if (nb < 0) { blink = 1; nb = 1.5 + Math.random() * 4; } blink = max(0, blink - dt * 5);
    const bl = smooth(blink > 0.5 ? (1 - blink) * 2 : blink * 2), wide = smooth(open * 1.4) * (1 - happy);
    for (const e of eyes) {
      setPupil(e.iris, ex - e.s * 0.1, ey, 0.58 + wide * 0.08);
      e.top.rotation.set(-lerp(lerp(20 + wide * 46, 62, happy), -24, bl) * DEG, 0, e.s * (6 - 10 * happy) * DEG);
      e.bot.rotation.set(lerp(lerp(-62, 18, happy), -24, bl) * DEG, 0, PI);
      e.k.scale.setScalar(0.6 * (1 + wide * 0.1 + spit * 0.08));
    }
    if (s.tongue) { T.set(num(s.tongue.x), num(s.tongue.y), num(s.tongue.z)); base.worldToLocal(T); }
    tk = out ? min(1, tk + dt * 14) : max(0, tk - dt * 9);
    const vis = tk > 0.01; tongue.visible = tip.visible = vis; rest.visible = !vis;
    if (vis) drawTongue(tk);
  }
  update(0.016, null);
  return { group, mouth, update };
}

// ════════════════════════════════════════════════════════════
//  地鼠
// ════════════════════════════════════════════════════════════
const moleHole = () => geo('mole.hole', () => { const b = B(), R = rnd(17);
  const g = new THREE.LatheGeometry([[1.25, -0.12], [0.95, 0.12], [0.72, 0.27], [0.4, 0.33], [0, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mm = new Map();
  b.add(warp(g, (v) => { const k = round(v.x * 50) + '_' + round(v.z * 50); if (!mm.has(k)) mm.set(k, [R(), R()]); const [p, q] = mm.get(k); v.x *= 0.9 + p * 0.2; v.z *= 0.9 + p * 0.2; v.y += (q - 0.5) * 0.09; }, 30), soilCol);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + R(), d = 0.7 + R() * 0.45; b.add(lump(0.09 + R() * 0.1, 0, i + 70, 0.2), i % 3 ? 0x74492a : 0x9b9690, [sin(a) * d, 0.3 - d * 0.16, cos(a) * d]); } return b.build(); });
const capeGeo = () => geo('mole.cape', () => { const b = B(), g = new THREE.CylinderGeometry(0.72, 1.12, 1.3, 26, 5, true, PI * 0.42, PI * 1.16);
  b.add(warp(g, (v) => { const k = (0.65 - v.y) / 1.3, a = atan2(v.x, v.z); const w = 1 + sin(a * 9) * 0.05 * k; v.x *= w; v.z *= w * 0.92; v.z -= k * k * 0.12; }, 80), (x, y) => (y < 0.3 ? 0xfff3e0 : 0xe2304a), [0, 0.84, -0.02]);
  b.add(tor(0.62, 0.12, 7, 26), 0xfff3e0, [0, 1.42, 0], [PI / 2, 0, 0], [1.04, 0.95, 0.95]); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; b.add(sph(0.035, 6, 4), INK, [sin(a) * 0.755, 1.45, cos(a) * 0.69]); } return b.add(sph(0.11, 10, 8), GOLD, [0, 1.36, 0.7]).build(); });
export function createMole(isKing) {
  const king = !!isKing, group = new THREE.Group(), K = king ? 1.5 : 0.7, H = 2.15 * K; group.name = king ? 'mole_king' : 'mole';
  const m = mat(), hole = mesh(moleHole(), mat({ kind: 'matte' }), true, true); hole.scale.setScalar(king ? 1.75 : 0.85); group.add(hole);
  const rise = node(group), sq = node(rise), body = node(sq); body.scale.setScalar(K);
  body.add(mesh(geo('mole.body' + (king ? 1 : 0), () => { const b = moleBody(B(), king);
    b.add(sph(1, 22, 9), INK, [0, 1.62, 0.02], null, [0.6, 0.17, 0.55]);                          // 强盗眼罩
    if (!king) b.add(rbox(0.26, 0.1, 0.05, 0.02), INK, [0.3, 1.62, -0.5], [0, 0.2, 0.5]).add(rbox(0.26, 0.1, 0.05, 0.02), INK, [0.34, 1.52, -0.48], [0, 0.2, -0.4]);
    else b.pair(rbox(0.3, 0.09, 0.08, 0.035), INK, [0.22, 1.87, 0.44], [-0.3, 0.2, 0.38]).pair(rbox(0.12, 0.05, 0.05, 0.015), INK, [0.17, 1.24, 0.8]);
    return b.build(); }), m, true, true));
  if (king) { body.add(mesh(capeGeo(), mat({ side: THREE.DoubleSide }))); const c = mesh(geo('hat.crown', () => crownBuild(1).build()), mat({ kind: 'metal' })); c.position.set(0, 1.93, -0.02); c.scale.setScalar(0.92); c.rotation.z = -0.1; body.add(c); }
  const eyes = [1, -1].map((s) => { const k = node(body, s * 0.21, 1.63, 0.43); k.scale.setScalar(0.19); k.rotation.y = s * 0.12; const p = mesh(pupilGeo(), m, false), q = mesh(spiralGeo(), mat({ kind: 'matte', side: THREE.DoubleSide }), false), l = mesh(geo('mole.lid', () => B().add(sph(1.1, 16, 5, 0, TAU, 0, PI / 2), INK).build()), m, false); l.rotation.order = 'ZYX'; p.rotation.order = 'YXZ'; k.add(mesh(eyeGeo(), mat({ tag: 'eye' }), false), p, q, l); return { s, p, q, l }; });
  const paws = [1, -1].map((s) => { const a = mesh(pawGeo(king), m); a.position.set(s * 0.6, 0.95, 0.2); body.add(a); return a; });
  const stars = mesh(orbitStars(), mat({ kind: 'glow' }), false); stars.position.y = king ? 2.0 : 1.95; stars.visible = false; body.add(stars);
  let t = Math.random() * 10, up = -1, hit = 0, carry = 0, st = 0;
  const NONE = {};
  return { group, update(dt, s) {
    s = s || NONE; dt = clamp(num(dt, 0.016), 0.0001, 0.05); t += dt;
    const u = clamp(num(s.up), 0, 1); up = up < 0 ? u : damp(up, u, 22, dt);
    hit = max(num(s.hit), damp(hit, 0, 6, dt)); carry = damp(carry, s.carrying ? 1 : 0, 14, dt); st = damp(st, s.stunned ? 1 : 0, 14, dt);
    const dizzy = !!s.stunned, k = smooth(up);
    rise.position.y = (up - 1) * H - (1 - k) * 0.1; rise.visible = up > 0.02;
    hole.scale.y = (king ? 1.75 : 0.85) * (1 - 0.35 * k + (up < 0.5 ? sin(t * 14) * 0.07 : 0)); hole.rotation.y = up < 0.3 ? sin(t * 18) * 0.05 : hole.rotation.y;
    const q = 1 - hit * 0.45 + sin(t * (dizzy ? 3 : 8)) * 0.03; sq.scale.set(1 / sqrt(q), q, 1 / sqrt(q));
    sq.rotation.z = sin(t * 2.6) * 0.16 * st + sin(t * 40) * hit * 0.08; sq.rotation.x = sin(t * 2.1) * 0.08 * st + carry * sin(t * 12) * 0.04;
    for (const e of eyes) { e.p.visible = !dizzy; e.q.visible = dizzy; e.q.rotation.z = -t * 6 * e.s; const a = sin(t * 1.3) > 0.3 ? 0.35 : sin(t * 1.3) < -0.5 ? -0.35 : 0; if (!dizzy) setPupil(e.p, a - e.s * 0.1, king ? -0.1 : 0.05, king ? 0.42 : 0.55); e.l.rotation.set(-(dizzy ? 60 : king ? 24 : 34) * DEG, 0, e.s * (dizzy ? 0 : king ? 26 : 16) * DEG); }
    for (let i = 0; i < 2; i++) { const a = paws[i], sd = i ? -1 : 1, dig = up < 0.85 && !dizzy ? 1 : 0;
      a.rotation.z = -sd * lerp(lerp(0.75, 0.2 + sin(t * 9 + i) * 0.15, dig), 0.12, carry) - sd * st * 0.7; a.rotation.x = lerp(lerp(0.6 + sin(t * 5 + i * 2) * 0.12, sin(t * 22 + i * PI) * 0.7, dig), 0, carry) * (1 - st) + st * 0.3;
      a.position.y = lerp(0.95, 1.5, carry); a.scale.set(1, 1 + carry * 0.5, 1); a.position.x = sd * lerp(0.6, 0.56, carry); }
    stars.visible = dizzy; if (dizzy) { stars.rotation.y = t * 3.4; stars.scale.setScalar(st * (king ? 1.1 : 1)); }
  } };
}

// ════════════════════════════════════════════════════════════
//  商店 / 许愿井 / 鱼钩 / 喷气孔
// ════════════════════════════════════════════════════════════
const wrench = (s) => { const g = new THREE.Shape(); g.moveTo(-0.13, -0.8); g.absarc(0, -0.95, 0.26, PI * 0.72, PI * 2.28, false); g.lineTo(0.13, 0.62); g.absarc(0, 0.95, 0.4, -PI * 0.36, PI * 0.36, false); g.lineTo(0.16, 0.92); g.lineTo(-0.16, 0.92); g.lineTo(-0.19, 1.3); g.absarc(0, 0.95, 0.4, PI * 0.64, PI * 1.36, false); g.closePath(); const h = new THREE.Path(); h.absarc(0, -0.95, 0.11, 0, TAU, true); g.holes.push(h); return slab(g, 0.22, 0.05, 6).rotateY(PI / 2).scale(s, s, s); };
export function createShop() {
  const group = new THREE.Group(); group.name = 'shop';
  group.add(mesh(geo('shop.pad', () => { const b = B().add(new THREE.CircleGeometry(2.62, 40).rotateX(-PI / 2), 0x8a93a0, [0, 0.045, 0]).add(lathe([[3.2, -0.5], [3.2, 0.03], [3.14, 0.07], [2.6, 0.07], [2.6, 0]], 48, 40), (x, y, z) => 0x2a2622);
    for (let i = 0; i < 20; i++) { const g = new THREE.RingGeometry(2.64, 3.12, 3, 1, i / 20 * TAU, TAU / 40).rotateX(-PI / 2); b.add(warp(g, (v) => { const r = hypot(v.x, v.z), a = atan2(v.x, v.z) + (r - 2.88) * 0.32; v.x = sin(a) * r; v.z = cos(a) * r; }, 0), 0xffc21f, [0, 0.082, 0]); }
    // 停车箭头
    const ar = poly([[-0.9, 0.28], [0.1, 0.28], [0.1, 0.72], [1.1, 0], [0.1, -0.72], [0.1, -0.28], [-0.9, -0.28]]); b.add(new THREE.ShapeGeometry(ar).rotateX(-PI / 2).rotateY(PI / 2), 0xffffff, [0, 0.055, 0.1]);
    return b.build(); }), mat({ kind: 'matte' }), false, true));
  const stall = node(group, 0, 0, -4.35);
  stall.add(mesh(geo('shop.stall', () => { const b = B(), WD = 0xc98d4e, WD2 = 0xa86e38;
    b.add(rbox(4.6, 0.2, 2.1, 0.06), WD2, [0, 0.06, -0.1]);
    for (let i = 0; i < 9; i++) b.add(rbox(0.47, 0.95, 0.12, 0.04), i % 2 ? WD : 0xd89c5b, [-1.92 + i * 0.48, 0.62, 0.72]);
    b.add(rbox(4.5, 0.14, 0.72, 0.05), 0xe7b172, [0, 1.16, 0.62]);
    for (const x of [-2.1, 2.1]) { b.add(rbox(0.17, 3.1, 0.17, 0.05), WD2, [x, 1.6, 0.86]).add(rbox(0.17, 3.5, 0.17, 0.05), WD2, [x, 1.8, -0.9]); }
    b.add(rbox(4.2, 2.3, 0.1, 0.04), 0x8a5a34, [0, 1.6, -0.92]).add(rbox(3.7, 0.09, 0.42, 0.03), 0xe7b172, [0, 1.95, -0.7]).add(rbox(3.7, 0.09, 0.42, 0.03), 0xe7b172, [0, 2.55, -0.7]);
    // 雨棚（红白条 + 荷叶边）
    for (let i = 0; i < 10; i++) { const c = i % 2 ? 0xfff6e6 : 0xf2493d, x = -2.25 + i * 0.5; b.add(rbox(0.5, 0.1, 2.5, 0.03), c, [x, 3.27, 0.22], [0.26, 0, 0]).add(cyl(0.25, 0.25, 0.09, 12), c, [x, 2.9, 1.44], [PI / 2, 0, 0], [1, 1, 1.15]); }
    // 货架杂物
    for (let i = 0; i < 5; i++) b.add(cyl(0.13, 0.13, 0.32, 10), [0xff5a4e, 0x2fa8ff, 0x3ccf6d, 0xffd23a, 0xff7ad1][i], [-1.5 + i * 0.36, 2.16, -0.68]).add(cyl(0.05, 0.05, 0.08, 8), WHITE, [-1.5 + i * 0.36, 2.35, -0.68]);
    b.add(drum(0.26, 0.16, 0.05, 16), INK, [0.75, 2.24, -0.68], [PI / 2, 0, 0]).add(drum(0.14, 0.18, 0.03, 12), CREAM, [0.75, 2.24, -0.68], [PI / 2, 0, 0]).add(rbox(0.5, 0.34, 0.34, 0.05), 0x3ccf6d, [1.4, 2.17, -0.68]).add(rbox(0.7, 0.3, 0.3, 0.05), 0x9a6bff, [-1.1, 2.75, -0.68]).add(rbox(0.44, 0.4, 0.3, 0.05), 0xffb800, [-0.2, 2.8, -0.68]).add(sph(0.2, 12, 8), 0xff8a1f, [0.8, 2.8, -0.68]);
    // 扳手招牌
    b.add(rbox(3.3, 0.95, 0.16, 0.07), 0x2f5570, [0, 4.12, 0.1]).add(rbox(3.5, 0.12, 0.24, 0.05), 0xffc21f, [0, 4.6, 0.1]).add(rbox(3.5, 0.12, 0.24, 0.05), 0xffc21f, [0, 3.64, 0.1]).pair(rbox(0.12, 1.05, 0.24, 0.05), 0xffc21f, [1.7, 4.12, 0.1]);
    b.add(wrench(0.72), 0xe4e9ee, [1.18, 4.15, 0.26], [0, 0, -0.75]).add(wrench(0.72), 0xffb800, [1.18, 4.15, 0.38], [0, 0, 0.75]);
    for (let i = 0; i < 9; i++) { const x = -2.0 + i * 0.5; b.add(sph(0.09, 8, 6), [0xffe14a, 0xff7ad1, 0x7fe3ff][i % 3], [x, 2.66 - sin(i / 8 * PI) * 0.16 + 0.1, 1.2]); }
    b.add(tube(Array.from({ length: 9 }, (_, i) => [-2.0 + i * 0.5, 2.84 - sin(i / 8 * PI) * 0.16, 1.2]), 0.02, 16, 4), INK);
    // 炸药箱、油桶、轮胎
    b.add(rbox(0.95, 0.6, 0.7, 0.05), 0xd89c5b, [-2.95, 0.32, 0.65], [0, 0.25, 0]); for (let i = 0; i < 6; i++) b.add(cyl(0.09, 0.09, 0.5, 9), 0xf2392e, [-3.2 + (i % 3) * 0.24, 0.72, 0.52 + floor(i / 3) * 0.26]).add(cyl(0.015, 0.015, 0.16, 4), CREAM, [-3.2 + (i % 3) * 0.24, 1.03, 0.52 + floor(i / 3) * 0.26], [0, 0, 0.3]);
    b.add(drum(0.4, 1.0, 0.06, 18), 0x2fa8ff, [-3.1, 0.5, -0.55]).add(tor(0.4, 0.035, 5, 20), 0x1f86d6, [-3.1, 0.72, -0.55], [PI / 2, 0, 0]).add(tor(0.4, 0.035, 5, 20), 0x1f86d6, [-3.1, 0.3, -0.55], [PI / 2, 0, 0]).add(cyl(0.08, 0.08, 0.05, 8), INK, [-3.0, 1.02, -0.4]);
    // 老板：红色工具箱
    b.add(rbox(0.9, 0.36, 0.5, 0.06), 0xf2392e, [-1.05, 1.42, 0.6], [0, 0.18, 0]).add(rbox(0.94, 0.26, 0.54, 0.08), 0xff5a4e, [-1.09, 1.76, 0.5], [-0.32, 0.18, 0]).add(rbox(0.72, 0.05, 0.4, 0.02), 0x5a1a16, [-1.05, 1.6, 0.6], [0, 0.18, 0]).add(tor(0.2, 0.035, 6, 14, PI), LSTEEL, [-1.12, 1.88, 0.42], [-0.32, 0.18, 0]).add(rbox(0.34, 0.05, 0.3, 0.02), 0xff8fa3, [-1.0, 1.6, 0.82], [0.25, 0.18, 0]);
    addEye(b, -1.24, 1.98, 0.66, 0.16, 0.1, -0.1, 0.5, 0xd92c22, 26); addEye(b, -0.84, 1.98, 0.59, 0.16, 0.1, -0.1, 0.5, 0xd92c22, 26);
    // 扭蛋机
    b.add(rbox(0.9, 1.0, 0.8, 0.12), 0xff5f8a, [2.95, 0.5, 0.5]).add(rbox(0.96, 0.12, 0.86, 0.05), CREAM, [2.95, 1.03, 0.5]).add(drum(0.19, 0.12, 0.03, 14), CREAM, [2.95, 0.66, 0.93], [PI / 2, 0, 0]).add(rbox(0.3, 0.08, 0.08, 0.03), 0xffc21f, [2.95, 0.66, 1.0], [0, 0, 0.5]).add(rbox(0.4, 0.22, 0.06, 0.03), INK, [2.95, 0.28, 0.9]).add(sph(0.35, 14, 6, 0, TAU, 0, PI / 2), 0xff5f8a, [2.95, 2.02, 0.5], null, [1, 0.5, 1]).add(sph(0.08, 8, 6), 0xffc21f, [2.95, 2.23, 0.5]);
    const cs = [0xffd23a, 0x3ccf6d, 0x2fa8ff, 0xff8a1f, 0x9a6bff, 0xffffff], R = rnd(3); for (let i = 0; i < 16; i++) { const a = R() * TAU, r = sqrt(R()) * 0.36; b.add(sph(0.14, 9, 6), cs[i % 6], [2.95 + sin(a) * r, 1.24 + floor(i / 8) * 0.2 + R() * 0.06, 0.5 + cos(a) * r]); }
    return b.build({ ao: (x, y, z) => lerp(0.8, 1, smooth(y / 1.2)) * (z < -0.4 && y > 1.2 && y < 3 ? 0.8 : 1) }); }), mat(), true, true));
  const sign = mesh(geo('shop.sign', () => B().add(new THREE.PlaneGeometry(2.1, 0.7), WHITE).build({ uv: true })), mat({ map: canvasTex('shopsign', 512, 170, (c, w, h) => { c.fillStyle = '#2f5570'; c.fillRect(0, 0, w, h); c.font = '900 104px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = '#1d1a16'; c.strokeText('升级小铺', w / 2, h / 2 + 6, w - 24); c.fillStyle = '#ffd23a'; c.fillText('升级小铺', w / 2, h / 2 + 6, w - 24); }) }), false);
  sign.position.set(-0.52, 4.12, 0.19); stall.add(sign);
  const dome = mesh(geo('shop.dome', () => B().add(sph(0.55, 20, 14), 0xd6f4ff, [2.95, 1.58, 0.5]).build()), mat({ kind: 'glass', op: 0.16 }), false); dome.renderOrder = 1; stall.add(dome);
  return group;
}

export function createWell() {
  const group = new THREE.Group(); group.name = 'well';
  group.add(mesh(geo('well.stone', () => { const b = B(), R = rnd(8), cs = [0x8b86a3, 0x9c96b5, 0x7b7694, 0xa7a2bd];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 11; i++) { const a = (i + k * 0.5) / 11 * TAU + (R() - 0.5) * 0.05, r = 1.34 - k * 0.03; b.add(rbox(0.78 + R() * 0.06, 0.5, 0.46 + R() * 0.08, 0.11), cs[floor(R() * 4)], [sin(a) * r, 0.22 + k * 0.47, cos(a) * r], [(R() - 0.5) * 0.06, a, (R() - 0.5) * 0.08]); }
    b.add(cyl(1.18, 1.18, 1.5, 22, true), 0x2a1c48, [0, 0.7, 0]).add(tor(1.33, 0.13, 7, 30), 0x6a5fa8, [0, 1.46, 0], [PI / 2, 0, 0], [1, 1, 0.8]);
    // 紫水晶
    const cr = (x, z, h, r, tx, tz) => b.add(cyl(r * 0.85, r, h, 6), 0xb06bff, [x, h / 2 - 0.05, z], [tx, 0.3, tz]).add(cone(r * 0.85, r * 1.7, 6), 0xd9a8ff, [x - sin(tz) * (h / 2 + r * 0.8), h / 2 - 0.05 + cos(tz) * (h / 2 + r * 0.82) * cos(tx), z + sin(tx) * (h / 2 + r * 0.8)], [tx, 0.3, tz]);
    for (const [a, h, r] of [[0.7, 0.9, 0.16], [0.95, 0.55, 0.12], [2.9, 0.75, 0.15], [4.3, 1.0, 0.17], [4.55, 0.6, 0.13], [5.6, 0.5, 0.11]]) cr(sin(a) * 1.72, cos(a) * 1.72, h, r, cos(a) * 0.3, -sin(a) * 0.3);
    addEye(b, -0.3, 0.86, 1.52, 0.2, 0, 0.3, 0.55, 0x7b7694, 20); addEye(b, 0.3, 0.86, 1.52, 0.2, 0, 0.3, 0.55, 0x7b7694, 20);
    b.add(tube([[-0.32, 0.5, 1.5], [-0.1, 0.4, 1.58], [0.15, 0.41, 1.58], [0.36, 0.56, 1.5]], 0.045, 8, 6), 0x3a2f5e);
    return b.build({ ao: (x, y) => lerp(0.75, 1, smooth(y)) }); }), mat({ side: THREE.DoubleSide }), true, true));
  const tex = canvasTex('swirl', 256, 256, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); g.addColorStop(0, '#fff2ff'); g.addColorStop(0.25, '#d58bff'); g.addColorStop(0.7, '#7a2fe0'); g.addColorStop(1, '#3b1590'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.lineCap = 'round';
    for (let k = 0; k < 5; k++) for (let i = 0; i < 44; i++) { const a = k / 5 * TAU + i * 0.085, r = i * 3; c.fillStyle = 'rgba(255,225,255,' + (0.5 - i * 0.01) + ')'; c.beginPath(); c.arc(w / 2 + cos(a) * r, h / 2 + sin(a) * r, 3 + i * 0.2, 0, TAU); c.fill(); } });
  const disc = mesh(geo('well.disc', () => B().add(new THREE.CircleGeometry(1.2, 30).rotateX(-PI / 2), WHITE).build({ uv: true })), mat({ kind: 'glow', map: tex }), false); disc.position.y = 1.3; group.add(disc);
  const beam = mesh(geo('well.beam', () => { const g = new THREE.CylinderGeometry(1.4, 1.12, 1, 30, 6, true), a = g.attributes.position, c = new Float32Array(a.count * 4); for (let i = 0; i < a.count; i++) { const k = 0.5 - a.getY(i); c.set([0.62 + k * 0.3, 0.3 + k * 0.35, 1, k * k * 0.8], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g; }),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), false); beam.renderOrder = 2; group.add(beam);
  const orb = node(group, 0, 1.75, 0), q = mesh(geo('well.runes', () => { const b = B(), st = starGeo(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.add(st, i % 2 ? 0xffe9ff : 0xc58bff, [sin(a) * 0.95, sin(i * 1.9) * 0.22, cos(a) * 0.95], [0, a, 0], 0.09 + (i % 3) * 0.035); } return b.build(); }), mat({ kind: 'glow' }), false); orb.add(q);
  let t = 0, busy = 0;
  const upd = (dt, s) => { dt = clamp(num(dt, 0.016), 0, 0.05); t += dt * (1 + busy * 5); busy = damp(busy, clamp(num(s && s.busy), 0, 1), 6, dt);
    disc.rotation.y = -t * 0.9; disc.position.y = 1.3 + sin(t * 2) * 0.03 + busy * 0.1; disc.scale.setScalar(1 + sin(t * 9) * 0.02 * busy);
    beam.scale.set(1, 0.9 + busy * 2.4 + sin(t * 3) * 0.08, 1); beam.position.y = 1.3 + beam.scale.y / 2; beam.material.opacity = 0.45 + busy * 0.55;
    orb.rotation.y = t * 0.7; orb.position.y = 1.72 + sin(t * 1.4) * 0.08 + busy * 0.5; q.scale.setScalar(1 + busy * 0.5); group.children[0].rotation.z = sin(t * 11) * 0.012 * busy; };
  upd(0, null);
  return { group, update: upd };
}

export function createHook() {
  const group = new THREE.Group(); group.name = 'hook';
  const root = node(group);
  const rust = (x, y, z) => { const n = sin(x * 5 + y * 3) * sin(y * 4.3 - z * 6) + hash3(round(x * 9), round(y * 9), round(z * 9)) * 0.5; return n > 0.55 ? 0xc96a2e : n > 0.15 ? 0xa04e24 : n < -0.45 ? 0x6b6470 : 0x7d3f22; };
  root.add(mesh(geo('hook.main', () => { const b = B();
    // 圆环（高出地面约 2.5 米）+ 钩身 + 弯钩 + 倒刺
    b.add(tor(0.86, 0.3, 12, 30), rust, [0, 1.32, 0]).add(drum(0.56, 0.5, 0.12, 16), rust, [0, 0.16, 0]).add(tor(0.55, 0.12, 7, 18), 0x5d3a26, [0, -0.1, 0], [PI / 2, 0, 0]);
    b.add(tube([[0, 0.3, 0], [0.04, -1.5, 0], [0, -3.4, 0], [0, -5.2, 0], [0.15, -7.0, 0], [0.95, -8.35, 0], [2.2, -8.75, 0], [3.35, -8.1, 0], [3.85, -6.8, 0], [3.9, -5.7, 0]], (k) => 0.42 + 0.1 * sin(k * PI) - max(0, k - 0.9) * 2.4, 46, 14), rust);
    b.add(cone(0.34, 1.1, 12), rust, [3.9, -5.15, 0]).add(cone(0.26, 1.15, 8), rust, [3.42, -5.95, 0], [0, 0, 0.62]);
    for (let i = 0; i < 26; i++) { const y = -0.5 - i * 0.26, a = i * 2.4; b.add(sph(0.09 + hash3(i, 1, 1) * 0.09, 7, 5), 0x5a2d1a, [sin(a) * 0.4, y, cos(a) * 0.4], null, [1, 1.2, 0.6]); }
    return b.build(); }), mat(), true, true));
  // 断掉的渔线
  root.add(mesh(geo('hook.rope', () => { const b = B(), c = (x, y, z) => (floor((y * 7 + x * 5 + z * 5) + 100) % 2 ? 0xe9dcb8 : 0xcbb584); b.add(tor(0.36, 0.09, 7, 14), c, [0.1, 2.12, 0], [0, PI / 2, 0], [1, 1, 1.2]).add(tor(0.36, 0.09, 7, 14), c, [-0.08, 2.12, 0], [0.2, PI / 2 + 0.2, 0]); b.add(tube([[0.1, 2.42, 0.1], [0.5, 2.6, 0.3], [0.95, 2.2, 0.55], [1.15, 1.3, 0.7], [1.3, 0.4, 0.8], [1.75, 0.1, 1.0], [2.3, 0.12, 0.8]], 0.09, 26, 7), c); for (let i = 0; i < 5; i++) b.add(cone(0.03, 0.4, 4), 0xe9dcb8, [2.45, 0.12 + (i % 2) * 0.05, 0.78 + (i - 2) * 0.05], [0, 0, -PI / 2 + (i - 2) * 0.2]); return b.build(); }), mat({ kind: 'matte' })));
  const dirt = mesh(geo('hook.dirt', () => { const b = B(), R = rnd(12); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + R() * 0.3, d = 0.75 + R() * 0.35; b.add(lump(0.3 + R() * 0.24, 0, i + 90, 0.2, [1, 0.75, 1]), i % 4 === 1 ? 0x6cb04a : i % 5 === 2 ? 0x9b9690 : 0x8a5a34, [sin(a) * d, 0.02, cos(a) * d]); } return b.build(); }), mat({ kind: 'matte' }), true, true); group.add(dirt);
  let t = 0, st = 0, rv = 0;
  return { group, update(dt, s) { dt = clamp(num(dt, 0.016), 0, 0.05); t += dt; s = s || {}; rv = damp(rv, clamp(num(s.reveal), 0, 1), 5, dt); st = damp(st, clamp(num(s.strain), 0, 1), 9, dt);
    root.rotation.z = sin(t * 23) * 0.012 * st + sin(t * 5.3) * 0.045 * st; root.rotation.x = cos(t * 19) * 0.012 * st + sin(t * 4.1) * 0.035 * st; root.position.y = st * (0.18 + 0.05 * sin(t * 13));
    const k = 1 - rv * 0.92; dirt.scale.set(1 + rv * 0.35, max(0.02, k), 1 + rv * 0.35); dirt.position.y = -rv * 0.25; dirt.visible = rv < 0.98; } };
}

export function createBlowhole() {
  const group = new THREE.Group(); group.name = 'blowhole';
  // 剖面：[半径, 高, 张开权重, 喷起权重]
  const N = 44, PR = [[3.1, -0.35, 0, 0], [2.95, 0.05, 0, 0.02], [2.6, 0.34, 0.05, 0.1], [2.2, 0.62, 0.2, 0.35], [1.8, 0.92, 0.5, 0.7], [1.45, 1.06, 0.85, 1], [1.12, 0.98, 1, 1], [0.92, 0.66, 1, 0.9], [0.84, 0.1, 0.95, 0.5], [0.8, -0.7, 0.8, 0.2], [0.7, -1.7, 0.4, 0]], M = PR.length;
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * M * 3), col = new Float32Array(pos.length), idx = [], cs = [0x5b6b7a, 0x667787, 0x73869a, 0x7e92a6, 0x8b9fb2, 0x9aaabb, 0xb58f9f, 0x9c5a6d, 0x6b2f42, 0x3a1622, 0x16080d];
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const gr = i % 4 === 0 ? 0.74 : i % 4 === 2 ? 1.06 : 0.95, e = encode(cs[j], j < 7 ? gr : 1), o = (j * N + i) * 3; col[o] = e[0]; col[o + 1] = e[1]; col[o + 2] = e[2]; if (j < M - 1) { const a = j * N + i, b = j * N + (i + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const o = mesh(g, mat({ tag: 'blow' }), true, true); o.frustumCulled = false; group.add(o);
  // 藤壶
  group.add(mesh(geo('blow.barn', () => { const b = B(), R = rnd(6); for (let i = 0; i < 14; i++) { const a = R() * TAU, r = 2.35 + R() * 0.5, y = lerp(0.5, 0.08, (r - 2.35) / 0.5), k = 0.6 + R() * 0.7; b.add(lathe([[0.17, 0], [0.09, 0.16], [0.06, 0.16], [0.05, 0.08]], 8, 40), 0xf0ead8, [sin(a) * r, y, cos(a) * r], [cos(a) * 0.45, 0, -sin(a) * 0.45], k); } return b.build(); }), mat({ side: THREE.DoubleSide }), true, true));
  const CS = Array.from({ length: N }, (_, i) => cos(i / N * TAU)), SN = Array.from({ length: N }, (_, i) => sin(i / N * TAU)), WR = Array.from({ length: N }, (_, i) => (i % 4 === 0 ? -1 : i % 4 === 2 ? 0.7 : 0) + sin(i * 1.3) * 0.25);
  let t = Math.random() * 6, inh = 0, blw = 0;
  function update(dt, s) { dt = clamp(num(dt, 0.016), 0, 0.05); t += dt; s = s || {}; inh = damp(inh, clamp(num(s.inhale), 0, 1), 6, dt); blw = damp(blw, clamp(num(s.blow), 0, 1), 18, dt);
    const br = sin(t * 1.3) * 0.5 + 0.5, op = -0.32 + br * 0.2 + inh * 0.62 + blw * 0.8 + sin(t * 26) * 0.05 * max(inh * inh, blw), up = br * 0.1 + inh * -0.22 + blw * (0.75 + sin(t * 34) * 0.08);
    for (let j = 0; j < M; j++) { const [r, y, wo, wu] = PR[j], w = j < 8 ? 0.075 * sin((j + 1) / 8 * PI) * (1 - 0.5 * inh) : 0.03; for (let i = 0; i < N; i++) { const k = (j * N + i) * 3, q = r + op * wo + WR[i] * w * (0.6 + r * 0.3); pos[k] = SN[i] * q * 1.0; pos[k + 1] = y + up * wu + WR[i] * w * 0.5; pos[k + 2] = CS[i] * q * (1 - 0.1 * wo * (1 - inh)); } }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
  update(0, null);
  return { group, update };
}

// ════════════════════════════════════════════════════════════
//  炸药、海鸥、花草树石
// ════════════════════════════════════════════════════════════
const FUSE = [[0, 0.62, 0], [0.02, 0.76, 0.02], [0.14, 0.86, 0.02], [0.2, 0.98, -0.04], [0.12, 1.08, -0.02]];
export function createDynamite() {
  const group = new THREE.Group(); group.name = 'dynamite'; const root = node(group);
  const mk = (hot) => geo('dyn' + hot, () => { const b = B(), c = hot ? 0xffe9d8 : 0xf2392e;
    for (const [x, z] of [[-0.14, 0.05], [0.14, 0.05], [0, -0.17], [0, 0.16]]) b.add(drum(0.135, 0.6, 0.03, 14), c, [x, 0.3, z]).add(cyl(0.09, 0.09, 0.02, 10), 0xffd9a8, [x, 0.605, z]);
    b.add(drum(0.3, 0.09, 0.02, 18), INK, [0, 0.12, 0]).add(drum(0.3, 0.07, 0.02, 18), INK, [0, 0.52, 0]);
    addEye(b, -0.105, 0.36, 0.27, 0.095, 0.15, 0.25, 0.42); addEye(b, 0.105, 0.36, 0.27, 0.095, -0.15, 0.25, 0.42);
    return b.add(sph(0.05, 8, 6), 0x5a0f12, [0, 0.235, 0.3], null, [1, 0.8, 0.5]).build(); });
  const cold = mesh(mk(0), mat()), hot = mesh(mk(1), mat({ kind: 'glow' }), false); hot.visible = false; root.add(cold, hot);
  const src = geo('dyn.fuse', () => B().add(tube(FUSE, 0.028, 22, 8), 0xe9dcb8).build()), fg = new THREE.BufferGeometry(); // 共享顶点，各自的绘制范围
  for (const k of ['position', 'normal', 'color']) fg.setAttribute(k, src.attributes[k]); fg.setIndex(src.index); fg.boundingSphere = src.boundingSphere;
  root.add(mesh(fg, mat(), false));
  const spark = mesh(geo('dyn.spark', () => B().add(starGeo(), 0xfff3b0).add(starGeo(), 0xffa62b, null, [0, 0, 0.6], 0.75).add(sph(0.3, 8, 6), 0xffffff).build()), mat({ kind: 'glow' }), false); root.add(spark);
  const FR = 36; // 每段 6 边 × 2 三角 × 3
  const crv = new THREE.CatmullRomCurve3(FUSE.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), pts = Array.from({ length: 17 }, (_, i) => crv.getPointAt(i / 16));
  let t = 0;
  function update(dt, fuse) { dt = clamp(num(dt, 0.016), 0, 0.05); t += dt; const f = clamp(num(fuse, 1), 0, 1), i = f * 16, a = floor(i);
    fg.setDrawRange(0, round(f * src.index.count / FR) * FR); _v.copy(pts[a]).lerp(pts[min(16, a + 1)], i - a); spark.position.copy(_v); spark.rotation.set(0, 0, t * 17); spark.scale.setScalar(0.14 + 0.06 * sin(t * 61));
    const p = (1 - f) * (1 - f), w = sin(t * (8 + p * 46)); hot.visible = w > 0.55 - p * 0.4 && f < 0.98; cold.visible = !hot.visible; const k = 1 + max(0, w) * (0.03 + p * 0.16); root.scale.set(k, 1 + (k - 1) * 0.4, k); root.rotation.z = sin(t * 50) * 0.05 * p; }
  update(0, 1);
  return { group, update };
}

export function createGull() {
  const group = new THREE.Group(); group.name = 'gull'; const m = mat(), body = node(group);
  body.add(mesh(geo('gull.body', () => { const b = B(); b.add(warp(sph(0.24, 14, 10), (v) => { v.z *= 1.9; v.y *= 0.92; if (v.z < -0.1) { v.y *= 0.75; v.y += 0.03; } }, 0), 0xffffff).add(sph(0.17, 14, 10), 0xffffff, [0, 0.14, 0.42]).add(warp(cone(0.065, 0.24, 8), (v) => { v.y -= 0; }, 0), 0xffa62b, [0, 0.11, 0.65], [PI / 2 + 0.12, 0, 0], [1, 1, 0.8]).add(warp(rbox(0.28, 0.035, 0.26, 0.015), (v) => { v.x *= v.z < 0 ? 1.25 : 0.7; }, 0), 0xdfe6ec, [0, 0.02, -0.5]);
    for (const s of [-1, 1]) b.add(sph(0.06, 9, 7), WHITE, [s * 0.1, 0.2, 0.52]).add(sph(0.034, 7, 5), 0x17130f, [s * 0.115, 0.2, 0.565]).add(cyl(0.015, 0.015, 0.18, 4), 0xffa62b, [s * 0.08, -0.2, -0.12], [1.0, 0, 0]); return b.build(); }), m));
  const w = [1, -1].map((s) => { const inG = geo('gull.in' + s, () => B().add(warp(rbox(0.46, 0.045, 0.34, 0.02), (v) => { v.z -= v.x * 0.08; }, 0), 0xc3cdd8, [s * 0.23, 0, 0]).build()), outG = geo('gull.out' + s, () => B().add(warp(rbox(0.56, 0.035, 0.32, 0.015), (v) => { const k = (v.x * s + 0.28) / 0.56; v.z = v.z * (1 - k * 0.72) - k * 0.12; }, 0), (x) => (abs(x) > 0.4 ? INK : 0xc3cdd8), [s * 0.28, 0, 0]).build());
    const a = node(body, s * 0.14, 0.08, 0.05); a.add(mesh(inG, m)); const b = node(a, s * 0.45, 0, 0); b.add(mesh(outG, m)); return { s, a, b }; });
  return { group, update(dt, t) { t = num(t); const gl = smooth((sin(t * 0.7) + 0.35) * 2), f = sin(t * 9) * (1 - gl) , g2 = sin(t * 9 - 0.9) * (1 - gl); for (const { s, a, b } of w) { a.rotation.z = s * (0.22 * gl + f * 0.6 + 0.08); b.rotation.z = s * (-0.28 * gl + g2 * 0.55 - 0.1); } body.position.y = -f * 0.08; body.rotation.x = -0.05 + f * 0.04; } };
}

const frond = (L, W, droop) => { // 羽状叶：中脊折起、边缘锯齿、整体下垂
  const n = 9, p = [], idx = []; for (let i = 0; i <= n; i++) { const k = i / n, w = W * sin(PI * (0.12 + 0.88 * k) ** 0.75) * (i % 2 ? 1 : 0.72) * (i === n ? 0 : 1), z = L * k * (1 - 0.18 * k * k), y = 0.34 * L * k * (1 - k) * 1.5 - droop * k * k; p.push(-w, y - w * 0.42, z - w * 0.2, 0, y, z, w, y - w * 0.42, z - w * 0.2); if (i) { const a = (i - 1) * 3, b = i * 3; idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); return crease(g, 25); };
const treeGeo = (v) => geo('tree' + v, () => { const b = B(), R = rnd(v * 7 + 3), H = 3.9 + v * 0.55, lx = 0.7 + R() * 0.9, tr = [[0, -0.5, 0], [lx * 0.05, H * 0.3, 0.05], [lx * 0.4, H * 0.68, 0.02], [lx, H, 0]];
  const cv = new THREE.CatmullRomCurve3(tr.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), SG = 10;
  for (let i = 0; i < SG; i++) { const p = cv.getPointAt(i / SG), q = cv.getPointAt((i + 1) / SG), d = q.clone().sub(p), l = d.length(), rr = lerp(0.3, 0.17, i / SG) + (i < 2 ? 0.06 - i * 0.03 : 0); _e.setFromQuaternion(_q.setFromUnitVectors(UP, d.normalize())); b.add(crease(new THREE.CylinderGeometry(rr * 1.14, rr * 0.88, l * 1.04, 9, 1, i < SG - 1), 50), i % 2 ? 0xb98a5a : 0xa57a4a, [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2], [_e.x, _e.y, _e.z]); }
  const n = 8; for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.35, L = 2.0 + R() * 0.5; b.add(frond(L, 0.36, 1.15 + R() * 0.6), (x, y, z, nx, ny) => [0x4fb33f, 0x5fc548, 0x3f9e3a][i % 3], [lx, H - 0.05, 0], [0, a, 0]); }
  for (let i = 0; i < 4; i++) { const a = R() * 0.5 + i / 4 * TAU; b.add(frond(1.3, 0.26, 0.45), 0x7fd256, [lx, H + 0.02, 0], [0, a, 0]); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.6, x = lx + sin(a) * 0.26, z = cos(a) * 0.26, y = H - 0.24; b.add(sph(0.2, 11, 8), 0x7d4d28, [x, y, z]); if (i === 0) for (const s of [-1, 1]) b.add(sph(0.045, 6, 5), WHITE, [x + sin(a + s * 0.35) * 0.19, y + 0.03, z + cos(a + s * 0.35) * 0.19]).add(sph(0.024, 5, 4), 0x111111, [x + sin(a + s * 0.33) * 0.225, y + 0.03, z + cos(a + s * 0.33) * 0.225]); }
  return b.build(); });
const seedOf = (s) => abs(floor(num(s) * 1000 + num(s))) >>> 0;
export function createTree(seed) {
  const R = rnd(seedOf(seed)), g = new THREE.Group(), o = mesh(treeGeo(floor(R() * 4)), mat({ kind: 'toy', side: THREE.DoubleSide, wind: 1 }), true, true);
  o.rotation.y = R() * TAU; o.scale.setScalar(0.88 + R() * 0.3); g.add(o); g.name = 'tree'; return g;
}
const bushGeo = (v) => geo('bush' + v, () => { const b = B(), R = rnd(v * 5 + 2), cs = [0x4fae3c, 0x66c44a, 0x3f9838]; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R(), d = i ? 0.42 : 0, r = i ? 0.38 + R() * 0.14 : 0.56; b.add(lump(r, 1, v * 9 + i, 0.09, [1, 0.88, 1]), (x, y) => (y > 0.55 ? 0x8bdc5c : cs[i % 3]), [sin(a) * d, r * 0.62 + (i ? 0 : 0.14), cos(a) * d]); }
  const fc = [0xff7ad1, 0xffffff, 0xffd23a, 0xff5a4e][v]; for (let i = 0; i < 6; i++) { const a = R() * TAU, y = 0.45 + R() * 0.4, d = 0.72 - (y - 0.4) * 0.55; b.add(sph(0.075, 7, 5), fc, [sin(a) * d, y, cos(a) * d]).add(sph(0.035, 5, 4), 0xffe14a, [sin(a) * (d + 0.06), y + 0.02, cos(a) * (d + 0.06)]); } return b.build({ ao: (x, y) => lerp(0.68, 1, smooth(y / 0.6)) }); });
export function createBush(seed) {
  const R = rnd(seedOf(seed) + 77), g = new THREE.Group(), o = mesh(bushGeo(floor(R() * 4)), mat({ wind: 2 }), true, true);
  o.rotation.y = R() * TAU; const s = 0.7 + R() * 0.45; o.scale.set(s, s * (0.85 + R() * 0.3), s); g.add(o); g.name = 'bush'; return g;
}
const rockGeo = (v) => geo('rock' + v, () => { const b = B(), R = rnd(v + 40), c = [0x9a9aa6, 0xa8a29a, 0x8d93a3, 0xb0a898][v], top = v % 2 ? 0x7cc455 : 0xbfc0ca, col = (x, y, z, nx, ny) => (ny > 0.72 ? top : ny < -0.1 ? mixHex(c, 0x000000, 0.25) : hash3(round(nx * 9), round(ny * 9), round(nz_(nx, ny) * 9)) > 0.5 ? c : mixHex(c, 0xffffff, 0.12));
  b.add(lump(0.85, 1, v + 60, 0.14, [1.05, 0.78, 0.92]), col, [0, 0.36, 0]).add(lump(0.4, 1, v + 64, 0.14, [1, 0.8, 1]), col, [0.78, 0.16, 0.3 - R() * 0.6]).add(lump(0.24, 0, v + 68, 0.14), col, [-0.75, 0.1, 0.4 * R()]); return b.build({ ao: (x, y) => lerp(0.75, 1, smooth(y / 0.5)) }); });
const nz_ = (nx, ny) => sqrt(max(0, 1 - nx * nx - ny * ny));
export function createRock(seed) {
  const R = rnd(seedOf(seed) + 177), g = new THREE.Group(), o = mesh(rockGeo(floor(R() * 4)), mat({ kind: 'matte' }), true, true);
  o.rotation.y = R() * TAU; o.scale.setScalar(0.42 + R() * 0.55); g.add(o); g.name = 'rock'; return g;
}
