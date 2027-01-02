// 街上所有人的身子：远处的合成一张蒙皮网格、共用一副大骨架，一次画完；近处最多 8 个换成细的几何，各一张网格。
// 两种用同一套骨头和姿势（bones.js、acts.js），站位、动作分毫不差，换来换去看不出。几何从 looks.js 来
import * as THREE from 'three';
import { toySkin } from '../../art/materials.js';
import { NB, vanish } from './bones.js';
import { dataOf, takeGeo, freeGeo } from './looks.js';

/** 假骨架：矩阵由 bones.js 直接写，这里只管传给显卡 */
class Rig {
  constructor(people) { const px = Math.ceil(Math.sqrt(people * NB * 4) / 4) * 4; this.bones = { length: people * NB }; this.boneMatrices = new Float32Array(px * px * 4); this.boneTexture = new THREE.DataTexture(this.boneMatrices, px, px, THREE.RGBAFormat, THREE.FloatType); for (let i = 0; i < people; i++) vanish(this.boneMatrices, i * NB * 16); this.boneTexture.needsUpdate = true; }
  // 纹理宽度不动，骨头号不变。按这批街坊实际占几行来传，空名额只留在内存里。
  fit(n) {
    const t = this.boneTexture, { width, height } = t.image, rows = this.trim ? Math.max(1, Math.ceil(n * NB * 4 / width)) : width;
    if (rows !== height) { t.dispose(); t.image = { width, height: rows, data: this.boneMatrices }; t.needsUpdate = true; }
  }
  update() { if (this.dirty) { this.dirty = false; this.boneTexture.needsUpdate = true; } }
  computeBoneTexture() { return this; }
  dispose() { this.boneTexture.dispose(); }
}
// detached：骨头矩阵算出来的是这个网格自己的坐标，外面的组怎么摆就跟着怎么走
// 空几何也要带齐顶点属性：预编译时没有 normal，three 会编成“一面一个颜色”的版本，后来换上真几何它不重编，街上的人就全是硬棱角
const M0 = new THREE.Matrix4(), EMPTY = new THREE.BufferGeometry(); for (const [a, n] of [['position', 3], ['normal', 3], ['color', 3], ['pbr', 3], ['skinWeight', 4]]) EMPTY.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n), n)); EMPTY.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(4), 4));
const skinned = (geo, rig, name) => { const m = new THREE.SkinnedMesh(geo, geo.userData.mat || toySkin); m.matrixAutoUpdate = false; m.bindMode = 'detached'; m.bind(rig, M0); m.name = name; m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6); m.boundingSphere.center.y = .85; return m; };
const shadeOn = (r, o, c, sc, g) => { const s = g.userData.shade; if (s) { g.drawRange.start = s[0]; g.drawRange.count = s[1]; } }, shadeOff = (r, o, c, sc, g) => { const s = g.userData.shade; if (s) { g.drawRange.start = 0; g.drawRange.count = s[0]; } };

export class Crowd {
  /** max 街上最多几个人（庙会 45 + 伙计 + 演出临时来的）；near 近身的几个名额 */
  constructor({ max = 60, near = 8 } = {}) {
    this.max = max; this.group = new THREE.Group(); this.group.name = 'folk'; this.rig = new Rig(max); this.far = skinned(EMPTY, this.rig, 'folk_far'); this.far.frustumCulled = false; this.far.visible = false; this.far.onBeforeShadow = shadeOn; this.far.onAfterShadow = shadeOff; this.group.add(this.far); this.keys = []; this.spans = []; this.tris = 0;
    this.near = Array.from({ length: near }, (_, i) => { const rig = new Rig(1), m = skinned(EMPTY, rig, 'folk_near' + i); m.visible = false; m.onBeforeShadow = shadeOn; m.onAfterShadow = shadeOff; this.group.add(m); return { m, rig, who: -1, key: '' }; });
  }
  /** 骨头矩阵写到哪：第 i 个人在大骨架里、第 slot 个近身名额 */
  farAt(i) { this.rig.dirty = true; return [this.rig.boneMatrices, i * NB * 16]; }
  nearAt(slot) { this.near[slot].rig.dirty = true; return [this.near[slot].rig.boneMatrices, 0]; }
  hide(i) { this.rig.dirty = true; vanish(this.rig.boneMatrices, i * NB * 16); }

  /** 换一批人：list = [外形键, …]，第 i 个用第 i 段骨头。一样的不重拼。分步做，每一步最多建一个人的模型 */
  *build(list) {
    if (list.length > this.max) list = list.slice(0, this.max); this.rig.fit(list.length); if (list.join() === this.keys.join()) return; const D = []; for (const key of list) { const had = dataOf(key, 0, true); D.push(had || dataOf(key, 0)); if (!had) yield; }
    let nv = 0, ni = 0, ns = 0; for (const d of D) { nv += (d.pos.length + (d.cast?.pos.length || 0)) / 3; ni += d.idx.length; ns += d.shade?.length || 0; } // 投影用的粗替身接在后面：四五十个人，影子不用再照细的画一遍
    const A = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), color: new Float32Array(nv * 3), pbr: new Float32Array(nv * 3), skinWeight: new Float32Array(nv * 4) }, si = new Uint16Array(nv * 4), idx = new Uint32Array(ni + ns); let v = 0, k = 0, s = ni;
    this.spans.length = 0; D.forEach((d, i) => {
      this.spans.push({ start: k, count: d.idx.length, shade: s, size: d.shade?.length || 0, show: true });
      for (let q = 0; q < d.idx.length; q++) idx[k++] = d.idx[q] + v; if (d.shade) for (let q = 0; q < d.shade.length; q++) idx[s++] = d.shade[q] + v;
      for (const x of d.cast ? [d, d.cast] : [d]) { A.position.set(x.pos, v * 3); A.normal.set(x.nor, v * 3); A.color.set(x.col, v * 3); A.pbr.set(x.pbr, v * 3); A.skinWeight.set(x.sw, v * 4); for (let q = 0, o = v * 4, b = i * NB; q < x.si.length; q++) si[o + q] = x.si[q] + b; v += x.pos.length / 3; }
    });
    const g = new THREE.BufferGeometry(); for (const n in A) g.setAttribute(n, new THREE.BufferAttribute(A[n], n === 'skinWeight' ? 4 : 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); if (ns) { g.setDrawRange(0, ni); g.userData.shade = [ni, ns]; }
    this.source = idx; this.changed = true; if (this.far.geometry !== EMPTY) this.far.geometry.dispose(); this.far.geometry = g; this.far.visible = ni > 0; this.keys = [...list]; this.tris = ni / 3; for (let i = list.length; i < this.max; i++) this.hide(i);
  }
  /** 换到近景或离场的人不用再跟远景画一次。只在名单变化时收紧索引，骨头号和顶点不动。 */
  pack(people) {
    const spans = this.spans, g = this.far.geometry; if (!spans.length) return;
    for (let i = 0; i < spans.length; i++) { const p = people[i], s = spans[i], show = !!p && p.slot < 0 && !p.gone; if (s.show !== show) { s.show = show; this.changed = true; } }
    if (!this.changed) return; this.changed = false;
    const src = this.source; let k = 0; if (g.index.array === src) g.index.array = new Uint32Array(src.length);
    const out = g.index.array; for (const s of spans) if (s.show && s.count) { out.set(src.subarray(s.start, s.start + s.count), k); k += s.count; }
    g.setDrawRange(0, k); this.far.visible = k > 0; const n = k;
    for (const s of spans) if (s.show && s.size) { out.set(src.subarray(s.shade, s.shade + s.size), k); k += s.size; }
    g.userData.shade = k > n ? [n, k - n] : null; g.index.needsUpdate = true;
  }
  /** 第 slot 个名额给第 who 个人（-1 = 空着） */
  take(slot, who, key) {
    const n = this.near[slot]; if (n.who !== who) this.changed = true; n.who = who; n.m.visible = who >= 0;
    if (who < 0 || n.key !== key) { const old = n.m.geometry; n.m.geometry = who < 0 ? EMPTY : takeGeo(key); n.m.material = n.m.geometry.userData.mat || toySkin; n.key = who < 0 ? '' : key; freeGeo(old); }
  }
  /** 近身的那个人站在哪：给视锥裁剪用 */
  sphere(slot, x, y, z) { this.near[slot].m.boundingSphere.center.set(x, y + .85, z); }
  dispose() { if (this.far.geometry !== EMPTY) this.far.geometry.dispose(); this.rig.dispose(); this.near.forEach((n, i) => { this.take(i, -1); n.rig.dispose(); }); this.group.removeFromParent(); }
}

/** 单独一个人（银行里开门的店主、进场送行的）：{ root, animate(dt, st) }，由 folk.js 的 make() 包一层动作 */
export class Solo {
  constructor(key) { this.rig = new Rig(1); this.mesh = skinned(takeGeo(key), this.rig, key); this.mesh.onBeforeShadow = shadeOn; this.mesh.onAfterShadow = shadeOff; this.root = new THREE.Group(); this.root.add(this.mesh); }
  dispose() { this.root.removeFromParent(); freeGeo(this.mesh.geometry); this.mesh.geometry = EMPTY; this.rig.dispose(); }
}
