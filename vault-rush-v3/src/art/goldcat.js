// 镇街金猫、纸箱猫、金猫身上的六件真货：全游戏只有这一份，银行里搬的、车顶上绑的、街上装上去的是同一件。
// 一张图集、一个材质 catMat()，每只猫一张蒙皮网格 = 一次绘制；哪几件装上了靠换索引，换样子不重建、不重新编译着色器。
// 约定：原点在底部中心，面朝 +Z，单位米。金猫坐着 3.4 米高（带坐垫），纸箱猫 2.3 米。
//   catPart(id)        一件真货：银行里、车顶上用
//   paperCat(n)        纸箱猫，n = 已经装回来几件（0–6），也可以给一串 id；set(n) 随时换
//   goldCat({ parts }) 真金猫
// 三样都有：root 摆放用；light(名,k) 点亮；dispose()。两只猫另有 arm 骨头、pose(u) wave(t) 招手、tick(dt) 铃铛自己晃
import * as THREE from 'three';
import { PAPER_FIT } from '../data/tune/models.js';
import { Kit, fromTris, box, cyl, sphere, lathe, extrude, tube, torus, horn, arcPts, rrect } from './kit.js';
import { stud } from './sculpt.js';
import { ToyMaterial } from './materials.js';
import { CAT_CELL, catAtlas } from './catInk.js';
import { FIT, boxPart, cartOf, catBase, catStump, hasBox, hasCat, partOf } from './catGpt.js';

const PI = Math.PI, H = PI / 2, _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
export const AU = '#ffb82e', AU2 = '#ffd06a', DEEP = '#8a3606', RED = '#d92a1a', INK = '#2b1a18', KRAFT = '#dcb077';
const sat = (x) => Math.min(1, Math.max(0, x)), mix = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- 浇铸：几团圆东西融成一张连续的皮，接缝处反光是顺着流过去的，像真的铸件
/** 椭球（可转） */
export function egg(x, y, z, rx, ry, rz, o = null) {
  const M = o && new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)).invert()).elements;
  return (a, b, c) => { a -= x; b -= y; c -= z; if (M) { const p = M[0] * a + M[3] * b + M[6] * c, q = M[1] * a + M[4] * b + M[7] * c; c = M[2] * a + M[5] * b + M[8] * c; a = p; b = q; } const k = Math.hypot(a / rx, b / ry, c / rz), g = Math.hypot(a / (rx * rx), b / (ry * ry), c / (rz * rz)); return g < 1e-6 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / g; };
}
/** 一节一节变粗细的肢体：点 [x,y,z,半径] */
export function limb(pts, k = 0.06) {
  const S = pts.slice(1).map((q, i) => { const p = pts[i], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; return [p, d, d[0] ** 2 + d[1] ** 2 + d[2] ** 2, q[3] - p[3]]; });
  return (x, y, z) => { let m = 1e9; for (const [p, d, l, dr] of S) { const a = x - p[0], b = y - p[1], c = z - p[2], t = sat((a * d[0] + b * d[1] + c * d[2]) / l), e = Math.hypot(a - d[0] * t, b - d[1] * t, c - d[2] * t) - p[3] - dr * t; m = m > 1e8 ? e : smin(m, e, k); } return m; };
}
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** 猫耳朵：圆角三角板，前面挖出耳窝。w 半宽 h 高 t 半厚 */
export function ear(x, y, z, w, h, t, rz, { rx = 0, dip = 0.5 } = {}) {
  const c = Math.cos(rz), s = Math.sin(rz), cx = Math.cos(rx), sx = Math.sin(rx), L = Math.hypot(w, h), nx = h / L, ny = w / L, R = t * 0.9;
  return (a, b, d) => {
    a -= x; b -= y; d -= z; let p = c * a + s * b, q = -s * a + c * b; const e = cx * d - sx * q; q = cx * q + sx * d; p = Math.abs(p);
    const side = p * nx + (q - h) * ny + R, bot = -q - h * 0.4, tri = smin(-side, -bot, 0.08) * -1, k = 1 - 0.45 * sat(q / h), g = Math.abs(e) - t * k + R, o = Math.hypot(Math.max(tri, 0), Math.max(g, 0)) + Math.min(Math.max(tri, g), 0) - R;
    const cut = Math.hypot(p / (w * 0.62), (q - h * 0.3) / (h * 0.62), (e - t * 1.25) / (t * 1.2)) - 1; return -smin(-o, cut * t * dip * 2, 0.05);
  };
}
/** [[形体, 和前面的融多宽]…] */
export const melt = (list) => (x, y, z) => { let d = 1e9; for (const [f, k] of list) { const e = f(x, y, z); d = d > 1e8 ? e : smin(d, e, k || 0.02); } return d; };
/** 某处的法线（写进 _n） */
export const slope = (f, x, y, z, e = 0.012, out = _n) => out.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
/** 把距离场铺成网格：格子只管疏密，点最后都贴回真正的曲面、法线直接取自曲面，所以很疏也看不出棱 */
export function pour(f, lo, hi, cell) {
  const [X, Y, Z] = lo.map((a, i) => Math.ceil((hi[i] - a) / cell) + 1), D = new Float32Array(X * Y * Z), at = (i, j, k) => (k * Y + j) * X + i, id = new Int32Array(X * Y * Z).fill(-1), pos = [], nor = [], tri = [];
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) D[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], q = new Float32Array(8);
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let s = 0; for (let c = 0; c < 8; c++) { q[c] = D[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (q[c] < 0) s++; } if (!s || s === 8) continue;
    let a = 0, b = 0, c = 0, m = 0; for (const [u, v] of E) if (q[u] < 0 !== q[v] < 0) { const t = q[u] / (q[u] - q[v]); a += mix(u & 1, v & 1, t); b += mix((u >> 1) & 1, (v >> 1) & 1, t); c += mix(u >> 2, v >> 2, t); m++; }
    let x = lo[0] + (i + a / m) * cell, y = lo[1] + (j + b / m) * cell, z = lo[2] + (k + c / m) * cell; for (let r = 0; r < 3; r++) { const d = f(x, y, z); slope(f, x, y, z); x -= _n.x * d; y -= _n.y * d; z -= _n.z * d; }
    slope(f, x, y, z); id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(_n.x, _n.y, _n.z);
  }
  const far = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
    const s = D[at(i, j, k)] < 0;
    for (const [n, w] of [[at(i + 1, j, k), [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]]], [at(i, j + 1, k), [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]], [at(i, j, k + 1), [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]]]) if (s !== D[n] < 0) { const [a, b, c, d] = w.map((v) => id[at(i - v[0], j - v[1], k - v[2])]); far(a, c) < far(b, d) ? tri.push([a, b, c], [a, c, d]) : tri.push([a, b, d], [b, c, d]); }
  }
  return fromTris(pos, nor, tri);
}
/** 金子的颜色：越窝进去的地方越像蜜糖（反光在缝里来回弹，颜色会越弹越浓）。f 是挡光的东西，可以比自己多 */
export const gild = (f, { hi = AU, lo = DEEP, s = 1 } = {}) => { const A = new THREE.Color(hi), B = new THREE.Color(lo); return (x, y, z, nx, ny, nz) => { let o = 0, w = 0; for (const [h, k] of [[0.05, 1], [0.12, 1], [0.26, 0.9], [0.5, 0.7]]) { const e = h * s; o += k * sat(f(x + nx * e, y + ny * e, z + nz * e) / e); w += k; } return _c.lerpColors(B, A, sat((o / w) * 1.12 - 0.08) ** 0.85); }; };
/** 从前面（绕 Y 转 ry）往里打一条线，落在曲面哪里 */
export function drop(f, x, y, { ry = 0, from = 1.6, up = 0 } = {}, out = new THREE.Vector3()) { const c = Math.cos(ry), s = Math.sin(ry); let z = from; for (let i = 0; i < 60; i++) { const d = f(c * x + s * z, y, -s * x + c * z); if (d < 0.0015) break; z -= d * 0.8; if (z < -1) break; } out.set(c * x + s * z, y, -s * x + c * z); if (up) out.addScaledVector(slope(f, out.x, out.y, out.z), up); return out; }
/** 贴在曲面上的一小块（腮红、鼻子、耳窝）：outline 是以 (x,y) 为中心的轮廓。t 厚，dome 中间鼓多高 */
export function patch(f, x, y, outline, { t = 0.008, dome = 0, ...o } = {}) {
  const pos = [], nor = [], tri = [], N = outline.length, put = (a, b, u, tilt = 0) => { const p = drop(f, a, b, { ...o, up: u }), n = slope(f, p.x, p.y, p.z).clone(); if (tilt) n.add(_v.copy(p).sub(mid).normalize().multiplyScalar(tilt)).normalize(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); return pos.length / 3 - 1; };
  const mid = drop(f, x, y, { ...o, up: t + dome }), c = put(x, y, t + dome); let prev = null;
  for (const [k, u, a] of [[0.55, t + dome * 0.75, dome ? 0.35 : 0], [0.9, t + dome * 0.2, dome ? 0.9 : 0], [1, -0.004, 1.6]]) { const r = outline.map(([p, q]) => put(x + p * k, y + q * k, u, a)); for (let i = 0; i < N; i++) { const j = (i + 1) % N; prev ? tri.push([prev[i], r[i], r[j]], [prev[i], r[j], prev[j]]) : tri.push([c, r[i], r[j]]); } prev = r; }
  return fromTris(pos, nor, tri);
}
/** 顺着曲面走的一条线（嘴、眼缝、脚趾缝） */
export const seam = (f, pts, r, { seg = pts.length * 3, rad = 6, up = 0, ...o } = {}) => tube(pts.map(([x, y]) => drop(f, x, y, { ...o, up }).toArray()), r, seg, rad);
/** 水平的一圈箍在曲面外面（项圈） */
export function girdle(f, y, r, { n = 36, rad = 8, up = 0, rock = 0 } = {}) { const p = Array.from({ length: n }, (_, i) => drop(f, 0, y + rock * Math.cos((i / n) * PI * 2), { ry: (i / n) * PI * 2, up }).toArray()); return tube(p, r, n, rad, true); }
export const oval = (a, b, n = 16) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * PI * 2) * a, Math.sin((i / n) * PI * 2) * b]);

// ---------------------------------------------------------------- 材质：玩具材质 + 图集 + 四盏能单独调的“灯”（自发光，不是真的灯）
/** pbr 第三个数写成 “10×第几盏 + 亮度”：0 眼睛 1 爪心 2 肚皮上的小猫 3 六件真货的金光 */
const LAMP = { eye: 0, paw: 1, doodle: 2, gold: 3 }, lamp = (n, v, r = 0.4, m = 0) => [r, m, LAMP[n] * 10 + v];
class CatMaterial extends ToyMaterial {
  constructor(p, o) { super(p, o); this.lamps = { value: new THREE.Vector4(0, 0, 0, 0) }; }
  copy(s) { super.copy(s); this.lamps = { value: s.lamps.value.clone() }; return this; }
  onBeforeCompile(sh) {
    super.onBeforeCompile(sh); sh.uniforms.uLamps = this.lamps; const a = 'max(vPbr.z, 0.) * uGlow', b = 'float ms = max(totalSpecular.r'; for (const x of [a, b]) if (!sh.fragmentShader.includes(x)) console.warn('猫材质：着色器里找不到', x);
    // 真金子照着蓝天也不会发绿：只取反射有多亮，颜色按金子自己的走 —— 暗处蜜糖、亮处金黄、最亮的地方发白
    sh.fragmentShader = sh.fragmentShader.replace(a, 'catGlow(max(vPbr.z, 0.))').replace(b, `if (tMetal > .5) { const vec3 lw = vec3(.5, .42, .08); float l = dot(totalSpecular, lw) / max(dot(dc, lw), .02);
      vec3 au = l * mix(dc * sqrt(dc) * 1.15, dc, smoothstep(.04, .55, l)); au = mix(au, l * mix(dc, vec3(1., .94, .74) * max(dc.r, max(dc.g, dc.b)), .6), smoothstep(.9, 2.6, l)); totalSpecular = mix(totalSpecular, au, .8); }
    ` + b).replace('#include <common>', '#include <common>\nuniform vec4 uLamps; float catGlow(float z){ int i = int(z * .1 + .001); return (z - float(i) * 10.) * uLamps[i]; }');
  }
  customProgramCacheKey() { return super.customProgramCacheKey() + 'cat'; }
}
let base = null;
/** 金猫这一家子共用的材质。每只猫拿一份克隆（同一个着色器程序，不多编译），好单独点灯 */
export const catMat = () => { if (!base) { const { map, normalMap } = catAtlas(); base = new CatMaterial({ map, normalMap }); base.name = 'cat'; base.userData.shared = true; } return base; };

/** 合并器：多记贴图坐标、骨头、哪一段是哪一件 */
class Cast extends Kit {
  constructor(rig = false) { super({ ao: 0.12 }); this.uv = []; this.spans = {}; this.b = 0; this.rig = rig; if (rig) { this.si = []; this.sw = []; } }
  add(geo, c, s, o = {}) { const n0 = this.pos.length / 3, u = o.uvs || UVS.get(geo); super.add(geo, c, s, this.rig ? { bone: this.b, ...o } : { ...o, bone: undefined }); const n = this.pos.length / 3 - n0, w = CAT_CELL.plain; for (let i = 0; i < n; i++) u ? this.uv.push(u[i * 2], u[i * 2 + 1]) : this.uv.push(w.u, w.v); return this; }
  on(b, fn) { const o = this.b; this.b = b; fn(this); this.b = o; return this; }
  span(name, fn) { const a = this.idx.length; fn(this); (this.spans[name] ||= []).push([a, this.idx.length]); return this; }
  geometry() { const g = super.geometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.userData.spans = this.spans; g.userData.shared = true; return g; }
  /** 贴一格图集：四边形，正面朝 +Z */
  face(cell, w, h, surf, o = {}) { const c = CAT_CELL[cell]; return this.add(new THREE.PlaneGeometry(w, h), o.c || '#fff', surf, { ao: 0, ...o, uvs: [c.a, c.t, c.b, c.t, c.a, c.d, c.b, c.d] }); }
  /** 半径 r 的圆对上一整格：给点的 (x, y)，返回图集坐标 */
  cellUv(cell, r) { const c = CAT_CELL[cell]; return (x, y) => [mix(c.a, c.b, sat(0.5 + x / r / 2)), mix(c.d, c.t, sat(0.5 + y / r / 2))]; }
  /** 圆片贴一格；o.crop 只取正中这么大一块 */
  disc(cell, r, seg, surf, o = {}) { const at = this.cellUv(cell, r / (o.crop || 1)), g = new THREE.CircleGeometry(r, seg), P = g.attributes.position, u = []; for (let i = 0; i < P.count; i++) u.push(...at(P.getX(i), P.getY(i))); return this.add(g, o.c || '#fff', surf, { ao: 0, ...o, uvs: u }); }
}
/** 按 xy 平着投到一格图上（眼珠、剪出来的纸板）。返回 add 的前两个参数；第三个参数后面接着写 */
const UVS = new WeakMap();
function flat(g, cell, rx, ry = rx, c = '#fff') { const P = g.attributes.position, q = CAT_CELL[cell], u = []; for (let i = 0; i < P.count; i++) u.push(mix(q.a, q.b, sat(0.5 + P.getX(i) / rx / 2)), mix(q.d, q.t, sat(0.5 + P.getY(i) / ry / 2))); UVS.set(g, u); return [g, c]; }
/** 同一份顶点，只画其中几段：'coin' 加上那一段，'-shut' 去掉那一段，先后算数。算过的留着，不释放（一共就那么几种） */
const cuts = new WeakMap();
function only(g, names) {
  const key = names.join(), m = cuts.get(g) || cuts.set(g, new Map()).get(g); if (m.has(key)) return m.get(key);
  const src = g.index.array, on = new Uint8Array(src.length); for (const n of names) { const off = n[0] === '-', S = g.userData.spans[off ? n.slice(1) : n]; if (!S) throw new Error('猫身上没有这一段：' + n); for (const [p, q] of S) on.fill(off ? 0 : 1, p, q); }
  const out = src.filter((_, i) => on[i]), v = new THREE.BufferGeometry(); for (const n in g.attributes) v.setAttribute(n, g.attributes[n]); v.setIndex(new THREE.BufferAttribute(out, 1)); v.boundingSphere = g.boundingSphere; v.userData.shared = true; m.set(key, v); return v;
}
const built = new Map(), once = (key, fn) => { let g = built.get(key); if (!g) built.set(key, (g = fn())); return g; };

/** 一件能摆的东西：root + 一张网格 + 自己那份材质。bones：[[名字, 上一节, x, y, z]…] */
function stage(id, geo, names, bones = null) {
  const mat = catMat().clone(), g = only(geo, names), root = new THREE.Group(), o = { id, root, bones: {} }; mat.name = 'cat'; root.name = id; let mesh;
  if (bones) {
    const B = bones.map(([n, , x, y, z]) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); return (o.bones[n] = b); });
    bones.forEach(([, up, x, y, z], i) => { if (up === null) return; const p = bones.findIndex((q) => q[0] === up), P = bones[p]; B[i].position.set(x - P[2], y - P[3], z - P[4]); B[p].add(B[i]); });
    mesh = new THREE.SkinnedMesh(g, mat); mesh.add(B[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(B)); mesh.boundingSphere = geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.12; // 固定包围球：免得每次剔除都拿骨头算一遍
  } else mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true; mesh.name = id; mesh.userData.solo = true; root.add(mesh); o.mesh = mesh;
  o.show = (list) => { mesh.geometry = only(geo, list); };
  /** 点灯：eye 眼睛 / paw 爪心 / doodle 肚皮上的小猫 / gold 六件真货的金光。k 0 灭，1 平常亮，再大会泛光 */
  o.light = (n, k) => { mat.lamps.value.setComponent(LAMP[n], k); };
  o.dispose = () => { root.removeFromParent(); mesh.skeleton?.dispose(); mat.dispose(); };
  return o;
}

// ---------------------------------------------------------------- 六件真货。每个 PUT[id](k, 骨头号) 把那一件按自己的坐标加进合并器，三处共用
const W = LAMP.gold * 10, GOLD = [0.2, 1, W + 0.3], GOLD2 = [0.3, 1, W + 0.24], BRASS = [0.27, 1, W + 0.2], ENAMEL = [0.24, 0, 0], BLACK = [0.5, 0, 0];
/** 右爪：y 0 是断口（拧下来的地方），1.3 顶。掌心朝 +Z；wrist 是手腕那节骨头 */
const pawArm = limb([[0, 0.02, 0, 0.235], [0, 0.34, 0.01, 0.2], [0.01, 0.66, 0.03, 0.185]]), PAD = [[-0.235, 1.105], [-0.08, 1.2], [0.095, 1.2], [0.25, 1.1]];
const pawHand = melt([[egg(0, 0.93, 0.02, 0.315, 0.3, 0.255)], [egg(0, 0.7, 0.02, 0.2, 0.16, 0.19), 0.1], ...PAD.map(([x, y], i) => [egg(x, y - 0.02, 0.09 - Math.abs(i - 1.5) * 0.02, 0.105, 0.125, 0.15, { rx: 0.35 }), 0.055])]);
const PUT = {
  coin(k) { // 直径 1 米，立着，正面朝 +Z，圆心在原点
    const e = 0.088, S = { smooth: true }, reed = new THREE.Color(AU2), dip = new THREE.Color('#a8560e');
    k.at({ rx: H }, () => { for (const s of [1, -1]) k.add(lathe([[0.448, e - 0.02], [0.458, e], [0.482, e], [0.5, e - 0.018]].map(([r, y]) => [r, y * s]), 36, 0, S), AU2, GOLD, { ao: 0 }); k.add(lathe([[0.5, 0.018 - e], [0.5, e - 0.018]], 96, 0), (x, y) => (Math.round((Math.atan2(x, y) / PI) * 48) & 1 ? reed : dip), GOLD, { ao: 0 }); });
    k.disc('coinA', 0.456, 36, GOLD2, { z: e - 0.016, c: '#ffe0a0' }); k.disc('coinB', 0.456, 36, GOLD2, { z: -e + 0.016, ry: PI, c: '#ffe0a0' });
  },
  bell(k, tongue = 0) { // 直径 0.9 米，原点在球心。圆铃身、一道腰箍、前后一条锁眼形的缝，底下敞口，里头一根大铜舌头（tongue 是它的骨头）
    const S = { smooth: true }, R = 0.45, ball = (a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [Math.cos(a) * R, Math.sin(a) * R]; }), shade = (x, y) => _c.set(AU).lerp(_d.set(DEEP), sat((-0.16 - y) * 2.4) * 0.75);
    k.add(lathe([[0.205, -0.372], [0.202, -0.41], [0.244, -0.404], ...ball(-0.99, -0.1, 5)], 28, 0, S), shade, GOLD, { ao: 0 }); k.add(lathe([...ball(0.1, 0.5, 3), ...ball(0.54, 1.38, 4)], 28, 0, S), (x, y) => (Math.abs(y - 0.222) < 0.012 ? _d.set(DEEP) : _c.set(AU)), GOLD, { ao: 0 });
    k.add(lathe([[0.44, -0.056], [0.476, -0.046], [0.47, 0], [0.476, 0.046], [0.44, 0.056]], 28, 0, S), AU2, GOLD, { ao: 0 });
    const slot = [[0.03, -0.35], [0.03, -0.215], [0.066, -0.175], [0.074, -0.13], [0.05, -0.092], [0, -0.08], [-0.05, -0.092], [-0.074, -0.13], [-0.066, -0.175], [-0.03, -0.215], [-0.03, -0.35]], skin = egg(0, 0, 0, R, R, R);
    for (const ry of [0, PI]) { k.add(patch(skin, 0, -0.19, slot.map(([x, y]) => [x, y + 0.19]), { t: 0.003, ry }), '#2a0f06', BLACK, { ao: 0 }); k.add(seam(skin, slot, 0.012, { ry, seg: 16, rad: 4 }), AU2, GOLD, { ao: 0 }); }
    k.add(lathe([[0.198, -0.402], [0.3, -0.25], [0, 0.1]], 16, 0, S), (x, y) => _c.set('#7a3208').lerp(_d.set('#1c0a06'), sat((y + 0.4) * 5)), [0.6, 0.6, 0], { ao: 0, sx: -1 }); // 铃铛里面
    k.add(lathe([[0.14, 0.415], [0.13, 0.45], [0.07, 0.49]], 16, 0, S), AU2, GOLD, { ao: 0 }); k.add(torus(0.075, 0.027, 6, 14), AU, GOLD, { y: 0.55, ao: 0 });
    k.on(tongue || k.b, () => { k.add(cyl(0.026, 0.034, 0.5, 6, 0), '#d98a2a', BRASS, { y: -0.14, ao: 0 }); k.add(lathe([[0, -0.575], [0.09, -0.545], [0.132, -0.45], [0.09, -0.35], [0, -0.325]], 14, 0, S), '#e79a30', BRASS, { ao: 0 }); });
  },
  eye(k) { // 直径 0.5 米的琥珀，瞳孔朝 +Z，圆心在原点。open 睁着，shut 合上（笑成一道弯）
    k.add(torus(0.232, 0.03, 6, 28), AU, GOLD, { z: -0.015, ao: 0 }); k.add(torus(0.262, 0.012, 4, 28), DEEP, GOLD2, { z: -0.03, ao: 0 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.add(stud(0.017, 6), AU2, GOLD, { x: Math.sin(a) * 0.236, y: Math.cos(a) * 0.236, z: 0.012, ao: 0 }); }
    k.add(lathe([[0, -0.2], [0.14, -0.16], [0.235, -0.03]], 20, 0, { smooth: true }), AU, GOLD, { rx: H, ao: 0 });
    const ball = (r, t) => new THREE.SphereGeometry(r, 24, 6, 0, PI * 2, 0, t).rotateX(H); k.span('open', () => k.add(...flat(ball(0.222, 1.62), 'iris', 0.222), lamp('eye', 0.95, 0.1), { ao: 0 }));
    k.span('shut', () => { k.add(ball(0.226, 1.6), AU, GOLD, { ao: 0 }); k.add(tube(Array.from({ length: 9 }, (_, i) => { const a = -0.98 + (i / 8) * 1.96, x = Math.sin(a) * 0.17, y = 0.085 - (1 - Math.cos(a)) * 0.24; return [x, y, Math.sqrt(0.226 ** 2 - x * x - y * y) + 0.003]; }), 0.014, 14, 6), INK, 'gloss', { ao: 0 }); });
  },
  plaque(k) { // 2.0×0.9 米铜牌，正中是原点。+Z 是老街刻的那面，−Z 是银行反着钉的那面
    const w = 1, h = 0.45, c = 0.11, o = [], n = 4, corner = (x, y, a0) => { for (let i = 0; i <= n; i++) { const a = a0 - (i / n) * H; o.push([x + Math.cos(a) * c, y + Math.sin(a) * c]); } }; corner(w, h, -H); corner(-w, h, 0); corner(-w, -h, H); corner(w, -h, PI);
    k.add(extrude(o, 0.07, 0.012, { crease: 0.5 }), '#ee9c3a', BRASS, { ao: 0 }); k.face('deed', 1.86, 0.78, BRASS, { z: 0.0365, c: '#ffb95a' }); k.face('bank', 1.86, 0.78, BRASS, { z: -0.0365, ry: PI, c: '#f2a648' });
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b], i) => k.span('screw' + i, () => { for (const s of [1, -1]) k.at({ x: a * 0.86, y: b * 0.33, z: s * 0.035, ry: s > 0 ? 0 : PI }, () => { k.add(lathe([[0.05, 0], [0.036, 0.022], [0, 0.028]], 10, 0, { smooth: true }), AU2, GOLD, { rx: H, ao: 0 }); k.add(box(0.066, 0.011, 0.008, 0), '#5a2408', BLACK, { z: 0.026, rz: 0.5 + i * 1.3, ao: 0 }); }); }));
  },
  whisker(k, tip = 0, root = 0) { // 1.6 米一根，横着，正中是原点：−X 是根（插进脸里的那头），+X 是尖。两头各一节骨头，中间弯
    const g = horn([[-0.62, -0.03, 0], [-0.25, 0.012, 0], [0.15, 0.03, 0], [0.5, 0.01, 0], [0.8, -0.05, 0]], 0.03, 0.006, 16, 6), w = (x) => { const t = sat(x / 0.8), q = sat(-x / 0.8), a = tip ? t * t : 0, b = root ? q * q : 0; return [[k.b, 1 - a - b], [tip, a], [root, b]]; };
    k.add(g, AU, GOLD, { ao: 0, ...(tip && { bone: w }) }); const R = (o) => (tip ? { bone: w, ao: 0, ...o } : { ao: 0, ...o });
    k.add(lathe([[0, -0.8], [0.028, -0.795], [0.036, -0.76], [0.028, -0.725], [0.036, -0.715], [0.04, -0.66], [0.034, -0.6], [0.029, -0.56]], 9, 0, { smooth: true }), AU2, GOLD, R({ rz: -H, y: -0.036 })); for (const [x, r, c] of [[-0.7, 0.041, RED], [-0.63, 0.043, DEEP], [-0.575, 0.038, AU2]]) k.add(torus(r, 0.008, 4, 10), c, c === RED ? ENAMEL : GOLD2, R({ x, y: -0.034, ry: H }));
  },
  paw(k, wrist = 0) {
    k.add(pour(pawArm, [-0.32, -0.02, -0.32], [0.32, 0.92, 0.32], 0.1), gild(pawArm), GOLD, { ao: 0 }); k.add(lathe([[0, -0.012], [0.2, -0.01], [0.255, 0.012], [0.268, 0.045], [0.255, 0.078], [0.225, 0.09]], 22, 0, { smooth: true }), AU2, GOLD, { ao: 0 }); k.add(torus(0.252, 0.012, 4, 22), DEEP, GOLD2, { y: 0.1, rx: H, ao: 0 });
    k.on(wrist || k.b, () => {
      k.add(pour(pawHand, [-0.44, 0.52, -0.34], [0.44, 1.4, 0.42], 0.088), gild(pawHand, { s: 0.7 }), GOLD, { ao: 0 }); for (const [x, y] of PAD) k.add(patch(pawHand, x * 1.02, y - 0.012, oval(0.062, 0.075, 10), { t: 0.004, dome: 0.018 }), '#ee4a34', lamp('paw', 0.7, 0.3), { ao: 0 });
      k.add(patch(pawHand, 0, 0.885, Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * PI * 2, c = Math.cos(a), q = Math.sin(a); return [c * (0.155 - 0.03 * Math.max(q, 0)), q * (0.108 + 0.02 * q - 0.014 * Math.cos(a * 2) * (q < 0 ? 1 : 0))]; }), { t: 0.006, dome: 0.032 }), '#ee4a34', lamp('paw', 0.7, 0.3), { ao: 0 });
      k.add(torus(0.208, 0.05, 7, 22), RED, 'gloss', { y: 0.655, z: 0.028, rx: H, ao: 0 }); for (const y of [0.612, 0.698]) k.add(torus(0.219, 0.014, 4, 22), AU2, GOLD, { y, z: 0.028, rx: H, ao: 0 }); k.add(sphere(0.062, 10, 7), AU2, GOLD, { y: 0.645, z: 0.285, ao: 0 }); k.add(torus(0.0625, 0.008, 4, 10), DEEP, GOLD2, { y: 0.645, z: 0.285, rx: H, ao: 0 });
    });
  },
};
const _d = new THREE.Color();
/** 用哪一份：有定稿模型就用定稿（catGpt.js），没有就用上面的初稿 */
const put = (id) => partOf(id, W) || PUT[id];
/** 只数怎么写都行：3 = 前三件，或者直接给一串 id */
export const CAT_PARTS = ['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw'];
const listOf = (p) => (typeof p === 'number' ? CAT_PARTS.slice(0, p) : p.filter((x) => CAT_PARTS.includes(x)));
/** 每件多大（米：宽、高、深），搬的时候按多粗算在 data/maps 那边；roof：绑在车顶时的姿势，y 是比车顶高多少 */
export const PART_FORM = {
  coin: { size: [1, 1, 0.18], roof: { y: 0.5, ry: PI } }, bell: { size: [0.97, 1.2, 0.97], roof: { y: 0.6 } }, eye: { size: [0.55, 0.55, 0.42], roof: { y: 0.28, ry: PI } },
  plaque: { size: [2, 0.9, 0.13], roof: { y: 0.05, rx: -H, rz: H } }, whisker: { size: [1.6, 0.13, 0.09], roof: { y: 0.1, ry: H } }, paw: { size: [0.78, 1.36, 0.6], roof: { y: 0.02, ry: PI } },
};
const partGeo = (id) => once('part:' + id, () => {
  const rig = { bell: ['tongue'], whisker: ['tip', 'root'], paw: ['wrist'] }[id], k = new Cast(!!rig); k.span('all', () => (rig ? put(id)(k, 1, 2) : put(id)(k))); if (id === 'paw') k.span('cart', () => cartOf(k, W, (x, z) => wheel(k, x, z)) || cart(k)); return k.geometry();
});
const wheel = (k, x, z) => { k.add(cyl(0.085, 0.085, 0.07, 16, 0.014), '#3a302c', 'rubber', { x, y: 0.085, z, rz: H }); k.add(cyl(0.045, 0.045, 0.076, 12, 0.006), '#e8e0cc', 'gloss', { x, y: 0.085, z, rz: H, ao: 0 }); };
/** 右爪那晚用的小底板车：四只轮子一块板，前头一个拴绳子的环 */
function cart(k) {
  k.at({ y: -0.26 }, () => { for (const [x, i] of [[-0.31, 0], [-0.105, 1], [0.105, 2], [0.31, 3]]) k.add(box(0.195, 0.07, 1.0, 0.012), i & 1 ? '#a8693a' : '#b97a46', 'wood', { x, y: 0.215 }); for (const z of [-0.36, 0.36]) { k.add(box(0.86, 0.06, 0.1, 0.01), '#7c4a2a', 'wood', { y: 0.16, z }); for (const x of [-0.36, 0.36]) wheel(k, x, z); } k.add(torus(0.07, 0.018, 7, 18), '#e8a13a', 'brass', { z: 0.56, y: 0.2, rx: 0.5, ao: 0 }); for (const x of [-0.3, 0.3]) for (const z of [-0.36, 0.36]) k.add(stud(0.018), '#e8d8b0', 'metal', { x, y: 0.251, z, rx: -H, ao: 0 }); });
}
/** 开始、收住都不生硬 */
const ease = (t) => t * t * (3 - 2 * t);
/** 招一下手：t 0→1。先往后仰一点，再往前一勾，慢慢回来。返回勾下去几成（−0.3…1） */
export const beckon = (t) => (t <= 0 || t >= 1 ? 0 : t < 0.3 ? -0.3 * ease(t / 0.3) : t < 0.48 ? mix(-0.3, 1, ease((t - 0.3) / 0.18)) : t < 0.58 ? 1 : 1 - ease((t - 0.58) / 0.42));

/**
 * 一件真货：{ id, root, mesh, size, light(名,k), dispose } 外加自己的本事。
 * coin 立着，圆心在原点；bell 圆心在原点，tongue(a, b) 铃舌往哪边摆；eye look(x, y) 眼珠转向、blink(合上?)；
 * plaque screws(n) 还剩几颗螺丝、dent(n) 被撞瘪 0–3 下；whisker bow(k) 弯成弓、tip(a) 尖上抖；paw curl(u) 勾手、cart:true 带小车
 */
export function catPart(id, { cart: car = false } = {}) {
  const bones = { bell: [['root', null, 0, 0, 0], ['tongue', 'root', 0, 0.36, 0]], whisker: [['root', null, 0, 0, 0], ['tip', 'root', 0.2, 0, 0], ['peg', 'root', -0.2, 0, 0]], paw: [['root', null, 0, 0, 0], ['wrist', 'root', 0, 0.64, 0.03]] }[id], g = partGeo(id);
  const o = stage(id, g, id === 'eye' ? ['all', '-shut'] : car ? ['all', 'cart'] : ['all'], bones), B = o.bones; o.size = PART_FORM[id].size; if (car) o.mesh.position.y = 0.26;
  if (id === 'bell') o.tongue = (a, b = 0) => { B.tongue.rotation.set(b, 0, a); };
  if (id === 'eye') { o.look = (x, y) => { o.mesh.rotation.set(-y, x, 0); }; o.blink = (on) => o.show(on ? ['all', '-open'] : ['all', '-shut']); }
  if (id === 'plaque') { o.screws = (n) => o.show(['all', ...[0, 1, 2, 3].slice(n).map((i) => '-screw' + i)]); o.dent = (n) => { o.mesh.geometry = dented(o.mesh.geometry, n); }; }
  if (id === 'whisker') { o.bow = (k) => { B.tip.rotation.y = -k * 0.9; B.peg.rotation.y = k * 0.9; }; o.tip = (a) => { B.tip.rotation.z = a; }; }
  if (id === 'paw') o.curl = (u) => { B.wrist.rotation.x = Math.max(u, -0.3) * 0.85; };
  return o;
}
/** 牌子挨了 n 下以后的样子：在另一份顶点上砸几个坑。原来那份不动 */
const dented = (g, n) => once('dent' + n + g.index.count, () => {
  const v = g.clone(); v.userData = { spans: g.userData.spans, shared: true }; const P = v.attributes.position; for (let i = 0; i < P.count; i++) { let z = P.getZ(i); for (const [x, y, r, d] of [[0.3, 0.05, 0.42, 0.13], [-0.45, -0.1, 0.46, 0.15], [0.02, 0.3, 0.5, 0.12]].slice(0, n)) { const q = Math.hypot(P.getX(i) - x, P.getY(i) - y) / r; if (q < 1) z -= d * (1 - q * q) ** 2; } P.setZ(i, z); } v.computeVertexNormals(); return v;
});

// ---------------------------------------------------------------- 纸箱猫：小豆拿街坊搬家的纸箱、面粉箱、橙子箱，用胶带和马克笔糊的
/** 纸箱：c 八个角（bit0=x bit1=y bit2=z），每面一格图；纸面有点鼓包，棱角磨白 */
function carton(k, c, faces, { n = 3, puff = 0.014 } = {}) {
  const C = c.map((p) => new THREE.Vector3(...p)), F = { front: [4, 5, 7, 6], back: [1, 0, 2, 3], right: [5, 1, 3, 7], left: [0, 4, 6, 2], top: [6, 7, 3, 2] };
  const edge = (a, b) => { const p = C[a], q = C[b], d = p.distanceTo(q); return k.add(lathe([[0.011, -d / 2], [0.011, d / 2]], 4, 0), '#f0cd98', 'matte', { ...along(p, q), ao: 0 }); };
  for (const [name, f] of Object.entries(F)) if (faces[name]) {
    const [a, b, d, e] = f.map((i) => C[i]), nn = new THREE.Vector3().subVectors(b, a).cross(_v.subVectors(e, a)).normalize(), q = CAT_CELL[faces[name]], P = [], pos = [], nor = [], tri = [], u = []; let sd = name.length * 7 + c.length; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647 - 0.5) * 2; rnd();
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const s = i / n, t = j / n, in_ = i && j && i < n && j < n ? 1 : 0; P.push(new THREE.Vector3().addScaledVector(a, (1 - s) * (1 - t)).addScaledVector(b, s * (1 - t)).addScaledVector(d, s * t).addScaledVector(e, (1 - s) * t).addScaledVector(nn, puff * (in_ ? 0.7 + rnd() : 0.15 * rnd()))); u.push(mix(q.a, q.b, s), mix(q.d, q.t, t)); }
    const w = n + 1, at = (i, j) => P[Math.min(n, Math.max(0, j)) * w + Math.min(n, Math.max(0, i))]; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const N = new THREE.Vector3().subVectors(at(i + 1, j), at(i - 1, j)).cross(_v.subVectors(at(i, j + 1), at(i, j - 1))).normalize().lerp(nn, 0.15).normalize(), p = at(i, j); pos.push(p.x, p.y, p.z); nor.push(N.x, N.y, N.z); if (i < n && j < n) { const o = j * w + i; tri.push([o, o + 1, o + w + 1], [o, o + w + 1, o + w]); } }
    k.add(fromTris(pos, nor, tri), '#fff', 'matte', { uvs: u, ao: 0.6 });
  }
  for (const [a, b] of [[4, 5], [5, 1], [1, 0], [0, 4], [6, 7], [7, 3], [3, 2], [2, 6], [4, 6], [5, 7], [1, 3], [0, 2]]) if (faces.top || C[a].y !== C[b].y) edge(a, b);
}
/** 从 p 到 q 摆一根竖着的东西：位置和转角 */
function along(p, q) { const d = _v.subVectors(q, p).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2, rx: e.x, ry: e.y, rz: e.z }; }
const block = (x, y, z, w, h, d, o = {}) => Array.from({ length: 8 }, (_, i) => { const s = i & 1 ? 0.5 : -0.5, t = i & 2 ? 1 : 0, r = i & 4 ? 0.5 : -0.5, m = t ? o.top ?? 1 : 1, j = (n) => Math.sin(i * 12.9 + n * 7.7 + x * 3) * (o.bad ?? 0.012); return [x + s * w * m + (t ? o.dx || 0 : 0) + j(1), y + t * h + (t ? j(2) : 0), z + r * d * m + (t ? o.dz || 0 : 0) + j(3)]; });
/** 剪出来的纸板：轮廓平投一格牛皮纸 */
const card = (k, pts, cell, o = {}) => { const g = extrude(pts, 0.03, 0); k.add(...flat(g, cell, o.w || 0.4), 'matte', { ao: 0, ...o }); };
/** 纸筒做的胳膊：一圈圈斜着的接缝 */
const roll = (k, a, b, r) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q), A = new THREE.Color(KRAFT), D = new THREE.Color('#9a6232'); k.at(along(p, q), () => { let i = 0; k.add(lathe(Array.from({ length: 6 }, (_, j) => [r, -l / 2 + (l * j) / 5]), 9, 0), () => _c.lerpColors(D, A, 0.62 + 0.38 * Math.sin(((i % 10) * 0.63 + Math.floor(i++ / 10) * 2.1))), 'matte', { ao: 0 }); }); };
/** 一条胶带 / 纸带：沿着点走，w 宽，side 宽度朝哪个方向 */
function ribbon(pts, w, side, two = false) {
  const pos = [], nor = [], tri = [], S = new THREE.Vector3(...side).normalize(), P = pts.map((p) => new THREE.Vector3(...p)); for (const f of two ? [1, -1] : [1]) { const b = pos.length / 3; P.forEach((p, i) => { const t = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]), n = t.cross(S).normalize().multiplyScalar(f); for (const s of [-0.5, 0.5]) { pos.push(p.x + S.x * w * s, p.y + S.y * w * s, p.z + S.z * w * s); nor.push(n.x, n.y, n.z); } if (i) { const o = b + i * 2; tri.push([o - 2, o - 1, o + 1], [o - 2, o + 1, o]); } }); } return fromTris(pos, nor, tri);
}
const TAPE = [0.34, 0, 0], TAN = '#f0d49a', BLUE = '#3f7fa8';
const pawCard = (s) => [[-0.15, -0.2], [0.15, -0.2], [0.2, 0.0], [0.235, 0.1], [0.215, 0.2], [0.13, 0.235], [0.1, 0.27], [0.04, 0.29], [-0.04, 0.29], [-0.1, 0.27], [-0.13, 0.235], [-0.215, 0.2], [-0.235, 0.1], [-0.2, 0.0]].map(([x, y]) => [x * s, y * s]);
/** 六件真货装在纸箱猫身上的位置：b 哪根骨头带着动，s 大小（真东西太大，纸箱猫小，稍微收一收）。演出把飞过来的那件落到这里就严丝合缝 */
export const PAPER_AT = {
  coin: { b: 'root', x: 0.24, y: 0.47, z: 0.84, rx: -0.2, ry: 0.06, rz: -0.09, s: 0.9 }, bell: { b: 'bell', x: -0.36, y: 0.685, z: 0.74, s: 0.56 }, eye: { b: 'head', x: 0.262, y: 1.415, z: 0.435, ry: 0.04, s: 0.78 },
  plaque: { b: 'root', x: -0.08, y: 0.185, z: 1.3, rx: -0.9, ry: -0.05, s: 0.62 }, whisker: { b: 'head', x: 1.03, y: 1.33, z: 0.44, ry: -0.18, rz: 0.11, s: 0.82 }, paw: { b: 'arm', x: -0.8, y: 0.9, z: 0.24, rz: 0.13, ry: 0.12, s: 0.93 },
};
if (hasBox()) { // 定稿的脸、胸口比初稿靠前：眼睛、胡须跟着往前；金币坐在两只脚上，左爪从前头搭着
  for (const id of ['eye', 'whisker', 'coin', 'bell']) Object.assign(PAPER_AT[id], PAPER_FIT[id]);
}
const PAPER_BONES = [['root', null, 0, 0, 0], ['head', 'root', 0, 1.02, -0.05], ['bell', 'root', -0.36, 1.02, 0.6], ['tongue', 'bell', -0.36, 0.89, 0.74], ['arm', 'root', -0.6, 0.78, 0.12], ['wrist', 'arm', -0.875, 1.49, 0.27]], pb = (n) => PAPER_BONES.findIndex((b) => b[0] === n);
const paperGeo = () => once('paper', () => {
  const k = new Cast(true), face = 0.425, own = hasBox();
  if (own) { // 定稿：身子、头、举着的胳膊、右边胡须一直在；左眼、左胡须、左爪、托金币的手各一段，真货来了就拿掉
    k.span('base', () => { boxPart(k, 'body'); k.on(pb('head'), () => boxPart(k, 'head')); k.on(pb('arm'), () => boxPart(k, 'arm')); k.span('strawL', () => k.on(pb('head'), () => boxPart(k, 'strawL'))); }); k.span('hang', () => boxPart(k, 'foreL')); k.span('hug', () => boxPart(k, 'hug'));
    k.span('lid', () => k.on(pb('head'), () => boxPart(k, 'lidL'))); k.span('mitt', () => k.on(pb('arm'), () => k.on(pb('wrist'), () => boxPart(k, 'mitt'))));
  } else k.span('base', () => {
    carton(k, block(0, 0, 0, 1.28, 1.02, 0.98, { top: 0.97, dx: 0.02 }), { front: 'chest', left: 'stay', right: 'orange', back: 'back', top: 'kraft' }, { puff: 0.02 }); // 身子：正面自己画的，一边是搬家箱，一边是橙子箱
    for (const s of [1, -1]) { // 上面两片箱盖支棱着，像肩膀
      card(k, [[-0.4, 0], [0.4, 0], [0.37, 0.25], [-0.36, 0.27]], 'kraft', { x: s * 0.6, y: 1.01, z: 0.0, ry: s * H, rx: s > 0 ? 1.18 : 1.02, order: 'YXZ' });
      carton(k, block(s * 0.4, 0, 0.66, 0.34, 0.2, 0.42, { bad: 0.016 }), { front: 'kraft', left: 'kraft', right: 'kraft', top: 'kraft' }, { n: 1 }); for (const d of [-0.07, 0.07]) k.add(box(0.016, 0.1, 0.004, 0), INK, 'matte', { x: s * 0.4 + d, y: 0.12, z: 0.888, rz: d, ao: 0 }); // 两只小盒子当脚
    }
    k.add(ribbon([[-0.36, 0.03, 0.51], [-0.38, 0.2, 0.52], [-0.4, 0.34, 0.515]], 0.13, [1, 0.1, 0]), TAN, TAPE, { ao: 0 }); k.add(ribbon([[0.44, 0.9, 0.508], [0.56, 0.93, 0.506], [0.65, 0.945, 0.47], [0.655, 0.95, 0.28]].reverse(), 0.1, [0, 1, 0]), TAN, TAPE, { ao: 0 });
    // 尾巴：一卷瓦楞纸，从屁股后头绕出来
    const T = []; for (let i = 0; i <= 30; i++) { const t = i / 30; if (t < 0.42) { const q = t / 0.42; T.push([0.5 + q * 0.62, 0.13 + q * q * 0.2, -0.3]); } else { const q = (t - 0.42) / 0.58, a = -1.2 + q * 8.6, r = 0.27 * (1 - q * 0.72); T.push([1.02 + Math.cos(a) * r, 0.58 + Math.sin(a) * r, -0.3]); } }
    const A = new THREE.Color('#d8a668'), D = new THREE.Color('#a06a38'); let n = 0; k.add(ribbon(T, 0.24, [0, 0, 1], true), () => _c.lerpColors(D, A, (n++ >> 1) & 1), 'matte', { ao: 0 });
    // 左胳膊：两截纸筒
    roll(k, [0.58, 0.8, 0.22], [0.87, 0.56, 0.6], 0.105); k.add(sphere(0.11, 9, 6), '#e6c084', TAPE, { x: 0.87, y: 0.56, z: 0.6, ao: 0 });
    k.on(pb('head'), () => {
      const rock = (o, fn) => k.at({ y: 1.02, rz: 0.055, ry: -0.03, ...o }, fn);
      rock({}, () => {
        carton(k, block(0, 0, 0, 1.02, 0.75, 0.82, { top: 0.985, dx: -0.015 }), { front: 'face', left: 'soap', right: 'flour', back: 'back', top: 'lid' }, { puff: 0.013 });
        // 耳朵：剪两块三角纸板，里头涂粉；左边那只尖折了
        const pink = (pts, o) => k.add(extrude(pts, 0.004, 0), '#ef9a86', 'matte', { ao: 0, ...o }), E = [[-0.21, 0], [0.21, 0], [0.03, 0.47], [-0.03, 0.47]], F = [[-0.2, 0], [0.2, 0], [0.085, 0.27], [-0.085, 0.27]], tip = [[-0.085, 0], [0.085, 0], [0.02, 0.19], [-0.02, 0.19]];
        k.at({ x: -0.31, y: 0.735, z: 0.12, rz: 0.2, rx: -0.05 }, () => { card(k, E, 'kraft'); pink([[-0.125, 0.05], [0.125, 0.05], [0.015, 0.35], [-0.015, 0.35]], { z: 0.018 }); k.add(ribbon([[0, 0.05, 0.019], [0, 0.0, 0.03], [0.0, -0.01, 0.1]].reverse(), 0.3, [-1, 0, 0]), TAN, TAPE, { ao: 0 }); });
        k.at({ x: 0.31, y: 0.735, z: 0.12, rz: -0.24, rx: -0.05 }, () => { card(k, F, 'kraft'); pink([[-0.12, 0.05], [0.12, 0.05], [0.055, 0.245], [-0.055, 0.245]], { z: 0.018 }); k.at({ y: 0.268, rx: 0.95, rz: -0.1 }, () => card(k, tip, 'kraft', { c: '#ffe8c8' })); k.add(ribbon([[0, 0.05, 0.019], [0, 0.0, 0.03], [0.0, -0.01, 0.1]].reverse(), 0.3, [-1, 0, 0]), TAN, TAPE, { ao: 0 }); });
      });
      // 胡须：弯头吸管，拿胶带粘在脸上
      for (const s of [-1, 1]) k.span(s > 0 ? 'strawL' : 'strawR', () => { for (const [y, a] of [[0.245, 0.12], [0.165, -0.1]]) rock({}, () => { const c0 = new THREE.Color('#fff6e4'), c1 = new THREE.Color(RED); k.add(tube([[s * 0.4, y, face], [s * 0.62, y + a * 0.16, face + 0.05], [s * 0.72, y + a * 0.3, face + 0.055], [s * 0.93, y + a * 1.1, face + 0.02]], 0.0145, 8, 4), (x) => (Math.floor(Math.abs(x) * 17) & 1 ? c0 : c1), 'gloss', { ao: 0 }); }); rock({}, () => k.add(ribbon([[s * 0.42, 0.11, face + 0.008], [s * 0.43, 0.2, face + 0.018], [s * 0.42, 0.3, face + 0.008]].reverse(), 0.075, [-1, 0, 0]), TAN, TAPE, { ao: 0 })); });
    });
    k.on(pb('arm'), () => { roll(k, [-0.56, 0.74, 0.14], [-0.83, 1.17, 0.25], 0.112); });
  });
  const wrap = (p, q, r, t) => { const A = new THREE.Vector3(...p), D = new THREE.Vector3(...q).sub(A), m = A.clone().addScaledVector(D, t), n = m.clone().addScaledVector(D.normalize(), 0.12); k.add(lathe([[r, -0.06], [r + 0.004, 0], [r, 0.06]], 10, 0), BLUE, TAPE, { ...along(m, n), ao: 0 }); }; // 左爪是拿蓝胶带粘上去的
  if (!own) k.span('hug', () => { const p = [0.87, 0.56, 0.6], q = [0.76, 0.27, 1.02]; roll(k, p, q, 0.098); k.at({ x: 0.68, y: 0.23, z: 1.06, ry: 0.25, rz: 1.12, rx: -0.1, order: 'YXZ' }, () => card(k, pawCard(0.8), 'kraft', { w: 0.3 })); wrap(p, q, 0.106, 0.86); }); // 从右下角托着金币，别挡住当中的字
  if (!own) k.span('hang', () => { const p = [0.87, 0.56, 0.6], q = [0.7, 0.33, 0.78]; roll(k, p, q, 0.098); k.at({ x: 0.61, y: 0.25, z: 0.895, ry: 0.15, rz: 2.35, rx: -0.12, order: 'YXZ' }, () => card(k, pawCard(0.85), 'kraft', { w: 0.3 })); wrap(p, q, 0.106, 0.82); }); // 空着手，搭在脚面上
  if (!own) k.span('mitt', () => k.on(pb('arm'), () => k.on(pb('wrist'), () => { k.at({ x: -0.875, y: 1.4, z: 0.28, rz: 0.12 }, () => { card(k, pawCard(1.12), 'kraft', { w: 0.4, y: 0.12 }); for (const [x, y, r] of [[-0.16, 0.27, 0.042], [-0.055, 0.345, 0.045], [0.06, 0.345, 0.045], [0.165, 0.265, 0.042], [0, 0.12, 0.095]]) k.add(new THREE.CircleGeometry(r, 9), '#e8604c', 'matte', { x, y, z: 0.018, sy: r > 0.09 ? 0.8 : 1.15, ao: 0 }); k.add(ribbon([[-0.17, -0.085, 0.02], [0, -0.075, 0.125], [0.17, -0.085, 0.02]], 0.1, [0, 1, 0]), TAN, TAPE, { ao: 0 }); }); })));
  // 真货
  for (const id of CAT_PARTS) k.span(id, () => { const m = PAPER_AT[id]; k.on(pb(m.b), () => k.at(m, () => (id === 'bell' ? put(id)(k, pb('tongue')) : id === 'paw' ? put(id)(k, pb('wrist')) : put(id)(k)))); });
  const dz = own ? PAPER_FIT.tape : 0;
  k.span('bell', () => { // 红绳：脖子上绕一圈，前面垂下来吊着铃铛
    const y = 1.035, R = [[-0.5, y, 0.38], [-0.54, y, 0], [-0.46, y, -0.36], [0, y, -0.42], [0.46, y, -0.36], [0.55, y, 0], [0.47, y, 0.4], [0.2, y - 0.02, 0.47], [-0.12, y - 0.03, 0.5], [-0.36, y - 0.04, 0.53]]; if (own) R.forEach((p) => { if (p[2] > 0) p[2] += dz; }); k.add(tube(R, 0.034, 22, 5, true), RED, 'fabric', { ao: 0 }); k.add(sphere(0.055, 8, 6), RED, 'fabric', { x: -0.36, y: y - 0.04, z: 0.55 + dz, ao: 0 }); k.on(pb('bell'), () => { for (const s of [1, -1]) k.add(tube([[-0.36, 1.0, 0.56 + dz], [-0.36 + s * 0.03, 0.98, 0.68 + dz], [-0.36, 0.975, 0.75 + dz]], 0.02, 6, 5), RED, 'fabric', { ao: 0 }); }); });
  k.span('eye', () => k.on(pb('head'), () => k.add(ribbon([[0.44, 1.52, 0.44], [0.5, 1.535, 0.437], [0.535, 1.54, 0.4]].reverse(), 0.07, [0, 1, 0]), BLUE, TAPE, { z: dz, ao: 0 })));
  k.span('whisker', () => k.on(pb('head'), () => k.add(ribbon([[0.44, 1.18, 0.44], [0.46, 1.27, 0.472], [0.43, 1.36, 0.44]].reverse(), 0.11, [-1, 0, 0]), BLUE, TAPE, { z: dz, ao: 0 })));
  k.span('paw', () => k.on(pb('arm'), () => k.at({ x: -0.8, y: 0.93, z: 0.24, rz: 0.32, rx: 0.1 }, () => { for (const [y, r] of [[0.02, 0.262], [0.075, 0.256], [0.13, 0.248]]) k.add(torus(r, 0.028, 5, 14), '#e2c290', 'fabric', { y, rx: H, rz: y * 2, ao: 0 }); k.add(lathe([[0.15, -0.2], [0.235, -0.02], [0.24, 0.02]], 14, 0), TAN, TAPE, { ao: 0 }); }))); // 麻绳绑了三道
  return k.geometry();
});
/** 装上 list 以后要画哪几段：真的来了，假的就拿掉 */
const paperShow = (list) => { const on = new Set(list); return ['base', on.has('coin') ? 'hug' : 'hang', ...(on.has('paw') ? [] : ['mitt']), ...(on.has('eye') || !hasBox() ? [] : ['lid']), ...list, ...(on.has('whisker') ? ['-strawL'] : []), ...(on.has('eye') ? ['-shut'] : [])]; };

/** 两只猫共有的本事：招手、铃铛自己晃 */
function alive(o, { arm, wrist, bell }) {
  const B = o.bones; let a = 0, v = 0, u0 = 0; o.arm = B.arm;
  /** 手勾下去几成：0 举着，1 勾到底，可以到 −0.4（往后仰） */
  o.pose = (u) => { B.arm.rotation.x = u * arm; B.wrist.rotation.x = u * wrist; v += (u - u0) * 0.9; u0 = u; };
  /** 招一下：t 0→1，其余时候手是举着的 */
  o.wave = (t) => o.pose(beckon(t));
  /** 推铃铛一把 */
  o.kick = (s = 1) => { v += s * 1.6; };
  /** 每帧叫一次：铃铛晃完自己停。返回这一帧铃舌有没有碰到边（要出声的人看它） */
  o.tick = (dt) => { const d = Math.min(dt, 0.05); v += (-a * 34 - v * 1.5) * d; const was = a; a = Math.max(-0.5, Math.min(0.5, a + v * d)); B.bell.rotation.set(a * bell, 0, a * 0.7 * bell); B.tongue.rotation.set(-a * 1.1, 0, -a * 0.8); return was * a < 0 && Math.abs(v) > 0.5; };
  return o;
}
/**
 * 纸箱猫。n = 装回来几件（0–6）或一串 id。
 * 多出来的：set(n) 换；body 整只歪一点（骨头，绕脚底）；head 头；blink(合上?) 真眼睛眨一下
 */
export function paperCat(n = 0) {
  const o = alive(stage('paper', paperGeo(), paperShow(listOf(n)), PAPER_BONES), { arm: 0.42, wrist: 0.62, bell: 1 }); o.body = o.bones.root; o.head = o.bones.head; let list = [];
  o.set = (m) => { list = listOf(m); o.show(paperShow(list)); o.body.rotation.set(list.includes('coin') ? 0.045 : 0, 0, list.includes('paw') ? 0.035 : 0); if (list.includes('eye')) o.light('eye', 0.55); return o; }; // 金币沉，压得往前倾；爪子重，歪一边
  o.blink = (on) => list.includes('eye') && o.show(on ? [...paperShow(list).filter((x) => x !== '-shut'), '-open'] : paperShow(list)); Object.defineProperty(o, 'parts', { get: () => list }); return o.set(n);
}

// ---------------------------------------------------------------- 真金猫（初稿，等 GPT 照图定稿：只换 goldGeo 里 'base' 那一段，GOLD_AT、GOLD_BONES、段名都不动）
/** 六件真货在金猫身上的位置。演出、第二幕拆装、第三幕招手都照这张表 */
export const GOLD_AT = {
  coin: { b: 'root', x: 0.2, y: 1.12, z: 1.08, rx: -0.2, ry: 0.05, rz: -0.06, s: 1 }, bell: { b: 'bell', x: 0, y: 1.72, z: 0.86, s: 0.56 }, eye: { b: 'head', x: 0.4, y: 2.5, z: 0.79, ry: 0.36, rx: -0.03, s: 0.92 },
  plaque: { b: 'root', x: 0, y: 0.45, z: 1.72, rx: -0.3, s: 0.86 }, whisker: { b: 'head', x: 1.22, y: 2.2, z: 0.72, ry: 0.32, rz: 0.06, s: 0.9 }, paw: { b: 'arm', x: -1.02, y: 1.84, z: 0.42, rz: 0.1, rx: 0.06, s: 1.02 },
};
/** 骨头 [名字, 上一节, x, y, z]：arm 肩膀、wrist 手腕（都绕 X 转就是招手）、bell 脖子下吊铃铛那一点 */
export const GOLD_BONES = [['root', null, 0, 0, 0], ['head', 'root', 0, 1.9, 0], ['bell', 'root', 0, 2.02, 0.72], ['tongue', 'bell', 0, 1.92, 0.86], ['arm', 'root', -0.72, 1.55, 0.2], ['wrist', 'arm', -1.08, 2.49, 0.49]];
const gb = (n) => GOLD_BONES.findIndex((b) => b[0] === n);
const goldBody = melt([[egg(0, 1.02, -0.08, 0.98, 0.86, 0.86)], [egg(0, 1.62, 0, 0.72, 0.6, 0.62), 0.3], [egg(0.66, 0.74, 0.36, 0.42, 0.46, 0.56), 0.12], [egg(-0.66, 0.74, 0.36, 0.42, 0.46, 0.56), 0.12], [egg(0.56, 0.46, 0.92, 0.25, 0.17, 0.34), 0.08], [egg(-0.56, 0.46, 0.92, 0.25, 0.17, 0.34), 0.08], [limb([[0.3, 0.52, -0.8, 0.2], [0.95, 0.5, -0.92, 0.19], [1.36, 0.62, -0.56, 0.17], [1.4, 0.98, -0.34, 0.16]]), 0.08], [limb([[0.66, 1.7, 0.16, 0.24], [0.96, 1.36, 0.5, 0.21], [0.74, 1.06, 0.96, 0.18], [0.52, 1.02, 1.16, 0.19]]), 0.1]]);
const goldHead = melt([[egg(0, 2.42, 0.04, 0.98, 0.72, 0.78)], [egg(0, 2.2, 0.5, 0.42, 0.26, 0.32), 0.24], [ear(0.56, 2.94, 0.02, 0.36, 0.5, 0.15, -0.26), 0.1], [ear(-0.56, 2.94, 0.02, 0.36, 0.5, 0.15, 0.26), 0.1]]);
/** 几何：段名 base（垫子、身子、头、右眼、右边胡须）stump（没装爪子时的断口）和六件真货的 id。k 疏密（第二幕三只猫同屏用 0.6） */
export const goldGeo = (k0 = 1) => once('gold' + k0, () => {
  const k = new Cast(true), S = { smooth: true }, sew = (f, pts, r = 0.022, c = INK) => k.add(seam(f, pts, r, { seg: pts.length * 2, rad: 5 }), c, 'gloss', { ao: 0 });
  const fit = hasCat(), AT = fit ? FIT.at : GOLD_AT; // 定稿的猫胖一圈，真货摆的地方跟着换
  if (fit) k.span('base', () => { k.face('doodle', 1.3, 0.87, lamp('doodle', 0.9, 0.9), { rx: H, y: -0.004 }); catBase(k, k0, W, (b, fn) => k.on(gb(b), fn)); const w = FIT.at.whisker; k.on(gb('head'), () => k.at({ ...w, x: -w.x, ry: PI - w.ry }, () => put('whisker')(k))); });
  else k.span('base', () => {
    k.add(lathe([[0, 0], [1.42, 0], [1.62, 0.09], [1.62, 0.2], [1.42, 0.3], [0, 0.33]], 36, 0.03, S), RED, 'velvet', { ao: 0.3 }); k.add(torus(1.61, 0.045, 5, 36), AU, GOLD, { y: 0.145, rx: H, ao: 0 }); // 坐垫
    k.face('doodle', 1.3, 0.87, lamp('doodle', 0.9, 0.9), { rx: H, y: -0.004 }); // 垫子底下那只粉笔小猫：躺倒了才看得见
    k.add(pour(goldBody, [-1.2, 0.02, -1.24], [1.7, 2.3, 1.5], 0.13 / k0), gild(goldBody), GOLD, { ao: 0 });
    for (const s of [1, -1]) for (const o of [-0.08, 0.08]) sew(goldBody, [[s * 0.56 + o, 0.5], [s * 0.56 + o * 1.05, 0.42], [s * 0.56 + o * 1.05, 0.35]], 0.016, DEEP);
    k.add(girdle(goldBody, 1.86, 0.085, { n: 28, rad: 7, up: 0.07, rock: -0.06 }), RED, 'gloss', { ao: 0 }); k.add(girdle(goldBody, 1.76, 0.026, { n: 28, rad: 5, up: 0.06, rock: -0.06 }), AU2, GOLD, { ao: 0 });
    k.on(gb('head'), () => {
      k.add(pour(goldHead, [-1.2, 1.55, -0.95], [1.2, 3.5, 1.1], 0.12 / k0), gild(goldHead), GOLD, { ao: 0 });
      for (const s of [1, -1]) { k.add(patch(goldHead, s * 0.57, 2.98, [[-0.17, -0.1], [0.17, -0.1], [0.09, 0.12], [0, 0.24], [-0.09, 0.12]].map(([x, y]) => [x - s * y * 0.27, y]), { t: 0.006 }), '#ee6a4a', 'satin', { ao: 0 }); k.add(patch(goldHead, s * 0.62, 2.16, oval(0.13, 0.085, 12), { t: 0.006 }), '#f0785a', 'satin', { ao: 0 }); }
      k.at({ x: -0.4, y: 2.5, z: 0.79, ry: -0.36, rx: -0.03, s: 0.92 }, () => PUT.eye(k)); // 右眼一直在；左眼是真货
      k.add(patch(goldHead, 0, 2.32, [[-0.11, 0.05], [0, 0.07], [0.11, 0.05], [0.05, -0.05], [0, -0.075], [-0.05, -0.05]], { t: 0.01, dome: 0.04 }), RED, 'gloss', { ao: 0 }); sew(goldHead, [[0, 2.27], [0, 2.18]]); for (const s of [1, -1]) sew(goldHead, [[0, 2.18], [s * 0.09, 2.09], [s * 0.2, 2.08], [s * 0.29, 2.15]]);
      for (const x of [-0.17, 0, 0.17]) sew(goldHead, [[x, 3.02], [x * 0.92, 2.9], [x * 0.85, 2.78 + Math.abs(x) * 0.3]], 0.026, '#b8650f');
      k.at({ x: -1.22, y: 2.2, z: 0.72, ry: PI - 0.32, rz: 0.06, s: 0.9 }, () => PUT.whisker(k));
    });
    k.on(gb('arm'), () => { const f = limb([[-0.62, 1.6, 0.14, 0.27], [-0.92, 1.66, 0.34, 0.26], [-1.02, 1.86, 0.42, 0.24]]); k.add(pour(f, [-1.4, 1.2, -0.25], [-0.2, 2.25, 0.8], 0.13 / k0), gild(f), GOLD, { ao: 0 }); });
  });
  k.span('stump', () => k.on(gb('arm'), () => fit ? catStump(k, W) : k.add(new THREE.CircleGeometry(0.17, 14), '#5a2408', BLACK, { x: -1.04, y: 2.1, z: 0.43, rx: -H, ao: 0 })));
  for (const id of CAT_PARTS) k.span(id, () => { const m = AT[id]; k.on(gb(m.b), () => k.at(m, () => (id === 'bell' ? put(id)(k, gb('tongue')) : id === 'paw' ? put(id)(k, gb('wrist')) : put(id)(k)))); });
  k.span('bell', () => k.on(gb('bell'), () => k.add(torus(0.07, 0.02, 5, 12), AU2, GOLD, { ...(fit ? FIT.ring : { y: 2.03, z: 0.83 }), ry: H, ao: 0 })));
  return k.geometry();
});
const goldShow = (list, lid = false) => ['base', ...list, ...(list.includes('paw') ? [] : ['stump']), lid ? '-open' : '-shut'];
/**
 * 真金猫，坐着 3.4 米高、宽 3.3、深 3。parts 装着哪几件（默认六件全在），k 疏密。
 * set(n | ids) 换；blink(合上?) 两只眼一起；其余和纸箱猫一样（arm pose wave tick kick light）
 */
export function goldCat({ parts = CAT_PARTS, k = 1 } = {}) {
  const o = alive(stage('gold', goldGeo(k), goldShow(listOf(parts)), hasCat() ? FIT.bones : GOLD_BONES), { arm: 0.5, wrist: 0.7, bell: 1 }); o.body = o.bones.root; o.head = o.bones.head; let list = [];
  o.set = (m) => { list = listOf(m); o.show(goldShow(list)); return o; }; o.blink = (on) => o.show(goldShow(list, on)); Object.defineProperty(o, 'parts', { get: () => list }); o.light('eye', 0.5); return o.set(parts);
}
