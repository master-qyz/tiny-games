// 全场合批：凡是用玩具材质、位置不带蒙皮的网格（墙、陈设、闸门、展柜框、激光柱、面包车壳……）收进一个 BatchedMesh，
// 一次绘制画完；镜头、影子、倒影各自按件剔除，所以分成多少块、分成多少间房都不多花绘制次数。
// 用的人不用改写法：原来的网格还在场景树里，照样移动、藏起来、挂到别人身上、拿走，这里每次渲染前抄一遍位置和显隐。
//   换了几何体或材质的，自动退出合批、恢复成普通网格。中途才造出来的网格不收，照常自己画。
import * as THREE from 'three';
import { matrixSlot } from '../core/padPass.js';
import { ToyMaterial, toyMat } from '../art/materials.js';

const ALL = 0xffffffff | 0, NAMES = ['position', 'normal', 'color', 'pbr'], P3 = THREE.Object3D.prototype, _c = new THREE.Color();
const batMat = new ToyMaterial(); batMat.name = 'toyBatch'; batMat.userData.shared = true; // 单独一份：和普通网格共用的话，每画一件就要换一次着色器变体

/** 能不能进：玩具材质本身，或者只有一种颜色的那些（换成顶点色以后样子一样） */
function kindOf(o) {
  const m = o.material, g = o.geometry; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData.solo || Array.isArray(m) || !g?.index || !g.attributes.normal || g.groups.length > 1) return 0;
  if (g.drawRange.start || g.drawRange.count !== Infinity || o.renderOrder || o.onBeforeRender !== P3.onBeforeRender || o.onAfterRender !== P3.onAfterRender || o.onBeforeShadow !== P3.onBeforeShadow || g.userData.shade || o.matrixWorld.determinant() < 0) return 0;
  if (m === toyMat) return g.attributes.color?.itemSize === 3 && g.attributes.pbr ? 1 : 0;
  if (!(m instanceof ToyMaterial) || !m.userData.shared || m.vertexColors || m.transparent || m.map || m.flatShading || m.side !== THREE.FrontSide || m.polygonOffset || m.def.value.x !== 1 || m.def.value.y !== 1) return 0;
  return m.emissive.getHex() && (m.emissiveIntensity !== 1 && !m.emissive.equals(m.color)) ? 0 : 2;
}
/** 单色材质 → 顶点色 + pbr，公式和 toyShader 里的一样：粗糙度、金属度直接用，自发光按本色乘 */
const tinted = new WeakMap();
function tint(g, m) {
  let by = tinted.get(g); if (!by) tinted.set(g, (by = new Map())); if (by.has(m)) return by.get(m);
  const n = g.attributes.position.count, q = new THREE.BufferGeometry(), col = new Float32Array(n * 3), pbr = new Float32Array(n * 3), glow = m.emissive.getHex() ? m.emissiveIntensity : 0; _c.copy(m.color);
  for (let i = 0; i < n * 3; i += 3) { col[i] = _c.r; col[i + 1] = _c.g; col[i + 2] = _c.b; pbr[i] = Math.max(0.001, m.roughness); pbr[i + 1] = m.metalness; pbr[i + 2] = glow; }
  q.setAttribute('position', g.attributes.position); q.setAttribute('normal', g.attributes.normal); q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('pbr', new THREE.BufferAttribute(pbr, 3)); q.setIndex(g.index); by.set(m, q); return q;
}

// 长墙和成排的货架用球判断会带进好几间屋。只在触屏主趟补一次包围盒检查。
// 影子另判：把盒子沿聚光灯射线延到地面，原盒和落点都没入镜才丢。
const view = new THREE.Frustum(), vp = new THREE.Matrix4(), bounds = new THREE.Box3(), lamp = new THREE.Vector3();
function selectBlocks(M, cam, light) {
  const B = M.blocks, eye = cam.matrixWorldInverse.elements, px = M.engine.ph * cam.projectionMatrix.elements[5] * .5;
  view.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  if (light) lamp.setFromMatrixPosition(light.matrixWorld);
  for (const e of M.recs) {
    if (!e.on) continue;
    bounds.copy(e.box).applyMatrix4(e.o.matrixWorld).expandByScalar(B.margin);
    const a = bounds.min, b = bounds.max; e.screen = view.intersectsBox(bounds); e.shadow = true;
    if (e.far != null && e.screen) {
      const z = -eye[14] - Math.max(a.x * eye[2], b.x * eye[2]) - Math.max(a.y * eye[6], b.y * eye[6]) - Math.max(a.z * eye[10], b.z * eye[10]);
      const low = px * B.bevel < z * B.pixels * (e.low ? 1 : B.back);
      if (low !== e.low) { M.setGeometryIdAt(e.id, low ? e.far : e.full); e.low = low; }
    }
    if (!e.screen && e.cast && light?.isSpotLight && lamp.y > b.y) {
      const k = (b.y + B.margin) / (lamp.y - b.y);
      if (k > 0) {
        a.x += Math.min(0, a.x - lamp.x) * k; b.x += Math.max(0, b.x - lamp.x) * k;
        a.z += Math.min(0, a.z - lamp.z) * k; b.z += Math.max(0, b.z - lamp.z) * k; a.y = Math.min(a.y, -B.margin);
        e.shadow = view.intersectsBox(bounds);
      }
    }
  }
}

class Toys extends THREE.BatchedMesh {
  dispose() { if (this.gone) return this; this.gone = true; return super.dispose(); } // 离场先放合批、再放整棵场景树，会叫到两次
  // 投影与正文的绘制名单、间接贴图分开放，顶点和索引还是原件。投影画完立即切回主镜头的名单。
  swapList() {
    const b=this.other;
    for(const k of ['_multiDrawCounts','_multiDrawStarts','_multiDrawCount','_indirectTexture']){const old=this[k];this[k]=b[k];b[k]=old;}
  }
  prepareViews(r,cam,light) {
    this.ready=null;
    const blocks = this.blocks && this.engine.fastPath && this.engine.tier === 3;
    if (blocks) selectBlocks(this,cam,light);
    if(light && this.castShadow){
      this.other ||= {_multiDrawCounts:new Int32Array(this.maxInstanceCount),_multiDrawStarts:new Int32Array(this.maxInstanceCount),_multiDrawCount:0,_indirectTexture:this._getIndirectTexture(1)};
      this.swapList();
      try { this.onBeforeShadow(r,this,cam,light.shadow.camera,this.geometry,this.material);r.initTexture(this._indirectTexture); }
      finally { this.swapList(); }
    }
    if (blocks) for (const e of this.recs) this.show(e, e.on && e.screen);
    super.onBeforeRender(r,null,cam,this.geometry,this.material);this.ready=cam;this.prepared=r.info.render.frame;
  }
  onBeforeRender(r,s,cam,g,m) { if(this.ready!==cam || this.prepared!==r.info.render.frame)super.onBeforeRender(r,s,cam,g,m);this.ready=null; }
  onAfterShadow() { if(this.swapped){this.swapList();this.swapped=false;} }
  /** 投影前：只留还要投影的（轮不到落进画面的影子，pool.js 的 trimShadows 已经把 castShadow 临时关了） */
  onBeforeShadow(r, o, cam, sc, g, m) { if(this.ready===cam && this.prepared===r.info.render.frame){this.swapList();this.swapped=true;return;} for (const e of this.recs) this.show(e, e.on && e.cast && e.o.castShadow && (!this.blocks || !this.engine.fastPath || this.engine.tier !== 3 || e.shadow !== false)); super.onBeforeShadow(r, o, cam, sc, g, m); for (const e of this.recs) this.show(e, e.on); }
  show(e, v) { if (e.vis !== v) { e.vis = v; this.setVisibleAt(e.id, v); } }
}

export class ToyBatch {
  constructor(S) { this.S = S; this.mesh = null; this.recs = []; this.n = 0; }
  /** 场景都搭好以后叫一次：把 root 底下收得进来的全收了 */
  build(root) {
    root.updateMatrixWorld(true); const list = [], geos = new Map(); let nv = 0, ni = 0;
    root.traverse((o) => {
      const k = kindOf(o); if (!k) return; const g = k === 1 ? o.geometry : tint(o.geometry, o.material);
      if (!geos.has(g)) { geos.set(g, -1); nv += g.attributes.position.count; ni += g.index.count; } list.push([o, g]);
    });
    if (!list.length) return; const M = (this.mesh = new Toys(list.length, nv, ni, batMat)); M.recs = this.recs; M.name = 'batch'; if (this.S.engine?.fastPath) M.sortObjects = M.matrixAutoUpdate = M.matrixWorldAutoUpdate = false; M.frustumCulled = false; M.castShadow = M.receiveShadow = true; M.layers.mask = ALL;
    for (const [o, g] of list) {
      let id = geos.get(g); if (id < 0) geos.set(g, (id = M.addGeometry(plain(g))));
      const e = { o, id: M.addInstance(id), geo: o.geometry, mat: o.material, mask: o.layers.mask, cast: o.castShadow, on: false, vis: true, at: new Float32Array(16) }; M.setVisibleAt(e.id, (e.vis = false)); this.recs.push(e); o.layers.mask = 0; e.at[15] = 2;
    }
    if (this.S.level?.blocks) {
      M.engine = this.S.engine; M.blocks = this.S.level.blocks;
      for (const e of this.recs) {
        if (!e.geo.boundingBox) e.geo.computeBoundingBox(); e.box = e.geo.boundingBox;
        const far = e.o.userData.farWall;
        if (far && geos.has(far)) { e.full = geos.get(e.geo); e.far = geos.get(far); e.low = false; }
      }
    }
    this.S.scene.add(M); this.n = list.length; const s = this.S.scene, pre = s.onBeforeRender; s.onBeforeRender = (r, q, cam) => { pre(r, q, cam); this.sync(cam); };
  }
  /** 每次渲染前（主镜头、倒影各一次）：抄位置和显隐。原网格的图层清成 0，只当个架子 */
  sync(cam) {
    const M = this.mesh, s = this.S.scene, L = cam.layers.mask;
    for (let i = this.recs.length - 1; i >= 0; i--) {
      const e = this.recs[i], o = e.o; if (o.geometry !== e.geo || o.material !== e.mat) { this._free(i); continue; }
      let p = o; while (p && p !== s && p.visible) p = p.parent; const on = (e.on = p === s && !!(e.mask & L)); M.show(e, on); if (!on) continue;
      if (!o.matrixWorldAutoUpdate && e.at[15] === 1) continue;
      const a = o.matrixWorld.elements, b = e.at; let same = true; for (let j = 0; j < 16; j++) if (b[j] !== Math.fround(a[j])) { same = false; b[j] = a[j]; } if (!same) { if(this.S.engine?.fastPath)matrixSlot(M,e.id,o.matrixWorld);else M.setMatrixAt(e.id,o.matrixWorld); }
    }
  }
  /** 离场：合批自带的矩阵贴图和绘制表要自己放，场景统一释放那一遍不管它 */
  dispose() { this.mesh?.dispose(); this.recs.length = 0; }
  _free(i) { const e = this.recs[i]; e.o.layers.mask = e.mask; this.mesh.setVisibleAt(e.id, false); this.recs.splice(i, 1); this.n--; }
}
/** 只留四个属性，次序固定（BatchedMesh 要求每件的属性一样） */
function plain(g) { if (Object.keys(g.attributes).join() === NAMES.join()) return g; const q = new THREE.BufferGeometry(); for (const n of NAMES) q.setAttribute(n, g.attributes[n]); q.setIndex(g.index); return q; }
