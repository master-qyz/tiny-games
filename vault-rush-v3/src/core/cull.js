// 实例剔除：渲染前从实例表里挑出"镜头看得见"和"影子会落进画面"的，只画这些。画面不变，只省顶点。
import * as THREE from 'three';

// 已经焊好、以后也不会移动或换父节点的一整块。几何和实例仍可单独显隐、切绘制范围。
const still = () => {};
export function fixedWorld(root) {
  root.updateWorldMatrix(true,true,true);
  root.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });
  root.updateMatrixWorld = still;
}

const matrices = (cap) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); a.setUsage(THREE.DynamicDrawUsage); return a; };
const tones = (cap) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); a.setUsage(THREE.DynamicDrawUsage); return a; };

/** 一组共用同一份矩阵的 InstancedMesh 的筛选器。all / tint 为完整的矩阵表与颜色表，由使用者填写；改动后 ver++ */
export class InstCull {
  constructor(meshes, cap, tinted = false) {
    this.meshes = meshes; this.cap = cap; this.all = new Float32Array(cap * 16); this.tint = null; if (tinted) this.color();
    this.sel = new Int16Array(cap); this.far = new Int16Array(cap); this.views = {}; this.ver = 0; this.ns = this.nv = 0; // ns：投影的个数（排在最前），nv：要画的总数
    const b = new THREE.Box3(); this.casts = false;
    for (const im of meshes) {
      if (!im.geometry.boundingBox) im.geometry.computeBoundingBox(); b.union(im.geometry.boundingBox);
      // 这里的实例表在世界坐标里，池子本身始终在原点。
      im.matrixAutoUpdate = im.matrixWorldAutoUpdate = false;
      im.userData.cast = im.castShadow; if (im.castShadow) this.casts = true; im.frustumCulled = false; im.count = 0;
      im.onBeforeShadow = () => { im.count = this.ns; }; im.onAfterShadow = () => { im.count = this.nv; };
    }
    this.c = b.getCenter(new THREE.Vector3()); this.r = b.getSize(new THREE.Vector3()).length() / 2;
  }
  color() {
    if (!this.tint) { this.tint = new Float32Array(this.cap * 3).fill(1); for (const im of this.meshes) im.instanceColor ||= tones(1); } // 先占个位：预编译要按“带颜色”的样子编，不然头一次画到时才编，会卡一下
    return this.tint;
  }
  /**
   * @param key 每个镜头各用一份缓冲（'main' | 'mirror' | 'reflect'），免得同一帧里改写正在用的数据
   * @param sun 有值时 sun.hit(x,y,z,r) 判断是否落在阴影贴图范围里
   */
  select(key, n, planes, sun, separate = false) {
    const A = this.all, S = this.sel, F = this.far, { x: cx, y: cy, z: cz } = this.c; let k = 0, f = 0;
    for (let i = 0, o = 0; i < n; i++, o += 16) {
      const s2 = Math.max(A[o] * A[o] + A[o + 1] * A[o + 1] + A[o + 2] * A[o + 2], A[o + 4] * A[o + 4] + A[o + 5] * A[o + 5] + A[o + 6] * A[o + 6], A[o + 8] * A[o + 8] + A[o + 9] * A[o + 9] + A[o + 10] * A[o + 10]);
      if (s2 < 1e-10) continue; // 已回收的空位
      const x = A[o] * cx + A[o + 4] * cy + A[o + 8] * cz + A[o + 12], y = A[o + 1] * cx + A[o + 5] * cy + A[o + 9] * cz + A[o + 13], z = A[o + 2] * cx + A[o + 6] * cy + A[o + 10] * cz + A[o + 14], r = this.r * Math.sqrt(s2);
      const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z; if (tiny && r * r < tiny * tiny * (dx * dx + dy * dy + dz * dz)) continue; // 远到只剩一两个像素
      if (sun && this.casts && sun.hit(x, y, z, r)) { S[k++] = i; continue; }
      let ok = true; for (let j = 0; ok && j < 6; j++) { const p = planes[j], q = p.normal; ok = q.x * x + q.y * y + q.z * z + p.constant >= -r; }
      if (ok) F[f++] = i;
    }
    const oldS=this.ns,oldV=this.nv;this.ns = k; for (let i = 0; i < f; i++) S[k++] = F[i];
    const nv = (this.nv = k), L = (this.views[key] ||= { n: -1, ver: -1, sel: new Int16Array(this.cap), attr: matrices(this.cap), tone: null });
    if (this.tint && !L.tone) { L.tone = tones(this.cap); L.ver = -1; }
    let same = L.n === nv && L.ver === this.ver; for (let i = 0; same && i < nv; i++) same = L.sel[i] === S[i];
    if (!same && nv) { // 名单和内容都没变就不重新上传
      const B = L.attr.array; for (let i = 0; i < nv; i++) { const o = S[i] * 16, q = i * 16; for (let j = 0; j < 16; j++) B[q + j] = A[o + j]; }
      L.sel.set(S.subarray(0, nv)); L.attr.clearUpdateRanges(); L.attr.addUpdateRange(0, nv * 16); L.attr.needsUpdate = true;
      if (L.tone) { const C = L.tone.array, T = this.tint; for (let i = 0; i < nv; i++) { const o = S[i] * 3, q = i * 3; C[q] = T[o]; C[q + 1] = T[o + 1]; C[q + 2] = T[o + 2]; } L.tone.clearUpdateRanges(); L.tone.addUpdateRange(0, nv * 3); L.tone.needsUpdate = true; }
    }
    L.n = nv; L.ver = this.ver;
    // 后视镜的实例表和主镜头不同。给它单独的网格和 VAO，几何、材质仍共享，省去来回绑定每列矩阵。
    if (separate && !this.mirror) this.mirror = this.meshes.map(im => {
      const m = new THREE.InstancedMesh(im.geometry, im.material, 0);
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.receiveShadow = im.receiveShadow; m.renderOrder = im.renderOrder; m.name = im.name;
      m.layers.mask = im.layers.mask & 2; im.layers.disable(1); im.parent.add(m); return m;
    });
    for (const im of separate ? this.mirror : this.meshes) { im.instanceMatrix = L.attr; im.instanceColor = L.tone; im.count = nv; im.visible = nv > 0; im.castShadow = im.userData.cast && this.ns > 0; }
    if(separate){this.ns=oldS;this.nv=oldV;} // 后视镜先筛，主镜头的投影还要用原来两段的长度
  }
}

const _fr = new THREE.Frustum(), _m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), T = new THREE.Vector3();
let half = 0, tiny = 0, reach = 1; const eye = new THREE.Vector3();
/** 按画质档：多小就不画（半径 / 距离），多远就不投影（占阴影范围的比例；小物件更近） */
const TINY = [0.013, 0.0085, 0.004, 0.0025], REACH = [0.4, 0.62, 0.8, 1];
const SUN = { hit(x, y, z, r) { const a = x - T.x, b = y - T.y, c = z - T.z, R = Math.min(half * reach, reach < 1 && r < 1.6 ? 8 + r * 11 : 999) + r; return Math.abs(a * X.x + b * X.y + c * X.z) < R && Math.abs(a * Y.x + b * Y.y + c * Y.z) < R; } };
/**
 * 挂在 scene.onBeforeRender 上：每次渲染（主镜头、后视镜）前各筛一遍。
 * @param sun 投影的平行光  @param each (visit) => 对每个池子调用 visit(cull, 实例数)
 * @param tier () => 画质档。给了就按档省掉远处的小东西和它们的影子，局内降档立刻见效
 */
export function cullBeforeRender(scene, camera, sun, each, tier = null, separate = false) {
  scene.onBeforeRender = (r, _s, cam) => {
    const q = tier ? tier() : -1; tiny = q < 0 ? 0 : TINY[q] * (cam === camera ? 1 : 2.2); reach = q < 0 ? 1 : REACH[q]; eye.setFromMatrixPosition(cam.matrixWorld);
    const main = cam === camera, shadow = main && r.shadowMap.enabled && sun.castShadow;
    _fr.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    if (shadow) { T.setFromMatrixPosition(sun.target.matrixWorld); Z.setFromMatrixPosition(sun.matrixWorld).sub(T).normalize(); X.set(0, 1, 0).cross(Z).normalize(); Y.crossVectors(Z, X); half = sun.shadow.camera.right; }
    const key = main ? 'main' : cam.userData.cullKey || 'mirror', split = separate && key === 'mirror';
    each((c, n) => { if ((split && c.mirror || c.meshes)[0].layers.test(cam.layers)) c.select(key, n, _fr.planes, shadow ? SUN : null, split); });
  };
}
