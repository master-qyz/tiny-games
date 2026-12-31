import { fxRand } from '../core/util.js';
// 会动的实例池 + 玩具物理：被撞飞的路障、车辆、甩出来的钞票金条都在这里翻滚
import * as THREE from 'three';
import { Pool } from './pool.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3();

/** 每帧重填的实例池集合 */
export class Dyn {
  constructor(parent, track) { this.parent = parent; this.track = track; this.map = new Map(); }
  def(name, factory, cap = 24, opt) { if (!this.map.has(name)) { const p = new Pool(this.parent, factory(), cap, { ...opt, cull: true }); for (const m of p.meshes) m.name = name; this.map.set(name, p); } return this.map.get(name); }
  get(name) { return this.map.get(name); }
  begin() { for (const p of this.map.values()) p.begin(); }
  end() { for (const p of this.map.values()) p.end(); }
  put(pool, s, x, y, yaw = 0, pitch = 0, roll = 0, scale = 1) { return pool.push(this.track.matrix(_m, s, x, y, yaw, pitch, roll, scale)); }
}

export class Bodies {
  constructor(g, cap = 90) {
    this.g = g; this.track = g.track; this.cap = cap; this.list = []; this.spare = [];
  }
  /**
   * 抛出一个刚体（逻辑坐标系）。
   * @param pool 实例池 @param o {vs,vx,vy, spin, life, scale, lift(重心离地), yaw, onstep(b,dt), fire}
   */
  add(pool, s, x, y, o = {}) {
    if (this.list.length >= this.cap) this.spare.push(this.list.shift());
    const b = this.spare.pop() || { q: new THREE.Quaternion(), ax: new THREE.Vector3() };
    Object.assign(b, { pool, s, x, y, vs: o.vs || 0, vx: o.vx || 0, vy: o.vy ?? 5, spin: o.spin ?? 6, life: o.life ?? 3, scale: o.scale ?? 1, lift: o.lift ?? 0.2, bounce: o.bounce ?? 0.42, t: 0, onstep: o.onstep || null, rest: false });
    b.q.setFromAxisAngle(_ax.set(0, 1, 0), -(o.yaw || 0));
    b.ax.set(o.ax ?? fxRand() - 0.5, (fxRand() - 0.5) * 0.5, o.az ?? fxRand() - 0.5).normalize(); // 翻滚的轴只管好看，同粒子
    this.list.push(b);
    return b;
  }
  update(dt) {
    const g = this.g, L = this.list, back = g.van.s - 24;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const b = L[i]; b.t += dt;
      if (b.t > b.life || b.s < back) { this.spare.push(b); continue; }
      if (!b.rest) {
        b.vy -= 22 * dt; b.s += b.vs * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const lim = g.track.half(b.s) + 1.4;
        if(g.ways?.fork(b.s)) { const x=g.ways.clip(b.s,b.x,b.lift); if(x!==b.x) { b.x=x; b.vx*=-.5; } }
        else if (Math.abs(b.x) > lim && Math.abs(b.x) < lim + 1.5 && g.margin(b.s, Math.sign(b.x)) < 1.7) { b.vx *= -0.5; b.x = Math.sign(b.x) * lim; }
        if (b.y < b.lift && Math.abs(b.x) < lim + 6) {
          b.y = b.lift;
          if (b.vy < -2.2) { b.vy *= -b.bounce; b.spin *= 0.72; } else b.vy = 0;
          const f = Math.exp(-2.6 * dt * (b.vy === 0 ? 1.6 : 1)); b.vs *= f; b.vx *= f; if (b.vy === 0) b.spin *= Math.exp(-7 * dt);
        }
        if (b.spin > 0.05) b.q.premultiply(_q.setFromAxisAngle(b.ax, b.spin * dt));
      }
      b.onstep?.(b, dt);
      b.pool.push(this.track.matrixQ(_m, b.s, b.x, b.y - b.lift * 0.6, b.q, b.scale * Math.min(1, (b.life - b.t) * 4)));
      L[n++] = b;
    }
    L.length = n;
  }
}
