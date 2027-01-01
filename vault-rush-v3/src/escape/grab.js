// 撒钱以后满街冲出来抢的人：店门里跑出来的、阳台弹出来拿伞接的、公交车窗里飞扑出来的、司机伸手出窗外捞的。
// 全是画面：不进碰撞、不拦车、不碰路上那串随机数。车还没到时只在路沿上又蹦又叫，车尾过去以后才往路中间扑，所以永远不挡前路。
import * as THREE from 'three';
import { clamp, damp, makeRng, smooth } from '../core/util.js';
import { LIFE } from '../data/tune.js';
import { clearCars, traffic } from './lifeSafe.js';
import { CHUNK } from './routes.js';
import { reacher, hatman, cook, balcony, reachArm } from './people.js';

const COL = ['#ee5f3c', '#ffc648', '#2f9f98', '#fff0d0', '#e8896a', '#5a86a8', '#c8566a', '#8a6ab0'].map((c) => new THREE.Color(c)), NAVY = new THREE.Color('#31497e');
const N = [12, 22, 36, 42], HOT = [1.9, 2.7, 3.4], GAP = [[13, 10, 8], [7, 5, 4.2], [4.6, 3.3, 2.7], [4.2, 3, 2.4]]; // 各档最多几个人；一撒、二撒、三撒各热闹几秒；一侧隔几米冲出来一个
const KINDS = [0, 0, 1, 2, 3, 0, 1, 3, 2]; // 0 1 飞扑的两种人　2 捧帽子　3 撑围裙
const TOPS = { downtown: 4.5, suburb: 4.1, market: 4.2 };
const _m = new THREE.Matrix4();

export class Grabbers {
  constructor(g) {
    this.g = g; this.street = g.R.edge === 'street'; this.rng = makeRng((g.run.seed ^ 0x96ab) >>> 0); const t = (this.tier = g.engine.tier), n = N[t] ?? 22, o = { colors: true, cast: t > 0 };
    this.pools = this.street || t > 0 ? [reacher(0), reacher(1), hatman(), cook()].map((m, i) => g.dyn.def('grab' + i, () => m, n, o)) : [];
    this.balc = this.street ? g.dyn.def('grabB', balcony, 8, { colors: true, cast: false }) : null; this.arm = g.dyn.def('grabArm', reachArm, 40, { colors: true, cast: false });
    this.list = Array.from({ length: this.pools.length ? n : 0 }, () => ({ on: false, k: 0, s: 0, x: 0, y: 0, s0: 0, x0: 0, y0: 0, s1: 0, x1: 0, mode: '', t: 0, dur: 1, side: 1, trig: 0, sp: 1, yaw: 0, off: 0, hop: 1, ph: 0, col: COL[0] }));
    this.balcs = Array.from({ length: this.balc ? [2, 4, 7, 8][t] : 0 }, () => ({ on: false, s: 0, side: 1, y: 0, t: 0, fed: false, col: COL[0] }));
    this.hot = 0; this.t = 0; this.level = 1; this.next = { '-1': 0, 1: 0 }; this.nextB = { '-1': 0, 1: 0 }; this.n = 0; this.wave = 0; this.serial = 0;
  }
  /** 开抢。lv 1 起；返回一开始就冲出来几个 */
  start(lv, crowd) {
    const g = this.g, s = g.van.s; this.level = lv; this.hot = HOT[Math.min(2, lv - 1)]; this.serial++; this.n = 0; for (const d of [-1, 1]) { this.next[d] = Math.max(this.next[d], s - 5); this.nextB[d] = Math.max(this.nextB[d], s + 9 + this.rng() * 12); }
    if (!this.pools.length) return 0;
    for (const p of crowd.list) if (p.mode === 'idle' && p.s > s - 5 && p.s < s + 75) { if (this._add(p.s, p.side, Math.abs(p.x) - g.track.half(p.s), p.col)) p.s = -99; } // 本来就在街上看热闹的，就地加入
    this._fill(); return this.n;
  }
  /** 这一段路边有没有店门：横街口、窄巷、隧道里没有 */
  _door(s) { const g = this.g, ci = Math.floor(s / CHUNK), at = s - ci * CHUNK; return s > 4 && g.zoneAt(s) === 'street' && !(g.plan.cross.has(ci) && at > 9 && at < 27) && !g.isGarage(ci) && !g.isGap(ci); }
  _slot() { for (const p of this.list) if (!p.on) return p; return null; }
  _add(s, side, off, col) {
    const p = this._slot(); if (!p) return null; const g = this.g, r = this.rng, w = g.track.half(s), eta = Math.max(0.12, (s - g.van.s) / Math.max(12, g.van.v)), to = w + 0.55 + r() * 0.8;
    p.on = true; p.atS=-99;p.branch=p.rest=p.skip=p.bank=0; p.bus = null; p.off = 0; p.k = KINDS[(r() * KINDS.length) | 0]; p.s = s; p.side = side; p.x = side * (w + off); p.x1 = side * to; p.y = 0.18; p.mode = 'run'; p.t = 0; p.sp = clamp((off + w - to) / eta, 4.5, 15); p.trig = -0.6 - r() * 4; p.hop = 0.7 + r() * 0.7; p.ph = r() * 6.28; p.yaw = -side * 1.57; p.col = col || COL[(r() * COL.length) | 0]; this.n++; return p;
  }
  /** 店门里接着往外涌：车开到哪儿涌到哪儿 */
  _busy(s,d) { for(const p of this.g.crowd.list) if(p.side===d && Math.abs(p.s-s)<LIFE.spare)return true; return false; }
  _fill() {
    if (!this.street) return; const g = this.g, van = g.van, r = this.rng, gap = GAP[this.tier][Math.min(2, this.level - 1)], far = van.s + 64 + this.level * 8;
    for (const d of [-1, 1]) {
      this.next[d] = Math.max(this.next[d], van.s - 5); while (this.next[d] < far) { const s = this.next[d]; if (this._door(s) && !this._busy(s,d) && !this._add(s, d, 4.2, null)) break; this.next[d] += gap * (0.45 + r() * 1.1); }
      while (this.balc && this.nextB[d] < far) { const s = this.nextB[d]; this.nextB[d] += 13 + r() * 16 - this.level * 2; if (!this._door(s - 1.2) || !this._door(s + 1.2)) continue; const b = this.balcs.find((q) => !q.on); if (!b) break; b.on = true; b.s = s; b.side = d; b.y = (TOPS[g.route.key] || 4.3) + (r() < 0.3 ? 3.1 : 0); b.t = -r() * 0.3; b.fed = false; b.col = COL[(r() * COL.length) | 0]; }
    }
  }
  /** 从车窗飞扑出来：起点在车身朝着我们的那一侧 */
  _bus(c) {
    const g = this.g, van = g.van, r = this.rng, sd = Math.sign(van.x - c.x) || 1; if (!this.pools.length) return;
    for (let i = 0; i < 3 + this.level; i++) { const p = this._add(c.s, sd, 0, null); if (!p) return; p.k = i % 2; p.mode = 'leap'; p.t = -i * 0.07; p.dur = 0.62 + r() * 0.2; p.bus = c; p.window = 2.38 - i % 6 * 1.08; p.s0 = c.s + Math.cos(c.yaw) * p.window; p.x0 = c.x + sd * (c.t.hw + .61); p.y0 = 1.89; p.s1 = p.s0 + 5 + r() * 6; p.x1 = clamp(van.x + (r() - 0.5) * 5, -g.track.half(c.s) + 0.8, g.track.half(c.s) - 0.8); p.hop = 1 + r() * 0.6; p.s = p.s0; p.x = p.x0; p.y = p.y0; }
  }
  /** 往路中间扑：先看落点有没有车开过来，有就只在路沿上蹦 */
  _leap(p) {
    const g = this.g, r = this.rng, w = g.track.half(p.s), s1 = p.s + 1 + r() * 4.5, x1 = p.side * w * (0.92 - r() * 1.25);
    for (const c of g.traffic.list) if (!c.gone && Math.abs(c.x - x1) < c.hull.ex + 1.2 && c.s > s1 - (c.dir > 0 ? 26 : 6) && c.s < s1 + (c.dir > 0 ? 6 : 26)) return false;
    p.mode = 'leap'; p.t = 0; p.dur = 0.44 + r() * 0.22; p.s0 = p.s; p.x0 = p.x; p.y0 = p.y; p.s1 = s1; p.x1 = x1; if (p.k > 1) this.g.storm.toss(s1, x1, 1.3, p.dur, 2); return true;
  }
  /** 面包车还在旁边的时候扑过来的：贴着车身滑过去，不许从车里穿 */
  _bump(p, ds, dt) {
    const v = this.g.van, h = v.hull, sd = Math.sign(p.x0 - h.x) || p.side, d = Math.abs(ds) < h.es + v.tail + 0.7 && p.y < v.h + 2.4 ? h.ex + 0.45 - (p.x + p.off - h.x) * sd : 0;
    if (d > 0) p.off += sd * d; else if (p.off) { p.off = damp(p.off, 0, 5, dt); if (Math.abs(p.off) < 0.01) p.off = 0; }
  }
  update(dt) {
    this.t += dt; const g = this.g, van = g.van, r = this.rng, busy = this.hot > 0; this.wave = damp(this.wave, busy ? 1 : 0, busy ? 14 : 2.5, dt);
    if (busy) { this.hot -= dt; if (!g.over) this._fill(); }
    if(this.list.some(p=>p.on))traffic(g);
    for (const p of this.list) {
      if (!p.on) continue; p.t += dt; const ds = p.s - van.s; if (ds < -56) { p.on = false; continue; }
      let bob = 0, pitch = 0, yaw = p.yaw, roll = 0;
      if (p.mode === 'run') { // 从店门冲到路沿
        const d = p.x1 - p.x, st = p.sp * dt; if (Math.abs(d) <= st) { p.x = p.x1; p.mode = 'wait'; } else p.x += Math.sign(d) * st; bob = Math.abs(Math.sin(p.t * 13 + p.ph)) * 0.22; pitch = -0.3; roll = Math.sin(p.t * 13 + p.ph) * 0.12;
      } else if (p.mode === 'wait') { // 路沿上又蹦又叫，脸一直跟着车转。面包车贴边开就往后让
        const out = Math.abs(van.x) + van.hw + 0.5; if (ds > -3 && ds < 14 && van.x * p.side > 0 && Math.abs(p.x) < out) p.x = damp(p.x, p.side * out, 14, dt);
        p.yaw = damp(p.yaw, Math.atan2(van.x - p.x, -ds * 0.6), 9, dt); yaw = p.yaw; bob = Math.abs(Math.sin(p.t * 8 * p.hop + p.ph)) * 0.42 * p.hop; roll = Math.sin(p.t * 8 * p.hop + p.ph) * 0.14; pitch = -0.08;
      }
      if (p.mode !== 'leap' && p.mode !== 'grab' && ds < p.trig && !this._leap(p)) p.trig = ds - 5;
      if (p.bus) {
        if (p.t < 0) continue;
        const u = Math.min(1,p.t / .18), c = p.bus; p.s0 = c.s + Math.cos(c.yaw) * p.window; p.x0 = c.x + p.side * (c.t.hw + .61);
        if (u < 1) { const q = this.pools[p.k]; p.col.toArray(q.cull.tint,q.n * 3); clearCars(g,p,p.s0,p.x0,c.y+p.y0,.45,dt); q.push(g.track.matrix(_m,p.atS,p.atX,p.atY,p.side * Math.PI/2,-1.55,0,.55)); continue; }
        p.bus = null; p.t = 0;
      }
      if (p.mode === 'leap') {
        const u = clamp(p.t / p.dur, 0, 1), dive = p.k < 2; p.s = p.s0 + (p.s1 - p.s0) * u; p.x = p.x0 + (p.x1 - p.x0) * u; p.y = p.y0 + (0.03 - p.y0) * u * u + 4 * p.hop * 1.05 * u * (1 - u); yaw = p.yaw = Math.atan2(p.x1 - p.x0, p.s1 - p.s0); pitch = dive ? -1.42 * smooth(clamp(u * 2.4, 0, 1)) : -0.35; roll = dive ? 0 : Math.sin(p.t * 16) * 0.2; if (dive) bob = 0.25 * u;
        if (u >= 1) { p.mode = 'grab'; p.t = 0; p.ph = r() * 6; }
      } else if (p.mode === 'grab') { // 趴着划拉两下，爬起来接着捞
        const lie = p.k < 2 ? 1 - smooth(clamp((p.t - 0.35 - p.hop * 0.2) * 3, 0, 1)) : 0; pitch = -1.42 * lie - (1 - lie) * (0.35 + 0.35 * Math.sin(p.t * 11 + p.ph)); bob = 0.22 * lie + (1 - lie) * Math.abs(Math.sin(p.t * 9 + p.ph)) * 0.38; yaw = p.yaw + (1 - lie) * Math.sin(p.t * 2.6 + p.ph) * 1.9; roll = lie * Math.sin(p.t * 22) * 0.16;
      }
      if (p.mode === 'leap' || p.mode === 'grab') this._bump(p, ds, dt);
      const q = this.pools[p.k]; p.col.toArray(q.cull.tint, q.n * 3); clearCars(g,p,p.s,p.x+p.off,p.y+bob,.49+Math.abs(Math.sin(pitch))*1.45,dt); q.push(g.track.matrix(_m, p.atS, p.atX, p.atY, yaw, pitch, roll));
    }
    for (const b of this.balcs) if (b.on) { // 小阳台像布谷鸟钟一样从墙里弹出来
      b.t += dt; const ds = b.s - van.s; if (ds < -56) { b.on = false; continue; } if (b.t <= 0) continue; const w = g.track.half(b.s) + 4.62, u = b.t / 0.42, k = u < 1 ? 1 - Math.pow(1 - u, 3) * Math.cos(u * 7) : 1;
      if (!b.fed && ds < 5) { b.fed = true; g.storm.toss(b.s, b.side * (w - 1.32), b.y + 1.75, 0.5, 5, 0.6); }
      b.col.toArray(this.balc.cull.tint, this.balc.n * 3); this.balc.push(g.track.matrix(_m, b.s, b.side * w, b.y, -b.side * 1.5708 + Math.sin(b.t * 9) * 0.05, 0, Math.sin(b.t * 7 + b.s) * 0.05, 1, 1, Math.max(0.02, k)));
    }
    if (this.wave > 0.02) for (const c of g.traffic.list) { // 路上的司机和乘客也伸手
      const ds = c.s - van.s; if (c.gone || c.mode === 'wreck' || c.cross || c.t.dark || ds < -30 || ds > 48) continue; const bus = c.t.kind === 'bus', sd = Math.sign(van.x - c.x) || 1, near = clamp((48 - ds) / 12, 0, 1) * this.wave;
      if (bus && busy && c.grab !== this.serial && ds < 1 && ds > -8) { c.grab = this.serial; this._bus(c); }
      for (let i = bus ? -1 : 0; i <= (bus ? 1 : 0); i++) this.hand(c.s + Math.cos(c.yaw) * (bus ? .22 + i * 2.16 : c.t.kind === 'van' ? 1.22 : .18), c.x + sd * c.t.hw * (bus ? 0.9 : 0.78), c.y + (bus ? 1.75 : c.t.h * 0.7), sd, near, COL[((c.tone ??= (r() * 64) | 0) + i + 8) % COL.length], i);
    }
  }
  /** 一条伸出窗外的胳膊，朝 sd 那一侧。k 伸出多少，col 不给就是警察的袖子 */
  hand(s, x, y, sd, k, col, ph = 0) {
    const A = this.arm; if (k < 0.03 || A.n >= A.cap) return; (col || NAVY).toArray(A.cull.tint, A.n * 3);
    A.push(this.g.track.matrix(_m, s, x, y, sd < 0 ? 0 : Math.PI, 0, (0.12 + 0.34 * Math.sin(this.t * 13 + ph * 2 + s * 0.2)) * (sd < 0 ? 1 : -1), k));
  }
}
