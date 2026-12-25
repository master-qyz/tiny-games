// 实例化与合批工具：把任意 Object3D 模板变成实例池 / 把静态陈设合并成极少的 draw call
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { InstCull } from '../core/cull.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
/** 位姿 → 矩阵（共用临时量，立即使用） */
export function pose(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1, sy = s) {
  return _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll)), _s.set(s, sy, s));
}

/** 任意模板（可含多个子网格）的实例池。每个子网格一个 InstancedMesh；cull 为真时只画镜头里看得见的，要求 parent 不带变换（见 core/cull.js） */
export class InstPool {
  constructor(template, cap, parent, { cast = true, receive = true, order = 0, cull = false } = {}) {
    this.cap = cap; this.hi = 0; this.free = [];
    this.parts = [];
    this._t = new THREE.Matrix4();
    template.updateMatrixWorld(true);
    template.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, cull ? 0 : cap);
      im.count = 0; im.frustumCulled = false; im.castShadow = cast && o.castShadow; im.receiveShadow = receive; im.renderOrder = order;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parts.push({ im, local: o.matrixWorld.clone(), id: o.matrixWorld.equals(IDENT), cull: cull ? new InstCull([im], cap) : null });
      parent.add(im);
    });
  }
  alloc() {
    const i = this.free.length ? this.free.pop() : this.hi < this.cap ? this.hi++ : -1;
    if (i >= 0) { for (const p of this.parts) if (!p.cull) p.im.count = this.hi; this.tint(i, null); }
    return i;
  }
  release(i) { if (i < 0) return; this.set(i, ZERO); this.free.push(i); }
  set(i, m) {
    if (i < 0) return;
    for (const p of this.parts) {
      const w = p.id ? m : this._t.multiplyMatrices(m, p.local);
      if (p.cull) { w.toArray(p.cull.all, i * 16); p.cull.ver++; } else { p.im.setMatrixAt(i, w); p.im.instanceMatrix.needsUpdate = true; }
    }
  }
  /** 着色（乘法），null 复位为白 */
  tint(i, color) {
    if (i < 0) return;
    for (const p of this.parts) {
      if (p.cull) { if (color || p.cull.tint) { (color ? _c.set(color) : _c.setRGB(1, 1, 1)).toArray(p.cull.color(), i * 3); p.cull.ver++; } continue; }
      if (!p.im.instanceColor) { if (!color) continue; p.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); p.im.material.needsUpdate = true; }
      p.im.setColorAt(i, color ? _c.set(color) : _c.setRGB(1, 1, 1)); p.im.instanceColor.needsUpdate = true;
    }
  }
}
const IDENT = new THREE.Matrix4();

/** 一组会动但几何体相同的小部件（保管箱门）合成实例；对象不进场景图，只借它算矩阵 */
export class InstBatch {
  constructor(parent) { this.parent = parent; this.groups = new Map(); this.objs = new Map(); }
  add(obj) { // 先全部 add，再 build
    const list = [];
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const k = o.geometry.uuid + o.material.uuid;
      const g = this.groups.get(k) || this.groups.set(k, { geo: o.geometry, mat: o.material, n: 0, cast: o.castShadow }).get(k);
      list.push({ o, g, i: g.n++ });
    });
    this.objs.set(obj, list);
  }
  build({ cast = false } = {}) {
    for (const g of this.groups.values()) {
      g.im = new THREE.InstancedMesh(g.geo, g.mat, g.n); g.im.frustumCulled = false; g.im.castShadow = cast && g.cast; g.im.receiveShadow = true;
      this.parent.add(g.im);
    }
    for (const o of this.objs.keys()) this.refresh(o);
  }
  refresh(obj) {
    obj.updateWorldMatrix(true, true);
    for (const { o, g, i } of this.objs.get(obj)) { g.im.setMatrixAt(i, o.visible ? o.matrixWorld : ZERO); g.im.instanceMatrix.needsUpdate = true; }
  }
}

/** 把一批静态物体按材质合并。返回 Group；原物体不应再加进场景 */
export function bakeStatic(objs, { cast = true } = {}) {
  const by = new Map(), out = new THREE.Group();
  for (const root of objs) {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!o.isMesh || o.userData.nobake) return;
      for (let p = o; p; p = p.parent) if (!p.visible) return;
      const has = Object.keys(o.geometry.attributes).sort().join();
      const k = o.material.uuid + has + (o.geometry.index ? 'i' : 'n') + o.castShadow;
      const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
      if (o.matrixWorld.determinant() < 0 && g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
      (by.get(k) || by.set(k, { mat: o.material, cast: o.castShadow, geos: [] }).get(k)).geos.push(g);
    });
  }
  for (const { mat, geos, cast: c } of by.values()) {
    const g = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    if (geos.length > 1) for (const x of geos) x.dispose();
    if (!g) continue;
    g.userData = {};
    const m = new THREE.Mesh(g, mat); m.castShadow = cast && c; m.receiveShadow = true;
    out.add(m);
  }
  return out;
}
