// 店面和广场的固定部分。合批保留各块的局部坐标，墙面纹理、洗墙光和招牌仍按原来的方向算。
// 总览里只交可能朝着镜头的面。推到近景、单独点灯或压弹时，那一块随时可以退回原网格。
import * as THREE from 'three';
import { PAN, SHOTS } from '../data/town.js';
import { FAIR } from '../data/tune/street.js';
import { solve } from './cam.js';
import { matsOf } from './chunk.js';

const eye = new THREE.Vector3(), inv = new THREE.Matrix4(), reduced = new WeakMap();
/** 总览周围的一段范围。推近、横竖屏切换等一旦出界就画完整模型。 */
function views(w, h, fair) {
  const p = solve(SHOTS.over, w, h), c = Math.cos(p.pitch), dir = new THREE.Vector3(Math.sin(p.yaw) * c, Math.sin(p.pitch), Math.cos(p.yaw) * c);
  const b = new THREE.Box3(); for (const zoom of [PAN.zoom[0], (PAN.zoom[0] + PAN.zoom[1]) / 2]) b.expandByPoint(eye.set(p.x, p.y, p.z).addScaledVector(dir, p.d / zoom));
  b.expandByScalar(Math.max(-PAN.z[0], PAN.z[1]));
  // 庙会从街口拍花车的机位低一些。搭街时把它一起算进去，镜头推过去仍能用原来那份合批。
  if (fair) {
    const r = solve(FAIR.road, w, h), d = Math.cos(r.pitch) * r.d;
    eye.set(r.x + Math.sin(r.yaw) * d, r.y + Math.sin(r.pitch) * r.d, r.z + Math.cos(r.yaw) * d);
    b.expandByPoint(eye.addScalar(-FAIR.roadPad)); b.expandByPoint(eye.addScalar(2 * FAIR.roadPad));
  }
  return b;
}
/** 盒子最靠近正面的角也在背面，整个盒子里就都看不见。只筛一次，不动原件。 */
function front(mesh, matrix, box) {
  const g = mesh.geometry, p = g.attributes.position.array, idx = g.index.array, out = new idx.constructor(idx.length), b = box.clone().applyMatrix4(inv.copy(matrix).invert()), lo = b.min, hi = b.max; let n = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, u = idx[i + 1] * 3, v = idx[i + 2] * 3, x = p[a], y = p[a + 1], z = p[a + 2], ux = p[u] - x, uy = p[u + 1] - y, uz = p[u + 2] - z, vx = p[v] - x, vy = p[v + 1] - y, vz = p[v + 2] - z;
    const X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx;
    if (X * ((X > 0 ? hi : lo).x - x) + Y * ((Y > 0 ? hi : lo).y - y) + Z * ((Z > 0 ? hi : lo).z - z) < 0) continue;
    out[n++] = idx[i]; out[n++] = idx[i + 1]; out[n++] = idx[i + 2];
  }
  const part = new THREE.BufferGeometry(); part.attributes = g.attributes; part.setIndex(new THREE.BufferAttribute(out.subarray(0, n), 1)); return part;
}

// 地面和远楼各有自己的材质，街口的牌坊也会单独亮。在原索引后接上总览用的一段，近景随时切回。
function overview(m, box) {
  const g = m.geometry; if (!g.index || m.material.side !== THREE.FrontSide) return;
  let cut = reduced.get(g);
  if (!cut) {
    const full = g.index.array, part = front(m, m.matrixWorld, box).index.array, idx = new full.constructor(full.length + part.length);
    idx.set(full); idx.set(part, full.length); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, full.length);
    cut = { box, at: m.matrixWorld.clone(), full: full.length, count: part.length }; reduced.set(g, cut);
  }
  return cut;
}

export class Row {
  constructor(town) { this.town = town; this.groups = []; this.fixed = []; }
  build() {
    const { chunks, engine, root } = this.town;
    this.dispose(); this.dirty = false; if (!engine.w || !engine.h) return; const box = this.box = views(engine.w, engine.h, this.town.plan?.tier === 5);
    for (const m of [this.town.far.mesh, ...chunks.get('ground').meshes, ...chunks.get('corner').meshes, ...this.town.plinth.base.meshes]) {
      m.updateWorldMatrix(true, false); const cut = overview(m, box); if (cut) this.fixed.push({ m, cut, parent: m.parent });
    }
    for (const kind of ['shop', 'plaza']) for (const mat of ['city', 'sign', 'toy']) {
      const parts = []; let nv = 0, ni = 0;
      for (const ch of chunks.values()) {
        if (ch.kind !== kind) continue; const m = mat === 'toy' ? ch.parts?.find((e) => !e.d.tick && e.n === 1)?.m : ch.meshes.find((o) => o.material === ch.mats[mat]); if (!m || !m.geometry.index || m.material.side !== THREE.FrontSide) continue;
        const o = ch.group; m.updateMatrix(); const at = new THREE.Matrix4().compose(o.position, o.quaternion, o.scale).multiply(m.matrix), g = front(m, at, box); if (!g.index.count) continue; nv += g.attributes.position.count; ni += g.index.count; parts.push({ m, ch, g, at, pos: o.position.clone(), rot: o.quaternion.clone(), size: o.scale.clone(), local: mat === 'toy' && { pos: m.position.clone(), rot: m.quaternion.clone(), size: m.scale.clone() }, mask: m.layers.mask });
      }
      if (parts.length < 2) continue;
      const batch = new THREE.BatchedMesh(parts.length, nv, ni, matsOf('row_' + kind)[mat]); batch.name = kind + ' ' + mat; batch.visible = batch.frustumCulled = batch.sortObjects = batch.matrixAutoUpdate = false; batch.receiveShadow = true; batch.renderOrder = parts[0].m.renderOrder;
      for (const p of parts) { p.id = batch.addInstance(batch.addGeometry(p.g)); batch.setMatrixAt(p.id, p.at); p.g = null; }
      // 机位和入批名单都没变，沿用上次的裁剪结果，不再挨家算包围球、传绘制顺序。
      const view = new THREE.Matrix4(), lens = new THREE.Matrix4(), world = new THREE.Matrix4(), draw = batch.onBeforeRender, group = { batch, parts, dirty: true };
      batch.onBeforeRender = function (r, s, cam, g, m) {
        if (!group.dirty && view.equals(cam.matrixWorldInverse) && lens.equals(cam.projectionMatrix) && world.equals(this.matrixWorld)) return;
        group.dirty = false; view.copy(cam.matrixWorldInverse); lens.copy(cam.projectionMatrix); world.copy(this.matrixWorld); draw.call(this, r, s, cam, g, m);
      };
      root.add(batch); this.groups.push(group);
    }
  }
  view(camera) {
    const { root } = this.town; if (!this.groups.length) return;
    const wide = !camera.parent && camera.isPerspectiveCamera && this.box.containsPoint(camera.position) && root.parent === this.town.scene && root.scale.y === 1;
    for (const { m, cut, parent } of this.fixed) {
      m.updateWorldMatrix(true, false);
      if (wide && m.parent === parent && cut.box.containsPoint(camera.position) && m.matrixWorld.equals(cut.at)) m.geometry.setDrawRange(cut.full, cut.count);
      else m.geometry.setDrawRange(0, cut.full);
    }
    for (const group of this.groups) {
      const { batch, parts } = group; let used = false, k, votes = 0;
      // 优先合画亮度相同的多数，第一家单独点灯时，后面七家也能一起画。
      if (wide) for (const p of parts) { const light = p.m.material.glow.value; if (!votes) k = light; votes += k === light ? 1 : -1; }
      for (const p of parts) {
        const { m, ch, local } = p, g = ch.group;
        const on = wide && (!local || (m.position.equals(local.pos) && m.quaternion.equals(local.rot) && m.scale.equals(local.size))) && m.parent === g && g.parent === root && g.visible && m.visible && m.material.glow.value === k && g.position.equals(p.pos) && g.quaternion.equals(p.rot) && g.scale.equals(p.size);
        if (p.on !== on) { group.dirty = true; p.on = on; m.layers.mask = on ? (m.castShadow ? 2 : 0) : p.mask; batch.setVisibleAt(p.id, on); } if (on) used = true;
      }
      batch.visible = used; if (used) batch.material.glow.value = k;
    }
  }
  dispose() { for (const { m, cut } of this.fixed) m.geometry.setDrawRange(0, cut.full); this.fixed.length = 0; for (const { batch, parts } of this.groups) { for (const p of parts) p.m.layers.mask = p.mask; batch.removeFromParent(); batch.dispose(); } this.groups.length = 0; }
}
