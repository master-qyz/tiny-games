// 街上会动的小零件（转灯、滚筒、鸟笼、星星……）：店文件只写“长什么样、怎么动”，摆出来和每帧推着走都在这里。
// 一条：{ key 全表不重, at [x,y,z] 局部位置, ry, s, make(k) 拼几何 | relic 老物件 id, n 几份（>1 用实例化，仍是一次绘制）, cast 投不投影, tick(m, t, i) }
//   单个的 tick 直接改 m 的位置和朝向；一批的给一个替身 o，每份每帧从 at 起算一次。没有 tick 就是摆着不动（老物件多半这样）
import * as THREE from 'three';
import { cachedGeo } from '../art/kit.js';
import { relicGeo } from '../art/relics.js';

const O = new THREE.Object3D(), clip = new THREE.Frustum(), proj = new THREE.Matrix4(), ball = new THREE.Sphere();
export class Movers {
  constructor() { this.list = []; this.t = 0; this.cast = true; }
  /** 一块上所有会动的挂到它的组里（压弹时跟着一起弹），几何按 key 缓存，换来换去不重拼 */
  add(ch) {
    ch.parts = ch.movers.map((d) => {
      const geo = d.relic && !d.make ? relicGeo(d.relic) : cachedGeo('st_' + d.key, (k) => {
        k.ao = .16; d.make(k); if (!d.shade) return;
        // 蜡像六套衣帽共用一套投影轮廓，只在第一次拼装时附到索引末尾。
        const start = k.idx.length; d.shade(k); const g = k.geometry(); g.setDrawRange(0, start); g.userData.shade = [start, k.idx.length - start]; return g;
      }), n = d.n || 1, m = n > 1 ? new THREE.InstancedMesh(geo, ch.mats.inst, n) : new THREE.Mesh(geo, ch.mats.toy);
      if (d.shade) { const [start, size] = geo.userData.shade; m.onBeforeShadow = () => geo.setDrawRange(start, size); m.onAfterShadow = () => geo.setDrawRange(0, start); }
      m.name = `${ch.id} ${d.key || d.relic}`; m.castShadow = !!d.cast && this.cast; m.receiveShadow = true; if (n > 1) m.matrixAutoUpdate = m.frustumCulled = false; else { m.position.set(...d.at); m.rotation.y = d.ry || 0; m.scale.setScalar(d.s || 1); } ch.group.add(m);
      if (d.flight) { const [x, y, z, r, s] = d.flight; if (!geo.boundingSphere) geo.computeBoundingSphere(); const b = geo.boundingSphere; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r + s * (b.radius + b.center.length())); m.frustumCulled = true; }
      const e = { d, m, n, ch }; this._run(e); if (d.tick) this.list.push(e); return e;
    });
  }
  remove(ch) { this.list = this.list.filter((e) => e.ch !== ch); for (const e of ch.parts || []) { e.m.removeFromParent(); if (e.n > 1) e.m.dispose(); } ch.parts = null; }
  /** 找一块上的某个零件（演出要拿它飞、让它抖） */
  find(ch, key) { return ch.parts?.find((e) => e.d.key === key || e.d.relic === key)?.m || null; }
  _run({ d, m, n }) {
    if (n === 1) { d.tick?.(m, this.t, 0); return; }
    const t = this.t; for (let i = 0; i < n; i++) { O.position.fromArray(d.at); O.rotation.set(0, d.ry || 0, 0, 'XYZ'); O.scale.setScalar(d.s || 1); d.tick?.(O, t, i); O.updateMatrix(); m.setMatrixAt(i, O.matrix); } m.instanceMatrix.needsUpdate = true;
  }
  update(dt, camera) {
    this.t += dt; this.odd = !this.odd; const check = camera?.isCamera && this.odd; if (check) clip.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i], { ch, m, d } = e; if (!ch.group.visible) continue;
      // 这些动作只看绝对时间。镜头外少算一半，交互和带投影的件仍跟着走。
      if (check && m.parent === ch.group && !m.castShadow) {
        if (d.flight && !clip.intersectsSphere(ball.copy(m.boundingSphere).applyMatrix4(m.matrixWorld))) continue;
        if ((d.relic === 'parrot' || d.key === 'fishes' || d.key === 'cages') && !clip.intersectsBox(ch.pick)) continue;
      }
      this._run(e);
    }
  }
}
