// 路边的木偶市民：看热闹、躲车，撒钱时一窝蜂冲上马路捡钱（顺便堵住警车）
import * as THREE from 'three';
import { Pool } from './pool.js';
import { pegPerson } from './setpieces.js';
import { damp, makeRng } from '../core/util.js';

const COL = ['#ee5f3c', '#ffc648', '#2f9f98', '#fff0d0', '#e8896a', '#5a86a8', '#c8566a']; // 衣服的颜色
const LOOKS = 3;
const _m = new THREE.Matrix4();

export class Crowd {
  constructor(g) {
    this.g = g; this.on = g.R.edge === 'street'; this.rng = makeRng((g.run.seed ^ 0xc20d) >>> 0); // 人数随画质变，另用一串随机数，不搅乱路上的
    const N = (this.N = g.engine.quality === 'low' ? 26 : 46);
    // 三种扮相 × 平常 / 受惊两种姿态，各一个实例池；同屏通常只画得到三四个
    this.pools = Array.from({ length: LOOKS * 2 }, (_, i) => new Pool(g.scene, pegPerson(i % LOOKS, i >= LOOKS), N, { cast: true, colors: true, cull: true }));
    this.list = Array.from({ length: N }, (_, i) => ({ s: -99, x: 0, y: 0, t: i, side: 1, mode: 'idle', yaw: 0, sp: 1, tx: 0, fear: 0, look: (i + ((i / 3) | 0)) % LOOKS, col: new THREE.Color(COL[i % COL.length]) }));
    this.next = 24;
  }
  update(dt) {
    const g = this.g, van = g.van, rnd = this.rng;
    for (const q of this.pools) q.begin();
    for (const p of this.list) {
      if (p.s < van.s - 24) {
        if (!this.on || g.over) { p.s = -99; continue; }
        this.next = Math.max(this.next, van.s + 60) + (g.route.key === 'market' ? 5 : 9) * (0.5 + rnd());
        if (this.next > van.s + 260 || g.zone(this.next) !== 'street') continue;
        p.s = this.next; p.side = rnd() < 0.5 ? -1 : 1; p.off = 1.2 + rnd() * 2; p.x = p.side * (g.track.half(p.s) + p.off); p.mode = 'idle'; p.fear = 0; p.t = rnd() * 9; p.y = 0; p.sp = 0.8 + rnd() * 0.5;
      }
      p.t += dt;
      const ds = p.s - van.s;
      if (p.mode === 'idle' && ds < 26 && ds > 0 && Math.abs(van.x - p.x) < 2.6) { p.mode = 'dive'; p.t = 0; p.vy = 5; } // 有车冲上人行道：往外一跳
      // 车冲近了：转身对着车、抬手护脸往后仰。只影响画面，不动位置
      p.fear = damp(p.fear, p.mode !== 'grab' && ds < 34 && ds > -9 ? 1 : 0, 9, dt); const k = p.fear;
      let bob = Math.abs(Math.sin(p.t * 3.2 * p.sp)) * 0.035 * (1 - k) + Math.abs(Math.sin(p.t * 19)) * 0.03 * k, lean = 0;
      if (p.mode === 'dive') { p.x += p.side * 7 * dt * Math.max(0, 1 - p.t); p.vy -= 16 * dt; p.y = Math.max(0, p.y + p.vy * dt); lean = Math.min(1.35, p.t * 5); bob = 0; }
      else if (p.mode === 'grab') { p.x = damp(p.x, p.tx, 2.6 * p.sp, dt); bob = Math.abs(Math.sin(p.t * 15)) * 0.34; p.yaw = Math.sin(p.t * 3) * 2; }
      const w = g.track.half(p.s);
      g.track.matrix(_m, p.s, p.x, p.y + bob + (Math.abs(p.x) > w + 0.3 ? 0.18 : 0), p.mode === 'grab' ? p.yaw : -p.side * (1.57 + 0.8 * k) + Math.sin(p.t) * 0.3 * (1 - k), p.mode === 'grab' ? -0.45 : k * 0.2, p.side * lean * 0.9);
      const q = this.pools[p.look + (k > 0.35 ? LOOKS : 0)]; p.col.toArray(q.cull.tint, q.n * 3); q.push(_m);
    }
    for (const q of this.pools) q.end();
  }
  /** 撒钱：前后一段的路人全冲上来 */
  rush(s) { let n = 0; for (const p of this.list) if (p.mode !== 'dive' && p.s > s - 14 && p.s < s + 34) { p.mode = 'grab'; p.t = 0; p.tx = (this.rng() - 0.5) * this.g.track.half(p.s) * 1.3; if (p.s > s + 4) p.s = s - 3 - this.rng() * 9 + (p.s - s) * 0.55; n++; } return n; }
}
