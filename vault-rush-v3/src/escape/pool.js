// 实例化工具：把任意模型烘焙成"按材质合并的几何体"，再用 InstancedMesh 批量摆放。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { InstCull } from '../core/cull.js';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** 模型 → [{geometry, material, cast}]，几何体已变换到模型根坐标系 */
export function flatten(proto) {
  proto.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(proto.matrixWorld).invert(), m = new THREE.Matrix4();
  const groups = new Map();
  proto.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !visibleUpTo(o, proto)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((material, mi) => {
      let g = o.geometry.clone(); g.userData = {}; // 克隆会带上 shared 标记，清掉才能随场景释放
      if (mats.length > 1) {
        if (g.index) g = g.toNonIndexed();
        const grp = o.geometry.groups.filter((x) => x.materialIndex === mi);
        if (!grp.length) return;
        g = subset(g, grp);
      }
      g.morphAttributes = {}; g.groups = [];
      m.multiplyMatrices(inv, o.matrixWorld);
      g.applyMatrix4(m);
      if (m.determinant() < 0) { if (g.index) g = g.toNonIndexed(); flip(g); }
      const k = material.uuid;
      (groups.get(k) || groups.set(k, { material, list: [], cast: false }).get(k)).list.push(g);
      if (o.castShadow) groups.get(k).cast = true;
    });
  });
  const out = [];
  for (const grp of groups.values()) {
    const { material, cast } = grp;
    // 有索引的保留索引；混用时统一拆开
    const list = grp.list.every((g) => g.index) ? grp.list : grp.list.map((g) => (g.index ? g.toNonIndexed() : g));
    // 只保留所有几何体都有的属性，且类型一致才能合并
    const common = Object.keys(list[0].attributes).filter((a) => list.every((g) => g.attributes[a] && g.attributes[a].itemSize === list[0].attributes[a].itemSize));
    for (const g of list) for (const a of Object.keys(g.attributes)) {
      if (!common.includes(a)) g.deleteAttribute(a);
      else if (!(g.attributes[a].array instanceof Float32Array)) g.setAttribute(a, toFloat(g.attributes[a]));
    }
    const geometry = list.length > 1 ? mergeGeometries(list, false) : list[0];
    if (!geometry) continue;
    if (list.length > 1) list.forEach((g) => g.dispose());
    geometry.userData = {}; geometry.computeBoundingSphere();
    out.push({ geometry, material, cast });
  }
  return out;
}
function visibleUpTo(o, root) { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === root) return true; } return true; }
function toFloat(a) { const n = a.count * a.itemSize, f = new Float32Array(n); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); return new THREE.BufferAttribute(f, a.itemSize); }
function subset(g, grp) {
  const r = new THREE.BufferGeometry();
  for (const k in g.attributes) {
    const a = g.attributes[k], parts = grp.map((x) => a.array.slice(x.start * a.itemSize, (x.start + x.count) * a.itemSize));
    const arr = new a.array.constructor(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
    for (const p of parts) { arr.set(p, o); o += p.length; }
    r.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  return r;
}
function flip(g) {
  for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, A = a.array; for (let i = 0; i + 2 < a.count; i += 3) for (let j = 0; j < n; j++) { const p = (i + 1) * n + j, q = (i + 2) * n + j, t = A[p]; A[p] = A[q]; A[q] = t; } }
}
/** 模型包围盒尺寸 */
export function measure(proto) {
  const b = new THREE.Box3().setFromObject(proto), size = b.getSize(new THREE.Vector3());
  return { x: size.x, y: size.y, z: size.z, min: b.min.clone(), max: b.max.clone() };
}

/** 一种实例化物件。每帧或每次街区更新时 begin → push... → end；cull 为真时只画镜头里看得见的（见 core/cull.js） */
export class Pool {
  constructor(parent, proto, cap, { cast, receive = true, colors = false, cull = false } = {}) {
    this.size = measure(proto);
    this.cap = cap; this.n = 0;
    this.meshes = flatten(proto).map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, cull ? 0 : cap);
      im.castShadow = cast ?? p.cast; im.receiveShadow = receive; im.frustumCulled = false; im.count = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parent.add(im);
      return im;
    });
    this.cull = cull ? new InstCull(this.meshes, cap, colors) : null;
  }
  begin() { this.n = 0; }
  push(m) {
    if (this.n >= this.cap) return -1; const e = m.elements || m;
    if (this.cull) this.cull.all.set(e, this.n * 16); else for (const im of this.meshes) im.instanceMatrix.array.set(e, this.n * 16);
    return this.n++;
  }
  end() {
    if (this.cull) { this.cull.ver++; return; }
    for (const im of this.meshes) { im.count = this.n; im.visible = this.n > 0; im.instanceMatrix.needsUpdate = true; }
  }
}
export { ZERO };

/**
 * 街景物件库：按街区(chunk)登记静态摆放，街区进出时重建实例表。
 * def(name, factory, cap) 惰性建模；list 为某街区的摆放清单。
 */
export class Props {
  constructor(parent, track) { this.parent = parent; this.track = track; this.onPool = null; this.pools = new Map(); this.defs = new Map(); this._m = new THREE.Matrix4(); }
  def(name, factory, cap = 48, opt) { this.defs.set(name, { factory, cap, opt }); return this; }
  pool(name) {
    let p = this.pools.get(name);
    if (!p) {
      const d = this.defs.get(name);
      if (!d) throw new Error('未登记的街景物件: ' + name);
      p = new Pool(this.parent, d.factory(), d.cap, { ...d.opt, cull: true });
      this.pools.set(name, p); for (const m of p.meshes) m.name = name; this.onPool?.(name, p);
    }
    return p;
  }
  size(name) { return this.pool(name).size; }
  put(list, name, s, x, y = 0, yaw = 0, scale = 1, pitch = 0, roll = 0, sy = scale, sz = scale) {
    this.track.matrix(this._m, s, x, y, yaw, pitch, roll, scale, sy, sz);
    list.push(this.pool(name), Float32Array.from(this._m.elements));
  }
  rebuild(lists) {
    for (const p of this.pools.values()) p.begin();
    for (const l of lists) for (let i = 0; i < l.length; i += 2) l[i].push(l[i + 1]);
    for (const p of this.pools.values()) p.end();
  }
}
