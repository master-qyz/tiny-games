// 路上的静态物：路障、锥桶、油桶、货摊、集装箱、落石、坡道、钉刺带、补给。撞上后变成翻滚的碎件。
import { createBarricade, spikeStrip, ramp, cone, barrel } from '../art/vehicles.js';
import { container } from '../art/city.js';
import { crate } from '../art/props.js';
import * as SP from './setpieces.js';

export const RAMP = { w: 4.4, h: 1.55, l: 7.6 };
// dmg 伤害 / loss 掉货比例 / slow 撞后保留速度 / fly 是否飞走 / solid 撞不开
const K = {
  cone: { make: cone, cap: 70, dmg: 0, loss: 0, slow: 0.992, fly: 1, spin: 12, y: 0.2 },
  barrel: { make: barrel, cap: 50, dmg: 3, loss: 0.003, slow: 0.95, fly: 1, spin: 9, y: 0.4, boom: true },
  crate: { make: crate, cap: 50, dmg: 3, loss: 0.004, slow: 0.93, fly: 1, spin: 8, y: 0.4, dust: '#c99a5c' },
  stall: { make: () => SP.stall(0), cap: 24, dmg: 6, loss: 0.012, slow: 0.82, fly: 1, spin: 4, y: 0.7, fruit: true },
  barricade: { make: createBarricade, cap: 50, dmg: 8, loss: 0.016, slow: 0.76, fly: 1, spin: 6, y: 0.5 },
  barrier: { make: () => SP.waterBarrier(0), cap: 60, dmg: 7, loss: 0.014, slow: 0.8, fly: 1, spin: 6, y: 0.4, splash: true },
  arrowL: { make: () => SP.arrowBoard(-1), cap: 8, dmg: 4, loss: 0.006, slow: 0.9, fly: 1, spin: 6, y: 0.9 },
  arrowR: { make: () => SP.arrowBoard(1), cap: 8, dmg: 4, loss: 0.006, slow: 0.9, fly: 1, spin: 6, y: 0.9 },
  rock: { make: () => SP.boulder(0), cap: 24, dmg: 12, loss: 0.028, slow: 0.62, fly: 1, spin: 5, y: 0.6, heavy: true, dust: '#c98a5c' },
  fallrock: { make: () => SP.boulder(1), cap: 16, dmg: 13, loss: 0.03, slow: 0.6, fly: 1, spin: 5, y: 0.6, heavy: true, dust: '#c98a5c' },
  cont: { make: () => container(2), cap: 16, dmg: 20, loss: 0.045, slow: 0.4, solid: true, heavy: true },
  ramp: { make: () => ramp(RAMP), cap: 5 },
  spikes: { make: () => spikeStrip(6), cap: 10 },
  nitro: { make: SP.nitroBottle, cap: 8, pick: true },
  repair: { make: SP.repairKit, cap: 6, pick: true },
};

// 碰撞尺寸与模型外观脱钩：模型重做后差了几毫米，碰撞时机就会偏，这里固定为 V1 的数值 [宽, 高, 长]
const SIZE = { cone: [0.46000000834465027, 0.7200000289827585, 0.46000000834465027], barrel: [0.6466872096061707, 1.125, 0.6466872096061707], barricade: [3, 1.325099991634488, 0.7249590754508972] };

export class Obstacles {
  constructor(g) {
    this.g = g; this.list = [];
    this.pools = {};
    for (const k in K) this.pools[k] = g.dyn.def('o_' + k, g.pal.T.night || g.pal.T.wet ? () => SP.rimmed(k, K[k].make()) : K[k].make, K[k].cap);
    for (const k in SIZE) Object.assign(this.pools[k].size, { x: SIZE[k][0], y: SIZE[k][1], z: SIZE[k][2] });
    this.ramps = [];
  }
  hw(kind) { return this.pools[kind].size.x / 2; }
  spawn(it) {
    const g = this.g;
    if (it.kind === 'copcar') return g.police.park(it.s, it.x, it.yaw);
    const def = K[it.kind], z = this.pools[it.kind].size, sc = it.scale || 1;
    const o = { kind: it.kind, def, pool: this.pools[it.kind], s: it.s, x: it.x, y: 0, yaw: it.yaw || 0, scale: sc, hw: (z.x / 2) * sc, hl: (z.z / 2) * sc, h: z.y * sc, dead: false, t: 0, fall: 0, vy: 0, spin: 0 };
    if (it.kind === 'spikes') o.hl = 0.7;
    if (it.kind === 'ramp') { o.hw = RAMP.w / 2; o.hl = RAMP.l / 2; this.ramps.push(o); }
    if (it.kind === 'fallrock') { o.wait = true; o.y = 17; o.hw *= 0.85; o.hl *= 0.85; }
    this.list.push(o);
    return o;
  }
  /** 坡道顶出的高度；只有从坡脚开上来才算 */
  ground(s, x) {
    for (const r of this.ramps) if (r.on && s > r.s - r.hl && s < r.s + r.hl && Math.abs(x - r.x) < r.hw + 0.7) return RAMP.h * ((s - r.s + r.hl) / RAMP.l);
    return 0;
  }
  pitch(s, x) { return this.ground(s, x) > 0.02 ? Math.atan(RAMP.h / RAMP.l) : 0; }

  update(dt) {
    const g = this.g, van = g.van, L = this.list;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const o = L[i]; o.t += dt;
      if (o.dead || o.s < van.s - 22) { if (o.kind === 'ramp') this.ramps = this.ramps.filter((r) => r !== o); continue; }
      const ds = o.s - van.s, dx = o.x - van.x;
      if (o.def.pick) this._pickup(o, ds, dx, dt);
      else if (o.kind === 'fallrock') this._fall(o, ds, dx, dt);
      else if (o.kind === 'ramp') this._ramp(o, ds, dx);
      else if (o.kind === 'spikes') this._spikes(o, ds, dx);
      else if (Math.abs(ds) < o.hl + van.hl && Math.abs(dx) < o.hw + van.hw - 0.12 && van.h < o.h * 0.9) this._smash(o, ds, dx);
      if (!o.dead) { g.dyn.put(o.pool, o.s, o.x, o.y, o.yaw, 0, 0, o.scale); L[n++] = o; }
    }
    L.length = n;
  }
  _pickup(o, ds, dx, dt) {
    const g = this.g; o.yaw += dt * 3.2; o.y = 0.45 + Math.sin(o.t * 4) * 0.16;
    if (ds < 60) g.fx.glow('warm', o.s, o.x, 3.4);
    if (Math.abs(ds) < 2.9 && Math.abs(dx) < 2.0 && g.van.h < 5) { o.dead = true; g.pickup(o.kind, o); }
  }
  _fall(o, ds, dx, dt) {
    const g = this.g, van = g.van;
    if (o.wait) { if (ds < Math.max(18, van.v) * 1.75 + 6) { o.wait = false; o.vy = -2; } else { o.y = 60; return; } o.y = 17; }
    if (!o.landed) {
      g.fx.blob(o.s, o.x, 0, 0, 2.4 * o.scale * (1 - o.y / 26), 2.4 * o.scale * (1 - o.y / 26));
      o.vy -= 20 * dt; o.y += o.vy * dt; o.yaw += dt * 4;
      if (o.y <= 0) { o.y = 0; o.landed = true; g.fx.emit('dust', o.s, o.x, 0.3, 9, { drag: 0.1, size: 0.9, speed: 4, color: '#d9a878' }); g.audio.play('land', { vol: 0.8 }); if (ds < 45) g.engine.shake(0.22); }
    }
    if (o.y < 2 && Math.abs(ds) < o.hl + van.hl && Math.abs(dx) < o.hw + van.hw - 0.1 && van.h < o.h) this._smash(o, ds, dx);
  }
  _ramp(o, ds, dx) {
    const van = this.g.van;
    if (!o.on && ds < o.hl + 0.2 && ds > -o.hl) {
      if (Math.abs(dx) < o.hw + 0.5) { if (ds > o.hl - 2.4) o.on = true; else if (van.h < 0.6) { van.x = o.x - Math.sign(dx || 1) * (o.hw + van.hw); van.vx = -Math.sign(dx || 1) * 2; } }
    } else if (o.on && ds < -o.hl - 1) o.on = false;
  }
  _spikes(o, ds, dx) {
    const g = this.g, van = g.van;
    if (o.used || van.h > 0.4 || Math.abs(ds) > o.hl + van.hl || Math.abs(dx) > o.hw + van.hw - 0.3) return;
    o.used = true; g.onSpikes(o);
  }
  _smash(o, ds, dx) {
    const g = this.g, van = g.van, d = o.def, sd = Math.sign(dx) || (Math.random() < 0.5 ? 1 : -1), nitro = van.boosting;
    if (d.solid) { // 集装箱：被弹开，沿它的侧面滑过去
      if (o.used) { van.x += (o.x - sd * (o.hw + van.hw) - van.x) * 0.35; return; }
      o.used = true; van.vx = -sd * 11; van.push = 0.35; van.v *= d.slow;
      return g.crash({ dmg: d.dmg, loss: d.loss, shake: 0.9, at: [van.s + van.hl, van.x + sd * 0.7, 1], side: sd, heavy: true });
    }
    o.dead = true;
    van.v *= nitro ? 1 - (1 - d.slow) * 0.35 : d.slow;
    g.bodies.add(o.pool, o.s, o.x, d.y, { vs: van.v * g.rng.range(0.75, 1.15), vx: dx * 2 + sd * g.rng.range(2, 6), vy: g.rng.range(5, 9) * (d.heavy ? 0.7 : 1), spin: d.spin, lift: Math.min(0.6, d.y), life: 2.6, scale: o.scale, yaw: o.yaw });
    if (d.dust) g.fx.emit('dust', o.s, o.x, 0.6, 8, { drag: 0.5, speed: 5, color: d.dust, size: 0.5 });
    if (d.splash) g.fx.emit('glass', o.s, o.x, 0.6, 14, { drag: 0.6, speed: 6, up: 6, color: '#cfeeea', size: 0.14 });
    if (d.fruit) g.fx.emit('confetti', o.s, o.x, 1.1, 16, { drag: 0.7, speed: 6, up: 6, size: 0.2 });
    if (d.boom && (nitro || g.rng.chance(0.25))) g.explode(o.s, o.x, 0.7);
    if (d.dmg) g.crash({ dmg: d.dmg * (nitro ? 0.35 : 1), loss: d.loss * (nitro ? 0.4 : 1), shake: d.heavy ? 0.65 : 0.12 + d.dmg * 0.03, at: [o.s, o.x, 0.8], side: sd, heavy: d.heavy, light: !d.heavy });
    else { g.audio.play('bump', { vol: 0.5, rate: 1.2, pan: sd * 0.3 }); g.engine.shake(0.05); }
  }
}
