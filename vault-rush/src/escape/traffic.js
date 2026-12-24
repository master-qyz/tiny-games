// 民用车流：同向 / 对向车道、变道、路口横穿的卡车；擦车与碰撞判定
import { createTraffic } from '../art/vehicles.js';
import { clamp, damp } from '../core/util.js';

// 每种车型一个实例池
const TYPES = [['sedan', 1], ['taxi', 2], ['sedan', 5], ['pickup', 3], ['sedan', 8], ['taxi', 6], ['bus', 4], ['bus', 7]];

export class Traffic {
  constructor(g) {
    this.g = g; this.list = []; this.spare = [];
    this.types = TYPES.map(([kind, seed], i) => {
      let size = null;
      const pool = g.dyn.def('car' + i, () => { const c = createTraffic(seed, { kind }); size = c.size; return c.root; }, 12);
      size ||= pool.size;
      return { kind, pool, hw: Math.min(1.35, size.x / 2), hl: size.z / 2, h: size.y, big: kind === 'bus' || size.z > 6.5 };
    });
    this.next = [60, 130]; // [同向, 对向] 下一次生成的 s
    this.combo = 0; this.comboT = 0;
  }
  laneX(i, s) { const w = this.g.track.half(s), n = this.g.R.lanes; return -w + ((i + 0.5) * 2 * w) / n; }

  add(o) { const c = this.spare.pop() || {}; Object.assign(c, { near: false, hit: 0, y: 0, vx: 0, yaw: 0, lane: 0, tx: null, change: 0, park: false, cross: 0, honk: false, dir: 1, blink: 0 }, o); this.list.push(c); return c; }

  /** 按当前段落密度在视野尽头补车 */
  _spawn() {
    const g = this.g, R = g.R, v = Math.max(20, g.van.v), rng = g.rng, front = g.van.s + 250;
    for (let d = 0; d < 2; d++) {
      if (d === 1 && !R.oncoming) continue;
      while (this.next[d] < front) {
        const s = this.next[d], den = g.plan.traffic(s) * R.traffic * (0.8 + g.heat * 0.35);
        const gap = (v * (d ? 1.9 : 1.35)) / Math.max(0.12, den);
        this.next[d] += gap * rng.range(0.65, 1.4);
        if (den < 0.05 || s < 40 || g.plan.blocked(s)) continue;
        const lo = d ? 0 : R.oncoming, hi = d ? R.oncoming - 1 : R.lanes - 1;
        const n = !d && hi - lo >= 2 && rng.chance(0.35 + g.heat * 0.25) ? 2 : 1; // 宽路上偶尔两车并行，永远留出一条缝
        const lanes = rng.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, n);
        for (const lane of lanes) {
          const big = rng.chance(R.trucks), t = this.types[big ? 6 + rng.int(0, 1) : rng.int(0, 5)];
          const sp = d ? rng.range(13, 17) : g.van.top0 * rng.range(0.4, 0.5) + (lane - lo) * -1.2;
          this.add({ t, s: s + rng.range(-5, 5) * (n - 1), lane, x: this.laneX(lane, s), v: sp, v0: sp, dir: d ? -1 : 1, yaw: d ? Math.PI : 0, change: !d && !big && rng.chance(0.12 + g.heat * 0.16) ? rng.range(26, 46) : 0 });
        }
      }
    }
  }
  /** 路口横穿的大车：在玩家到达时车尾刚过路中，从它身后穿过去 */
  crosser(s, side) {
    const g = this.g, eta = (s - g.van.s) / Math.max(16, g.van.v), t = this.types[6 + g.rng.int(0, 1)], v = 10.5;
    this.add({ t, s, x: side * (v * eta - 2.2), v: 0, v0: 0, cross: -side, vx: -side * v, yaw: (-side * Math.PI) / 2 });
    g.audio.play('horn', { vol: 0.8, pan: side * 0.6 });
    g.warn('路口横穿', side > 0 ? 'right' : 'left', 1.6);
  }

  update(dt) {
    const g = this.g, van = g.van, L = this.list;
    this._spawn();
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      this._drive(c, dt);
      if (c.dead || c.s < van.s - 26 || c.s > van.s + 330 || (c.cross && Math.abs(c.x) > 44)) { this.spare.push(c); c.dead = false; continue; }
      this._versusVan(c, dt);
      if (c.dead) { this.spare.push(c); c.dead = false; continue; }
      g.dyn.put(c.t.pool, c.s, c.x, c.y, c.yaw, 0, c.lean || 0);
      g.fx.blob(c.s, c.x, 0, c.yaw, c.t.hw * 2, c.t.hl * 2);
      if (g.dark && c.dir < 0) g.fx.glow('warm', c.s - c.t.hl - 5, c.x, 5, 0, 1.8);
      L[n++] = c;
    }
    L.length = n;
  }
  _drive(c, dt) {
    const g = this.g, van = g.van;
    c.hit = Math.max(0, c.hit - dt);
    if (c.cross) { c.x += c.vx * dt; return; }
    // 前方是施工/路障：靠边停下
    if (!c.park && g.plan.blocked(c.s + c.dir * 46)) c.park = true;
    const w = g.track.half(c.s);
    let tx = c.tx ?? this.laneX(c.lane, c.s);
    if (c.park) { tx = (c.dir > 0 ? 1 : -1) * (w - 0.5); c.v = damp(c.v, 0, 1.4, dt); } else c.v = damp(c.v, c.v0, 1.2, dt);
    // 突然变道：先打灯半秒
    const gap = c.s - van.s;
    if (c.change && gap < c.change + van.v * 0.55 && gap > 12) {
      if (!c.blink) { c.blink = 0.01; const o = c.lane + (c.lane > g.R.oncoming && (c.lane === g.R.lanes - 1 || g.rng.chance(0.5)) ? -1 : 1); c.to = clamp(o, g.R.oncoming, g.R.lanes - 1); }
      c.blink += dt; if (c.blink > 0.55) { c.lane = c.to; c.change = 0; }
    }
    // 被警笛追得慌：对向车遇到贴脸的面包车会微微避让并按喇叭
    if (c.dir < 0 && !c.honk && gap < 55 && gap > 0 && Math.abs(c.x - van.x) < 2.4) { c.honk = true; g.audio.play('horn', { vol: 0.7, pan: clamp((c.x - van.x) * 0.2, -0.8, 0.8), rate: 0.9 + Math.random() * 0.2 }); c.tx = c.x - Math.sign(van.x - c.x || 1) * 0.8; }
    const vx = clamp((tx - c.x) * 1.7, -4.2, 4.2);
    c.vx = damp(c.vx, vx, 6, dt); c.x += c.vx * dt; c.s += c.v * c.dir * dt;
    c.yaw = (c.dir > 0 ? 0 : Math.PI) + (c.vx / Math.max(7, c.v)) * c.dir; c.lean = -c.vx * 0.012;
    if (c.blink && c.change === 0) c.blink = 0;
    if (c.blink && Math.floor(c.blink * 9) & 1 && Math.random() < 0.5) g.fx.emit('spark', c.s - c.t.hl, c.x + Math.sign(c.to - c.lane) * c.t.hw, 0.8, 1, { drag: 0.45, size: 0.16, life: 0.12, up: 0, gravity: 0, speed: 0, color: '#ffae2a' });
  }
  _versusVan(c, dt) {
    const g = this.g, van = g.van;
    const hw = c.cross ? c.t.hl : c.t.hw, hl = c.cross ? c.t.hw : c.t.hl;
    const ds = c.s - van.s, dx = c.x - van.x, ax = Math.abs(dx) - hw - van.hw, as = Math.abs(ds) - hl - van.hl;
    if (van.h > c.t.h * 0.85) { if (as < 0 && ax < 0 && !c.near) { c.near = true; g.stunt('飞越车顶', 1.2, c.x); } return; }
    if (as < 0 && ax < 0 && !c.hit) return this._crash(c, ds, dx, ax, as);
    // 擦车：车身刚好错开时结算，越近越值钱
    if (!c.near && ds < 0.6 && ds > -hl - van.hl && ax < 0.95 && ax > 0 && !g.over) {
      const rel = van.v - c.v * c.dir;
      if (rel > 7) { c.near = true; this.nearMiss(ax, c.dir < 0 || c.cross, Math.sign(dx), rel); }
      void dt;
    }
  }
  nearMiss(gap, hard, side, rel) {
    const g = this.g, st = g.run.stats;
    this.combo++; this.comboT = 3.2;
    const mult = (1 + (this.combo - 1) * 0.2) * (hard ? 1.6 : 1) * (gap < 0.4 ? 1.35 : 1);
    const cash = Math.round(g.gross * 0.006 * st.nearBonus * Math.min(3.2, mult));
    g.run.nearMiss++; g.run.nearCash += cash;
    g.van.nitro = Math.min(g.van.nitroMax, g.van.nitro + (0.1 + Math.min(0.1, this.combo * 0.012)) * st.nitroGain * (hard ? 1.3 : 1));
    g.onNear(this.combo, cash, side, hard, rel);
  }
  _crash(c, ds, dx, ax, as) {
    const g = this.g, van = g.van, sd = Math.sign(dx) || 1, side = ax > as && !c.cross; // 侧擦还是正撞
    c.near = true;
    if (side && !van.boosting) {
      c.hit = 0.5; c.tx = null; c.vx = sd * 5; c.x += sd * -ax * 0.6; van.x += sd * ax * 0.6;
      van.vx = -sd * 4.6; van.push = 0.16; van.v *= 0.95;
      g.crash({ dmg: 6, loss: 0.011, shake: 0.35, at: [c.s - ds * 0.5, van.x + sd, 0.9], side: sd });
      return;
    }
    const rel = Math.max(4, van.v - c.v * c.dir), big = c.t.big;
    const nitro = van.boosting && !big;
    // 小车被顶飞，大车顶不动
    if (!big) {
      c.dead = true;
      g.bodies.add(c.t.pool, c.s, c.x, 0.4, { vs: van.v * (nitro ? 1.05 : 0.8), vx: sd * g.rng.range(4, 9), vy: nitro ? 11 : 7, spin: nitro ? 8 : 5.5, lift: 0.75, life: 3.4, yaw: c.yaw, ax: 0.7, az: sd });
    } else { c.hit = 0.9; c.v += van.v * 0.25 * c.dir; if (!c.cross) c.vx = sd * 6; van.vx = -sd * 9; van.push = 0.3; van.x += clamp(ax, -1.2, 0) * sd * 0.5; }
    if (nitro) { van.v *= 0.95; g.crash({ dmg: 2, loss: 0.004, shake: 0.4, at: [c.s, c.x, 0.9], side: sd, boom: false }); g.stunt('撞飞', 0.6, c.x); return; }
    van.v *= big ? 0.42 : c.dir < 0 ? 0.58 : 0.66;
    if (!big) { van.vx -= sd * 3; van.push = 0.18; }
    g.crash({ dmg: (big ? 15 : 10) + (c.dir < 0 ? 6 : 0) + Math.min(6, rel * 0.1), loss: big ? 0.04 : 0.026, shake: big ? 0.85 : 0.65, at: [van.s + van.hl, van.x + dx * 0.4, 1], side: sd, heavy: true });
  }
}
