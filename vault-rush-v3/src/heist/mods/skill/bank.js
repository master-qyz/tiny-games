// 手艺「打板」：扔出去的东西先碰墙（柜台、门框、柱子都算）再进车厢，投篮奖翻倍（数在 PRICE.bankShot）。
// 学会以后，瞄着一面墙、弹出来的方向又正好朝着车厢时，墙上亮金圈，弹回去的那一段也画出来；这时候松手就弹得进。
// 代价：角度和力度都得对，圈只亮一小会儿；金圈亮着以外的时候碰墙，照样吃掉一多半力气，掉在外头要自己去捡。
import * as THREE from 'three';
import { wrapAngle } from '../../../core/util.js';
import { lob } from '../kit/shot.js';
import { lesson } from './learn.js';

const G = 16, STEP = 1 / 60, SPAN = 0.3, YAWS = 7, HIGH = [1.6, 2.3], EVERY = 0.08, TURN = 0.62, FAR = 8, PULL = 2, UP = 9.5, _v = new THREE.Vector3(), _p = new THREE.Vector3(), _o = new THREE.Vector3(), _m = new THREE.Matrix4(); // 左右各多大范围里找；墙上试哪几个高度；隔多久算一次；弹出来的方向最多偏多少；离车多远以内弹得进；力度差多少米以内算对；弹起来最多多快

export default class Bank {
  constructor(S) { this.S = S; this.L = { x: 0, y: 0, z: 0, vz: 0 }; this.cool = 0; this.got = null; this.fresh = 0; this.shots = new Map(); this.n = { banked: 0, aimed: 0, sent: 0 }; S.bus.on('hoop', (e) => { if (!e.board || e.bounce) return; this.n.banked++; S.audio.play('wallbank'); }); }
  build() {
    const S = this.S, m = new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: 0.9, depthWrite: false }), d = (this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), m, 10)); d.frustumCulled = false; d.visible = false; d.renderOrder = 3; S.scene.add(d); S.warm.push(d);
  }
  start() { lesson(this.S, 'bank'); }
  /** 学会了的人，打板才翻倍 */
  loaded(c, opt) { if (opt.board && opt.hoop) c.m.board = true; }

  // ---------------------------------------------------------------- 往哪面墙上扔
  /** 顺着 yaw 看过去第一面高过 y 的墙：{ d 多远, nx, nz 朝外的方向 } | null */
  _wall(x, z, yaw, far, y) {
    const g = this.S.grid, sx = Math.sin(yaw), cz = Math.cos(yaw), R = 0.3;
    for (let d = 0.9; d <= far; d += 0.15) {
      const px = x + sx * d, pz = z + cz * d; for (const s of g.near(px, pz)) {
        if (!s.on || s.h < y || px < s.x0 - R || px > s.x1 + R || pz < s.z0 - R || pz > s.z1 + R) continue; const qx = Math.min(Math.max(px, s.x0), s.x1), qz = Math.min(Math.max(pz, s.z0), s.z1); let nx = px - sx * 0.15 - qx, nz = pz - cz * 0.15 - qz;
        if (Math.abs(nx) > Math.abs(nz)) { nx = Math.sign(nx); nz = 0; } else { nz = Math.sign(nz) || 1; nx = 0; } return { d: d - 0.1, nx, nz };
      }
    }
    return null;
  }
  /** 照 items.js 的算法把头一段飞一遍，返回头一次碰到东西时在哪；半路先落地、先进了车厢、碰的不是那面墙都不算 */
  _hit(o, tx, ty, tz) {
    const S = this.S, g = S.grid, l = this.L, T = 0.42 + Math.hypot(tx - o.x, tz - o.z) * 0.062, vx = (tx - o.x) / T, vz = (tz - o.z) / T; let vy = (ty - o.y) / T + 0.5 * G * T; l.x = o.x; l.y = o.y; l.z = o.z; l.vz = vz; const n = Math.ceil((Math.hypot(vx, vz) * STEP) / 0.2) || 1, h = STEP / n;
    for (let i = 0; i < 60 * n; i++) { vy -= G * h; l.x += vx * h; l.y += vy * h; l.z += vz * h; if (l.y <= 0.3 || S.van.enter(l)) return null; _p.set(l.x, 0, l.z); if (g.resolve(_p, 0.3, { y: l.y, circles: l.y < 1 })) { l.x = _p.x; l.z = _p.z; return Math.hypot(l.x - tx, l.z - tz) < 0.55 ? l : null; } } return null;
  }
  /** 从墙上弹进车厢口的初速度；要抛到天上才进得去的不算 */
  _out(p, far, up = UP) { const v = lob(this.S, p.x, p.y, p.z, far); return v && v.vy < up ? v : null; }
  /** 从 (x, z) 朝 yaw 那边扔，附近有没有弹得进车厢的一下。返回 { x, y, z, d, out 弹出去的初速度 } | null */
  solve(x, z, yaw, range, power = null) {
    const S = this.S, T = S.carry.toss, o = T.on ? T.o : _o.set(x, 1.35, z); let best = null, bs = 1e9;
    for (let i = 0; i < YAWS; i++) {
      const da = (((i + 1) >> 1) * (i & 1 ? 1 : -1) * SPAN) / ((YAWS - 1) / 2), a = yaw + da; if (Math.abs(da) >= bs) continue;
      for (const y of HIGH) {
        const w = this._wall(x, z, a, range, y); if (!w || (power !== null && Math.abs(w.d - power) > PULL)) continue; const sx = Math.sin(a), cz = Math.cos(a), k = sx * w.nx + cz * w.nz; if (k > -0.2) continue; // 几乎贴着墙飞的不算
        const tx = x + sx * w.d, tz = z + cz * w.d, V = S.van.hoop(_v, tx, tz), to = Math.atan2(V.x - tx, V.z - tz), back = Math.atan2(sx - 2 * k * w.nx, cz - 2 * k * w.nz); if (Math.abs(wrapAngle(to - back)) > TURN) continue; // 像不像弹出来的
        const at = this._hit(o, tx, y, tz), out = at && this._out(at, FAR); if (out) { bs = Math.abs(da); best = { x: tx, y, z: tz, d: w.d, from: { x: at.x, y: at.y, z: at.z }, out }; break; }
      }
    }
    return best;
  }
  lock(x, z, yaw, range) {
    const S = this.S, T = S.carry.toss; if (!T.on || S.player.held?.kind === 'art' || T.shot.flat) return null;
    if (this.cool <= 0) { this.cool = EVERY; const was = this.got; this.got = this.solve(x, z, yaw, range, range * (0.22 + 0.78 * S.player.charge)); if (this.got && !was) { this.n.aimed++; S.audio.play('hover', { vol: 0.5 }); } }
    this.fresh = 2; return this.got;
  }

  // ---------------------------------------------------------------- 飞
  /** 瞄准着扔出去的那件：碰到墙的那一刻照画好的那条线弹 */
  flying(l) {
    const S = this.S; if (this.arm && l.t < 0.1 && l.by === 'me' && !this.shots.has(l.it)) { this.shots.set(l.it, 1); this.arm = false; this.n.sent++; }
    if (!l.wall || !this.shots.delete(l.it)) return false; const v = this._out(l, FAR + 1, UP + 3); if (v) { l.vx = v.vx; l.vy = v.vy; l.vz = v.vz; l.aimed = true; S.audio.play('bump', { vol: 0.5, rate: 1.3 }); S.fx.emit('dust', _v.set(l.x, l.y, l.z), 5, { speed: 1.5, up: 0.5 }); } return false;
  }
  landed(l) { this.shots.delete(l.it); }
  update(dt) {
    this.cool -= dt; const S = this.S, d = this.dots, on = S.carry.toss.on; this.arm = on && !!this.got; if (!on || --this.fresh < 0) this.got = null; d.visible = !!this.got; if (!this.got) return; // 直接瞄准车厢的时候 lock 不会被问，那就不画
    const q = this.got.from, o = this.got.out, V = S.van.hoop(_v, q.x, q.z), T = Math.abs(V.z - q.z) > 0.5 ? (V.z - q.z) / o.vz : 0.8, N = d.count, ph = (S.t * 1.6) % 1; for (let i = 0; i < N; i++) { const t = ((i + ph) / N) * T; _m.makeScale(1, 1, 1).setPosition(q.x + o.vx * t, q.y + o.vy * t - 0.5 * G * t * t, q.z + o.vz * t); d.setMatrixAt(i, _m); } d.instanceMatrix.needsUpdate = true;
  }
}
