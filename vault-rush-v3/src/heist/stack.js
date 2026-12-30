// 车厢里的实物堆：每件货真的摆在车厢（或拖斗）里，车头先堆高、向车尾倾斜；换货太多以后重新码一次，不留悬空的
import * as THREE from 'three';
import { bundle, ropes } from '../art/roof.js';
import { OVER } from '../data/tune.js';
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
  spot(type, rear = false) {
    if (type === 'painting') return this._lean();
    // 第一件从天而降就从车尾开始码。只镜像显示位置，不改占格、找位和取随机数的顺序。
    this.rear ??= rear;
    const p = this._floor(type); if (p && this.rear) p.z = -p.z; return p;
  }
  _floor(type) {
    const R = this.S.rng, [fw, fd, fh, s] = FOOT[type] || [2, 2, 0.15, 1], { nx, nz, hf } = this; let best = null, bs = 1e9; const tries = fw > 4 ? 20 : 26;
    for (let t = 0; t < tries; t++) {
      const rot = fw > 4 ? 0 : R() < 0.5, w = Math.min(nx, rot ? fd : fw), d = Math.min(nz, rot ? fw : fd), x = Math.floor(R() * (nx - w + 1)), z = Math.floor(R() * (nz - d + 1));
      let h = 0; for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) h = Math.max(h, hf[(z + j) * nx + x + i]);
      const k = h + (1 - z / nz) * 0.3 + R() * 0.05;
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

// 车顶和公路用同一份摆法。只在货落稳、挪位、掉下时重排，颠簸和过弯只转整堆。
const K = OVER.pile, cells = { piano: [3,2], pallet: [3,2], statue: [2,2], safe: [2,2], atm: [2,2], painting: [3,1] };
const one = [1,1], middle = [1,0,2], rear = [1,2,0,3], wide = [0,2,1];
export class Roof {
  constructor(model, cap) {
    this.model = model; this.cap = cap; this.root = new THREE.Group(); this.root.name = 'roof'; this.vis = new Map(); this.pools = {}; this.height = 0; this.fill = 0;
    const q = model.plan, rack = q.cs === 1 || q.cs === 2 ? (q.L.cargo >= 6 ? .5 : .36) : 0;
    this.root.position.set(0, q.top + rack, q.Z0 + K.depth / 2 + .15); model.body.add(this.root);
    this.tie = ropes(); this.tie.userData.loot = true; this.root.add(this.tie); this.root.visible = false;
  }
  pool(type) {
    if (this.pools[type]) return this.pools[type];
    const m = bundle(type), p = new InstPool(m, K.show, this.root, { cast: false }), geo = m.geometry;
    geo.computeBoundingBox(); p.size = geo.boundingBox.getSize(new THREE.Vector3());
    for (const { im } of p.parts) { im.userData.loot = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,K.high/2,0),K.depth); im.frustumCulled = true; }
    return this.pools[type] = p;
  }
  rebuild(cargo, flying) {
    const all = cargo.filter(c => c.roof && !flying?.has(c)).sort((a,b) => a.tie - b.tie);
    this.fill = all.reduce((v,c) => v+c.slots,0) / this.cap; this.root.visible = !!all.length; this.vis.clear();
    for (const id in this.pools) { const p = this.pools[id]; p.hi = 0; p.parts[0].im.count = 0; }
    // 小包太多时只摆最上面一批。按每个位置的实高垫上去，琴上放画不会让旁边的钱袋跟着悬空。
    const list = all.slice(-K.show), base = new Float32Array(12), thin = list.every(c => c.type === 'cash' || c.type === 'gold');
    let top = 0, lo = 0, hi = 0, back = 0, front = 0;
    for (const c of list) {
      const [w,d] = cells[c.type] || one, p = this.pool(c.type), a = p.size;
      let x, z, y = Infinity;
      for (const row of d>1 ? wide : rear) for (const col of middle) {
        if (col+w>3 || row+d>4 || (thin && (row===0 || row===3))) continue;
        let h = 0;
        for (let i=0;i<w;i++) for (let j=0;j<d;j++) h = Math.max(h,base[(row+j)*3+col+i]);
        if (h < y) { x=col; z=row; y=h; }
      }
      const s = Math.min((K.width*w/3-K.gap)/a.x,(K.depth*d/4-K.gap)/a.z,K.scale), i = p.alloc(), dx = (x+w/2-1.5)*K.width/3, dz = (z+d/2-2)*(thin ? K.row : K.depth/4);
      const h = a.y*s, sp = { x: dx, y, z: dz, h, s, p, i };
      for (let u=0;u<w;u++) for (let j=0;j<d;j++) base[(z+j)*3+x+u] = y+h;
      this.vis.set(c,sp); top = Math.max(top,y+h); lo = Math.min(lo,dx-s*a.x/2); hi = Math.max(hi,dx+s*a.x/2); back = Math.min(back,dz-s*a.z/2); front = Math.max(front,dz+s*a.z/2);
    }
    const sy = top ? Math.min(K.stretch,(K.min+(K.high-K.min)*Math.sqrt(this.fill))/top) : 1;
    this.height = top*sy; this.tie.position.set((lo+hi)/2,0,(back+front)/2); this.tie.scale.set((hi-lo)/2,this.height,(front-back)/K.depth);
    for (const [c,sp] of this.vis) {
      const { x, z, s, p, i } = sp, twist = Math.sin(c.tie*K.twist);
      sp.y *= sy; sp.h *= sy; p.set(i, pose(x,sp.y,z,twist*K.yaw,c.type === 'painting' ? K.pitch : 0,twist*K.roll,s,s*sy));
    }
    this.model.raiseBed?.(this.height);
    for (const w of this.model.wheels) w.scale.set(1+OVER.tire*this.fill,1-OVER.tire*this.fill,1-OVER.tire*this.fill);
  }
  at(c, v) { const p = this.vis.get(c); v.set(p?.x || 0, p?.y ?? this.height, p?.z || 0); return this.root.localToWorld(v); }
  pose(lean, bump) {
    this.model.body.position.y -= OVER.sink * this.fill;
    this.root.rotation.z = -lean * OVER.lean; this.root.scale.y = 1 + bump * OVER.bump;
  }
}
