// 车厢里的实物堆：每件货真的摆在车厢（或拖斗）里，车头先堆高、向车尾倾斜；换货太多以后重新码一次，不留悬空的
import * as THREE from 'three';
import { lootMesh } from '../art/loot.js';
import { InstPool, pose } from './pool.js';

// 车厢内的占地（格数 = 0.17m）、高度、缩放。没列的按一小包算
const FOOT = { cash: [2, 1, 0.12, 1], gold: [3, 1, 0.13, 1], coin: [3, 3, 0.42, 0.95], bond: [2, 2, 0.12, 1], watch: [2, 2, 0.14, 1], ledger: [2, 2, 0.12, 1], diamond: [2, 2, 0.16, 1], jewel: [2, 2, 0.2, 1], trophy: [3, 3, 0.5, 0.9], pallet: [7, 6, 0.95, 0.74], statue: [9, 5, 0.6, 0.52], atm: [5, 5, 0.95, 0.7], safe: [4, 4, 0.6, 0.75], piano: [7, 4, 0.8, 0.62], brick: [3, 2, 0.2, 1], junk: [3, 2, 0.2, 1] };
const VCAP = { cash: 300, gold: 170, coin: 26, bond: 20, watch: 20, ledger: 20, diamond: 20, jewel: 20, brick: 80, junk: 60 };
export const small = (type) => !!VCAP[type];
const U = 0.17;

export class Stack {
  /** root 是车厢地板中心（+Z 朝车头），size 可用空间 */
  constructor(S, root, size) {
    this.S = S; this.root = root; this.size = size; this.nx = Math.floor(size.x / U); this.nz = Math.floor(size.z / U); this.hf = new Float32Array(this.nx * this.nz);
    this.pools = {}; this.vis = new Map(); this.dirty = 0; this.arts = 0;
  }
  _pool(type) {
    if (this.pools[type]) return this.pools[type]; const p = (this.pools[type] = new InstPool(lootMesh(type, { skin: this.S.run.skin }), VCAP[type], this.root, { cast: false }));
    for (const { im } of p.parts) { im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.size.y / 2, 0), this.size.z / 2 + 1.2); im.frustumCulled = true; } return p; // 货都在车厢里：车不在画面里就整批不画
  }
  /** 给这种货找个位置，占住。返回车厢坐标 { x, y, z, yaw, tilt?, s }，塞不下返回 null（账照记，只是看不见） */
  spot(type) { return type === 'painting' ? this._lean() : this._floor(type); }
  _floor(type) {
    const R = this.S.rng, [fw, fd, fh, s] = FOOT[type] || [2, 2, 0.15, 1], { nx, nz, hf } = this; let best = null, bs = 1e9; const tries = fw > 4 ? 20 : 26;
    for (let t = 0; t < tries; t++) {
      const rot = fw > 4 ? 0 : R() < 0.5, w = Math.min(nx, rot ? fd : fw), d = Math.min(nz, rot ? fw : fd), x = Math.floor(R() * (nx - w + 1)), z = Math.floor(R() * (nz - d + 1));
      let h = 0; for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) h = Math.max(h, hf[(z + j) * nx + x + i]);
      const k = h + (1 - z / nz) * 0.3 + R() * 0.05; // 车头侧(+z)先堆高，向车尾倾斜
      if (h + fh <= this.size.y + 0.02 && k < bs) { bs = k; best = { x, z, w, d, h, rot }; }
    }
    if (!best) return null;
    for (let j = 0; j < best.d; j++) for (let i = 0; i < best.w; i++) hf[(best.z + j) * nx + best.x + i] = best.h + fh;
    return { x: (best.x + best.w / 2) * U - (nx * U) / 2, y: best.h, z: (best.z + best.d / 2) * U - (nz * U) / 2, yaw: (best.rot ? Math.PI / 2 : 0) + (R() - 0.5) * 0.18, s };
  }
  _lean() { // 名画靠两侧厢壁立着
    const i = this.arts++; if (i > 7) return null; const s = i & 1 ? 1 : -1;
    return { x: s * (this.size.x / 2 - 0.12 - (i >> 1) * 0.1), y: 0, z: this.size.z * 0.12 + ((i >> 1) % 2) * 0.1, yaw: -s * Math.PI / 2, tilt: -0.1, s: Math.min(0.92, (this.size.y - 0.02) / 1.02) };
  }
  /** 落进车厢：摆出来 */
  put(c, sp) {
    if (!sp || this.vis.has(c)) return;
    if (VCAP[c.type]) { const p = this._pool(c.type), i = p.alloc(); if (i < 0) return; p.set(i, pose(sp.x, sp.y, sp.z, sp.yaw, 0, 0, sp.s)); this.vis.set(c, { p, i }); return; }
    const m = c.item.look?.() || lootMesh(c.type, { skin: this.S.run.skin, seed: c.item.seed || 0 }); m.scale.setScalar(sp.s); m.position.set(sp.x, sp.y, sp.z); m.rotation.set(sp.tilt || 0, sp.yaw, 0, 'YXZ');
    if (c.type === 'statue') { m.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'YXZ'); m.position.set(sp.x + 0.5, sp.y + 0.3, sp.z); }
    this.root.add(m); this.vis.set(c, { mesh: m });
  }
  /** 拿走。返回它在世界里的位置（被踢下车的从这里飞出去），还没落进来的返回 null */
  take(c, out) {
    const e = this.vis.get(c); if (!e) return null; this.vis.delete(c); this.dirty++;
    if (e.p) { out.set(0, this.size.y * 0.6, -this.size.z / 2); this._kill(e); } else { out.copy(e.mesh.position); this._kill(e); } return this.root.localToWorld(out);
  }
  _kill(e) { if (e.p) e.p.release(e.i); else e.mesh.removeFromParent(); }
  /** 换货后重新码一次，避免悬空 */
  tidy() {
    if (this.dirty <= 12) return; const list = [...this.vis.keys()]; for (const c of list) this._kill(this.vis.get(c)); this.vis.clear(); this.hf.fill(0); this.arts = 0;
    for (const c of list) this.put(c, this.spot(c.type)); this.dirty = 0;
  }
}
