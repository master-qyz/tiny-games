// 街上所有人的身子：远处的合成一张蒙皮网格、共用一副大骨架，一次画完；近处最多 8 个换成细的几何，各一张网格。
// 两种用同一套骨头和姿势（bones.js、acts.js），站位、动作分毫不差，换来换去看不出。几何从 looks.js 来
import * as THREE from 'three';
import { toySkin } from '../../art/materials.js';
import { NB, vanish } from './bones.js';
import { atlasOf } from '../../art/castAtlas.js';
import { dataOf, takeGeo, freeGeo, playerSuit } from './looks.js';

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
    this.max = max; this.group = new THREE.Group(); this.group.name = 'folk'; this.rig = new Rig(max); this.far = skinned(EMPTY, this.rig, 'folk_far'); this.far.frustumCulled = false; this.far.visible = false; this.far.onBeforeShadow = shadeOn; this.far.onAfterShadow = shadeOff; this.group.add(this.far); this.keys = []; this.suit = ''; this.tris = 0;
    this.near = Array.from({ length: near }, (_, i) => { const rig = new Rig(1), m = skinned(EMPTY, rig, 'folk_near' + i); m.visible = false; m.onBeforeShadow = shadeOn; m.onAfterShadow = shadeOff; this.group.add(m); return { m, rig, who: -1, key: '' }; });
  }
  /** 骨头矩阵写到哪：第 i 个人在大骨架里、第 slot 个近身名额 */
  farAt(i) { this.rig.dirty = true; return [this.rig.boneMatrices, i * NB * 16]; }
  nearAt(slot) { this.near[slot].rig.dirty = true; return [this.near[slot].rig.boneMatrices, 0]; }
  hide(i) { this.rig.dirty = true; vanish(this.rig.boneMatrices, i * NB * 16); }

  /** 换一批人：list = [外形键, …]，第 i 个用第 i 段骨头。一样的不重拼。分步做，每一步最多建一个人的模型 */
  *build(list) {
    if (list.length > this.max) list = list.slice(0, this.max); this.rig.fit(list.length); const suit = list.some((k) => k.startsWith('player')) ? playerSuit() : ''; if (suit === this.suit && list.join() === this.keys.join()) return; const D = []; for (const key of list) { const had = dataOf(key, 0, true); D.push(had || dataOf(key, 0)); if (!had) yield; }
    let nv = 0, ni = 0, ns = 0; for (const d of D) { nv += (d.pos.length + (d.cast?.pos.length || 0)) / 3; ni += d.idx.length; ns += d.shade?.length || 0; } // 投影用的粗替身接在后面：四五十个人，影子不用再照细的画一遍
    const A = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), color: new Float32Array(nv * 3), pbr: new Float32Array(nv * 3), skinWeight: new Float32Array(nv * 4) }, si = new Uint16Array(nv * 4), idx = new Uint32Array(ni + ns); let v = 0, k = 0, s = ni;
    this.suit = suit; this.atlas = yield* atlasOf(D, this.atlas); if (this.atlas) A.uv = new Float32Array(nv * 2);
    this.far.material = this.atlas?.mat || toySkin;
    for (const { m } of this.near) if (m.visible) { const a = m.geometry.userData; m.material = this.atlas?.dress.get(a.print) || a.mat || toySkin; }
    D.forEach((d, i) => {
      for (let q = 0; q < d.idx.length; q++) idx[k++] = d.idx[q] + v; if (d.shade) for (let q = 0; q < d.shade.length; q++) idx[s++] = d.shade[q] + v;
      for (const x of d.cast ? [d, d.cast] : [d]) { A.position.set(x.pos, v * 3); A.normal.set(x.nor, v * 3); A.color.set(x.col, v * 3); this.atlas?.write(A.uv, A.color, v, x); A.pbr.set(x.pbr, v * 3); A.skinWeight.set(x.sw, v * 4); for (let q = 0, o = v * 4, b = i * NB; q < x.si.length; q++) si[o + q] = x.si[q] + b; v += x.pos.length / 3; }
    });
    const g = new THREE.BufferGeometry(); for (const n in A) g.setAttribute(n, new THREE.BufferAttribute(A[n], n === 'skinWeight' ? 4 : n === 'uv' ? 2 : 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); if (ns) { g.setDrawRange(0, ni); g.userData.shade = [ni, ns]; }
    if (this.far.geometry !== EMPTY) this.far.geometry.dispose(); this.far.geometry = g; this.far.visible = ni > 0; this.keys = [...list]; this.tris = ni / 3; for (let i = list.length; i < this.max; i++) this.hide(i);
  }
  // 近身和离场都用原来的 vanish 收掉。只剩近身时整张网不用画，绝不为切换名额重传索引。
  pack(people) { this.far.visible = this.tris > 0 && people.some((p) => p.slot < 0 && !p.gone && !p.spec?.ghost); }
  /** 第 slot 个名额给第 who 个人（-1 = 空着） */
  take(slot, who, key) {
    const n = this.near[slot];
    // 远处分帧走，交回名额时先沿用上一帧的姿势。否则刚离开近景的人会消失一帧。
    if (n.who >= 0 && n.who !== who) { this.rig.boneMatrices.set(n.rig.boneMatrices.subarray(0, NB * 16), n.who * NB * 16); this.rig.dirty = true; }
    if (who >= 0 && n.who !== who) { n.rig.boneMatrices.set(this.rig.boneMatrices.subarray(who * NB * 16, (who + 1) * NB * 16)); n.rig.dirty = true; }
    n.who = who; n.m.visible = who >= 0;
    const suit = key?.startsWith('player') ? playerSuit() : '';
    if (who < 0 || n.key !== key || n.suit !== suit) { n.suit = suit; const old = n.m.geometry; n.m.geometry = who < 0 ? EMPTY : takeGeo(key); n.key = who < 0 ? '' : key; freeGeo(old); }
    const data = n.m.geometry.userData; n.m.material = this.atlas?.dress.get(data.print) || data.mat || toySkin;
  }
  /** 近身的那个人站在哪：给视锥裁剪用 */
  sphere(slot, x, y, z) { this.near[slot].m.boundingSphere.center.set(x, y + .85, z); }
  dispose() { this.atlas?.dispose(); if (this.far.geometry !== EMPTY) this.far.geometry.dispose(); this.rig.dispose(); this.near.forEach((n, i) => { this.take(i, -1); n.rig.dispose(); }); this.group.removeFromParent(); }
}

/** 单独一个人（银行里开门的店主、进场送行的）：{ root, animate(dt, st) }，由 folk.js 的 make() 包一层动作 */
export class Solo {
  constructor(key) { this.rig = new Rig(1); this.mesh = skinned(takeGeo(key), this.rig, key); this.mesh.onBeforeShadow = shadeOn; this.mesh.onAfterShadow = shadeOff; this.root = new THREE.Group(); this.root.add(this.mesh); }
  dispose() { this.root.removeFromParent(); freeGeo(this.mesh.geometry); this.mesh.geometry = EMPTY; this.rig.dispose(); }
}
