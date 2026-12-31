// 车上的两件。跳起、落地、撞车和修车仍走原来的入口，磁铁只往回收已经记过的损失。
import * as THREE from 'three';
import { clamp, lerp, money } from '../core/util.js';
import { PARCEL as K } from '../data/tune.js';
import { L } from '../i18n.js';
import { chasing } from './parcelPlan.js';

const M = K.magnet, J = K.spring, mat = new THREE.Matrix4(), one = x => clamp(x, 0, 1);
const fmt = n => L(`吸回 +${money(n)}`, `Recovered +${money(n)}`);
export class VanTools {
  constructor(E) {
    this.E = E; this.flying = false; this.magnet = 0; this.returned = this.charge = 0; this.flat = []; this.metal = Array.from({ length: M.parts }, () => ({}));
  }
  launch() {
    const E = this.E, v = E.van;
    if (v.air || E.fin.jumped) return false; // 桥面已经断开，起落交给吊桥
    this.flying = v.air = true; v.airT = 0; v.h += J.kick; v.lift = v.vy = J.up; v.fit();
    E.onJump(); E.audio.play('boing'); E.fx.emit('spark', v.s, v.x, .2, 12, K.pop); return true;
  }
  land() {
    if (!this.flying) return; this.flying = false;
    const E = this.E, v = E.van; if (E.over || E.fin.jumped) return;
    E.audio.play('hammer'); E.cam.punch(4);
    for (const o of E.obs.list) if ((o.kind === 'cone' || o.kind === 'crate' || o.kind === 'barrel') && !o.dead && Math.hypot(o.x - v.x, o.s - v.s) < J.squash) {
      o.gone = o.dead = true; this.flat.push(o); o.left = J.settle; E.mods.call('flung', o);
    }
    for (const p of E.police.list) if (chasing(p) && Math.hypot(p.x - v.x, p.s - v.s) < J.radius) {
      p.hopAt = E.t; p.hit = J.grace; p.vx = (Math.sign(p.x - v.x) || 1) * J.shove; p.v *= J.slow; E.police._set(p, 'tail');
    }
  }
  spring(dt) {
    const E = this.E, v = E.van;
    if (this.flying) {
      if (E.fin.jumped) { this.flying = false; return; }
      const sy = Math.min(v.h, J.stretch * (.86 + .14 * Math.cos(v.airT * 20)));
      this.art.spring.push(E.track.matrix(mat, v.s, v.x, v.h - sy, v.yaw, 0, 0, 1, sy, 1));
    }
    let n = 0;
    for (const o of this.flat) if ((o.left -= dt) > 0) { this.flat[n++] = o; o.pool.push(E.track.matrix(mat, o.s, o.x, .04, o.yaw, 0, 0, 1.4, .1, 1.4)); }
    this.flat.length = n;
    for (const p of E.police.list) if (p.hopAt && chasing(p)) {
      const u = one((E.t - p.hopAt) / J.bounce);
      p.y = E.ground(p.s, p.x) + J.hop * 4 * u * (1 - u); p.roll = Math.sin(u * Math.PI * 2) * .19;
      if (u === 1) p.hopAt = 0;
    }
  }
  attract() {
    this.magnet = M.life; this.pieces = 0; this.before = this.returned; this.nextPay = 0; this.charge++;
    this.E.audio.play('bungee');
  }
  // 吸过的钱不再参加下一次分账。期间撒出去、撞掉的也算，最后一帧补齐小数。
  _cash(t) {
    const E = this.E, v = E.van, u = one((t - M.fly) / (M.life - M.fly)), target = Math.max(0, (E.run.lost + this.returned) * M.fraction - this.before);
    if (target < 1e-6) return;
    const due = target * u - (this.returned - this.before);
    if (due > 0 && (this.nextPay <= t || u === 1)) {
      const add = Math.min(E.run.lost, due); this.nextPay = t + M.beat; E.run.lost -= add; this.returned += add;
      v.setRemain(E.bayRemain); E.audio.play('coindrop', { vol: .44 });
      if (add >= 1) E.floatVan(fmt(add), 'gold', 1, { key: 'back', n: add, fmt });
    }
    for (let i = 0; i < M.coins; i++) {
      const a = t - i * M.beat, period = M.coins * M.beat, k = (a % period) / M.fly;
      if (a < 0 || k > 1 || t - k * M.fly > M.life - M.fly) continue;
      const j = i + Math.floor(a / period) * M.coins, f = 1 - k, side = j % 2 ? -1 : 1;
      E.dyn.put(j % 3 ? this.art.cash : this.art.gold, v.s - v.hl - f * (M.trail + v.tail), v.x + side * f * (2.6 + j % 4), v.h + 1.42 + Math.sin(k * Math.PI) * (2 + j % 3) - f, f * 8, f * 6, f * 4, 2);
    }
  }
  _parts(t, dt) {
    const E = this.E, v = E.van;
    for (const p of E.police.list) if (chasing(p) && Math.hypot(v.s - p.s, v.x - p.x) < M.cop) {
      if (p.metal !== this.charge && this.pieces < this.metal.length) {
        p.metal = this.charge;
        for (let i = 0; i < 2; i++) {
          const q = this.metal[this.pieces++]; q.s = p.s + (i ? p.hl * .55 : p.hl); q.x = p.x + (i ? Math.sign(v.x - p.x || 1) * p.hw : 0); q.at = t + i * M.delay; q.stuck = false;
        }
        E.audio.play('screwpop'); E.fx.emit('spark', p.s + p.hl, p.x, .55, 6, K.pop);
      }
    }
    for (const p of E.police.list) if (p.metal === this.charge && chasing(p)) p.v = Math.min(p.v, Math.max(v.top0 * M.speed, p.v - M.drag * dt));
    for (let i = 0; i < this.pieces; i++) {
      const q = this.metal[i]; if (t < q.at) continue;
      const k = one((t - q.at) / M.fly), f = 1 - k, cap = i % 2, n = i >> 1, dx = (cap ? (n % 2 ? -.77 : .77) : 0) - v.hl * Math.sin(v.yaw);
      if (k === 1 && !q.stuck) { q.stuck = true; E.audio.play(cap ? 'keyclink' : 'rl_clang'); E.fx.emit('spark', v.s - v.hl, v.x + dx, 1.2, 5, K.pop); }
      E.dyn.put(cap ? this.art.cap : this.art.bumper, lerp(q.s, v.s - v.hl - .3, k), lerp(q.x, v.x + dx, k), lerp(.44, v.h + .46 + n * .52 + cap * .18, k) + Math.sin(k * Math.PI) * 2.9, v.yaw + f * 10, f * 7, f * 5 + .15 - n * .13);
    }
  }
  // 把补给沿弧线拉向车尾，最后还是由 Goods.take 结算。磁力到时，已在半路的也交到手。
  pull(o, dt) {
    const v = this.E.van;
    if (!o.pull) {
      if (!this.magnet || Math.hypot(v.s - o.s, v.x - o.x) > M.radius) return false;
      o.pull = M.suck; o.fromS = o.s; o.fromX = o.x;
    }
    o.pull = Math.max(0, o.pull - dt); const u = 1 - o.pull / M.suck;
    o.x = lerp(o.fromX, v.x, u); o.s = lerp(o.fromS, v.s, u); o.y = v.h + Math.sin(u * Math.PI) * 2.4;
    return !o.pull;
  }
  drawMagnet(dt) {
    const E = this.E, v = E.van;
    for (const o of E.obs.list) if (o.def.pick && !o.dead && this.pull(o, dt)) { o.dead = true; E.obs.goods.take(o); }
    if (!this.magnet) return;
    this.magnet = Math.max(0, this.magnet - dt); const t = M.life - this.magnet, k = one(Math.min(t, this.magnet) / M.rise);
    const z = this.roofBusy ? -v.hl : 0;
    E.dyn.put(this.art.magnet, v.s + z * Math.cos(v.yaw), v.x + z * Math.sin(v.yaw), v.h + this.roof + (k - 1) * .85, v.yaw, -.14, Math.sin(t * 7) * .16, k * 1.35);
    this._parts(t, dt); this._cash(t);
  }
}
