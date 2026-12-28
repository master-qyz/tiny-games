// 样片的规则与运动：船从不停下，鱼拖着船跑，人往哪边压船就往哪边切；松手的时机就是甩。
// 与画面无关，不读时间不读随机源，给同样的输入就得同样的结果。y 是「离海面的高度」，真实高度由画面加上浪高。
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import { Rng } from '../src/core/rng';
import type { ActId, FishId, FishState, Grade, RideEvent, RideInput, RideState, Shade, World } from './api';
import { FISH, G } from './spec';

const fx = (yaw: number) => -Math.sin(yaw), fz = (yaw: number) => -Math.cos(yaw), rx = (yaw: number) => Math.cos(yaw), rz = (yaw: number) => -Math.sin(yaw);
/** 头一条鲯鳅的教学次序 */
const TEACH: ActId[] = ['cut', 'leap', 'run', 'dive', 'charge'];
/** 从 a 指向 b 的 yaw */
const toward = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bx - ax), -(bz - az));

export class Ride {
  readonly s: RideState;
  /** 本帧发生的事，下一次 tick 清空 */
  ev: RideEvent[] = [];
  private rng: Rng;
  private wasHold = false; private released = false;
  /** 船头转速 */ private rate = 0;
  /** 船的行进速度（沿船头） */ private go: number = G.cruise;
  /** 鱼心里想去的方向 */ private home = 0;
  private gap = 1; private last: ActId = 'swim'; private lastSide = 1; private base = 0;
  /** 线此刻放到多长 */ private rope = 9;
  /** 竖直抛物：起点高度、竖直速度、重力；null 为在水里 */ private leap: { v: number; g: number; spin: number; pitch: number } | null = null;
  /** 抡圈 */ private swing: { t: number; dur: number; a0: number; a1: number; r: number } | null = null;
  private dodge = 0; private commit = false; private fullT = -1; private stable = 0; private noSteal = 0; private spawnT = 0; private made = 0; private surf = 0;
  private slowT = 0; private slowTo = 1;
  private throwAt = { x: 0, z: 0, fromX: 0, fromZ: 0 };
  /** 起飞点 */ private from = { x: 0, y: 0, z: 0 };

  constructor(private readonly w: World, seed = 1, at: { x: number; z: number; yaw: number } = { x: 0, z: 0, yaw: 0 }) {
    this.rng = new Rng(seed);
    this.s = {
      t: 0, phase: 'cruise', pt: 0,
      boat: { x: at.x, z: at.z, yaw: at.yaw, vx: fx(at.yaw) * G.cruise, vz: fz(at.yaw) * G.cruise, speed: G.cruise, lean: 0, hop: 0, vy: 0, spin: 0, stun: 0, surge: 0 },
      fish: null, line: { mode: 'none', tension: 0, heat: 0, tips: 0, k: 0 }, air: null, cast: { k: 0, x: 0, z: 0, lock: -1, fly: 0 }, shades: [],
      ref: at.yaw, charge: 0, chain: 1, want: { steer: null, hold: null, whip: false }, slow: 1, caught: null,
      tally: { fish: 0, score: 0, high: 0, chain: 0, best: { sardine: 0, mahi: 0, whaleshark: 0 } },
    };
  }

  /** rdt 为真实时间；慢动作在里面乘。返回世界走过的时间 */
  tick(rdt: number, input: RideInput): number {
    this.ev = []; const s = this.s;
    if (this.slowT > 0) { this.slowT -= rdt; s.slow = damp(s.slow, this.slowTo, 30, rdt); } else s.slow = damp(s.slow, this.airSlow(), 9, rdt);
    const dt = Math.min(rdt, 0.1) * s.slow, n = Math.max(1, Math.ceil(dt * 120)), hold = input.hold;
    this.released = this.wasHold && !hold;
    for (let i = 0; i < n; i++) { this.step(dt / n, clamp(input.steer, -1, 1), hold); this.released = false; }
    this.wasHold = hold; this.wants(); return dt;
  }
  private coin() { return this.rng.chance(0.5) ? 1 : -1; }
  private emit(e: RideEvent) { this.ev.push(e); }
  /** 顿一下：真实时间 sec 秒内世界只走 k 倍 */
  private hit(k: number, sec: number) { if (sec > this.slowT || k < this.slowTo) { this.slowT = Math.max(this.slowT, sec); this.slowTo = k; } }
  private to(p: RideState['phase']) { this.s.phase = p; this.s.pt = 0; }
  /** 天上那条到顶时时间变稠 */
  private airSlow() { const a = this.s.air; if (!a || a.bounce) return 1; const k = a.t / a.dur, deep = a.over ? 0.42 : 0.36; return 1 - (1 - deep) * smooth(0.26, 0.42, k) * (1 - smooth(0.56, 0.7, k)); }

  private step(dt: number, steer: number, hold: boolean) {
    const s = this.s, b = s.boat; s.t += dt; s.pt += dt;
    b.lean = damp(b.lean, b.stun > 0 ? 0 : steer, 9, dt); if (b.stun > 0) b.stun -= dt;
    if (b.spin) { const q = Math.min(Math.abs(b.spin), 6.4 * dt * (0.35 + Math.min(1, Math.abs(b.spin)))); b.spin -= Math.sign(b.spin) * q; if (Math.abs(b.spin) < 0.02) b.spin = 0; }
    switch (s.phase) {
      case 'cruise': case 'cast': this.cruise(dt, hold); break;
      case 'hook': this.hook(dt); break;
      case 'fight': this.fight(dt, hold); break;
      case 'dizzy': this.dizzy(dt, hold); break;
      case 'air': this.air(dt); break;
      case 'caught': this.held(dt); break;
      case 'lost': this.gone(dt); break;
    }
    const l = s.line; if (l.mode === 'reel') { l.k += dt / 0.42; if (l.k >= 1) l.mode = 'none'; }
  }

  // ───── 船 ─────
  /** ref 人看着的方向；carve 压满时船头偏多少；want 想要的速度；acc 每秒追上多少 */
  private drive(dt: number, ref: number, carve: number, want: number, acc = 4) {
    const b = this.s.boat, w = this.w, stun = b.stun > 0;
    const err = wrapPi(ref - b.lean * carve - b.yaw); this.rate = damp(this.rate, clamp(err * 6, -3.4, 3.4), 11, dt); b.yaw = wrapPi(b.yaw + this.rate * dt);
    if (this.surf > 0) { this.surf -= dt; want = Math.max(want, 21); }
    this.go = damp(this.go, clamp(stun ? Math.min(want, 9) : want, 5, G.top), acc, dt);
    const air = b.hop > 0.05, grip = air ? 0.4 : 5.5; b.vx = damp(b.vx, fx(b.yaw) * this.go, grip, dt); b.vz = damp(b.vz, fz(b.yaw) * this.go, grip, dt);
    const v = Math.hypot(b.vx, b.vz); if (v < 4.5) { const q = (4.5 - v) * (1 - Math.exp(-12 * dt)); b.vx += fx(b.yaw) * q; b.vz += fz(b.yaw) * q; } // 船从不停下
    b.x += b.vx * dt; b.z += b.vz * dt; b.speed = Math.hypot(b.vx, b.vz);
    if (b.hop > 0 || b.vy > 0) { b.vy -= 17 * dt; b.hop += b.vy * dt; if (b.hop <= 0) { this.emit({ k: 'land', v: clamp(-b.vy / 9) }); b.hop = 0; b.vy = 0; } }
    // 礁石与岸：弹开，不停
    const c = w.collide(b.x, b.z, 1.4); if (c && b.hop < 1.2) { b.x += c.x; b.z += c.z; const l = Math.hypot(c.x, c.z) || 1, nx = c.x / l, nz = c.z / l, vn = b.vx * nx + b.vz * nz; if (vn < -2) { b.vx -= nx * vn * 1.7; b.vz -= nz * vn * 1.7; this.bump(); } }
    if (w.depth(b.x, b.z) < 0.7) { const e = 3, gx = w.depth(b.x + e, b.z) - w.depth(b.x - e, b.z), gz = w.depth(b.x, b.z + e) - w.depth(b.x, b.z - e), g = Math.hypot(gx, gz) || 1; b.x += (gx / g) * 9 * dt; b.z += (gz / g) * 9 * dt; const vn = (b.vx * gx + b.vz * gz) / g; if (vn < 0) { b.vx -= (gx / g) * vn * 1.5; b.vz -= (gz / g) * vn * 1.5; if (vn < -3) this.bump(); } }
    const R = Math.hypot(b.x, b.z), lim = w.radius * 0.97; if (R > lim) { b.x *= lim / R; b.z *= lim / R; }
  }
  private bumpT = 0;
  private bump() { const b = this.s.boat; if (this.s.t < this.bumpT) return; this.bumpT = this.s.t + 0.7; this.emit({ k: 'bump', x: b.x, z: b.z }); this.go *= 0.6; if (b.hop <= 0) this.jump(2.4); }
  private jump(v: number) { const b = this.s.boat; if (b.hop <= 0.4) { b.vy = Math.max(b.vy, v); b.hop = Math.max(b.hop, 0.01); } }

  // ───── 找鱼与甩饵 ─────
  private course = 0; private started = false;
  private cruise(dt: number, hold: boolean) {
    const s = this.s, b = s.boat, c = s.cast; if (!this.started) { this.started = true; this.course = b.yaw; }
    this.course = wrapPi(this.course - b.lean * 1.05 * dt); const safe = this.safe(b.x, b.z, this.course, 1.2, 26); if (Math.abs(b.lean) < 0.5) this.course = wrapPi(this.course + clamp(wrapPi(safe - this.course) * 2, -0.8, 0.8) * dt); // 不碰方向时自己绕开岸
    const aiming = s.phase === 'cruise' && hold && s.pt > 0.25; b.surge = damp(b.surge, 0, 2.5, dt); s.line.heat = Math.max(0, s.line.heat - dt); s.line.tension = damp(s.line.tension, 0, 6, dt);
    this.drive(dt, this.course, 0.42, aiming ? G.slow : G.cruise, 2.6); s.ref = wrapPi(s.ref + clamp(wrapPi(this.course - s.ref) * 5, -2.4, 2.4) * dt);
    this.school(dt);
    if (s.phase === 'cruise') {
      if (aiming) { c.k = Math.min(1, c.k + dt / 0.85); this.aim(); }
      else if (this.released && c.k > 0.05) { this.throwAt = { x: c.x, z: c.z, fromX: b.x, fromZ: b.z }; c.fly = 0; this.to('cast'); this.emit({ k: 'throw' }); }
      else c.k = 0;
      if (!aiming && !this.released) c.lock = -1;
      return;
    }
    // 饵在飞。锁住的鱼影会动，落点跟着它
    const q = c.lock >= 0 ? s.shades[c.lock] : undefined; if (q) { c.x = q.x; c.z = q.z; } c.fly = Math.min(1, c.fly + dt / 0.42);
    if (c.fly >= 1) { this.emit({ k: 'plop', x: c.x, z: c.z, hit: !!q }); const id = q?.id; c.k = 0; c.lock = -1; if (q && id) { s.shades.splice(s.shades.indexOf(q), 1); s.chain = 1; this.bite(id, q.x, q.z, 1); } else this.to('cruise'); }
  }
  private aim() {
    const s = this.s, b = s.boat, c = s.cast, d = lerp(G.near, G.far, c.k), px = b.x + fx(this.course) * d, pz = b.z + fz(this.course) * d; let best = -1, bd: number = G.lock;
    s.shades.forEach((q, i) => { // 离落点近，或者就在瞄的那条线上
      const dx = q.x - b.x, dz = q.z - b.z, along = clamp(dx * fx(this.course) + dz * fz(this.course), 3, d + 4), off = Math.hypot(b.x + fx(this.course) * along - q.x, b.z + fz(this.course) * along - q.z); if (q.k > 0.5 && off < bd + q.r * 0.4) { bd = off; best = i; } });
    c.lock = best; const q = best >= 0 ? s.shades[best]! : null; c.x = q ? q.x : px; c.z = q ? q.z : pz;
  }
  private pick(): FishId { const n = this.made++; if (n === 0) return 'sardine'; if (n === 1) return 'mahi'; if (n === 5) return 'whaleshark'; const q = this.rng.next(); return q < 0.36 ? 'sardine' : q < 0.86 ? 'mahi' : 'whaleshark'; }
  /** 船前头总有鱼影：离得不远，稍稍偏开，几秒就能到 */
  private school(dt: number) {
    const s = this.s, b = s.boat; this.spawnT -= dt;
    for (let i = s.shades.length - 1; i >= 0; i--) { const q = s.shades[i]!, dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz), ahead = dx * fx(this.course) + dz * fz(this.course); q.k = clamp(q.k + dt * (ahead < -14 || d > 85 ? -1.2 : 1.4)); const v = q.id === 'whaleshark' ? 1.6 : 2.4; q.yaw = wrapPi(q.yaw + Math.sin(s.t * 0.7 + i * 2) * 0.5 * dt); q.x += fx(q.yaw) * v * dt; q.z += fz(q.yaw) * v * dt; if (q.k <= 0 && i !== s.cast.lock) { s.shades.splice(i, 1); if (s.cast.lock > i) s.cast.lock--; } }
    if (s.shades.length < 3 && this.spawnT <= 0) {
      for (let n = 0; n < 8; n++) { const first = this.made === 0, a = this.course + (first ? 0.12 : this.rng.range(-0.62, 0.62)), d = first ? 30 : this.rng.range(34, 58), x = b.x + fx(a) * d, z = b.z + fz(a) * d; if (this.w.depth(x, z) < 3.5 || s.shades.some((q) => Math.hypot(q.x - x, q.z - z) < 14) || Math.hypot(x, z) > this.w.radius * 0.9) continue; const id = this.pick(); s.shades.push({ id, x, z, yaw: this.rng.range(-3, 3), r: id === 'whaleshark' ? 6 : id === 'mahi' ? 2.2 : 2.6, k: 0 }); break; }
      this.spawnT = 0.9;
    }
  }

  // ───── 上钩 ─────
  /** y > 0：在半空抢下来的，接着往下落 */
  private bite(id: FishId, x: number, z: number, stamina: number, y = 0) {
    const s = this.s, b = s.boat, p = FISH[id], len = this.rng.range(p.len[0], p.len[1]), away = toward(b.x, b.z, x, z);
    s.fish = { id, len, draw: len * p.big, x, y: -0.3, z, vx: 0, vy: 0, vz: 0, yaw: away, pitch: 0, roll: 0, stamina, act: 'swim', phase: 'go', t: 0, dur: 1, side: 1, k: 0, flash: 0, daze: 0, mates: 0 };
    s.line = { mode: 'tight', tension: 0.5, heat: Math.min(s.line.heat, 0.2), tips: 0, k: 0 }; s.air = null; s.charge = 0; this.fullT = -1; this.rope = Math.max(p.rope, Math.hypot(x - b.x, z - b.z)); this.home = away; this.gap = 1.1; this.last = 'swim'; this.swing = null; this.stable = 0;
    s.fish.y = Math.max(y, 0); this.throwUp(id === 'whaleshark' ? 1.5 : 1, id === 'whaleshark' ? (y ? 2 : 5) : y ? 1.2 : 2.6, y ? 0 : 1); this.emit({ k: 'bite', id }); if (!y) this.emit({ k: 'leave', x, z, size: clamp(s.fish.draw * 0.5, 0.6, 4) }); this.hit(y ? 0.2 : 0.45, y ? 0.4 : 0.32); this.to('hook');
  }
  /** 出水的抛物线：滞空 T 秒、最高 h 米、翻 n 圈 */
  private throwUp(T: number, h: number, n: number) { const f = this.s.fish!; f.y = Math.max(f.y, 0); const g = (8 * h) / (T * T); this.leap = { v: (g * T) / 2, g, spin: (n * Math.PI * 2) / T, pitch: 0 }; }
  private ballistic(dt: number): boolean {
    const f = this.s.fish!, q = this.leap; if (!q) return true; q.v -= q.g * dt; f.y += q.v * dt; f.vy = q.v; f.roll += q.spin * dt; f.pitch = clamp(q.v * 0.12, -1.1, 1.1);
    if (f.y <= 0 && q.v < 0) { f.y = -0.1; f.vy = 0; this.leap = null; this.emit({ k: 'splash', x: f.x, z: f.z, size: clamp(f.draw * 0.6, 0.6, 5) }); return true; } return false;
  }
  private hook(dt: number) {
    const s = this.s, f = s.fish!; const down = this.ballistic(dt); this.swim(dt, this.home, FISH[f.id].speed * 0.7, 3); this.tow(dt, 0.6, G.cruise); s.line.tension = damp(s.line.tension, 0.75, 6, dt); s.boat.surge = damp(s.boat.surge, 0.5, 4, dt);
    if (down && s.pt > 0.5) { this.jump(1.8); this.act('swim'); this.to('fight'); }
  }

  // ───── 拉扯 ─────
  /** 鱼往 dir 游，速度 v，转身快慢 turn */
  private swim(dt: number, dir: number, v: number, turn: number) {
    const f = this.s.fish!; f.yaw = wrapPi(f.yaw + clamp(wrapPi(dir - f.yaw) * 5, -turn, turn) * dt); f.vx = damp(f.vx, fx(f.yaw) * v, 4.5, dt); f.vz = damp(f.vz, fz(f.yaw) * v, 4.5, dt); f.x += f.vx * dt; f.z += f.vz * dt;
    if (!this.leap && !this.swing) { const slope = clamp(f.vy * 0.1, -0.9, 0.9); f.pitch = damp(f.pitch, slope, 6, dt); const r = Math.round(f.roll / (Math.PI * 2)) * Math.PI * 2; f.roll = damp(f.roll, r + clamp(wrapPi(dir - f.yaw) * 0.6, -0.6, 0.6), 6, dt); }
  }
  private depthTo(dt: number, y: number, k: number) { const f = this.s.fish!; if (this.leap) return; const o = f.y; f.y = damp(f.y, y, k, dt); f.vy = (f.y - o) / dt; }
  /** 船跟着线走。rope 之外才拽；快到贴脸时自己收油 */
  private tow(dt: number, carve: number, floor: number, track = true) {
    const s = this.s, b = s.boat, f = s.fish!, dx = f.x - b.x, dz = f.z - b.z, D = Math.max(0.5, Math.hypot(dx, dz)), beta = Math.atan2(-dx, -dz), ux = dx / D, uz = dz / D;
    if (track) s.ref = wrapPi(s.ref + clamp(wrapPi(beta - s.ref) * 5, -G.refRate, G.refRate) * dt);
    const along = f.vx * ux + f.vz * uz, c = Math.max(0.42, Math.cos(wrapPi(b.yaw - beta))), want = (along + 2.4 * (D - this.rope)) / c;
    this.drive(dt, s.ref, carve, clamp(want, D < this.rope * 0.55 ? 5 : floor, G.top), 5);
    const far = this.rope * 1.5 + 3, d2 = Math.hypot(f.x - b.x, f.z - b.z); if (d2 > far) { const q = (d2 - far) * (1 - Math.exp(-6 * dt)) / d2; f.x -= (f.x - b.x) * q; f.z -= (f.z - b.z) * q; } // 线再长也有个头：把鱼拖回来
    return { D, beta };
  }
  private act(id: ActId, side = 1) { const f = this.s.fish!, h = FISH[f.id].heavy, T: Record<ActId, number> = { swim: 9, cut: 0.42, run: 0.4, leap: 0.45, charge: 0.8, dive: 0.45 }; f.act = id; f.phase = id === 'swim' ? 'go' : 'tell'; f.t = 0; f.dur = id === 'swim' ? 1e9 : T[id] * h; f.side = side; f.k = 0; f.flash = 0; this.dodge = 0; this.commit = false; if (id !== 'swim') { this.last = id; this.lastSide = side; this.emit({ k: 'act', id, side }); } }
  private stage(p: FishState['phase'], dur: number) { const f = this.s.fish!; f.phase = p; f.t = 0; f.dur = dur; }
  private hurt(sec: number) {
    const f = this.s.fish!, s = this.s, teach = f.id === 'mahi' && this.stage1 < TEACH.length && s.tally.best.mahi === 0; f.stamina = Math.max(teach ? 0.06 : 0, f.stamina - sec / FISH[f.id].hp / (teach ? 1.35 : 1)); // 头一条鲯鳅要把五种闹法都见一遍
    if (f.id === 'sardine') { const n = Math.min(8, Math.floor((1 - f.stamina) * 9)); if (n > f.mates) { f.mates = n; this.emit({ k: 'mate', n }); } } // 越拉挂得越多，最后是一整串
  }
  private win(dur: number) { const f = this.s.fish!; f.k = 1; this.stage('win', dur); this.stable++; this.emit({ k: 'win', id: f.act }); }
  private fail() { const f = this.s.fish!; this.emit({ k: 'miss', id: f.act }); f.stamina = Math.min(1, f.stamina + 0.03); this.rest(); }
  private rest() { const f = this.s.fish!, g = FISH[f.id].gap; this.act('swim'); this.gap = this.rng.range(g[0], g[1]) * (0.75 + 0.25 * f.stamina); }

  private fight(dt: number, hold: boolean) {
    const s = this.s, f = s.fish!, b = s.boat, l = s.line, p = FISH[f.id], h = p.heavy, pull = hold && b.stun <= 0; f.t += dt; if (f.daze > 0) f.daze -= dt; b.surge = damp(b.surge, 0, 1.8, dt); this.rope = damp(this.rope, p.rope * (hold ? 0.92 : 1.12), 1.2, dt);
    const lat = Math.sin(wrapPi(f.yaw - s.ref)), press = clamp(-b.lean * f.side), tired = 0.82 + 0.18 * f.stamina; let ten = pull ? 0.42 + 0.3 * p.power : 0.12, floor = 10.5;
    // 甩：闪光时松手
    if (this.released && f.flash > 0.02 && !this.swing) this.whip();
    if (this.swing) { this.whirl(dt); this.tow(dt, G.carve * 0.6, floor); ten = 0.95; }
    else if (f.act === 'swim') {
      // 你压向哪边，它就慢慢被带向哪边：整场往哪儿走由你说了算
      this.home = wrapPi(this.home + Math.sin(wrapPi(toward(f.x, f.z, b.x, b.z) - f.yaw)) * 0.34 * (pull ? 1 : 0.35) * dt); this.home = this.safe(f.x, f.z, this.home, 3, 34, this.home, dt * 1.6);
      const w = Math.sin(s.t * 2.1) * 0.38; this.ballistic(dt); this.swim(dt, this.home + w, p.speed * tired * (f.daze > 0 ? 0.6 : 1) * (pull ? 0.94 : 1.05), 2.4 / h); this.depthTo(dt, -0.12, 4); this.tow(dt, G.carve, floor);
      if (pull) { this.hurt(dt * (0.62 + 0.5 * Math.abs(lat) + (f.daze > 0 ? 1.1 : 0))); ten += 0.16 * Math.abs(b.lean); }
      if (f.t > this.gap && !this.leap && f.daze <= 0) this.choose();
    } else if (f.act === 'cut') { // 横着冲：反着压
      if (f.phase === 'tell') { this.swim(dt, s.ref + f.side * 0.35, p.speed * tired, 3); this.depthTo(dt, -0.1, 4); this.tow(dt, G.carve, floor); if (f.t > f.dur) { this.base = s.ref; this.stage('go', 1.9 * h); this.emit({ k: 'go', id: 'cut' }); } }
      else if (f.phase === 'go') { const q = press * (pull ? 1 : 0.3); this.swim(dt, this.base - f.side * 1.2, p.speed * tired * lerp(1.3, 0.62, q), 4.5 / h); this.depthTo(dt, -0.05, 5); this.tow(dt, G.carve * 0.85, 8.5); ten += 0.36 * press; f.k = clamp(f.k + (dt * q) / (0.78 * h) - (q < 0.15 ? dt * 0.4 : 0)); if (f.k >= 1) { this.hurt(G.dmg.cut); this.flip(0.95, 1.9, -f.side); } else if (f.t > f.dur) { this.home = f.yaw; this.fail(); } }
      else this.winning(dt, floor);
    } else if (f.act === 'run') { // 直线狂奔：别较劲，钻进它的尾流
      if (f.phase === 'tell') { this.base = this.home; this.swim(dt, this.home, p.speed * 0.8, 4); this.depthTo(dt, -0.35, 5); this.tow(dt, G.carve, floor); if (f.t > f.dur) { this.stage('go', 2.9 * h); this.emit({ k: 'go', id: 'run' }); } }
      else if (f.phase === 'go') { this.home = this.safe(f.x, f.z, this.home, 3, 60, this.home, dt * 1.2); this.swim(dt, this.home, p.speed * 1.5, 1.6); this.depthTo(dt, -0.08, 5); this.tow(dt, G.carve, floor); const q = 1 - smooth(0.22, 0.5, Math.abs(b.lean)); if (pull && q < 0.5) ten += 0.5; f.k = clamp(f.k + (dt * q) / (1.15 * h) - dt * 0.5 * (1 - q)); b.surge = Math.max(b.surge, f.k * 0.8); if (f.k >= 1) { this.hurt(G.dmg.run); this.emit({ k: 'boost' }); b.surge = 1; this.surf = 0.45; this.rope = p.rope * 0.6; this.jump(3.2); this.flip(0.9, 1.6, this.coin()); } else if (f.t > f.dur) this.fail(); }
      else this.winning(dt, floor);
    } else if (f.act === 'leap') { // 跃出水面：到顶时松手
      if (f.phase === 'tell') { this.swim(dt, this.home, p.speed * 1.1, 3); this.depthTo(dt, -1.1 - f.draw * 0.12, 6); this.tow(dt, G.carve, floor); if (f.t > f.dur) { this.stage('go', 9); this.emit({ k: 'go', id: 'leap' }); this.throwUp(1.35 * Math.sqrt(h), 3 + f.draw * 0.35, 0); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.5, 0.6, 5) }); } }
      else { const T = 1.35 * Math.sqrt(h), k = f.t / T; this.swim(dt, this.home, p.speed, 2); const down = this.ballistic(dt); this.tow(dt, G.carve, floor); const on = k > 0.3 && k < 0.82; if (on && f.flash === 0) this.hit(0.5, 0.3); f.flash = on ? 1 - Math.abs(k - 0.56) / 0.3 : 0; if (down) { f.flash = 0; if (pull) this.hurt(G.dmg.leap); this.rest(); } }
    } else if (f.act === 'charge') this.charging(dt, floor);
    else if (f.act === 'dive') { // 往下扎：按住不放，跟它拔河
      if (f.phase === 'tell') { this.swim(dt, this.home, p.speed * 0.7, 3); this.depthTo(dt, 0.35, 6); f.pitch = damp(f.pitch, -0.9, 6, dt); this.tow(dt, G.carve, floor); if (f.t > f.dur) { this.stage('go', 5.2 * h); this.emit({ k: 'go', id: 'dive' }); this.emit({ k: 'splash', x: f.x, z: f.z, size: clamp(f.draw * 0.5, 0.6, 4) }); } }
      else if (f.phase === 'go') { this.rope = damp(this.rope, p.rope * 0.62 + 1, 3, dt); this.swim(dt, this.home, 7.2, 2); const deep = Math.min(4.2 + f.draw * 0.12, Math.max(1.5, this.w.depth(f.x, f.z) - 1)); this.depthTo(dt, -deep * (1 - 0.65 * f.k), 2.4); f.pitch = damp(f.pitch, -0.7, 4, dt); this.tow(dt, G.carve * 0.7, 6.5); ten += pull ? 0.2 : 0; f.k = clamp(f.k + (pull ? dt / (1.5 * h) : -dt * 0.22)); if (f.k >= 1) { this.hurt(G.dmg.dive); this.emit({ k: 'pop' }); f.y = 0; this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.7, 1, 6) }); this.jump(3); this.flip(1.4, 4.2 + f.draw * 0.2, this.coin(), 1); } else if (f.t > f.dur) this.fail(); }
      else this.winning(dt, floor);
    }
    // 线热
    l.tension = damp(l.tension, ten, 9, dt); l.heat = clamp(l.heat + dt * (l.tension > G.hot ? (l.tension - G.hot) * G.heatUp : -G.heatDown * (1 - l.tension / G.hot))); if (this.swing || f.phase === 'win') l.heat = Math.max(0, l.heat - 0.25 * dt);
    if (l.heat >= 1 && b.stun <= 0) this.tip();
    if (f.stamina <= 0 && !this.leap && !this.swing && s.phase === 'fight') { f.flash = 0; f.daze = 9; this.act('swim'); s.charge = 0; this.fullT = -1; this.emit({ k: 'dizzy' }); this.hit(0.4, 0.25); this.to('dizzy'); }
  }
  /** 做对了：它离水翻跟头，翻的时候闪光 */
  private flip(T: number, h: number, side: number, turns = 2) { const f = this.s.fish!; this.win(T + 0.05); this.throwUp(T, h, turns * side); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.45, 0.5, 4) }); this.home = this.s.ref; this.hit(0.42, 0.2); }
  private winning(dt: number, floor: number) { const f = this.s.fish!, k = f.t / f.dur; this.swim(dt, this.home, FISH[f.id].speed * 0.75, 3); const down = this.ballistic(dt); this.tow(dt, G.carve, floor); f.flash = down ? 0 : k > 0.12 && k < 0.88 ? 1 - Math.abs(k - 0.5) / 0.45 : 0; if (down) { f.daze = 0.7; this.rest(); } }
  private charging(dt: number, floor: number) { // 掉头冲船：左右闪开
    const s = this.s, f = s.fish!, b = s.boat, p = FISH[f.id], h = p.heavy, near = 1.3 + f.draw * 0.28, dx = f.x - b.x, dz = f.z - b.z, D = Math.hypot(dx, dz);
    if (f.phase === 'tell') { this.rope = damp(this.rope, p.rope + 8, 4, dt); this.swim(dt, this.home, p.speed * 1.35, 3); this.depthTo(dt, -0.1, 5); this.tow(dt, G.carve, 8); if (f.t > f.dur) { this.stage('go', 4); this.emit({ k: 'go', id: 'charge' }); } }
    else if (f.phase === 'go') {
      if (!this.commit) { this.base = toward(f.x, f.z, b.x, b.z); if (D < near + 7.5) this.commit = true; }
      this.swim(dt, this.base, lerp(4, 10, smooth(0, 0.5, f.t)), 7); this.depthTo(dt, 0.05, 5); if (!this.commit) s.ref = wrapPi(s.ref + clamp(wrapPi(toward(b.x, b.z, f.x, f.z) - s.ref) * 5, -G.refRate, G.refRate) * dt);
      this.drive(dt, s.ref, G.carve * 1.1, 8.5, 5); if (this.commit && Math.abs(b.lean) > 0.45) { this.dodge += dt; f.side = -Math.sign(b.lean); }
      const ahead = dx * fx(s.ref) + dz * fz(s.ref); f.k = clamp(this.dodge / 0.2);
      if (this.dodge >= 0.2 && ahead < near * 0.6) { this.hurt(G.dmg.charge); this.win(1.5); f.daze = 1.9; this.hit(0.38, 0.34); this.jump(1.6); b.surge = 1; }
      else if (D < near && this.dodge < 0.2) { this.emit({ k: 'ram' }); this.emit({ k: 'miss', id: 'charge' }); this.jump(6.2); b.stun = 0.75; b.spin = f.side * Math.PI * 2 * 0.5 * 2; s.line.heat = Math.min(0.96, s.line.heat + 0.3); f.stamina = Math.min(1, f.stamina + 0.03); f.daze = 0.6; this.home = s.ref; f.yaw = s.ref; f.vx = fx(s.ref) * 14; f.vz = fz(s.ref) * 14; this.hit(0.3, 0.22); this.rest(); }
      else if (f.t > f.dur) this.rest();
    } else { // 它扑了个空，晕头转向；船甩尾掉头，正好又对着它
      const beta = toward(b.x, b.z, f.x, f.z), way = Math.sign(-f.side) || 1, e = wrapPi(beta - s.ref), turn = Math.abs(e) > 2.2 ? -way * Math.abs(e) : e; s.ref = wrapPi(s.ref + clamp(turn * 6, -3.6, 3.6) * dt); this.swim(dt, this.base, 5.5, 1); this.depthTo(dt, 0, 4); f.roll += Math.sin(f.t * 9) * 0.04; this.rope = p.rope; this.drive(dt, s.ref, 0.5, 11, 3); void floor;
      f.flash = f.t > 0.55 && f.t < 1.4 ? 1 - Math.abs(f.t - 0.98) / 0.5 : 0; if (f.t > f.dur) { this.home = s.ref; this.rest(); }
    }
  }
  /** 抡圆：从这一侧越过头顶甩到另一侧，拍回水面 */
  private whip() { const s = this.s, f = s.fish!, b = s.boat, a = wrapPi(toward(b.x, b.z, f.x, f.z) - s.ref), to = (a > 0.05 ? -1 : a < -0.05 ? 1 : this.coin()) * 0.75; this.leap = null; this.swing = { t: 0, dur: 0.62 * Math.sqrt(FISH[f.id].heavy), a0: a, a1: to, r: Math.max(4.5 + f.draw * 0.3, Math.hypot(f.x - b.x, f.z - b.z)) }; this.from = { x: 0, y: f.y, z: 0 }; f.flash = 0; this.emit({ k: 'whip', x: f.x, y: f.y, z: f.z }); this.hit(0.4, 0.16); this.jump(2.2); }
  private whirl(dt: number) {
    const s = this.s, f = s.fish!, b = s.boat, q = this.swing!; q.t += dt; const k = clamp(q.t / q.dur), e = k * k * (3 - 2 * k), a = s.ref + lerp(q.a0, q.a1, e), r = lerp(q.r, FISH[f.id].rope * 0.85, e), ox = f.x, oy = f.y, oz = f.z, top = 4.2 + f.draw * 0.5;
    f.x = b.x + fx(a) * r; f.z = b.z + fz(a) * r; f.y = Math.max(0, lerp(this.from.y, 0, e) + top * 4 * k * (1 - k)); f.vx = (f.x - ox) / dt; f.vy = (f.y - oy) / dt; f.vz = (f.z - oz) / dt; f.yaw = Math.atan2(-f.vx, -f.vz); f.pitch = clamp(f.vy * 0.05, -1, 1); f.roll += 9 * dt;
    if (k >= 1) { this.swing = null; f.vx = fx(s.ref) * 9; f.vz = fz(s.ref) * 9; f.y = -0.2; this.home = s.ref; f.yaw = s.ref; this.hurt(G.dmg.whip); f.daze = 1; this.emit({ k: 'slam', x: f.x, z: f.z, size: clamp(f.draw * 0.8, 1, 6) }); this.hit(0.18, 0.1); this.rest(); f.daze = 1; }
  }
  private choose() {
    const f = this.s.fish!, p = FISH[f.id], b = this.s.boat; if (p.acts.length === 1 && f.stamina < 0.25) { this.gap += 1; return; }
    // 头一条鲯鳅按教学次序来，之后随机；冲船和下扎都要水够深、前头够宽
    const first = f.id === 'mahi' && this.s.tally.best.mahi === 0; let id = first && this.stage1 < TEACH.length ? TEACH[this.stage1++]! : 'swim' as ActId;
    if (id === 'swim') { const pool = p.acts.filter((a) => a !== this.last || p.acts.length === 1 || (a === 'cut' && this.rng.chance(0.4))); id = this.rng.pick(pool); }
    if (id === 'dive' && this.w.depth(f.x, f.z) < 4) id = 'cut'; const d = 26, L = this.w.depth(f.x + fx(this.s.ref + 1.2) * d, f.z + fz(this.s.ref + 1.2) * d), R = this.w.depth(f.x + fx(this.s.ref - 1.2) * d, f.z + fz(this.s.ref - 1.2) * d); let side = Math.abs(L - R) > 3 && Math.min(L, R) < 3 ? (L > R ? -1 : 1) : this.rng.chance(0.7) ? -this.lastSide : this.lastSide; side ||= 1; void b; this.act(id, side);
  }
  private stage1 = 0;
  private tip() { const s = this.s, b = s.boat, f = s.fish!, l = s.line; l.tips++; l.heat = 0.35; b.stun = 1.15; b.spin = (b.lean > 0 ? -1 : 1) * Math.PI * 2; this.jump(4.6); f.stamina = Math.min(1, f.stamina + 0.08); this.emit({ k: 'over' }); this.hit(0.4, 0.2); f.flash = 0; if (!this.leap) this.rest(); if (l.tips >= 3) { l.mode = 'none'; this.leap = null; this.emit({ k: 'snap' }); this.to('lost'); } }

  // ───── 没劲了：按住蓄力，松手甩上天 ─────
  private dizzy(dt: number, hold: boolean) {
    const s = this.s, f = s.fish!, p = FISH[f.id], b = s.boat; this.rope = damp(this.rope, p.rope * 0.78, 2, dt); f.t += dt; const full = s.charge >= 1;
    if (hold) { const o = s.charge; s.charge = Math.min(1, s.charge + dt / 0.75); if (o < 1 && s.charge >= 1) { this.fullT = s.t; this.emit({ k: 'full' }); } } else if (!this.released) s.charge = Math.max(0, s.charge - dt * 1.4);
    b.surge = damp(b.surge, s.charge, 7, dt); this.home = this.safe(f.x, f.z, s.ref, 3, 60, this.home, dt * 1.5); this.swim(dt, this.home, 8 + 4.5 * s.charge, 2); f.roll += Math.sin(s.t * 7) * 0.03; const skip = Math.abs(Math.sin(s.t * (5 + 5 * s.charge))) * 0.5 * s.charge * Math.min(1, f.draw / 2 + 0.4); this.depthTo(dt, skip, 16); this.tow(dt, G.carve * 0.8, 9.5);
    s.line.tension = damp(s.line.tension, 0.35 + 0.8 * s.charge, 8, dt); s.line.heat = Math.max(0, s.line.heat - dt * 0.6); f.flash = full ? 0.6 + 0.4 * Math.sin(s.t * 18) : s.charge * 0.35;
    if (this.released && s.charge > 0.22) this.toss(full && s.t - this.fullT < 0.55); else if (f.t > 9) { f.stamina = 0.14; f.flash = 0; f.daze = 0; s.charge = 0; this.rest(); this.to('fight'); }
  }
  private toss(perfect: boolean) {
    const s = this.s, f = s.fish!, b = s.boat, p = FISH[f.id], power = perfect ? 1 : 0.55 + 0.33 * s.charge, dur = p.air * (0.72 + 0.28 * power) * (perfect ? 1.1 : 1), h = p.high * (0.6 + 0.4 * power) * (perfect ? 1.15 : 1), over = f.id === 'whaleshark', v = over ? 12 : 11, up: FishId | null = f.id === 'sardine' ? 'mahi' : f.id === 'mahi' ? 'whaleshark' : null;
    const can = up && s.tally.fish >= (f.id === 'mahi' ? 2 : 1), sure = f.id === 'sardine' && s.tally.fish === 0 && s.chain === 1, steal = sure || (!!can && (this.noSteal >= 1 || this.rng.chance(0.5))); if (can) this.noSteal = steal ? 0 : this.noSteal + 1;
    // 落点：沿着船的去向，偏开一点，让人把船开过去接。有大鱼等着时偏得更远，不去接就归它
    s.ref = this.safe(b.x, b.z, s.ref, 3, v * dur + 12); const run = over ? v * dur * 0.42 : v * dur; let off = over ? 0 : f.id === 'sardine' ? (steal ? 5.2 : 0) : steal ? 6.2 : 2.2 + this.rng.next() * 2.2; off *= this.coin();
    const at = (o: number): [number, number] => [b.x + fx(s.ref) * run + rx(s.ref) * o, b.z + fz(s.ref) * run + rz(s.ref) * o]; let [lx, lz] = at(off); if (this.w.depth(lx, lz) < 2.5) [lx, lz] = at((off = -off));
    this.from = { x: f.x, y: Math.max(0, f.y), z: f.z }; s.air = { t: 0, dur, h, lx, lz, off, r: G.reach[f.id], bounce: 0, power, full: perfect, steal: steal ? { id: up!, k: 0, x: lx, y: -2.4, z: lz, yaw: s.ref + 2, pitch: 0, go: false, sure, draw: lerp(FISH[up!].len[0], FISH[up!].len[1], 0.5) * FISH[up!].big } : null, over }; s.line.mode = 'loose'; f.daze = 0; f.flash = 0; f.act = 'swim'; this.course = s.ref; s.charge = 0; b.surge = 1; this.jump(2.6); s.tally.high = Math.max(s.tally.high, h);
    this.emit({ k: 'toss', power, full: perfect, id: f.id }); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.9, 1.2, 7) }); this.hit(0.12, 0.1); this.to('air');
  }
  private air(dt: number) {
    const s = this.s, a = s.air!, f = s.fish!, b = s.boat, o = a.t; a.t += dt; const k = clamp(a.t / a.dur), k0 = o / a.dur, left = Math.max(0.05, a.dur - a.t), ox = f.x, oy = f.y, oz = f.z;
    f.x = lerp(this.from.x, a.lx, k); f.z = lerp(this.from.z, a.lz, k); f.y = lerp(this.from.y, 0, k) + 4 * a.h * k * (1 - k); f.vx = (f.x - ox) / dt; f.vy = (f.y - oy) / dt; f.vz = (f.z - oz) / dt; const sp = a.over ? 0.35 : f.id === 'sardine' ? 1.6 : a.full ? 1.5 : 1; f.roll += sp * 3.2 * dt; f.yaw = wrapPi(f.yaw + sp * 1.7 * dt); f.pitch = a.over ? lerp(0.7, -0.6, k) : Math.sin(a.t * 3.1) * 0.8;
    b.surge = damp(b.surge, 0.25, 2, dt); s.line.tension = damp(s.line.tension, 0, 12, dt); s.line.heat = Math.max(0, s.line.heat - dt);
    if (!a.bounce && k0 < 0.5 && k >= 0.5) { this.emit({ k: 'apex' }); if (!a.steal) this.unhook(); }
    const dx = a.lx - b.x, dz = a.lz - b.z, along = dx * fx(s.ref) + dz * fz(s.ref); a.off = dx * rx(s.ref) + dz * rz(s.ref);
    if (a.over) { if (k0 < 0.44 && k >= 0.44) this.emit({ k: 'overhead' }); this.drive(dt, s.ref, 0.5, 12, 3); if (k >= 1) { this.emit({ k: 'slam', x: f.x, z: f.z, size: 9 }); this.emit({ k: 'wave' }); this.surf = 2.2; this.jump(6.5); b.surge = 1; this.grab(a.full ? 'perfect' : 'good'); } return; }
    // 油门自己配合着落点，人只管左右；快落下来时船被轻轻吸过去
    this.drive(dt, s.ref, 0.75, clamp(along / left / Math.max(0.6, Math.cos(wrapPi(b.yaw - s.ref))), 5.5, 22), 6); if (left < 0.75 && Math.abs(a.off) < a.r * 1.7 && Math.abs(b.lean) < 0.95) { const q = (a.off / left) * 0.5 * dt; b.x += rx(s.ref) * q; b.z += rz(s.ref) * q; }
    if (a.steal && !a.bounce) { // 大影子在落点下面绕圈；没人去接，或者躲不掉的那次，它就蹿起来在半空一口吞掉
      const q = a.steal, was = q.k; if (!q.go) { q.k = smooth(0.2, 0.55, k); if (was === 0 && q.k > 0) this.emit({ k: 'shade' }); const c = s.t * 1.8, r = 1.2 + q.draw * 0.3; q.x = a.lx + Math.cos(c) * r; q.z = a.lz + Math.sin(c) * r; q.y = lerp(-3.2, -1.1, q.k); q.yaw = -c; q.pitch = 0; if (k > 0.68 && (q.sure || Math.abs(a.off) > a.r * 1.2)) { q.go = true; this.lungeAt = { x: q.x, y: q.y, z: q.z }; this.emit({ k: 'lunge', id: q.id, x: q.x, z: q.z }); this.emit({ k: 'leave', x: q.x, z: q.z, size: clamp(q.draw * 0.6, 1, 6) }); this.hit(0.3, 0.45); } }
      else { const u = clamp((k - 0.68) / 0.17), l = this.lungeAt; q.x = lerp(l.x, f.x, u); q.z = lerp(l.z, f.z, u); q.y = lerp(l.y, f.y, Math.sin(u * Math.PI * 0.5)); q.yaw = toward(l.x, l.z, f.x, f.z); q.pitch = lerp(1.25, 0.5, u); if (u >= 1) { const id = q.id, y = f.y; s.chain++; s.tally.chain = Math.max(s.tally.chain, s.chain); this.bite(id, f.x, f.z, 0.9, y); this.emit({ k: 'steal', id, chain: s.chain }); return; } }
    }
    if (k < 1) return; const miss = Math.abs(a.off), near = miss < a.r && Math.abs(along) < 5;
    if (near) this.grab(miss < a.r * 0.4 ? 'perfect' : miss < a.r * 0.75 ? 'good' : 'ok');
    else if (a.bounce < 2) { this.emit({ k: 'bounce', x: f.x, z: f.z }); const side = Math.sign(a.off) || 1, d = a.dur * 0.62, nx = b.x + fx(s.ref) * (11 * d) + rx(s.ref) * side * Math.min(miss * 0.45, 3.2), nz = b.z + fz(s.ref) * (11 * d) + rz(s.ref) * side * Math.min(miss * 0.45, 3.2); this.from = { x: f.x, y: 0, z: f.z }; Object.assign(a, { t: 0, dur: Math.max(0.95, d), h: a.h * 0.45, lx: nx, lz: nz, bounce: a.bounce + 1, r: a.r + 0.5 }); }
    else this.grab('ok');
  }
  private lungeAt = { x: 0, y: 0, z: 0 };
  private unhook() { const l = this.s.line; this.emit({ k: 'unhook' }); l.mode = 'reel'; l.k = 0; }
  private grab(grade: Grade) {
    const s = this.s, f = s.fish!, a = s.air!, p = FISH[f.id], n = 1 + f.mates, score = Math.round(p.score * n * (0.6 + (0.4 * f.len) / p.len[1]) * (grade === 'perfect' ? 1.5 : grade === 'good' ? 1.2 : 1) * (1 + 0.5 * (s.chain - 1)) * (a.full ? 1.2 : 1));
    s.caught = { id: f.id, len: f.len, n, grade, score, h: a.h, chain: s.chain }; s.tally.fish++; s.tally.score += score; s.tally.best[f.id] = Math.max(s.tally.best[f.id], f.len); if (s.line.mode === 'loose') this.unhook(); this.emit({ k: 'catch', grade, id: f.id }); this.hit(a.over ? 0.5 : 0.12, a.over ? 0.5 : 0.13); if (!a.over) s.boat.vy = 0; this.to('caught');
  }
  private held(dt: number) {
    const s = this.s, b = s.boat, f = s.fish!; s.shades.length = 0; b.surge = damp(b.surge, this.surf > 0 ? 1 : 0, 2, dt); this.course = s.ref = this.safe(b.x, b.z, s.ref, 2, 40, s.ref, dt); this.drive(dt, s.ref, 0.42, G.cruise, 2.5); if (!s.air?.over) { f.x = b.x; f.z = b.z; f.y = 1.8; } else if (f.y > -6) { f.y -= dt * 5; }
    if (s.pt > (s.air?.over ? 3 : 1.7)) { s.fish = null; s.air = null; s.caught = null; s.chain = 1; this.spawnT = 0; this.emit({ k: 'done' }); this.to('cruise'); }
  }
  private gone(dt: number) { const s = this.s, b = s.boat, f = s.fish; if (f) { this.swim(dt, this.home, 20, 3); this.depthTo(dt, -3, 1.2); } s.line.tension = 0; this.course = s.ref; this.drive(dt, s.ref, 0.5, G.cruise, 2); s.shades.length = 0; void b; if (s.pt > 1.8) { s.fish = null; s.line.tips = 0; s.line.heat = 0; s.chain = 1; this.spawnT = 0; this.to('cruise'); } }

  // ───── 看路 ─────
  /** 从 (x,z) 往 want 走，前头水浅就偏开。rate 给了就从 now 慢慢转过去，否则直接返回该走的方向 */
  private safe(x: number, z: number, want: number, min: number, far: number, now?: number, rate = 0): number {
    const cost = (a: number) => { let c = 0; for (const [d, w] of [[0.25, 3], [0.55, 2], [1, 1]] as const) { const px = x + fx(a) * far * d, pz = z + fz(a) * far * d, dep = this.w.depth(px, pz); if (dep < min) c += w * (1 + (min - dep) * 0.2); if (Math.hypot(px, pz) > this.w.radius * 0.92) c += w * 1.5; } return c; };
    let best = want; if (cost(want) > 0) { let bc = Infinity; for (let i = -9; i <= 9; i++) { const a = want + i * 0.33, c = cost(a) * 2 + Math.abs(i) * 0.12; if (c < bc) { bc = c; best = a; } } }
    if (now === undefined) return wrapPi(best); const e = wrapPi(best - now); return wrapPi(now + clamp(e, -rate, rate));
  }

  /** 此刻的正解 */
  private wants() {
    const s = this.s, w = s.want, f = s.fish, b = s.boat; w.steer = null; w.hold = null; w.whip = false;
    if (s.phase === 'cruise') { // 往最近的鱼影开，瞄上了就松手
      let bd = 1e9; for (const q of s.shades) { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz); if (q.k < 0.3 || dx * fx(this.course) + dz * fz(this.course) < 4 || d > bd) continue; bd = d; const e = wrapPi(toward(b.x, b.z, q.x, q.z) - this.course); w.steer = e > 0.09 ? -1 : e < -0.09 ? 1 : 0; w.hold = d < G.far + 6 && s.cast.lock < 0; } w.whip = s.cast.lock >= 0 && s.cast.k > 0.12;
    } else if (s.phase === 'fight' && f) {
      const hot = s.line.heat > 0.72; w.hold = !hot; if (f.flash > 0.25) { w.whip = true; return; } if (f.phase === 'win' || this.swing) { w.hold = true; return; }
      if (f.act === 'cut') { w.steer = -f.side as -1 | 1; w.hold = s.line.heat < 0.9; } else if (f.act === 'run') w.steer = 0; else if (f.act === 'leap') w.hold = true; else if (f.act === 'dive') w.hold = s.line.heat < 0.92; else if (f.act === 'charge') { w.hold = null; if (f.phase === 'go') w.steer = b.lean < 0 ? -1 : 1; }
    } else if (s.phase === 'dizzy') { w.hold = s.charge < 1; w.whip = s.charge >= 1; }
    else if (s.phase === 'air' && s.air && !s.air.over) { const o = s.air.off; w.steer = Math.abs(o) < s.air.r * 0.35 ? 0 : o > 0 ? 1 : -1; }
  }
}
export type { Shade };
