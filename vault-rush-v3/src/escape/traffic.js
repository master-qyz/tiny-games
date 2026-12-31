import { fxRand } from '../core/util.js';
// 民用车流：跟车、留距、变道找空当、遇堵排队；路口横穿的大车前面两头都会停下来让路。擦车与碰撞判定也在这里
import * as THREE from 'three';
import { createTraffic } from '../art/vehicles.js';
import { CarPools, isNear } from './lod.js';
import { clamp, damp } from '../core/util.js';
import { L } from '../i18n.js';
import { ESCAPE } from '../data/tune.js';
import { Body, CAR, VAN, COP } from './hull.js';

// 每种车型一个实例池
const TYPES = [['sedan', 1], ['taxi', 2], ['sedan', 5], ['pickup', 3], ['sedan', 8], ['taxi', 6], ['bus', 4], ['bus', 7]];
const LINE = 10.4;   // 停止线离路口中心多远（斑马线外）
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(1, 0.93, 0.95);

class Car extends Body {
  constructor() { super(CAR); }
  init(o) {
    Object.assign(this, { near: false, fine: false, hit: 0, y: 0, vx: 0, vs: 0, yaw: 0, lane: 0, tx: null, change: 0, blink: 0, to: 0, park: false, cross: 0, honk: false, dir: 1, mode: '', lean: 0, pitch: 0, daze: 0, wait: 0, run: null, zone: null, stay: false, shoved: false, act: null, aV: null, aX: null, tag: null, pile: false, smoke: false, past: false, spin: 0, braking: 0, gone: false, squash: 0, still: false, boomed: false, tail: false, go: false, off: 0 }, o);
    const t = this.t; this.hw = t.hw; this.hl = t.hl; this.hh = t.h / 2; this.mass = t.big ? 4 : t.kind === 'pickup' ? 1.2 : 1; return this;
  }
}

export class Traffic {
  constructor(g) {
    this.g = g; this.list = []; this.spare = []; this.zones = [];
    this.types = TYPES.map(([kind, seed], i) => {
      let size = null;
      const pools = new CarPools(g.dyn, i, () => { const c = createTraffic(seed, { kind }); size ||= c.size; return c.root; }, g.engine.fastPath && g.engine.tier === 3); size ||= pools.pool.size;
      return { kind, pools, hw: Math.min(1.35, size.x / 2), hl: size.z / 2 + (kind === 'bus' ? 0.05 : 0.08), h: size.y, big: kind === 'bus' || size.z > 6.5 };
    });
    this.next = [ESCAPE.first * 21, ESCAPE.first * 42]; // [同向, 对向] 下一次生成的 s：开头 ESCAPE.first 秒里自己车道上碰不到车
    this.combo = 0; this.comboT = 0; this.hornT = 0;
  }
  laneX(i, s) { const w = this.g.track.half(s), n = this.g.R.lanes; return -w + ((i + 0.5) * 2 * w) / n; }
  /** 自己这个方向能用的车道范围 */
  lo(dir) { return dir > 0 ? this.g.R.oncoming : 0; }
  hi(dir) { return dir > 0 ? this.g.R.lanes - 1 : this.g.R.oncoming - 1; }

  add(o) { const c = (this.spare.pop() || new Car()).init(o); this.list.push(c); this.g.solid.add(c); return c; }
  _drop(c) { c.gone = true; c.zone = c.run = null; if (this.bin) this.bin.push(c); }

  /** 按当前段落密度在视野尽头补车；落脚的地方已经有东西就算了 */
  _spawn() {
    const g = this.g, R = g.R, v = Math.max(20, g.van.v), rng = g.rng, front = g.van.s + 250;
    for (let d = 0; d < 2; d++) {
      if (d === 1 && !R.oncoming) continue;
      while (this.next[d] < front) {
        const s = this.next[d], den = g.plan.traffic(s) * R.traffic * (0.82 + g.heat * 0.52);
        const gap = (v * (d ? 1.9 : 1.35)) / Math.max(0.12, den);
        this.next[d] += gap * rng.range(0.65, 1.4);
        if (den < 0.05 || s < 40 || g.plan.blocked(s)) continue;
        const lo = d ? 0 : R.oncoming, hi = d ? R.oncoming - 1 : R.lanes - 1;
        const n = !d && hi - lo >= 2 && rng.chance(0.35 + g.heat * 0.25) ? 2 : 1; // 宽路上偶尔两车并行，永远留出一条缝
        const lanes = rng.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, n);
        for (const lane of lanes) {
          const big = rng.chance(R.trucks), t = this.types[big ? 6 + rng.int(0, 1) : rng.int(0, 5)];
          const sp = d ? rng.range(13, 17) : g.van.top0 * rng.range(0.4, 0.5) + (lane - lo) * -1.2, at = s + rng.range(-5, 5) * (n - 1), change = !d && !big && rng.chance(0.12 + g.heat * 0.16) ? rng.range(26, 46) : 0;
          let at1 = -1; for (let k = 0; k <= hi - lo && at1 < 0; k++) { const q = lo + ((lane - lo + k) % (hi - lo + 1)); if (g.solid.free(null, at, this.laneX(q, at), t.hw + 0.3, t.hl + 7, t.hl + 7)) at1 = q; }
          if (at1 >= 0) this.add({ t, s: at, lane: at1, x: this.laneX(at1, at), v: sp, v0: sp, dir: d ? -1 : 1, yaw: d ? Math.PI : 0, change });
        }
      }
    }
  }

  /** 远处要摆坡道：把正好停在那块地上的车收走（两百米开外，看不见） */
  clear(s, x, hw, hl) { for (const c of this.list) if (!c.gone && !c.wreck && !c.cross && Math.abs(c.s - s) < hl + c.hl + 1 && Math.abs(c.x - x) < hw + c.hw + 0.4 && c.s - this.g.van.s > 120) this._drop(c); }

  // ---------- 路口横穿 ----------
  /** 编排表里的横穿点进入视野：先占住路口，到点两头的车就开始停 */
  reserve(it) { this.zones.push({ s: it.s, side: it.side, hold: false, bus: null, tail: null, t: 0, horns: 0 }); }
  _zones(dt) {
    const g = this.g, van = g.van;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const Z = this.zones[i], left = Z.s - van.s, v = Math.max(16, van.v), b = Z.bus; Z.t += dt;
      if (left < -34) { this.zones.splice(i, 1); continue; }
      if (!b && left < v * 5.4) Z.hold = true;
      if (!b && left < v * 3.1) this._crosser(Z);
      if (b && Z.hold && (b.gone || b.wreck || b.x * -Z.side > g.track.half(Z.s) + b.hl + 0.5)) Z.hold = !!Z.tail && !Z.tail.gone && !Z.tail.wreck && Z.tail.x * -Z.side < g.track.half(Z.s) + 2;
    }
  }
  /** 横穿的大车：在玩家到达时车尾刚过路中，从它身后穿过去。后面还跟着一辆抢行的小车，等面包车过去才窜出来——正好拦在追兵脸上 */
  _crosser(Z) {
    const g = this.g, side = Z.side, eta = (Z.s - g.van.s) / Math.max(16, g.van.v), t = this.types[6 + g.rng.int(0, 1)], v = 10.5;
    Z.bus = this.add({ t, s: Z.s, x: side * (v * eta - 2.8), v: 0, v0: v, cross: -side, vx: -side * v, yaw: (-side * Math.PI) / 2, zone: Z }); Z.bus.mass = 6;
    if (g.heat > 0.1) { const q = this.types[g.rng.int(0, 5)]; Z.tail = this.add({ t: q, s: Z.s + 0.6, x: side * (v * eta - 2.8 + 13), v: 0, v0: v, cross: -side, vx: -side * v, yaw: (-side * Math.PI) / 2, zone: Z, tail: true }); }
    g.audio.play('horn', { vol: 0.8, pan: side * 0.6 }); g.warn(L('路口横穿', 'Cross traffic'), side > 0 ? 'right' : 'left', 1.8, eta);
  }
  _cross(c, dt) {
    const g = this.g, van = g.van, dir = c.cross, w = g.track.half(c.s), Z = c.zone; let want = c.v0;
    if (c.tail) { // 抢行的小车：在路边等面包车过去；等太久也只在车离得远时才走
      const edge = -dir * (w + c.hl + 1.2), past = van.s - van.hl > c.s + 0.5; if (!c.go && (past || (Z.t > 9 && van.s < c.s - 60))) { c.go = true; if (past && g.police.active) g.audio.play('horn', { vol: 0.6, pan: -dir * 0.5, rate: 1.15 }); }
      if (!c.go) want = Math.sqrt(2 * 9 * Math.max(0, (edge - c.x) * dir)); else want = 15;
    } else if (van.v < 7 && Math.abs(van.s - c.s) < van.hl + c.hw + 0.8 && (van.x - c.x) * dir > c.hl - 0.2 && !g.over) want = Math.sqrt(16 * Math.max(0, (van.x - c.x) * dir - c.hl - van.hw - 1.2)); // 面包车趴在正前方：刹住，不碾过去
    else if (van.s < c.s - 3 && !g.over) want = clamp((2.8 - c.x * dir) / Math.max(0.2, (c.s - van.s - van.hl - c.hw) / Math.max(16, van.v)), 8.5, 16); // 看着面包车多快到来踩油门：到的那一刻车尾一定已经让出半边路
    const v = c.vx * dir; c.vx = dir * (v < want ? Math.min(want, v + (c.tail ? 17 : 9) * dt) : Math.max(want, v - 12 * dt));
    c.vs *= Math.exp(-2.4 * dt); c.spin *= Math.exp(-2.6 * dt); c.yaw += c.spin * dt; const y0 = (dir * Math.PI) / 2; c.yaw = damp(c.yaw, y0, 0.7, dt);
    c.x += c.vx * dt; c.s += c.vs * dt; c.lean = damp(c.lean, -c.vs * 0.012 * dir, 6, dt);
    if (Math.abs(c.vs) > 2 && fxRand() < dt * 30) g.fx.emit('smoke', c.s, c.x - dir * 3, 0.2, 1, { drag: 0.1, size: 0.8, up: 0.8, color: '#eadfd0' }); // 粒子
    g.fx.glow('warm', c.s, c.x + dir * (c.hl + 4.5), 4.6, y0, 1.9); // 车灯先照进路口
  }

  update(dt) {
    const g = this.g, van = g.van, all = this.list, bin = (this.bin ||= []);
    this._spawn(); this._zones(dt);
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; this.hornT -= dt;
    let parked = 0; for (const c of all) {
      if (c.gone) continue; // 两步之间被 clear() 收走的：别再收一次，否则同一个对象会当成两辆车用
      c.hit = Math.max(0, c.hit - dt); c.daze = Math.max(0, c.daze - dt); c.wait = Math.max(0, c.wait - dt);
      if (c.wreck) this._wreck(c, dt); else if (c.cross) this._cross(c, dt); else if (c.stay) this._stay(c, dt); else this._drive(c, dt);
      if (!c.past && !c.wreck && (c.stay || c.act || (c.cross && !c.tail)) && c.s - van.s < 8) { c.past = true; g.beats.mark(c.tag || 'cross'); }
      c.fit(); if (c.s < van.s - (c.cross ? 40 : g.cam?.mode === 'chase' ? 28 : 60) || c.s > van.s + 330 || (c.cross && (c.x * c.cross > 44 || Math.abs(c.x) > 62))) this._drop(c); else if (c.park && c.v < 0.5 && c.s > van.s + 150 && ++parked > 3) this._drop(c); else if (!c.wreck) this._pass(c); // 封路前排得太长：远得看不清的收走几辆
    }
    let n = 0; for (const c of all) if (!c.gone) all[n++] = c; all.length = n;
    for (const c of bin) this.spare.push(c); bin.length = 0;
  }
  draw() {
    const g = this.g;
    for (const c of this.list) {
      if (c.wreck) { g.track.matrixQ(_m, c.s, c.x, c.y, c.q).scale(_v); c.t.pools.push(_m, isNear(g, c.s - g.van.s), g, c); const h = c.hull; g.fx.blob(h.s, h.x, Math.max(0, h.y0), Math.atan2(h.n, h.c), h.hw * 2, h.hl * 2); continue; }
      const k = g.track.tilt(c.s, c.yaw, c.hl); c.t.pools.push(g.track.matrix(_m, c.s, c.x, c.y + k.y, c.yaw, c.pitch + k.p, c.lean + k.r), isNear(g, c.s - g.van.s), g, c);
      g.fx.blob(c.s, c.x, 0, c.yaw, c.t.hw * 2, c.t.hl * 2);
      if (g.dark && c.dir < 0 && !c.cross) g.fx.glow('warm', c.s - c.t.hl - 5, c.x, 5, 0, 1.8);
    }
  }

  /** 停在路上不动的：车祸、抛锚的大巴、大场面里排着的那一串。编排表里的 stay 进入视野时叫 stage */
  stage(it) { const t = this.types[it.t ?? 0]; if (!this.g.solid.free(null, it.s, it.x, t.hw * 0.8, t.hl * 0.7, t.hl * 0.7)) return; this.add({ t, s: it.s, x: it.x, yaw: it.yaw || 0, stay: true, tag: it.tag, pile: !!it.pile, smoke: !!it.smoke }); }
  _stay(c, dt) { c.v = 0; c.vx = damp(c.vx, 0, 2.4, dt); c.x += c.vx * dt; c.vs = damp(c.vs, 0, 2.2, dt); c.s += c.vs * dt; c.spin = damp(c.spin, 0, 2.6, dt); c.yaw += c.spin * dt; c.lean = c.pitch = 0; if (c.smoke && fxRand() < dt * 14) this.g.fx.emit('smoke', c.s + Math.cos(c.yaw) * c.hl * 0.8, c.x + Math.sin(c.yaw) * c.hl * 0.8, 1, 1, { drag: 0.05, size: 0.9, up: 2.4, life: 1.6, color: '#6a5a54' }); } // 粒子

  // ---------- 开车 ----------
  _drive(c, dt) {
    const g = this.g, van = g.van, S = g.solid, dir = c.dir, w = g.track.half(c.s), gap = c.s - van.s, v = c.v; let lim = c.v0, dec = 8;
    if (!c.park && g.plan.blocked(c.s + dir * 46)) c.park = true; // 前方是施工/路障：靠边停下
    let tx = c.tx ?? this.laneX(c.lane, c.s); if (c.park) { tx = dir * (w - 0.5); lim = Math.abs(tx - c.x) > 1.1 && !g.plan.blocked(c.s + dir * 9) ? 6.5 : 0; dec = 5.2; } // 旁边有车靠不过去的，慢慢往前挪到有空位再靠，不在路中间停成一排
    for (const Z of this.zones) if (Z.hold) {
      const d = (Z.s - c.s) * dir; if (d < 0 || d > 95 || c.park) continue; const cor = c.x * Z.side > 0.8; // 站在面包车要走的那半边路上
      let room = d - LINE - c.hl - (cor && dir < 0 ? 26 : 0); // 对面的停远些，别堵在它冲出来的地方
      if (c.run !== Z && room < (v * v) / 21) c.run = Z; // 刹不住了：赶紧过去
      if (c.run === Z) { lim = Math.max(dir > 0 ? 20 : 0, c.v0 * 1.3); continue; }
      if (cor && dir > 0 && c.lane !== g.R.oncoming) { if (S.free(c, c.s, this.laneX(g.R.oncoming, c.s), c.hw + 0.3, c.hl + 6, c.hl + 4)) c.lane = g.R.oncoming; // 往里并，把外侧让出来
        else if (!Z.bus && d < 44) { c.run = Z; lim = Math.max(20, c.v0 * 1.3); continue; } // 里道有车并不进去：趁大车没到先冲过去
        else { room -= 15; if (room < 9) tx = w - 0.5; } } // 来不及就慢一步，排到里道那辆后面去
      lim = Math.min(lim, Math.sqrt(13 * Math.max(0, room))); if (room < 34 && v > 7 && Z.horns < 2 && gap > 0 && gap < 110 && this.hornT <= 0) { Z.horns++; this.hornT = 0.5; g.audio.play('horn', { vol: 0.35, pan: clamp(c.x * 0.1, -0.7, 0.7), rate: 0.9 + fxRand() * 0.25 }); } // 喇叭音高，和粒子一样不影响玩法
    }
    if (c.act) { if (c.aX !== null) tx = c.aX; if (c.aV !== null && c.aV < lim) { lim = c.aV; dec = 17; } } // 路上的活物（beats.js）：急刹、抢道、逆行、掉货
    // 跟车：和前面那辆保持车距，它停我也停；前面是死的就找空当绕
    const look = 9 + v * 1.9, room = S.ahead(c, dir, c.x + clamp(tx - c.x, -1.3, 1.3), c.hw + 0.28, look, dir < 0 ? VAN : -1), f = S.front;
    if (room < look && !(dir < 0 && f.type === COP && !f.wreck && f.mode !== 'parked')) {
      const vf = Math.max(0, f.VS * dir), safe = Math.sqrt(vf * vf + 15 * Math.max(0, room - 1.8 - v * 0.22)); if (safe < lim) { lim = safe; dec = room < (v * v - vf * vf) / 17 + 2 ? 19 : 9; }
      if (vf < c.v0 * 0.5 && room < 36 && !c.park && !c.wait) this._around(c, room);
    }
    if (c.daze) { lim = Math.min(lim, v * 0.6); dec = 11; }
    c.v = v < lim ? Math.min(lim, v + (c.run ? 9 : 4.5) * dt) : Math.max(lim, v - dec * dt); if (c.v < 0.15 && lim < 0.3) c.v = 0;
    c.braking = damp(c.braking, clamp((v - c.v) / Math.max(dt, 1e-3) / 14, -0.4, 1), 9, dt); c.pitch = -c.braking * 0.045; // 急刹点头
    if (c.braking > 0.75 && gap > -5 && gap < 90 && fxRand() < dt * 24) g.fx.emit('smoke', c.s - dir * c.hl * 0.7, c.x, 0.2, 1, { drag: 0.15, size: 0.7, up: 0.6, life: 0.7, color: '#eadfd0' }); // 粒子
    // 突然变道：先打灯半秒，旁边真有空才并过去
    if (c.change && gap < c.change + van.v * 0.55 && gap > 12) {
      if (!c.blink) { c.blink = 0.01; const o = c.lane + (c.lane > g.R.oncoming && (c.lane === g.R.lanes - 1 || g.rng.chance(0.5)) ? -1 : 1); c.to = clamp(o, g.R.oncoming, g.R.lanes - 1); }
      c.blink += dt; if (c.blink > 0.55) { if (S.free(c, c.s, this.laneX(c.to, c.s), c.hw + 0.25, c.hl + 5, c.hl + 5)) c.lane = c.to; c.change = 0; }
    }
    // 对向车遇到贴脸的面包车会微微避让并按喇叭
    if (dir < 0 && !c.honk && gap < 55 && gap > 0 && Math.abs(c.x - van.x) < 2.4) { c.honk = true; g.audio.play('horn', { vol: 0.7, pan: clamp((c.x - van.x) * 0.2, -0.8, 0.8), rate: 0.9 + fxRand() * 0.2 }); c.tx = c.x - Math.sign(van.x - c.x || 1) * 0.8; } // 音高，和粒子一样不影响玩法
    const cap = Math.min(4.2, 0.1 + c.v * 0.42); let want = c.daze ? c.vx * 0.9 : clamp((tx - c.x) * 1.7, -cap, cap); if (Math.abs(want) > 0.15 && S.beside(c, Math.sign(want), 0.35)) want = 0; // 停着的车不会横着滑；旁边有车就先不并
    c.vx = damp(c.vx, want, 6, dt); c.x += c.vx * dt; c.s += c.v * dir * dt; c.spin *= Math.exp(-4 * dt); if (c.daze) c.off = damp(c.off || 0, c.spin * 0.25, 8, dt); else c.off = damp(c.off || 0, 0, 5, dt);
    c.yaw = (dir > 0 ? 0 : Math.PI) + clamp(c.vx / Math.max(7, c.v), -0.5, 0.5) * dir + c.off; c.lean = clamp(-c.vx * 0.012, -0.05, 0.05);
    if (c.blink && c.change === 0) c.blink = 0;
    if (c.blink && Math.floor(c.blink * 9) & 1 && fxRand() < 0.5) g.fx.emit('spark', c.s - c.t.hl, c.x + Math.sign(c.to - c.lane) * c.t.hw, 0.8, 1, { drag: 0.45, size: 0.16, life: 0.12, up: 0, gravity: 0, speed: 0, color: '#ffae2a' }); // 粒子
  }
  /** 前面堵死了：同向的邻道有空就绕，没有就老实排队按喇叭 */
  _around(c, room) {
    const g = this.g, lo = this.lo(c.dir), hi = this.hi(c.dir); c.wait = 0.5; const fore = c.hl + Math.min(30, room + 8), back = c.hl + 7, up = c.dir > 0;
    for (const k of up ? [-1, 1] : [1, -1]) { const to = c.lane + k; if (to < lo || to > hi) continue; if (g.solid.free(c, c.s, this.laneX(to, c.s), c.hw + 0.3, up ? back : fore, up ? fore : back)) { c.lane = to; c.tx = null; c.wait = 1.4; return; } }
    if (!c.honk && c.s > g.van.s && c.s < g.van.s + 90 && this.hornT <= 0) { c.honk = true; this.hornT = 0.9; g.audio.play('horn', { vol: 0.3, pan: clamp(c.x * 0.1, -0.7, 0.7), rate: 1 + fxRand() * 0.2 }); } // 音高，和粒子一样不影响玩法
  }
  _wreck(c, dt) {
    const g = this.g, imp = c.tumble(dt);
    if (imp > 3) { g.fx.emit('spark', c.s, c.x, 0.3, 8, { drag: 0.6, speed: 6 }); g.fx.emit('dust', c.s, c.x, 0.2, 4, { drag: 0.4, speed: 3, size: 0.7 }); g.audio.play('hit', { vol: clamp(imp * 0.05, 0.15, 0.5) * clamp(1 - Math.abs(c.s - g.van.s) / 90, 0.1, 1) }); }
    if (!c.still && c.hull.y0 < 0.3 && fxRand() < dt * 26) g.fx.emit('spark', c.s, c.x, 0.15, 1, { drag: 0.6, speed: 3 }); if (c.wt < 5 && fxRand() < dt * 9) g.fx.emit('smoke', c.s, c.x, c.hull.y1, 1, { drag: 0.1, size: 0.7, up: 2 }); // 粒子
  }
  /** 把一辆好好的车撞翻：速度给定，往 sd 一侧滚 */
  fling(c, vs, vx, vy, sd) { if (c.wreck) return; const r = this.g.rng(); c.near = true; c.toss(vs, vx, vy / Math.sqrt(Math.max(1, c.mass * 0.6)), sd * (3 + r * 3.4) / Math.sqrt(c.mass), 1.5 + r * 2.5, sd * (1 + r * 2)); c.hit = 0.35; }

  // ---------- 与面包车 ----------
  /** 没碰上的那些：从车顶飞过、擦身而过 */
  _pass(c) {
    const g = this.g, van = g.van, h = c.hull, ds = h.s - van.s, dx = h.x - van.x, ax = Math.abs(dx) - h.ex - van.hw, as = Math.abs(ds) - h.es - van.hl; if (c.near || as > 0.5 || g.over) return;
    if (van.h > h.y1 * 0.85) { if (as < 0 && ax < 0) { c.near = true; g.stunt(L('飞越车顶', 'Over the roof'), 1.2, c.x); } return; }
    // 擦车：车身刚好错开时结算，越近越值钱
    if (ds < 0.6 && ax < 0.95 && ax > -0.1) { const rel = van.v - c.VS; if (rel > 7) { c.near = true; this.nearMiss(Math.max(0, ax), c.dir < 0 || !!c.cross, Math.sign(dx), rel); } }
  }
  nearMiss(gap, hard, side, rel) {
    const g = this.g, st = g.run.stats;
    this.combo++; this.comboT = 3.2;
    const mult = (1 + (this.combo - 1) * 0.2) * (hard ? 1.6 : 1) * (gap < 0.4 ? 1.35 : 1);
    const cash = Math.round(g.nearPay * Math.min(3.2, mult));
    g.run.nearMiss++; g.run.nearCash += cash;
    g.van.nitro = Math.min(g.van.nitroMax, g.van.nitro + (0.1 + Math.min(0.1, this.combo * 0.012)) * st.nitroGain * g.mult.get('nitro') * (hard ? 1.3 : 1));
    g.onNear(this.combo, cash, side, hard, rel);
  }
  /** 面包车和 c 的车身压在一起了。H 的法线从面包车指向 c */
  onVan(c, H, it) {
    const g = this.g, van = g.van, S = g.solid, sd = Math.sign(c.x - van.x) || 1, side = Math.abs(H.nx) > Math.abs(H.ns), big = c.t.big, out = c.cross ? -Math.sign(c.cross) : 0, vn = (van.v - c.VS) * H.ns + (van.vx - c.vx) * H.nx, heavy = clamp(0.5 / c.mass, 0.08, 0.5);
    if (c.stay && big && !g.over && c.shoved) { if (!it && !side) { van.v = Math.max(van.v, 9); this._shove(c, van.v + 5); g.scuff(H, sd); } return S.part(van, c, H, 0, 0.3); } // 已经顶开过一次：接着往前推、往外让，别把人卡在车和护栏中间
    if (it || g.over || c.hit > 0) { if (c.hit > 0 && it === 0 && vn > 0 && side) g.scuff(H, sd); S.part(van, c, H, 0, side ? 1 - heavy : big || c.cross ? 0.85 : 0.3);
      if (out && !side && !it && !g.over) { van.v = Math.max(van.v, 6); van.vx += (out * 7 - van.vx) * 0.2; g.scuff(H, out); } return; } // 顶在横穿车侧面：贴着它往车尾滑，几下就出去了
    c.near = true;
    if (c.cross) return this._broadside(c, H, side, vn);
    if (H.ns < -0.6) { c.v = Math.min(c.v, van.v); c.hit = 0.6; if (vn > 5) g.crash({ dmg: 2, loss: 0, shake: 0.2, at: [H.s, H.x, 0.8], n: H, side: sd, light: true, what: 'car', v: vn, o: c }); return S.part(van, c, H, 0, 0.1); } // 后车刹不住顶上来
    if (side && (!van.boosting || big)) { // 侧擦：两边弹开
      if (vn < 0.8) { c.hit = 0.25; g.scuff(H, sd); return S.part(van, c, H, 0, 0.4); }
      c.hit = 0.5; c.tx = null; c.daze = 0.6; c.spin = sd * 1.8; c.vx = (sd * 5) / Math.sqrt(c.mass); van.vx = -sd * 4.6; van.push = 0.16; van.v *= 0.95;
      g.crash({ dmg: 7, loss: 0.015, shake: 0.4, at: [H.s, H.x, 0.9], n: H, side: sd, what: 'car', v: vn, o: c });
      return S.part(van, c, H, 0, 1 - heavy);
    }
    const rel = Math.max(4, van.v - c.VS), nitro = van.boosting && !big, v0 = van.v;
    // 小车被顶飞，大车顶不动，面包车往外弹、贴着它滑过去
    if (!big) this.fling(c, v0 * (nitro ? 1.12 : 0.84), sd * g.rng.range(4, 9), nitro ? 11 : 7.4, sd);
    else { c.hit = 0.9; c.v = Math.max(0, c.v + v0 * 0.25 * c.dir); c.vx = sd * 1.5; c.daze = 0.5; van.vx = -sd * 9; van.push = 0.3; if (c.stay) this._shove(c, v0 * 0.45); }
    if (nitro) { van.v *= 0.95; g.crash({ dmg: 2, loss: 0.004, shake: 0.4, at: [H.s, H.x, 0.9], n: H, side: sd, what: 'car', v: rel, o: c }); g.stunt(L('撞飞', 'Punted'), 0.6, c.x); g.debris(H.s, H.x, 0.9, 3, v0); return S.part(van, c, H, 0, 0.05); }
    van.v *= big ? 0.42 : c.dir < 0 ? 0.58 : 0.66;
    if (!big) { van.vx -= sd * 3; van.push = 0.18; }
    const k = van.bite(rel * 1.35); // 撞得多重看接近速度：贴着慢车顶一下不该和迎面对撞一样疼，来得及踩刹车就少挨一半
    g.crash({ dmg: ((big ? 15 : 10) + (c.dir < 0 ? 6 : 0) + Math.min(6, rel * 0.1)) * k, loss: (big ? 0.048 : 0.032) * k, shake: big ? 0.85 : 0.65, at: [H.s, H.x, 1], n: H, side: sd, heavy: true, what: 'car', v: rel, o: c }); g.debris(H.s, H.x, 0.9, big ? 4 : 3, v0 * 0.7);
    S.part(van, c, H, 0, big ? 0.9 : 0.05);
  }
  /** 抛锚的大巴被顶动：往前蹭，往离面包车远的那边让，车尾甩开一点 */
  _shove(c, v) { const d = Math.sign(c.x - this.g.van.x) || 1, w = this.g.track.half(c.s) - 1; c.shoved = true; c.vs = Math.max(c.vs, v); c.vx = c.x * d < w ? d * 6 : 0; c.spin = clamp(c.spin + d * 0.35, -1, 1); }
  /** 撞上横穿车：扎进侧面推着它走，再从车尾那头滑出去；蹭到车头车尾则被弹开 */
  _broadside(c, H, side, vn) {
    const g = this.g, van = g.van, S = g.solid, out = -Math.sign(c.cross), v0 = van.v; if (c.tail && !side && !c.t.big) { this.fling(c, v0 * 0.7, c.vx * 0.6 + H.nx * 4, 7, Math.sign(c.vx) || 1); van.v *= 0.7; g.crash({ dmg: 10, loss: 0.024, shake: 0.65, at: [H.s, H.x, 1], n: H, side: Math.sign(H.nx) || 1, heavy: true, what: 'cross', v: vn, o: c }); g.debris(H.s, H.x, 0.9, 3, v0 * 0.7); return S.part(van, c, H, 0, 0.05); }
    c.hit = 0.9;
    if (side) { const sd = Math.sign(H.nx); van.v *= 0.86; van.vx = -sd * 7; van.push = 0.2; c.spin += sd * 0.9 * c.cross; g.crash({ dmg: 9, loss: 0.02, shake: 0.5, at: [H.s, H.x, 1], n: H, side: sd, heavy: vn > 12, what: 'cross', v: vn, o: c }); return S.part(van, c, H, 0, 0.9); }
    c.vs += v0 * 0.24; c.spin += clamp((van.x - c.x) * c.cross * -0.16, -0.9, 0.9); c.vx *= 0.85; van.v *= 0.42; van.vx = out * 9; van.push = 0.35;
    g.crash({ dmg: (15 + Math.min(6, v0 * 0.1)) * van.bite(v0), loss: 0.04 * van.bite(v0), shake: 0.85, at: [H.s, H.x, 1], n: H, side: Math.sign(H.nx) || out, heavy: true, what: 'cross', v: vn, o: c }); g.debris(H.s, H.x, 1, 4, v0 * 0.4);
    S.part(van, c, H, 0, 0.9);
  }
}
