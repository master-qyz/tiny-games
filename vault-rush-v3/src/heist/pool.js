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
  constructor(template, cap, parent, { cast = true, receive = true, order = 0, cull = false, tint = false } = {}) { // tint：会变色的先备好颜色表，免得第一次变色时重新编译
    this.cap = cap; this.hi = 0; this.free = [];
    this.parts = [];
    this._t = new THREE.Matrix4();
    template.updateMatrixWorld(true);
    template.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, cull ? 0 : cap);
      im.count = 0; im.frustumCulled = false; im.castShadow = cast && o.castShadow; im.receiveShadow = receive; im.renderOrder = order;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint && cull) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3); // 占位，筛选时换成真表
      this.parts.push({ im, local: o.matrixWorld.clone(), id: o.matrixWorld.equals(IDENT), cull: cull ? new InstCull([im], cap, tint) : null });
      if (tint && cull) { const b = im.onBeforeShadow, f = im.onAfterShadow; let c = null; im.onBeforeShadow = () => { b(); c = im.instanceColor; im.instanceColor = null; }; im.onAfterShadow = () => { f(); im.instanceColor = c; }; } // 影子用不着颜色，摘掉颜色表就能和别的实例共用一个投影着色器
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
      if (p.cull) { w.toArray(p.cull.all, i * 16); p.cull.ver++; continue; }
      // 车厢装一捆只传一个货位。车在镜头外时，积攒的改动合成一段，连换货、腾空的位置一起传。
      p.im.setMatrixAt(i, w);
      const a = p.im.instanceMatrix, r = a.updateRanges[0], at = i * a.itemSize;
      if (!r) a.addUpdateRange(at, a.itemSize);
      else { const end = Math.max(r.start + r.count, at + a.itemSize); r.start = Math.min(r.start, at); r.count = end - r.start; }
      a.needsUpdate = true;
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

/** 一组会动但几何体相同的小部件（保管箱门）合成实例；对象不进场景图，只借它算矩阵。size > 0 时按边长 size 米分块，镜头外的整块剔掉 */
export class InstBatch {
  constructor(parent, size = 0) { this.size = size; this.parent = parent; this.groups = new Map(); this.objs = new Map(); }
  add(obj) { // 先全部 add，再 build
    const list = [], s = this.size; obj.updateWorldMatrix(true, false); const E = obj.matrixWorld.elements, cell = s ? Math.floor(E[12] / s) + ',' + Math.floor(E[14] / s) : '';
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const k = o.geometry.uuid + o.material.uuid + cell;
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
    if (this.size) for (const g of this.groups.values()) { g.im.computeBoundingSphere(); g.im.boundingSphere.radius += 0.7; g.im.frustumCulled = true; } // 放宽 0.7m：门会甩开
  }
  refresh(obj) {
    obj.updateWorldMatrix(true, true);
    for (const { o, g, i } of this.objs.get(obj)) { g.im.setMatrixAt(i, o.visible ? o.matrixWorld : ZERO); g.im.instanceMatrix.needsUpdate = true; }
  }
}

/**
 * 影子也只画"会落进画面"的：把物件沿光线拉到地面，扫过的这段（胶囊形）完全在镜头外就不投影，画完当场恢复。
 * 挂在 cullBeforeRender 之后；实例化的物件由它自己管。rig 提供 sun / L3（指向光源）
 */
export function trimShadows(scene, camera, rig, rooms = []) {
  const pre = scene.onBeforeRender, off = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), D = rig.L3;
  // 只收焊好的房间陈设。另挂在场景里的门、角色和货物仍按原来的方法处理。
  const hidden = [], blocks = [];
  for (const {grp} of rooms) if (grp.children.length) {
    const box = new THREE.Box3().setFromObject(grp), shadow = box.clone();
    if (box.isEmpty()) continue;
    shadow.union(box.clone().translate(D.clone().multiplyScalar(-Math.max(0,box.max.y)/D.y)));
    const update = grp.updateMatrixWorld;
    // 盖板弹开时整间屋子沿 Y 轴长起来，其余时间位置不变。
    grp.traverse(o => { o.matrixAutoUpdate = false; });
    let y = grp.scale.y;
    grp.updateMatrixWorld = function () {
      if (y === this.scale.y) return;
      y = this.scale.y; this.updateMatrix(); update.call(this,true);
    };
    blocks.push({grp,box,shadow});
  }
  const visit = (o) => {
    if (!o.visible || o.isBone) return;
    if (o.isMesh && o.castShadow && o.frustumCulled && !o.isInstancedMesh && !o.isBatchedMesh) { // 关了视锥剔除的不动：黑幕里先露一面的（S.warm）影子也得真画一次，不然它的影子着色器要等露头那一刻才编
      const b = o.boundingSphere || o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); sp.copy(b).applyMatrix4(o.matrixWorld); const c = sp.center, r = sp.radius, t = Math.max(0, c.y) / D.y;
      for (const p of fr.planes) { const n = p.normal, d = n.x * c.x + n.y * c.y + n.z * c.z + p.constant, e = d - (n.x * D.x + n.y * D.y + n.z * D.z) * t; if (d < -r && e < -r) { o.castShadow = false; off.push(o); break; } }
    }
    for (const q of o.children) visit(q);
  };
  scene.onBeforeRender = (r,s,cam) => {
    pre(r,s,cam); if (cam !== camera) return;
    const cast = r.shadowMap.enabled && r.shadowMap.autoUpdate && rig.sun.castShadow;
    if (!cast && !blocks.length) return;
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    for (const {grp,box,shadow} of blocks) if (grp.visible && grp.scale.y === 1 && !fr.intersectsBox(cast ? shadow : box)) { grp.visible = false; hidden.push(grp); }
    // 触屏已经按视野裁好灯的视锥，合批和普通物体各自按它筛一次即可。
    if (cast && !(rig.S?.engine.fastPath && r.padAccess)) visit(scene);
  };
  scene.onAfterRender = () => { for (const g of hidden) g.visible = true; hidden.length = 0; for (const o of off) o.castShadow = true; off.length = 0; };
}

/** 把一批静态物体按材质合并，size > 0 时再按边长 size 米的格子分块（镜头外的整块剔掉）。返回 Group；原物体不应再加进场景 */
export function bakeStatic(objs, { cast = true, size = 0, name = '', toySize = 0, toyMat = null } = {}) {
  const by = new Map(), out = new THREE.Group();
  for (const root of objs) {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!o.isMesh || o.userData.nobake) return;
      for (let p = o; p; p = p.parent) if (!p.visible) return;
      const has = Object.keys(o.geometry.attributes).sort().join();
      const span = toySize && o.material === toyMat ? toySize : size, k = o.material.uuid + has + (o.geometry.index ? 'i' : 'n') + o.castShadow + (span ? Math.floor(o.matrixWorld.elements[12] / span) + ',' + Math.floor(o.matrixWorld.elements[14] / span) : '');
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
    const m = new THREE.Mesh(g, mat); m.castShadow = cast && c; m.receiveShadow = true; m.name = name;
    out.add(m);
  }
  return out;
}
