// 路边的木偶市民：看热闹、躲车，撒钱时一窝蜂冲上马路捡钱（顺便堵住警车）
import * as THREE from 'three';
import { Pool } from './pool.js';
import { pegPerson } from './setpieces.js';
import { damp } from '../core/util.js';

const COL = ['#ef6a4a', '#ffc95a', '#4fa79c', '#f3e3c0', '#d98a6a', '#8fb36a', '#c96a7a'];
const _m = new THREE.Matrix4();

export class Crowd {
  constructor(g) {
    this.g = g; this.on = g.R.edge === 'street';
    const N = (this.N = g.engine.quality === 'low' ? 26 : 46);
    this.pool = new Pool(g.scene, pegPerson(), N, { cast: true, colors: true });
    this.list = Array.from({ length: N }, (_, i) => ({ s: -99, x: 0, y: 0, t: i, side: 1, mode: 'idle', yaw: 0, sp: 1, tx: 0 }));
    const c = new THREE.Color();
    for (const im of this.pool.meshes) for (let i = 0; i < N; i++) im.setColorAt(i, c.set(COL[i % COL.length]));
    this.next = 24;
  }
  update(dt) {
    const g = this.g, van = g.van;
    this.pool.begin();
    for (const p of this.list) {
      if (p.s < van.s - 24) {
        if (!this.on || g.over) { p.s = -99; continue; }
        this.next = Math.max(this.next, van.s + 60) + (g.route.key === 'market' ? 5 : 9) * (0.5 + Math.random());
        if (this.next > van.s + 260 || g.zone(this.next) !== 'street') continue;
        p.s = this.next; p.side = Math.random() < 0.5 ? -1 : 1; p.off = 1.2 + Math.random() * 2; p.x = p.side * (g.track.half(p.s) + p.off); p.mode = 'idle'; p.t = Math.random() * 9; p.y = 0; p.sp = 0.8 + Math.random() * 0.5;
      }
      p.t += dt;
      const ds = p.s - van.s;
      if (p.mode === 'idle' && ds < 26 && ds > 0 && Math.abs(van.x - p.x) < 2.6) { p.mode = 'dive'; p.t = 0; p.vy = 5; } // 有车冲上人行道：往外一跳
      let bob = Math.abs(Math.sin(p.t * 7 * p.sp)) * 0.12, lean = 0;
      if (p.mode === 'dive') { p.x += p.side * 7 * dt * Math.max(0, 1 - p.t); p.vy -= 16 * dt; p.y = Math.max(0, p.y + p.vy * dt); lean = Math.min(1.35, p.t * 5); bob = 0; }
      else if (p.mode === 'grab') { p.x = damp(p.x, p.tx, 2.6 * p.sp, dt); bob = Math.abs(Math.sin(p.t * 15)) * 0.34; p.yaw = Math.sin(p.t * 3) * 2; }
      const w = g.track.half(p.s);
      g.track.matrix(_m, p.s, p.x, p.y + bob + (Math.abs(p.x) > w + 0.3 ? 0.18 : 0), p.mode === 'grab' ? p.yaw : -p.side * 1.57 + Math.sin(p.t) * 0.3, 0, p.side * lean * 0.9);
      this.pool.push(_m);
    }
    this.pool.end();
  }
  /** 撒钱：前后一段的路人全冲上来 */
  rush(s) { let n = 0; for (const p of this.list) if (p.mode !== 'dive' && p.s > s - 14 && p.s < s + 34) { p.mode = 'grab'; p.t = 0; p.tx = (Math.random() - 0.5) * this.g.track.half(p.s) * 1.3; if (p.s > s + 4) p.s = s - 3 - Math.random() * 9 + (p.s - s) * 0.55; n++; } return n; }
}
