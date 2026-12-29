// 街上的一块（一家店、一样摆设）：两三个网格、点选盒、投影替身、光晕、会动的零件。材质按块留着反复用，绝不跟着几何一起放掉。
import * as THREE from 'three';
import { CityKit, cityMat } from '../art/buildings.js';
import { xform } from '../art/kit.js';
import { ToyMaterial, toyInst, toyMat } from '../art/materials.js';
import { setCityLook } from '../art/facade.js';
import { timeOf } from '../art/times.js';
import { makeRng } from '../core/util.js';

// ---------------------------------------------------------------- 材质：每块一套克隆，着色器是同一份，只有“自己亮多少”各管各的
const pool = new Map(), MATS = ['city', 'sign', 'toy', 'inst']; let signTex = null;
/** 一块用的四种材质：city 墙和小件、sign 招牌图集、toy 会动的零件、inst 一批一批的零件。lamp(k) 设自发光倍率 */
export function matsOf(id) {
  let m = pool.get(id); if (m) return m; const share = (m) => { m.userData.shared = true; return m; };
  // 招牌本来就是新材质。再克隆一次，留在环境反射名单里的原件就会一直抓住旧图集。
  m = { city: share(cityMat().clone()), sign: share(new ToyMaterial({ map: signTex, alphaTest: .4 })), toy: share(toyMat.clone()), inst: share(toyInst.clone()), lamp(k) { for (const n of MATS) this[n].glow.value = k; } }; pool.set(id, m); return m;
}
/** 图集换了一张、画质档变了以后，把克隆出去的材质对齐 */
export function syncMats(tex = signTex) { signTex = tex; for (const m of pool.values()) { if (m.city.map !== cityMat().map) m.city.map = cityMat().map; m.sign.map = signTex; } }
/** 楼面的公共设定（画质档、不湿、窗里是暖光）。银行、公路进场会改成它们的，所以每次回街都要重设一遍 */
export function streetLook(tier) { setCityLook(timeOf('night'), tier); syncMats(); }
export function recompile() { for (const m of pool.values()) for (const n of MATS) m[n].needsUpdate = true; }

// ---------------------------------------------------------------- 投影替身
const ICO = new THREE.IcosahedronGeometry(1, 1), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const CUBE = [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0]]; // 八个角：x + 2y + 4z
/** 一件零件该拿什么投影：盒子 12 面；圆的拿 80 面的球；小件不投。mode true 用真几何，false 不投 */
function castOf(out, geo, M, mode) {
  if (mode === false) return; const P = geo.attributes.position, n = P.count, I = geo.index?.array, tris = (I ? I.length : n) / 3; geo.computeBoundingBox(); const b = geo.boundingBox, s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], q = [...s].sort((a, c) => c - a);
  const E = M.elements, k = Math.cbrt(Math.abs(M.determinant())) || 1; if (mode !== true && (q[0] * k < 0.42 || q[1] * k < (q[0] * k > 2.4 ? 0.06 : 0.2) || q[2] < 0.004)) return;
  const put = (x, y, z) => out.push(E[0] * x + E[4] * y + E[8] * z + E[12], E[1] * x + E[5] * y + E[9] * z + E[13], E[2] * x + E[6] * y + E[10] * z + E[14]), flip = M.determinant() < 0;
  const tri = (a, c, d) => { put(...a); flip ? (put(...d), put(...c)) : (put(...c), put(...d)); };
  let boxy = q[1] < 0.2; if (!boxy && n < 130) { boxy = true; const t = 0.07; for (let i = 0; i < n && boxy; i++) { let h = 0; for (const [v, lo, hi] of [[P.getX(i), b.min.x, b.max.x], [P.getY(i), b.min.y, b.max.y], [P.getZ(i), b.min.z, b.max.z]]) if (v - lo < t || hi - v < t) h++; boxy = h > 1; } }
  if (mode !== true && boxy) { const c = (i) => [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z]; for (const [a, d, e, f] of CUBE) { tri(c(a), c(e), c(d)); tri(c(a), c(f), c(e)); } return; }
  if (mode === true || tris <= 170) { const at = (i) => { const j = I ? I[i] : i; return [P.getX(j), P.getY(j), P.getZ(j)]; }; for (let i = 0; i < tris * 3; i += 3) tri(at(i), at(i + 1), at(i + 2)); return; }
  const p = ICO.attributes.position, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2, at = (i) => [cx + (p.getX(i) * s[0]) / 2, cy + (p.getY(i) * s[1]) / 2, cz + (p.getZ(i) * s[2]) / 2]; for (let i = 0; i < p.count; i += 3) tri(at(i), at(i + 1), at(i + 2));
}

/** 一组同步摆放的零件：k 普通件、s 招牌件。店文件里的 c 就是它。lv 几级，wreck 是不是工地 */
export class Grp {
  constructor(atlas, { lv = 0, wreck = false, seed = 1, ao = 0.22, lite = false } = {}) { this.k = new CityKit({ ao }); this.s = new CityKit({ ao: 0 }); this.atlas = atlas; this.lv = lv; this.wreck = wreck; this.lite = lite; this.r = makeRng(seed); this.cast = []; this.cells = []; }
  /** 招牌亮几成：一级只亮一半的灯 */
  get se() { return [0, 0.24, 0.5, 0.56][this.lv]; }
  at(o, fn) { this.k.at(o, () => this.s.at(o, () => fn(this))); return this; }
  /** o.cast：true 用真几何投影，false 不投；不写就自己判断 */
  add(g, c, s, o = {}) { if (o.cast !== false) castOf(this.cast, g, _m.multiplyMatrices(this.k.M, xform(o)), o.cast); this.k.add(g, c, s, o); return this; }
  /** 贴一块自己画的牌面，正面朝 +Z。e 自发光，k 清晰倍数 */
  face(key, w, h, draw, o = {}, e = 0, k = 1, tint = '#fff') { const [a, t, b, d] = this.atlas.put(key, w, h, draw, k); this.cells.push(key); this.s.add(o.geo || new THREE.PlaneGeometry(w, h), tint, [o.rough ?? 0.7, 0, e], { ...o, ao: 0, uvs: o.uv ? o.uv([a, t, b, d]) : [a, t, b, t, a, d, b, d] }); return this; }
  cell(c, w, h, col, surf, o) { this.k.cell(c, w, h, col, surf, o); return this; }
}

/** 画的顺序：0 人、车、摆设 → 1 店面 → 3 地面 → 4 远楼。从近到远，被挡住的像素不重复上色 */
export class Chunk {
  /** g 是搭好的 Grp；at [x, z, 朝向]；art 店文件（给 glow movers）；size [宽, 高, 深] 点选盒；front 往前多包多少 */
  constructor(id, g, { at = [0, 0, 0], y = 0, mats = matsOf(id), glow = [], movers = [], door = null, size = null, front = 0.6, kind = 'shop', lv = 0 } = {}) {
    this.id = id; this.kind = kind; const { atlas, cells } = g; this.free = () => { atlas.free(cells.splice(0)); }; /* 别抓着 g：里头是搭模型用的原始数字，一条街十几兆，上了显卡就没用了 */ this.lv = lv; this.mats = mats; this.glow = glow; this.movers = movers; this.door = door; this.group = new THREE.Group(); this.group.name = id; this.group.position.set(at[0], y, at[1]); this.group.rotation.y = at[2] || 0; this.group.updateMatrixWorld(true); this.meshes = []; this.lit = 1; this.tris = 0;
    const mk = (K, m) => { if (!K.idx.length) return; const q = new THREE.Mesh(K.geometry(), m); q.matrixAutoUpdate = q.castShadow = false; q.receiveShadow = true; q.name = id; q.renderOrder = kind === 'shop' ? 1 : 0; this.tris += K.idx.length / 3; this.group.add(q); this.meshes.push(q); }; mk(g.k, mats.city); mk(g.s, mats.sign);
    this.shade = new Float32Array(g.cast); const E = this.group.matrixWorld.elements, S = this.shade; for (let i = 0; i < S.length; i += 3) { const x = S[i], Y = S[i + 1], z = S[i + 2]; S[i] = E[0] * x + E[4] * Y + E[8] * z + E[12]; S[i + 1] = E[1] * x + E[5] * Y + E[9] * z + E[13]; S[i + 2] = E[2] * x + E[6] * Y + E[10] * z + E[14]; }
    this.pick = new THREE.Box3(); if (size) { const [w, h, d] = size; for (const a of [-w / 2, w / 2]) for (const c of [-d, front]) for (const b of [0, h]) this.pick.expandByPoint(_v.set(a, b, c).applyMatrix4(this.group.matrixWorld)); }
  }
  /** 局部点 → 世界坐标 */
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.group.matrixWorld); }
  /** 揭幕时整块压弹：锚在地面 */
  pop(k) { this.group.scale.set(1 + (1 - k) * 0.35, k, 1 + (1 - k) * 0.35); }
  dispose() { this.free(); this.group.removeFromParent(); for (const m of this.meshes) m.geometry.dispose(); this.meshes = []; this.group.clear(); }
}
/** 全街的投影替身合成一个网格：只投影，不出画面。换一块就重拼 */
export class Shade {
  constructor() { const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); m.userData.shared = true; this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.mesh.name = 'casters'; this.mesh.matrixAutoUpdate = false; }
  build(chunks) { let n = 0; for (const c of chunks) n += c.shade.length; const a = new Float32Array(n); n = 0; for (const c of chunks) { a.set(c.shade, n); n += c.shade.length; } this.mesh.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.mesh.geometry = g; this.tris = n / 9; }
  /** 平行光只画背面。光向不变时反复用同一份索引，天色过渡和开场压扁街道时用全套。 */
  sun(dir, moving) {
    const g = this.mesh.geometry, a = g.attributes.position.array;
    if (moving) { g.setDrawRange(0, Infinity); return; }
    if (!g.index || !this.dir.equals(dir)) {
      (this.dir ||= new THREE.Vector3()).copy(dir); if (!g.index) g.setIndex(new THREE.BufferAttribute(new Uint32Array(a.length / 3), 1));
      const idx = g.index.array; let n = 0, end = idx.length;
      for (let i = 0; i < a.length; i += 9) {
        const x = a[i + 3] - a[i], y = a[i + 4] - a[i + 1], z = a[i + 5] - a[i + 2], u = a[i + 6] - a[i], v = a[i + 7] - a[i + 1], w = a[i + 8] - a[i + 2];
        const back = (y * w - z * v) * dir.x + (z * u - x * w) * dir.y + (x * v - y * u) * dir.z <= 0, j = back ? n : end - 3;
        idx[j] = i / 3; idx[j + 1] = i / 3 + 1; idx[j + 2] = i / 3 + 2; if (back) n += 3; else end -= 3;
      }
      this.count = n; g.index.needsUpdate = true;
    }
    g.setDrawRange(0, this.count);
  }
  dispose() { this.mesh.geometry.dispose(); }
}

