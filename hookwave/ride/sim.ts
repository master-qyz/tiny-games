// 样片的规则与运动：船从不停下，鱼拖着船跑，人往哪边压船就往哪边切，鱼也被往哪边带；松手的时机就是甩。
// 与画面无关，不读时间不读随机源，给同样的输入就得同样的结果。y 是「离海面的高度」，真实高度由画面加上浪高。
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import { Rng } from '../src/core/rng';
import type { ActId, FishId, FishState, Grade, RideEvent, RideInput, RideState, Shade, World } from './api';
import { FISH, G } from './spec';

const fx = (yaw: number) => -Math.sin(yaw), fz = (yaw: number) => -Math.cos(yaw), rx = (yaw: number) => Math.cos(yaw), rz = (yaw: number) => -Math.sin(yaw);
const TAU = Math.PI * 2;
/** 鱼影的圈画多大 */
const SHADE: Record<FishId, number> = { sardine: 2.6, mahi: 2.2, mako: 3, whaleshark: 6 };
/** 找落点的先后：[拐多少弧度, 远近几成, 偏开几成]，越靠前越合意 */
const SPOTS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7].flatMap((a) => [[a, 1, 1], [a, 1, -1], [a, 0.72, 1], [a, 0.72, -1], [a, 0.52, 0.4], [a, 0.52, -0.4]] as const);
/** 从 a 指向 b 的 yaw */
const toward = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bx - ax), -(bz - az));
interface Body { x: number; z: number; vx: number; vz: number }

export class Ride {
  readonly s: RideState;
  /** 本帧发生的事，下一次 tick 清空 */
  ev: RideEvent[] = [];
  private rng: Rng;
  private wasHold = false; private released = false; /** 刚按下去的那一下；上一次松手是什么时候 */ private tapped = false; private relT = -9;
  /** 船头转速 */ private rate = 0;
  /** 船的行进速度（沿船头） */ private go: number = G.cruise;
  /** 船真正往哪儿走；人要它往哪儿走；前头有岸让开多少。画出来的船头还要再往里拐一点，那就是甩尾 */ private head = 0; private aimed = 0; private shy = 0; private slide = 0;
  /** 鱼拽着船往哪边走，平滑过 */ private lane = 0;
  /** 鱼心里想去的方向，前头水浅还要再偏多少 */ private home = 0; private veer = 0;
  private gap = 1; private lastSide = 1; private base = 0; private wag = 0; private wrong = 0; private slack = 0; private drag = 0; private woke = 0; private over = 0;
  /** 从咬钩算起跟这条鱼耗了多久。耗过了头它自己就没劲了，所以怎么按都有个结果 */ private age = 0;
  /** 这一轮还没使的招：set 是招牌连招里的第几下，0 为乱牌 */ private plan: { id: ActId; set: number }[] = []; private lastWild: ActId | null = null; /** 想使的招使不开，等了几回 */ private stuck = 0;
  /** 忙了多久、上一口气歇过没有、静海里下一道浪几秒后来 */ private busy = 0; private rested = false; private rollT = 0; private calms = 0;
  /** 线此刻放到多长 */ private rope = 9;
  /** 竖直抛物：竖直速度、重力、翻滚；null 为在水里 */ private leap: { v: number; g: number; spin: number; /** 起跳时还在水下几米，头几帧里补上来，不让它一帧蹿到水面 */ up: number } | null = null;
  /** 抡圈 */ private swing: { t: number; dur: number; a0: number; a1: number; r: number; r1: number; /** 半道上再往外甩开几米 */ out: number; k: number } | null = null;
  private dodge = 0; private commit = false; private fullT = -1; private meter: 'up' | 'top' | 'down' = 'up'; private spawnT = 0; private made = 0; private surf = 0;
  /** 再甩几条才又有大鱼来抢；扑空的那条惦记着，下一群里准有它 */ private due = 0; private robbed = false; private grudge: FishId | null = null;
  /** 开过头没钓的，回头还来 */ private back: FishId[] = []; /** 上一条钓的是谁；上回来大家伙是第几口气 */ private lastHook: FishId | null = null; private lastBig = -9; /** 这条鱼身上做对了几招：越对越值钱 */ private right = 0;
  private lungeT = 0; private lungeD = 1;
  /** 连着几回满甩，越甩越高 */ private hot = 0; private high0 = 0;
  private slowT = 0; private slowTo = 1; private snap = 9;
  /** 起飞点；bx bz 是巨物起飞时在船的前头几米、右边几米，abeam 是它落在船右边几米 */ private from = { x: 0, y: 0, z: 0, bx: 0, bz: 0 }; private abeam = 0; private airRef = 0; /** 落点离船多远，按画面转完以后的左右算：一开始就说准，不半路改口 */ private miss = 0; /** 冲船这一回往哪边躲，定了就不换 */ private flee = 0;
  /** 已经稳稳落进圈里：最后一小会儿落点跟着船走，记下当时差几米，评级看它。gift 是开场头一条，落点一路凑过来 */ private sealed = -1; private gift = false;
  /** 巨物砸出来的浪从哪儿、什么时候开始往外推；推到船底才把船托起来 */ private swell: { x: number; z: number; t: number } | null = null;

  constructor(private readonly w: World, seed = 1, at: { x: number; z: number; yaw: number } = { x: 0, z: 0, yaw: 0 }) {
    this.rng = new Rng(seed); this.head = this.aimed = this.airRef = this.lane = at.yaw;
    this.s = {
      t: 0, phase: 'cruise', pt: 0,
      boat: { x: at.x, z: at.z, yaw: at.yaw, vx: fx(at.yaw) * G.cruise, vz: fz(at.yaw) * G.cruise, speed: G.cruise, lean: 0, hop: 0, vy: 0, spin: 0, stun: 0, surge: 0, drift: 0 },
      fish: null, line: { mode: 'none', tension: 0, heat: 0, tips: 0, k: 0 }, air: null, cast: { k: 0, x: 0, z: 0, lock: -1, aim: -1, fly: 0 }, shades: [],
      ref: at.yaw, charge: 0, chain: 1, wake: null, swing: false, want: { steer: null, hold: null, whip: false }, skill: { swim: 0, cut: 0, run: 0, leap: 0, charge: 0, dive: 0 }, slow: 1, calm: 0, calm0: 0, rollers: [], caught: null,
      tally: { fish: 0, score: 0, high: 0, chain: 0, best: { sardine: 0, mahi: 0, mako: 0, whaleshark: 0 }, streak: 0, full: 0, snatch: 0 },
    };
  }

  /** rdt 为真实时间；慢动作在里面乘。返回世界走过的时间 */
  tick(rdt: number, input: RideInput): number {
    this.ev = []; const s = this.s;
    if (this.slowT > 0) { this.slowT -= rdt; s.slow = damp(s.slow, this.slowTo, 30, rdt); } else s.slow = damp(s.slow, this.airSlow(), this.snap, rdt); // 只是顿一下的，立刻弹回来，不拖成慢放
    const dt = Math.min(rdt, 0.1) * s.slow, n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), hold = input.hold;
    this.released = this.wasHold && !hold && !input.cancel; this.tapped = hold && !this.wasHold; if (this.released) this.relT = s.t; if (input.cancel) { s.charge = 0; this.meter = 'up'; this.relT = -9; } if (hold && !this.wasHold) { this.tapGap = s.t - this.tapT; this.tapT = s.t; } if (hold && !this.wasHold && (s.phase === 'cruise' || (s.phase === 'caught' && s.pt > 0.8))) this.eager = true; this.look(dt);
    for (let i = 0; i < n; i++) { this.step(dt / n, clamp(input.steer, -1, 1), hold); this.released = this.tapped = false; }
    this.wasHold = hold; this.wants(); return dt;
  }
  /** 上一回按下大键是什么时候、离再上一回隔了多久 */ private tapT = -9; private tapGap = 9;
  /** 大键按下过、饵还没甩出去：按早了也算数 */ private eager = false; /** 刚按过大键，还算在拉：一下一下点的人也拉得动 */ private grip = 0; /** 点着拉没有按住拉有劲（头两条不计较） */ private force = 1;
  private coin() { return this.rng.chance(0.5) ? 1 : -1; }
  private emit(e: RideEvent) { this.ev.push(e); }
  /** 顿一下：真实时间 sec 秒内世界只走 k 倍 */
  private hit(k: number, sec: number) { if (sec > this.slowT || k < this.slowTo) { this.snap = sec < 0.1 ? 30 : 9; this.slowT = Math.max(this.slowT, sec); this.slowTo = k; } }
  /** 该松手之前那一小段放慢，是帮人看清的：这一招还不熟才放得长，熟了只剩一眨眼，平时的拉扯就干脆利落 */
  private slowly(id: ActId, k: number, sec: number) { const n = this.s.skill[id]; this.hit(k, n < 3 ? sec : n < 6 ? sec * 0.6 : sec * 0.3); }
  private to(p: RideState['phase']) { this.s.phase = p; this.s.pt = 0; this.s.wake = null; }
  /** 天上那条到顶时时间变稠 */
  private airSlow() { const a = this.s.phase === 'air' ? this.s.air : null; if (!a || a.bounce) return 1; const k = a.t / a.dur, deep = a.over ? 0.52 : a.steal || this.s.tally.fish < 3 ? 0.36 : a.full ? 0.45 : 0.75; return 1 - (1 - deep) * smooth(0.26, 0.42, k) * (1 - smooth(0.56, 0.7, k)); }

  private step(dt: number, steer: number, hold: boolean) {
    const s = this.s, b = s.boat; s.t += dt; s.pt += dt; this.fade(dt); if (s.phase !== 'cruise' && s.phase !== 'caught' && s.phase !== 'lost') this.busy += dt; if (s.rollers.length) this.roll(dt);
    b.lean = damp(b.lean, b.stun > 0 ? 0 : steer, G.lean, dt); if (b.stun > 0) b.stun -= dt; this.grip = hold ? G.tap : Math.max(0, this.grip - dt); this.force = hold || s.tally.fish < 2 ? 1 : 0.5;
    if (b.spin) { const q = Math.min(Math.abs(b.spin), 6.4 * dt * (0.35 + Math.min(1, Math.abs(b.spin)))); b.spin -= Math.sign(b.spin) * q; if (Math.abs(b.spin) < 0.02) b.spin = 0; }
    switch (s.phase) {
      case 'cruise': case 'cast': this.cruise(dt, hold); break;
      case 'hook': this.hook(dt); break;
      case 'fight': this.fight(dt, this.grip > 0); break;
      case 'dizzy': this.dizzy(dt, hold); break;
      case 'air': this.air(dt); break;
      case 'caught': this.held(dt, hold); break;
      case 'lost': this.gone(dt); break;
    }
    const f = s.fish; if (f && s.phase !== 'air' && s.phase !== 'caught' && f.y < 1) { const x = f.x, z = f.z; this.shore(f, 1.1, 0.8); const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz), most = 22 * (1 - Math.max(0, f.y)) * dt; if (d > most) { f.x = x + (dx * most) / d; f.z = z + (dz * most) / d; } } // 离了水就不管深浅；从浅处推出来也是一点点推，不许一下挪开几米
    const l = s.line; if (l.mode === 'reel') { l.k += dt / 0.42; if (l.k >= 1) l.mode = 'none'; }
  }

  // ───── 船 ─────
  /** ref 人看着的方向；carve 压满时船头偏多少；want 想要的速度；acc 每秒追上多少 */
  private drive(dt: number, ref: number, carve: number, want: number, acc = 5) {
    const b = this.s.boat, stun = b.stun > 0, air = b.hop > 0.05;
    this.aimed = wrapPi(ref - b.lean * carve); { const top = G.spin * (0.35 + 0.65 * Math.min(1, Math.abs(b.lean))), e = wrapPi(this.aimed + this.shy - this.head); this.rate = damp(this.rate, clamp(e * G.snap, -top, top), 18, dt); } // 切出去猛，回正软，不然船尾会来回抽
    this.head = wrapPi(this.head + this.rate * dt);
    if (this.surf > 0) { this.surf -= dt; want = Math.max(want, 21); }
    this.go = damp(this.go, clamp(stun ? Math.min(want, 9) : want, 5, G.top), acc, dt);
    // 速度拆成顺着去向与横着的两份：横的要过一会儿才被水咬住，船身甩着跟上
    const hx = fx(this.head), hz = fz(this.head), sx = rx(this.head), sz = rz(this.head), along = damp(b.vx * hx + b.vz * hz, this.go, air ? (this.surf > 0 ? 3 : 0.8) : 8, dt), slip = damp(b.vx * sx + b.vz * sz, 0, air ? 0.4 : G.grip, dt);
    b.vx = hx * along + sx * slip; b.vz = hz * along + sz * slip; b.x += b.vx * dt; b.z += b.vz * dt;
    this.slide = damp(this.slide, b.lean * G.slide * (this.s.phase === 'cruise' || this.s.phase === 'cast' ? 0.45 : 1), b.lean * this.slide < 0 ? 14 : 8, dt); b.yaw = wrapPi(this.head - this.slide);
    if (b.hop > 0 || b.vy > 0) { b.vy -= 17 * dt; b.hop += b.vy * dt; if (b.hop <= 0) { this.emit({ k: 'land', v: clamp(-b.vy / 9) }); b.hop = 0; b.vy = 0; } }
    if (this.shore(b, 0.8, 1.4) > 3) this.bump();
    // 船从不停下：底线之下当场补足，正顶着岸时顺着岸滑
    const v = Math.hypot(b.vx, b.vz), lo = this.s.t < this.bumpT - 0.45 ? G.graze : G.least; if (v < lo) { const k = v > 0.6 ? lo / v : 0; b.vx = k ? b.vx * k : hx * lo; b.vz = k ? b.vz * k : hz * lo; }
    b.speed = Math.hypot(b.vx, b.vz); b.drift = b.speed > 1 ? wrapPi(Math.atan2(-b.vx, -b.vz) - b.yaw) : 0;
  }
  private bumpT = 0;
  private bump() { const b = this.s.boat; if (this.s.t < this.bumpT) return; this.bumpT = this.s.t + 0.7; this.emit({ k: 'bump', x: b.x, z: b.z }); this.go *= 0.6; if (b.hop <= 0) this.jump(2.4); }
  private jump(v: number) { const b = this.s.boat; if (b.hop <= 0.4) { b.vy = Math.max(b.vy, v); b.hop = Math.max(b.hop, 0.01); } }
  /** 礁石、岸、海域边：推出来，朝里的那份速度弹掉，剩下的顺着滑。返回撞得多重 */
  private shore(o: Body, min: number, r: number): number {
    const w = this.w, c = w.collide(o.x, o.z, r); let hard = 0;
    if (c) { const l = Math.hypot(c.x, c.z); if (l > 1e-6) { o.x += c.x; o.z += c.z; hard = this.rebound(o, c.x / l, c.z / l); } }
    for (let i = 0, d; i < 4 && (d = w.depth(o.x, o.z)) < min; i++) { const e = 2.5, gx = w.depth(o.x + e, o.z) - w.depth(o.x - e, o.z), gz = w.depth(o.x, o.z + e) - w.depth(o.x, o.z - e), g = Math.hypot(gx, gz); if (g < 1e-5) break; const q = Math.min(1.2, ((min - d) * 2 * e) / g + 0.01); o.x += (gx / g) * q; o.z += (gz / g) * q; if (!i) hard = Math.max(hard, this.rebound(o, gx / g, gz / g)); }
    const R = Math.hypot(o.x, o.z), lim = w.radius * 0.97; if (R > lim) { o.x *= lim / R; o.z *= lim / R; hard = Math.max(hard, this.rebound(o, -o.x / lim, -o.z / lim)); }
    return hard;
  }
  /** 朝 -n 去的速度弹回来一点 */
  private rebound(o: Body, nx: number, nz: number): number { const v = o.vx * nx + o.vz * nz; if (v >= 0) return 0; o.vx -= nx * v * 1.45; o.vz -= nz * v * 1.45; return -v; }

  // ───── 找鱼与甩饵 ─────
  private course = 0; private started = false; /** 箭头正指着的那条鱼影、船头是不是已经对着它了 */ private aim: Shade | null = null; private onAim = false;
  private cruise(dt: number, hold: boolean) {
    const s = this.s, b = s.boat, c = s.cast; if (!this.started) { this.started = true; this.course = b.yaw; }
    const q0 = this.aim, near = q0 && b.lean ? smooth(0.3, 0.1, Math.abs(wrapPi(toward(b.x, b.z, q0.x, q0.z) - this.course))) : 0; // 船头快对准鱼影时自己收住：推久一点也不会转过头，箭头就不用反过来
    const free = s.calm > 0; this.course = wrapPi(this.course - b.lean * (free ? 0.26 : 0.7) * (1 - 0.6 * near) * dt); // 静海里随便推着玩：船横着滑过去压浪尖，画面几乎不跟着转，不然左一下右一下会晕
    if (Math.abs(b.lean) < 0.5) this.course = wrapPi(this.course + clamp(this.shy * 2, -0.9, 0.9) * dt); // 不碰方向时自己绕开岸
    { const q = smooth(0.76, 0.86, Math.hypot(b.x, b.z) / this.w.radius); if (q > 0 && Math.abs(b.lean) < 0.5) this.course = wrapPi(this.course + clamp(wrapPi(toward(b.x, b.z, 0, 0) - this.course), -0.5, 0.5) * q * dt); } // 被鱼拖到大海边上了：自己慢慢往回拧。贴着边漂，船前头就刷不出鱼影，永远没鱼钓
    b.surge = damp(b.surge, 0, 2.5, dt); s.line.heat = Math.max(0, s.line.heat - dt); s.line.tension = damp(s.line.tension, 0, 6, dt);
    this.drive(dt, this.course, free ? 0.72 : 0.3, G.cruise, 2.6); { const top = free ? 0.3 : 0.7; this.turnV = damp(this.turnV, clamp(wrapPi(this.course - s.ref) * (free ? 1 : 1.8), -top, top), 5, dt); s.ref = wrapPi(s.ref + this.turnV * dt); }
    this.school(dt);
    if (s.phase === 'cruise' && s.calm > 0) { c.k = 0; c.lock = -1; if (this.lull(dt)) return; }
    // 按着不放也算甩，照顾一直按着的人；刚静过海就要等到了鱼影跟前才算，免得歇着歇着自己甩出去
    if (s.phase === 'cruise') { c.k = 0; this.mark(); if ((this.eager && s.pt > 0.1) || (hold && s.pt > 0.5 && (!this.rested || c.lock >= 0 || s.pt > s.calm0 + 4))) this.throwBait(); return; } // 静完四秒还没碰上鱼影，按着就照旧甩到船前头，引一条过来
    // 饵在飞。锁住的鱼影会动，落点跟着它；空海面上甩的，落下去就有一条冲过来咬
    const q = s.shades[c.lock]; if (!q) { this.to('cruise'); return; } const land = c.fly < 1; if (!this.lure) { c.x = q.x; c.z = q.z; } c.fly = Math.min(1, c.fly + dt / 0.5);
    if (this.lure) { const dx = c.x - q.x, dz = c.z - q.z, d = Math.hypot(dx, dz), v = Math.min(d, 15 * dt); if (d > 1e-3) { q.x += (dx / d) * v; q.z += (dz / d) * v; q.yaw = toward(q.x, q.z, c.x, c.z); } }
    if (c.fly < 1) return; if (land) this.emit({ k: 'plop', x: c.x, z: c.z, hit: true }); if (this.lure && Math.hypot(c.x - q.x, c.z - q.z) > 0.6 && s.pt < 1.6) return;
    const id = q.id; c.lock = -1; this.lure = false; s.shades.splice(s.shades.indexOf(q), 1); s.chain = 1; this.bite(id, c.x, c.z, 1);
  }
  // ───── 静海 ─────
  /** 打完一阵，海静下来：鱼影沉下去，提示全收，迎面推来一道道长浪，左手随便推着玩。新按一下大键就结束，当场甩竿。返回真表示还静着 */
  private lull(dt: number): boolean {
    const s = this.s; s.calm = Math.max(0, s.calm - dt); if (this.eager) { if (s.calm0 - s.calm < 3 && this.tapGap < 1) this.eager = false; /* 拉鱼时一下一下点惯了的，接着点的那几下不算「想跳过」 */ else if (s.pt > 0.7) { s.calm = 0; return false; } } // 头半秒里按的先记着，不丢
    this.rollT -= dt; if (this.rollT <= 0 && s.calm > 3.8) { this.rollT = this.swellUp() ? G.roll.every : 0.6; } return s.calm > 0;
  }
  private calmDown() { const s = this.s; this.busy = 0; this.rested = true; this.eager = false; this.rollT = 0.9; s.calm = s.calm0 = this.calms++ ? G.calm : G.calm0; this.spawnT = 0; this.emit({ k: 'calm' }); }
  /** 船前头冒出一道长浪，朝船推过来；前头水浅就不来 */
  private swellUp(): boolean {
    const b = this.s.boat, w = this.w, R = G.roll; for (const [da, far] of [[0, R.far], [0.3, R.far], [-0.3, R.far], [0, 28], [0.55, 32], [-0.55, 32]] as const) {
      const a = this.course + da, ok = [0.45, 0.75, 1].every((k) => [-6, 0, 6].every((o) => { const x = b.x + fx(a) * far * k + rx(a) * o, z = b.z + fz(a) * far * k + rz(a) * o; return w.depth(x, z) > 2.4 && !w.collide(x, z, 1) && Math.hypot(x, z) < w.radius * 0.95; })); if (!ok) continue;
      // 两头能伸多远：一路推过来，碰到浅滩之前就收住，不许漫上岸
      let half = 78; for (const e of [-1, 1]) for (const k of [-0.2, 0.2, 0.6, 1]) for (let o = 12; o < half; o += 6) if (w.depth(b.x + fx(a) * far * k + rx(a) * o * e, b.z + fz(a) * far * k + rz(a) * o * e) < 1.6) half = o; if (half < 24) continue;
      this.s.rollers.push({ x: b.x + fx(a) * far, z: b.z + fz(a) * far, yaw: wrapPi(a + Math.PI), peak: this.coin() * this.rng.range(3, 8), k: 0, half, past: false }); return true;
    } return false;
  }
  /** 长浪往前推；推到船底就把船弹起来，压中浪尖弹得更高 */
  private roll(dt: number) {
    const s = this.s, b = s.boat, R = G.roll; for (let i = s.rollers.length - 1; i >= 0; i--) {
      const q = s.rollers[i]!; q.x += fx(q.yaw) * R.v * dt; q.z += fz(q.yaw) * R.v * dt; const dx = b.x - q.x, dz = b.z - q.z, along = dx * fx(q.yaw) + dz * fz(q.yaw), side = dx * rx(q.yaw) + dz * rz(q.yaw), busy = s.phase !== 'cruise' && s.phase !== 'caught';
      q.k = clamp(q.k + dt * (q.past && along < -14 ? -1.2 : busy || along > 60 ? -1.5 : this.w.depth(q.x, q.z) < 2.2 ? -1.5 : 1.1)); if (q.k <= 0 && (q.past || busy || s.calm <= 0 || along > 60)) { s.rollers.splice(i, 1); continue; }
      if (!q.past && along < 0.8) { q.past = true; if (Math.abs(side) < Math.min(30, q.half * 0.75) && q.k > 0.4 && b.hop < 0.6 && !busy) { const top = smooth(5.5, 1.5, Math.abs(side - q.peak)); b.hop = Math.max(b.hop, 0.01); b.vy = Math.max(b.vy, lerp(R.up, R.top, top)); this.surf = 0.5 + 0.4 * top; b.surge = 1; const peak = top > 0.55; if (peak) s.tally.score += 30; this.emit({ k: 'soar', peak }); } }
    }
  }

  /** 这一竿是甩在空海面上的：鱼得自己游过来 */ private lure = false;
  /** 按下去会钓到哪一条：船前头最近的那条，一直亮着。换目标要近得多才换，免得来回跳 */
  private mark() {
    const s = this.s, b = s.boat, c = s.cast; let best = -1, bd = 1e9; s.shades.forEach((q, i) => { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz), off = Math.abs(wrapPi(toward(b.x, b.z, q.x, q.z) - this.course)); if (q.away || q.k < 0.35 || d > G.far || off > (d < 12 ? 1.3 : 0.85)) return; const v = d + off * 12 - (i === c.lock ? 6 : 0); if (v < bd) { bd = v; best = i; } });
    c.lock = best; if (best >= 0) { c.x = s.shades[best]!.x; c.z = s.shades[best]!.z; }
  }
  /** 甩竿：按一下就甩，从不落空。没有亮着的鱼影，就甩到船前头，引一条过来 */
  private throwBait() {
    const s = this.s, b = s.boat, c = s.cast; this.eager = false; c.fly = 0; this.lure = c.lock < 0;
    if (this.lure) {
      let a = this.course; for (const k of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4]) if (!this.path(b.x, b.z, b.x + fx(a + k) * 16, b.z + fz(a + k) * 16, 1.6)) { a += k; break; } c.x = b.x + fx(a) * 16; c.z = b.z + fz(a) * 16;
      let j = -1, bd = 1e9; s.shades.forEach((q, i) => { const d = Math.hypot(q.x - c.x, q.z - c.z); if (!q.away && d < bd) { bd = d; j = i; } }); const old = s.shades[j]; if (old) old.away = true; const id = old ? old.id : this.pick(), side = this.coin(), e = a + side * 0.9; // 用掉最近的那条鱼影，单子上的次序不乱：远处那条沉下去，这儿另有一条从水底冒上来，不是把它搬过来
      s.shades.push({ id, x: c.x + fx(e) * 11, z: c.z + fz(e) * 11, yaw: a, r: SHADE[id], k: 0.05 }); c.lock = s.shades.length - 1;
    }
    this.rested = false; this.to('cast'); this.emit({ k: 'throw' });
  }
  /** 头一条沙丁送到手里，第二条必被抢；这两步没走完只来沙丁，免得新手一上来就撞见最难的。歇过头一口气，先见爱撞船的那条。
   *  眼前几群各不一样，也不和刚钓过的重样；大家伙隔两口气才来一回，来得勤了就不稀罕。上回扑空的惦记着，轮得到它时插队 */
  private pick(): FishId {
    const T = this.s.tally, big = this.calms >= 2 && this.calms - this.lastBig >= 2 && T.fish >= 2, g = this.grudge; this.made++; if (!this.robbed) return 'sardine';
    const seen = new Set(this.s.shades.filter((q) => !q.away).map((q) => q.id)); if (g && !seen.has(g) && (g !== 'whaleshark' || big)) { this.grudge = null; return g; }
    if (this.back.length) { const i = this.back.findIndex((id) => id !== 'whaleshark' || big); if (i >= 0) return this.back.splice(i, 1)[0]!; } if (big && !seen.has('whaleshark') && (!T.best.whaleshark || this.rng.chance(0.6))) return 'whaleshark'; if (!T.best.mako && !seen.has('mako') && this.lastHook !== 'mako') return 'mako';
    const all = (['sardine', 'mahi', 'mako'] as FishId[]), left = all.filter((id) => !seen.has(id) && id !== this.lastHook), from = left.length ? left : all.filter((id) => id !== this.lastHook); return from[this.rng.int(0, from.length - 1)]!;
  }
  /** 收走剩下的鱼影。还没钓到过的鲸鲨留着，下一群里还有它 */
  private clearShades() { for (const q of this.s.shades) if (!q.away) { q.away = true;  } }
  /** 不要了的鱼影自己沉下去，沉没了才收走：不许凭空消失 */
  private fade(dt: number) { const s = this.s; for (let i = s.shades.length - 1; i >= 0; i--) { const q = s.shades[i]!; if (!q.away) continue; q.k -= 1.7 * dt; if (q.k <= 0) { s.shades.splice(i, 1); if (s.cast.lock > i) s.cast.lock--; } } }
  /** 船前头总有鱼影：离得不远，稍稍偏开，几秒就能到 */
  private school(dt: number) {
    const s = this.s, b = s.boat, w = this.w; this.spawnT -= dt;
    for (let i = s.shades.length - 1; i >= 0; i--) {
      const q = s.shades[i]!, dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz), ahead = dx * fx(this.course) + dz * fz(this.course); if (!q.away) q.k = clamp(q.k + dt * (ahead < -14 || d > 95 ? -1.2 : 1.4));
      if (this.lure && i === s.cast.lock) { q.k = Math.min(1, q.k + dt * 3); continue; } const v = q.id === 'whaleshark' ? 1.6 : 2.4; q.yaw = wrapPi(q.yaw + Math.sin(s.t * 0.7 + i * 2) * 0.5 * dt); const x = q.x + fx(q.yaw) * v * dt, z = q.z + fz(q.yaw) * v * dt; if (w.depth(x, z) < 3 || Math.hypot(x, z) > w.radius * 0.92) q.yaw = wrapPi(q.yaw + 2.5 * dt); else { q.x = x; q.z = z; }
      if (q.k <= 0 && !q.away && i !== s.cast.lock) { s.shades.splice(i, 1); if (this.robbed && this.back.length < 2) this.back.unshift(q.id); if (s.cast.lock > i) s.cast.lock--; }
    }
    if (s.shades.reduce((n, q) => n + (q.away ? 0 : 1), 0) < 3 && this.spawnT <= 0 && s.calm < 3.5) {
      for (let n = 0; n < 10; n++) {
        const first = this.made === 0, wide = 0.55 + n * 0.12, a = this.course + (first && n < 3 ? 0.12 - n * 0.2 : this.rng.range(-wide, wide)), d = first ? 50 - n * 2 : this.rng.range(50, 72) * (n < 6 ? 1 : 0.7), x = b.x + fx(a) * d, z = b.z + fz(a) * d;
        if (w.depth(x, z) < 2.8 || w.collide(x, z, 4) || Math.hypot(x, z) > w.radius * 0.9 || s.shades.some((q) => Math.hypot(q.x - x, q.z - z) < 16) || this.path(b.x, b.z, x, z, 1.5)) continue;
        const id = this.pick(); s.shades.push({ id, x, z, yaw: this.rng.range(-3, 3), r: SHADE[id], k: 0 }); break;
      }
      this.spawnT = 0.7;
    }
  }

  // ───── 上钩 ─────
  /** y > 0：在半空抢下来的，接着往下落 */
  private bite(id: FishId, x: number, z: number, stamina: number, y = 0, size = 0) {
    const s = this.s, b = s.boat, p = FISH[id], len = size || this.rng.range(p.len[0], p.len[1]), away = toward(b.x, b.z, x, z);
    s.fish = { id, len, draw: len * p.big, x, y: -0.3, z, vx: 0, vy: 0, vz: 0, yaw: away, pitch: 0, roll: 0, stamina, act: 'swim', phase: 'go', t: 0, dur: 1, side: 1, k: 0, flash: 0, daze: 0, mates: 0, nth: 0, more: 0 };
    s.line = { mode: 'tight', tension: 0.5, heat: Math.min(s.line.heat, 0.2), tips: 0, k: 0 }; s.air = null; s.charge = 0; this.fullT = -1; this.meter = 'up'; this.rope = Math.max(p.rope, Math.hypot(x - b.x, z - b.z)); this.lane = away; this.home = wrapPi(s.ref + clamp(wrapPi(away - s.ref), -0.3, 0.3)); this.veer = 0; this.gap = id === 'sardine' ? 0.95 : 1.1; this.plan = []; this.lastWild = null; this.stuck = 0; this.lastHook = id; this.right = 0; if (id === 'whaleshark') this.lastBig = this.calms; this.swing = null; this.slack = this.woke = this.age = 0; this.wag = this.rng.chance(0.5) ? 0 : Math.PI;
    s.fish.y = Math.max(y, 0); this.throwUp(id === 'whaleshark' ? 1.5 : 1, id === 'whaleshark' ? (y ? 2 : 5) : y ? 1.2 : 2.6, y ? 0 : 1); this.emit({ k: 'bite', id }); if (!y) this.emit({ k: 'leave', x, z, size: clamp(s.fish.draw * 0.5, 0.6, 4) }); if (y) this.hit(0.2, 0.4); else if (id === 'whaleshark') this.hit(0.45, 0.32); this.to('hook');
  }
  /** 出水的抛物线：滞空 T 秒、最高 h 米、翻 n 圈 */
  private throwUp(T: number, h: number, n: number) { const g = (8 * h) / (T * T); this.leap = { v: (g * T) / 2, g, spin: (n * TAU) / T, up: Math.max(0, -this.s.fish!.y) }; }
  private ballistic(dt: number): boolean {
    const f = this.s.fish!, q = this.leap; if (!q) return true; const up = q.up * (1 - Math.exp(-30 * dt)); q.up -= up; q.v -= q.g * dt; f.y += q.v * dt + up; f.vy = q.v; f.roll += q.spin * dt; f.pitch = clamp(q.v * 0.12, -1.1, 1.1);
    if (f.y <= 0 && q.v < 0) { f.y = -0.1; f.vy = 0; this.leap = null; this.emit({ k: 'splash', x: f.x, z: f.z, size: clamp(f.draw * 0.6, 0.6, 5) }); return true; } return false;
  }
  private hook(dt: number) {
    const s = this.s, f = s.fish!; const down = this.ballistic(dt); this.homing(dt, 1.6); this.swim(dt, this.home, FISH[f.id].speed * 0.7, 3); this.tow(dt, 0.6, G.cruise); s.line.tension = damp(s.line.tension, 0.75, 6, dt); s.boat.surge = damp(s.boat.surge, 0.5, 4, dt);
    if (down && s.pt > 0.5) { this.jump(1.8); this.act('swim'); this.to('fight'); }
  }

  // ───── 拉扯 ─────
  /** 鱼往 dir 游，速度 v，转身快慢 turn。船贴得太近它就往前蹿，被人带着拐弯时它在外圈，也得游快些：船和鱼因此撞不到一起 */
  private swim(dt: number, dir: number, v: number, turn: number) {
    const f = this.s.fish!, b = this.s.boat; const D = Math.hypot(f.x - b.x, f.z - b.z), ahead = (f.x - b.x) * fx(this.lane) + (f.z - b.z) * fz(this.lane); v *= 1 + Math.max(0.9 * clamp(1 - D / (this.rope * 0.85)), clamp(1 - ahead / (this.rope * 0.5), 0, 1.4)) + this.drag * Math.abs(b.lean); this.drag = 0; f.yaw = wrapPi(f.yaw + clamp(wrapPi(dir - f.yaw) * 5, -turn, turn) * dt); f.vx = damp(f.vx, fx(f.yaw) * v, 4.5, dt); f.vz = damp(f.vz, fz(f.yaw) * v, 4.5, dt); f.x += f.vx * dt; f.z += f.vz * dt;
    if (!this.leap && !this.swing) { const slope = clamp(f.vy * 0.1, -0.9, 0.9); f.pitch = damp(f.pitch, slope, 6, dt); const r = Math.round(f.roll / TAU) * TAU; f.roll = damp(f.roll, r + clamp(wrapPi(dir - f.yaw) * 0.6, -0.6, 0.6), 6, dt); }
  }
  private depthTo(dt: number, y: number, k: number) { const f = this.s.fish!; if (this.leap) return; const o = f.y; f.y = damp(f.y, y, k, dt); f.vy = (f.y - o) / dt; }
  /** 船被鱼拽着走，像滑水的人：不压就跟在鱼身后，压到哪边就荡到鱼的哪一侧，sway 是压满时荡开多少弧度；push 是尾浪往外顶的那份 */
  private tow(dt: number, sway: number, floor: number, push = 0) {
    const s = this.s, b = s.boat, f = s.fish!; if (this.swing) { this.drive(dt, this.lane, sway, floor + 1.5, 4); return; }
    this.lane = wrapPi(this.lane + wrapPi(f.yaw - this.lane) * (1 - Math.exp(-G.follow * dt))); const a = this.lane, q = a + b.lean * sway + push, ex = f.x - fx(q) * this.rope - b.x, ez = f.z - fz(q) * this.rope - b.z;
    const go = clamp(f.vx * fx(a) + f.vz * fz(a) + G.chase * (ex * fx(a) + ez * fz(a)), floor, G.top), side = clamp(f.vx * rx(a) + f.vz * rz(a) + G.chase * (push ? 1 : 0.4 + 0.6 * Math.min(1, Math.abs(b.lean))) * (ex * rx(a) + ez * rz(a)), -G.cross, G.cross); this.drive(dt, a - Math.atan2(side, go), 0, Math.hypot(go, side), 6);
    // 荡过鱼身后那道浪时，横着的速度够大就被颠起来，像滑水跳尾浪
    const over = (f.x - b.x) * rx(a) + (f.z - b.z) * rz(a), cut = (b.vx - f.vx) * rx(a) + (b.vz - f.vz) * rz(a); if (this.over * over < 0 && Math.abs(cut) > 5 && b.hop <= 0 && !s.wake && f.y > -1.5) this.jump(clamp(Math.abs(cut) * 0.3, 1.8, 3.6)); this.over = over;
    // 镜头看向「鱼拽的方向」与「鱼在的方向」之间：船荡出去时画面跟着转，但不全跟，免得晕
    this.gaze(dt, wrapPi(this.home + clamp(wrapPi(toward(b.x, b.z, f.x, f.z) - this.home), -1.2, 1.2) * G.gaze));
    const near = 1.5 + f.draw * 0.4, d1 = Math.hypot(f.x - b.x, f.z - b.z); if (d1 < near && f.y < 1) { const k = (near / Math.max(0.3, d1) - 1) * (1 - Math.exp(-12 * dt)); f.x += (f.x - b.x) * k + fx(a) * dt * 3; f.z += (f.z - b.z) * k + fz(a) * dt * 3; } // 贴得再近，船也不会骑到鱼身上
    const far = this.rope * 1.5 + 3, d2 = Math.hypot(f.x - b.x, f.z - b.z); if (d2 > far) { const k = (d2 - far) * (1 - Math.exp(-6 * dt)) / d2; f.x -= (f.x - b.x) * k; f.z -= (f.z - b.z) * k; } // 线再长也有个头：把鱼拖回来
  }
  /** 画面朝向慢慢转过去：差得不多就不动，差得越多转得越快，起步收尾都是软的 */
  private gaze(dt: number, a: number) { const s = this.s, e = wrapPi(a - s.ref), q = Math.sign(e) * Math.max(0, Math.abs(e) - G.dead), top = lerp(G.refRate, 0.8, smooth(0.9, 2, Math.abs(e))); this.turnV = damp(this.turnV, clamp(q * 1.6, -top, top), 5, dt); s.ref = wrapPi(s.ref + this.turnV * dt); }
  private turnV = 0;
  /** 遛鱼：人往哪边压，鱼头就被往哪边带，鱼身也跟着横过来一点 */
  private lead(dt: number, k: number) { if (this.s.fish!.act === 'cut') return; const s = this.s, f = s.fish!, q = (s.boat.lean * k) / Math.sqrt(FISH[f.id].heavy); this.drag = 0.34 * k; this.home = wrapPi(this.home - q * G.lead * dt); f.x += rx(s.ref) * q * G.tug * dt; f.z += rz(s.ref) * q * G.tug * dt; }
  /** 前头水浅，鱼自己偏开。比人带得动它更快，所以怎么拽都拽不上岸 */
  private homing(dt: number, rate: number) { const q = clamp(this.veer, -rate * dt, rate * dt); this.home = wrapPi(this.home + q); this.veer -= q; }

  private act(id: ActId, side = 1) { const f = this.s.fish!, h = FISH[f.id].heavy, T: Record<ActId, number> = { swim: 9, cut: 0.42, run: 0.45, leap: 0.45, charge: 0.8, dive: 0.45 }; f.act = id; f.phase = id === 'swim' ? 'go' : 'tell'; f.t = 0; f.nth = f.more = 0; f.dur = id === 'swim' ? 1e9 : T[id] * h * [2, 1.6, 1.3][Math.min(2, this.s.skill[id])]! ** (this.s.skill[id] > 2 ? 0 : 1); f.side = side; f.k = 0; f.flash = 0; this.dodge = 0; this.flee = 0; this.wrong = 0; this.commit = false; this.s.wake = null; if (id === 'swim') this.wag = this.lastSide > 0 ? Math.PI : 0; else { this.lastSide = side; this.emit({ k: 'act', id, side }); } }
  private stage(p: FishState['phase'], dur: number) { const f = this.s.fish!; f.phase = p; f.t = 0; f.dur = dur; this.s.wake = null; if (p === 'go') this.emit({ k: 'go', id: f.act }); }
  private hurt(sec: number) {
    const s = this.s, f = s.fish!; f.stamina = Math.max(0, f.stamina - (sec * (s.tally.fish ? 1 : 1.5)) / FISH[f.id].hp);
    if (f.id === 'sardine') { const n = Math.min(8, Math.floor((1 - f.stamina) * 9)); if (n > f.mates) { f.mates = n; this.emit({ k: 'mate', n }); } } // 越拉挂得越多，最后是一整串
  }
  private win(dur: number) { const f = this.s.fish!; this.s.skill[f.act]++; this.right++; f.k = 1; this.stage('win', dur); this.emit({ k: 'win', id: f.act }); }
  /** 没做对：不罚死，船上的人出个洋相，它喘口气；做到几成，力气也耗掉它几成的一半。wrong 是真的做反了、松晚了，不是差一点没够着 */
  private fail(hop: number, wrong: boolean, spin = 0) { const s = this.s, b = s.boat; this.emit({ k: 'miss', id: s.fish!.act, wrong }); if (spin && !b.spin) { b.spin = spin * TAU; b.stun = 0.45; } this.jump(hop); this.emit({ k: 'splash', x: b.x, z: b.z, size: 1.6 }); this.scorch(wrong ? G.wrong : G.short); const id = s.fish!.act; if (id === 'cut' || id === 'run' || id === 'dive') this.hurt(G.dmg[id] * s.fish!.k * 0.5); this.breath(0.02); this.rest(); }
  /** 做错一次，线就烫一截；头两条减半 */
  private scorch(k: number) { const l = this.s.line, n = this.s.fish!.nth; l.heat = Math.min(1, l.heat + k * (this.s.tally.fish < 2 ? 0.5 : 1) * (n > 1 ? 0.45 : 1)); } // 连招里跟着错的几下算轻些
  private worn(): [number, number] { return this.s.tally.fish < 2 ? [G.spent0, G.fade0] : [G.spent, G.fade]; }
  /** 它缓过来一点。耗久了、力气见了底，就缓不过来了 */
  private breath(k: number) { const f = this.s.fish!; if (f.stamina > 0 && this.age < this.worn()[0]) f.stamina = Math.min(1, f.stamina + k); }
  /** 耗过了头，它自己一点点没劲：越往后掉得越快，再磨蹭 G.fade 秒见底 */
  private tire(dt: number) { const f = this.s.fish!, [a, b] = this.worn(), o = this.age - a; this.age += dt; if (o > 0) f.stamina = Math.max(0, f.stamina - (2 * o * dt) / (b * b)); }
  /** 一下完了：连招里还有，就紧跟着来；打完一套才歇一口气，体力越少歇得越短 */
  private rest() { const f = this.s.fish!, p = FISH[f.id]; const on = f.more > 0; this.act('swim'); this.gap = on ? p.beat : this.rng.range(p.rest[0], p.rest[1]) * (0.6 + 0.4 * f.stamina); }

  private fight(dt: number, hold: boolean) {
    const s = this.s, f = s.fish!, b = s.boat, l = s.line, p = FISH[f.id], h = p.heavy, pull = hold && b.stun <= 0; f.t += dt; if (f.daze > 0) f.daze -= dt; b.surge = damp(b.surge, 0, 1.8, dt); this.rope = damp(this.rope, p.rope * (hold ? 0.92 : 1.12), 1.2, dt); this.slack = pull ? Math.max(0, this.slack - 3 * dt) : this.slack + dt;
    this.tire(dt); const v = p.speed * (0.82 + 0.18 * f.stamina); let ten = pull ? 0.42 + 0.3 * p.power : 0.12;
    // 甩：闪光时松手
    if (f.flash > 0.02 && !this.swing && (this.released || this.tapped || s.t - this.relT < G.early)) this.whip();
    if (this.swing) { this.whirl(dt); this.tow(dt, G.sway * 0.6, 10.5); ten = 0.95; }
    else if (f.phase === 'win' && f.act !== 'charge') this.winning(dt);
    else switch (f.act) {
      case 'swim': ten += this.roam(dt, pull, v, h); break;
      case 'cut': ten += this.cut(dt, pull, v, h); break;
      case 'run': ten += this.run(dt, pull, p.speed, h); break;
      case 'leap': this.jumping(dt, pull, p.speed, h); break;
      case 'charge': this.charging(dt); break;
      case 'dive': ten += this.dive(dt, pull, p.speed, h); break;
    }
    // 线热
    l.tension = damp(l.tension, ten, 9, dt); l.heat = Math.max(0, l.heat - G.cool * dt * (this.swing || f.phase === 'win' ? 4 : 1));
    if (l.heat >= 1 && b.stun <= 0) this.tip();
    if (s.phase !== 'fight') return;
    if (f.stamina <= 0 && !this.leap && !this.swing && (f.act === 'swim' || f.act === 'dive')) { // 指着左右的招，等它闹完再没劲：半道停下，箭头刚亮就没了，船也跟着掉头
      f.flash = 0; f.more = 0; this.act('swim'); f.daze = 9; s.charge = 0; this.fullT = -1; this.meter = 'up'; this.tops = 0; this.emit({ k: 'dizzy' }); this.to('dizzy'); }
    else if (this.slack > G.slack && s.tally.fish >= 2 && !this.leap && !this.swing && f.act === 'swim') this.spit();
  }
  /** 两次闹之间：它左一下右一下地拽。反着压累得快，线也热；顺着压，线凉下来 */
  private roam(dt: number, pull: boolean, v: number, h: number): number {
    const f = this.s.fish!, b = this.s.boat; this.wag += 2.2 * dt; const w = Math.sin(this.wag); f.side = w > 0 ? 1 : -1; const press = clamp(-b.lean * f.side, -1, 1);
    this.lead(dt, pull ? 1 : 0.4); this.homing(dt, 1.9); this.ballistic(dt); this.swim(dt, this.home - w * 0.42, v * (f.daze > 0 ? 0.6 : 1) * (pull ? 0.94 : 1.05), 2.6 / h); this.depthTo(dt, -0.12, 4); this.tow(dt, G.sway, 10.5);
    if (pull) this.hurt(dt * this.force * (G.grind + G.press * Math.max(0, press) + (f.daze > 0 ? 1 : 0)));
    if (f.t > this.gap && !this.leap && f.daze <= 0 && f.stamina > 0 && (Math.abs(wrapPi(this.home - this.s.ref)) < 0.5 || f.t > this.gap + 2)) this.choose(); // 刚从岸边拐开、画面还没跟上时先不闹：不然箭头说的左右和看到的对不上
     return pull ? 0.28 * press : 0;
  }
  /** 横着冲：反着压，把它的头硬拽回来 */
  private cut(dt: number, pull: boolean, v: number, h: number): number {
    const s = this.s, f = s.fish!, b = s.boat, press = clamp(-b.lean * f.side, -1, 1);
    if (f.phase === 'tell') { this.swim(dt, this.home - f.side * 0.5, v * 0.75, 3.4); this.depthTo(dt, -0.1, 4); this.tow(dt, G.sway, 10.5); if (f.t > f.dur) { this.base = this.home; this.stage('go', 2.1 * h); } return 0; }
    const q = Math.max(0, press) * (pull ? 0.3 + 0.7 * this.force : 0.45); this.swim(dt, this.base - f.side * lerp(1.05, 0.3, f.k), v * lerp(1.3, 0.62, q), 4.5 / h); this.depthTo(dt, -0.05, 5); this.tow(dt, G.sway * 0.9, 9);
    if (press < -0.4) this.wrong += dt; f.k = clamp(f.k + (dt * q) / (0.75 * h) - (q < 0.15 ? dt * 0.4 : 0));
    if (f.k >= 1) { this.hurt(G.dmg.cut); this.flip(0.95, 1.9, -f.side); }
    else if (f.t > f.dur) { this.fail(this.wrong > 0.4 ? 3 : 1.8, this.wrong > 0.4, this.wrong > 0.4 ? f.side : 0); } // 顺着它压：船被它抡得原地转个圈
    return 0.36 * press;
  }
  /** 直线狂奔：它往一边蹿出去，尾浪把船顶在外头。往它那边压，船就顺进它身后那道尾流里，越压越正，压着不放也不会过头 */
  private run(dt: number, pull: boolean, speed: number, h: number): number {
    const s = this.s, f = s.fish!, b = s.boat, press = clamp(b.lean * f.side, -1, 1);
    if (f.phase === 'tell') { this.homing(dt, 1.6); this.swim(dt, this.home - f.side * 0.55, speed, 4.5); this.depthTo(dt, -0.35, 5); this.tow(dt, 0.2, 10.5, -f.side * 0.3 * clamp(f.t / f.dur)); if (f.t > f.dur) this.stage('go', 3.3 * h); return 0; }
    const e = smooth(0, 1, f.k), q = Math.max(0, press) * (pull ? 1 : 0.6); this.homing(dt, 1.2); this.swim(dt, this.home + Math.sin(f.t * 1.9 * f.side) * 0.08, speed * 1.5, 2.4); this.depthTo(dt, -0.08, 5); this.tow(dt, 0, 11, -f.side * 0.52 * (1 - e));
    const r = FISH[f.id].rope * 0.28, off = (f.x - b.x) * rx(f.yaw) + (f.z - b.z) * rz(f.yaw); s.wake = { off, r, on: f.k > 0.45 };
    f.k = clamp(f.k + (q > 0.15 ? (dt * q) / (0.95 * h) : -dt * 0.15)); b.surge = Math.max(b.surge, f.k * 0.85); if (press < -0.4) this.wrong += dt;
    if (f.k >= 1) { this.hurt(G.dmg.run); this.emit({ k: 'boost' }); b.surge = 1; this.surf = 0.5; this.rope = FISH[f.id].rope * 0.6; this.jump(3.2); this.flip(0.95, 1.8, this.coin()); }
    else if (f.t > f.dur) this.fail(3.4, this.wrong > 0.7); // 被它的尾浪兜头一浇，颠起来
    return pull && q < 0.15 ? 0.14 : 0;
  }
  /** 跃出水面：到顶闪光时松手，甩它一圈。死拽着不放，它重重砸下来，线一紧、船一颠 */
  private clung = false;
  private jumping(dt: number, pull: boolean, speed: number, h: number) {
    const s = this.s, f = s.fish!, T = 1.35 * Math.sqrt(h); this.homing(dt, 1.4); this.lead(dt, 0.5);
    if (f.phase === 'tell') { this.swim(dt, this.home, speed * 1.1, 3); this.depthTo(dt, -1.1 - f.draw * 0.12, 6); this.tow(dt, G.sway, 10.5); if (f.t > f.dur) { this.stage('go', T); this.throwUp(T, 3 + f.draw * 0.35, 0); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.5, 0.6, 5) }); } return; }
    const k = f.t / T; this.swim(dt, this.home, speed, 2); const down = this.ballistic(dt); this.tow(dt, G.sway, 10.5); const on = k > 0.3 && k < 0.84; if (on && f.flash === 0) this.slowly('leap', 0.5, 0.3); f.flash = on ? 1 - Math.abs(k - 0.57) / 0.3 : 0; if (on) this.clung = pull;
    if (!down) return; f.flash = 0; if (pull && this.clung) { // 闪光时就没松过手，才算松晚了；闪光过了才按下去的不算
      this.hurt(G.dmg.leap); this.emit({ k: 'slam', x: f.x, z: f.z, size: clamp(f.draw * 0.6, 0.8, 5) }); this.fail(2.8, true); } else this.rest();
  }
  /** 往下扎：按住不放、船摆正，跟它拔河。拔出来像瓶塞一样弹上天 */
  private dive(dt: number, pull: boolean, speed: number, h: number): number {
    const s = this.s, f = s.fish!, b = s.boat; this.homing(dt, 1.4); this.lead(dt, 0.4);
    if (f.phase === 'tell') { this.swim(dt, this.home, speed * 0.7, 3); this.depthTo(dt, 0.35, 6); f.pitch = damp(f.pitch, -0.9, 6, dt); this.tow(dt, G.sway, 10); if (f.t > f.dur) { this.stage('go', 4.6 * h); this.emit({ k: 'splash', x: f.x, z: f.z, size: clamp(f.draw * 0.5, 0.6, 4) }); } return 0; }
    this.rope = damp(this.rope, FISH[f.id].rope * 0.72 + 1, 3, dt); this.swim(dt, this.home, 10, 2); const deep = Math.min(4.2 + f.draw * 0.12, Math.max(0.6, this.w.depth(f.x, f.z) - 1)); this.depthTo(dt, -deep * (1 - 0.65 * f.k), 2.4); f.pitch = damp(f.pitch, -0.7, 4, dt); this.tow(dt, G.sway * 0.7, 9.5);
    f.k = clamp(f.k + (pull ? ((dt * this.force) / (1.45 * h)) : -dt * 0.22));
    if (f.k >= 1) { this.hurt(G.dmg.dive); this.emit({ k: 'pop' }); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.7, 1, 6) }); this.jump(3); this.flip(1.4, 4.2 + f.draw * 0.2, this.coin(), 1); }
    else if (f.t > f.dur) this.fail(3.8, f.k < 0.4); // 船头被它拽得一栽，再弹起来
    return pull ? 0.2 : 0;
  }
  /** 做对了：它离水翻跟头，翻的时候闪光 */
  private flip(T: number, h: number, side: number, turns = 2) { const f = this.s.fish!; this.win(T + 0.05); this.throwUp(T, h, turns * side); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.45, 0.5, 4) }); this.slowly(f.act, 0.42, 0.2); }
  private winning(dt: number) { const f = this.s.fish!, k = f.t / f.dur; this.homing(dt, 1.4); this.swim(dt, this.home, FISH[f.id].speed * 0.75, 3); const down = this.ballistic(dt); this.tow(dt, G.sway, 10.5); f.flash = down ? 0 : k > 0.12 && k < 0.88 ? 1 - Math.abs(k - 0.5) / 0.45 : 0; if (down) { const on = f.more > 0; this.hurt(G.dmg.flop); this.rest(); f.daze = on ? 0 : 0.2 + 0.5 * f.stamina; } } // 没甩它，它自己也摔得不轻
  /** 掉头冲船：左右闪开，像斗牛 */
  private charging(dt: number) {
    const s = this.s, f = s.fish!, b = s.boat, p = FISH[f.id], near = 1.3 + f.draw * 0.28, dx = f.x - b.x, dz = f.z - b.z, D = Math.hypot(dx, dz);
    if (f.phase === 'tell') { this.rope = damp(this.rope, p.rope + 8, 4, dt); this.homing(dt, 1.4); this.swim(dt, this.home, p.speed * 1.35, 3); this.depthTo(dt, -0.1, 5); this.tow(dt, G.sway, 9); if (f.t > f.dur) this.stage('go', 4); }
    else if (f.phase === 'go') {
      if (!this.commit || !this.dodge) { this.base = toward(f.x, f.z, b.x + b.vx * 0.12, b.z + b.vz * 0.12); if (D < near + 7.5) this.commit = true; } // 人不闪，它就一直盯着船冲；一闪，它就收不住了
      this.swim(dt, this.base, lerp(4, 10, smooth(0, 0.5, f.t)), 7); this.depthTo(dt, 0.05, 5); if (!this.commit) this.gaze(dt, toward(b.x, b.z, f.x, f.z));
      this.drive(dt, s.ref, G.sway * 1.1, 9, 5); if (this.commit && Math.abs(b.lean) > 0.45) { this.dodge += dt; f.side = -Math.sign(b.lean); }
      const ahead = dx * fx(s.ref) + dz * fz(s.ref); f.k = clamp(this.dodge / 0.2);
      if (this.dodge >= 0.2 && ahead < near * 0.6) { this.hurt(G.dmg.charge * (f.more ? 0.7 : 1)); this.win(f.more ? 1.15 : 1.45); this.from = { ...this.from, x: ahead, y: f.y, z: dx * rx(s.ref) + dz * rz(s.ref) }; if (!f.more) this.slowly('charge', 0.38, 0.3); this.jump(1.6); b.surge = 1; }
      else if (D < near && this.dodge < 0.2) { this.emit({ k: 'ram' }); this.emit({ k: 'miss', id: 'charge', wrong: this.dodge < 0.05 }); this.jump(6.2); b.stun = 0.75; b.spin = f.side * TAU; this.scorch(G.ram); this.breath(0.02); f.yaw = this.lane = this.home = s.ref; f.vx = fx(s.ref) * 14; f.vz = fz(s.ref) * 14; this.hit(0.3, 0.12); f.more = 0; this.rest(); f.daze = 0.6; }
      else if (f.t > f.dur || (this.commit && D > near + 12)) { f.yaw = this.home = this.lane = s.ref; this.rest(); }
    } else { // 它扑了个空，从船边擦过去；线一绷，把它从侧面兜起来、越过船舷抡回船前头。船一直往前开，画面不用跟着掉头
      const k = clamp(f.t / f.dur), e = k * k * (3 - 2 * k), u = 1 - e, w = -f.side || 1, A = this.from.x, S = Math.abs(this.from.z) > 0.6 ? this.from.z : -w * near, R = p.rope * 0.85, ox = f.x, oy = f.y, oz = f.z;
      this.drive(dt, s.ref, 0.45, 12, 4); const ahead = u * u * A + 2 * u * e * -(near + 1.5) + e * e * R, side = u * u * this.from.z + 2 * u * e * (S + Math.sign(S) * (2.5 + f.draw * 0.35)) + e * e * S * 0.25;
      f.x = b.x + fx(s.ref) * ahead + rx(s.ref) * side; f.z = b.z + fz(s.ref) * ahead + rz(s.ref) * side; f.y = lerp(this.from.y, 0, k) + 4 * (2.6 + f.draw * 0.3) * k * (1 - k); this.moved(ox, oy, oz, dt); f.yaw = Math.atan2(-f.vx, -f.vz); f.roll += 5 * dt; this.rope = p.rope; this.lane = this.home = s.ref;
      f.flash = !f.more && k > 0.16 && k < 0.92 ? 1 - Math.abs(k - 0.54) / 0.42 : 0; if (k >= 1) { f.y = -0.1; f.vx = fx(s.ref) * 9; f.vz = fz(s.ref) * 9; f.yaw = s.ref; this.emit({ k: 'splash', x: f.x, z: f.z, size: clamp(f.draw * 0.6, 0.8, 5) }); const on = f.more > 0, big = f.nth > 2; if (!on) this.hurt(G.dmg.flop); this.rest(); f.daze = on ? 0 : big ? 2.2 : 0.5; }
    }
  }
  /** 抡圆：越过头顶甩到另一侧，拍回水面。压着哪边松手，就往哪边抡；那边是岸就换一边 */
  private whip() {
    const s = this.s, f = s.fish!, b = s.boat, a = wrapPi(toward(b.x, b.z, f.x, f.z) - s.ref), R = FISH[f.id].rope * 0.85, D = Math.hypot(f.x - b.x, f.z - b.z), sweet = f.flash > 0.72;
    let to = (Math.abs(b.lean) > 0.35 ? -Math.sign(b.lean) : a > 0.05 ? -1 : a < -0.05 ? 1 : this.coin()) * 0.75; if (!this.wet(to, R) && this.wet(-to, R)) to = -to;
    this.leap = null; this.swing = { t: 0, dur: 0.62 * Math.sqrt(FISH[f.id].heavy), a0: a, a1: to, r: D, r1: R, out: Math.max(0, 4.5 + f.draw * 0.3 - (D + R) / 2), k: sweet ? G.sweet : 1 }; this.from.y = f.y; f.flash = 0; this.relT = -9; if (f.act === 'leap') { s.skill.leap++; this.right++; } this.emit({ k: 'whip', x: f.x, y: f.y, z: f.z, sweet }); this.hit(0.25, sweet ? 0.07 : 0.04); this.jump(2.2);
  }
  /** 船的这个方向、这么远，是不是能落鱼的水面 */
  private wet(k: number, R: number) { const b = this.s.boat, a = this.s.ref + k, x = b.x + fx(a) * R, z = b.z + fz(a) * R; return this.w.depth(x, z) > 1.5 && !this.w.collide(x, z, 0.8); }
  /** 从它此刻所在的地方起步，慢慢抡开、越抡越快，最后狠狠拍下去：起步要是一下子就到了抡圆的半径上，画面里鱼会瞬移 */
  private whirl(dt: number) {
    const s = this.s, f = s.fish!, b = s.boat, q = this.swing!; q.t += dt; const k = clamp(q.t / q.dur), e = k * k * (3 - 2 * k), a = s.ref + lerp(q.a0, q.a1, e); if (!this.wet(q.a1, q.r1)) q.r1 = Math.max(1.5, q.r1 - 16 * dt); // 那头是岸就收短些，别拍到沙滩上
    const r = lerp(q.r, q.r1, e) + q.out * Math.sin(Math.PI * k) ** 2, ox = f.x, oy = f.y, oz = f.z, top = 4.2 + f.draw * 0.5;
    f.x = b.x + fx(a) * r; f.z = b.z + fz(a) * r; f.y = Math.max(0, lerp(this.from.y, 0, e) + top * 5.38 * k * Math.sqrt(k) * (1 - k)); this.moved(ox, oy, oz, dt); f.yaw = Math.atan2(-f.vx, -f.vz); f.pitch = clamp(f.vy * 0.05, -1, 1); f.roll += 9 * dt;
    if (k >= 1) { this.swing = null; f.vx = fx(s.ref) * 9; f.vz = fz(s.ref) * 9; f.y = -0.2; f.yaw = this.home = this.lane; this.veer = 0; this.hurt(G.dmg.whip * q.k); this.emit({ k: 'slam', x: f.x, z: f.z, size: clamp(f.draw * 0.8 * q.k, 1, 6), sweet: q.k > 1 }); this.hit(0.18, 0.05); const on = f.more > 0, big = f.nth > 2 && f.act === 'charge'; this.rest(); f.daze = on ? 0 : big ? 2.2 : 0.2 + 0.7 * f.stamina; }
  }
  /** 位置是算好了直接摆的，速度从位移反推。封个顶：镜头和水花都读它 */
  private moved(ox: number, oy: number, oz: number, dt: number) { const f = this.s.fish!, x = (f.x - ox) / dt, y = (f.y - oy) / dt, z = (f.z - oz) / dt, k = Math.min(1, G.fling / Math.max(1e-6, Math.hypot(x, y, z))); f.vx = x * k; f.vy = y * k; f.vz = z * k; }

  // ───── 它接下来怎么闹 ─────
  /** 从 (x,z) 朝 a 走 d 米，中途和尽头都有水 */
  private clear(x: number, z: number, a: number, d: number, min: number) { return !this.path(x, z, x + fx(a) * d, z + fz(a) * d, min); }
  /** 这一招此刻使不使得开：0 使不开，否则是往哪边。先试 side，不行换一边 */
  private fits(id: ActId, side: number): number {
    const s = this.s, f = s.fish!, b = s.boat, big = FISH[f.id].rope;
    if (id === 'cut') { for (const k of [side, -side]) if (this.clear(f.x, f.z, s.ref - k * 1.2, 12 + big, 1.8) && this.clear(b.x, b.z, s.ref + k * 0.9, big + 3, 1.5)) return k; return 0; }
    if (id === 'charge') { if (!this.clear(b.x, b.z, s.ref, 14 + big, 1.8)) return 0; for (const k of [side, -side]) if (this.clear(b.x, b.z, s.ref + k * 1.1, 11, 1.5)) return k; return 0; }
    if (id === 'run') return [0, 0.16, -0.16].every((k) => this.clear(f.x, f.z, this.home + k, 46, 2)) ? side : 0;
    if (id === 'dive') return this.w.depth(f.x, f.z) > 4.5 && this.clear(f.x, f.z, this.home, 20, 3) ? side : 0;
    return this.clear(f.x, f.z, this.home, 14, 1.8) ? side : 0;
  }
  /** 每种鱼一套招牌连招，照次序来，打完一套歇一口气，插一张乱牌，再来一套：第三回遇见它，就猜得到下一下。这会儿使不开的先等一等，等不来就换下一样 */
  private choose() {
    const f = this.s.fish!, p = FISH[f.id]; if (f.id === 'sardine' && f.stamina < 0.22) { this.gap += 1; return; }
    if (!this.plan.length) { const w = p.wild.filter((x) => x !== this.lastWild || p.wild.length < 2), id = w[this.rng.int(0, w.length - 1)]; this.plan = p.set.map((x, i) => ({ id: x, set: i + 1 })); if (id) { this.plan.push({ id, set: 0 }); this.lastWild = id; } }
    // 连着的几下先都朝同一边；这一招熟了，才一下左一下右
    const q = this.plan[0]!, h = this.lastSide, side = q.set > 1 && p.set[q.set - 2] === q.id ? (this.s.skill[q.id] > 3 ? -h : h) : this.rng.chance(0.65) ? -h : h, k = this.fits(q.id, side);
    if (k) { this.plan.shift(); this.stuck = 0; this.act(q.id, q.id === 'run' ? this.outside(k) : k); f.nth = q.set && p.set.length > 1 ? q.set : 0; f.more = q.set ? p.set.length - q.set : 0; return; }
    if (++this.stuck > 4) { this.stuck = 0; this.plan.shift(); } this.gap = f.t + 0.35;
  }
  /** 画面里鱼在船的哪一侧：右为正，几米 */
  private seenAt() { const f = this.s.fish!, b = this.s.boat, r = this.s.ref; return (f.x - b.x) * rx(r) + (f.z - b.z) * rz(r); }
  /** 追，永远朝着鱼追：画面里它在哪边，就往哪边蹿。差得不多就随它 */
  private outside(k: number): number { const o = this.seenAt(); return Math.abs(o) > 0.7 ? Math.sign(o) : k; }
  /** 线热满：船被掀得打个转，三回跑鱼 */
  private tip() {
    const s = this.s, b = s.boat, f = s.fish!, l = s.line; l.tips++; l.heat = 0; b.stun = 1.15; b.spin = (b.lean > 0 ? -1 : 1) * TAU; this.jump(4.6); this.breath(0.06); this.emit({ k: 'over' }); this.hit(0.4, 0.2); f.flash = 0; if (!this.leap) this.rest();
    if (l.tips >= 3) { l.mode = 'none'; this.leap = null; s.tally.streak = 0; this.emit({ k: 'snap' }); this.to('lost'); }
  }
  /** 老不拉它：它自己蹦起来甩头，把钩吐了 */
  private spit() { const s = this.s, f = s.fish!; s.line.mode = 'reel'; s.line.k = 0; s.tally.streak = 0; f.flash = 0; this.throwUp(1.15, 2.6 + f.draw * 0.35, 1); this.emit({ k: 'spit' }); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.6, 0.6, 5) }); this.hit(0.4, 0.3); this.to('lost'); }

  // ───── 没劲了：按住蓄力，松手甩上天 ─────
  private idle = 0;
  private dizzy(dt: number, hold: boolean) {
    const s = this.s, f = s.fish!, p = FISH[f.id], b = s.boat; this.rope = damp(this.rope, p.rope * 0.78, 2, dt); f.t += dt; this.age += dt;
    // 蓄满停一小会儿，这时松手是满甩；错过就落下去再涨，等下一回
    if (hold) {
      if (this.meter === 'up') { s.charge = Math.min(1, s.charge + dt / 0.75); if (s.charge >= 1) { this.meter = 'top'; this.fullT = s.t; this.tops++; this.emit({ k: 'full' }); } }
      else if (this.meter === 'top') { if (s.t - this.fullT > G.full) this.meter = 'down'; } else if ((s.charge -= dt * 1.5) < 0.6) this.meter = 'up';
      this.idle = 0;
    } else if (!this.released) { this.idle += dt; if (this.idle > 0.3) s.charge = Math.max(0, s.charge - dt * 1.4); this.meter = 'up'; } // 刚松手先不掉：一下一下点的人也攒得起来，点着点着就甩出去了
    const full = this.meter === 'top'; b.surge = damp(b.surge, s.charge, 7, dt); this.lead(dt, 0.4); this.homing(dt, 2); this.swim(dt, this.home, 8.5 + 4.5 * s.charge, 2); f.roll += Math.sin(s.t * 7) * 0.03; const skip = Math.abs(Math.sin(s.t * (5 + 5 * s.charge))) * 0.5 * s.charge * Math.min(1, f.draw / 2 + 0.4); this.depthTo(dt, skip, 16); this.tow(dt, G.sway * 0.8, 9.5);
    s.line.tension = damp(s.line.tension, 0.35 + 0.8 * s.charge, 8, dt); s.line.heat = Math.max(0, s.line.heat - dt * 0.6); f.flash = full ? 0.6 + 0.4 * Math.sin(s.t * 18) : s.charge * 0.35;
    if (this.released && s.charge > 0.22) this.toss(full); else if ((this.tops > 1 && s.t - this.fullT > G.full) || s.pt > 5) this.toss(false, 0.8); // 死按着不松、或者干看着不动，人自己也会甩出去：只是没满甩那么高
  }
  /** 一条直路上有几处过不去：水浅、有礁石、出了海域。尽头算得重 */
  private path(ax: number, az: number, bx: number, bz: number, min: number): number { let c = 0; for (let i = 1; i <= 6; i++) { const u = i / 6, x = lerp(ax, bx, u), z = lerp(az, bz, u); if (this.w.depth(x, z) < min || Math.hypot(x, z) > this.w.radius * 0.95 || this.w.collide(x, z, 2)) c += i === 6 ? 4 : 1; } return c; }
  /** 落点：沿船的去向 run 米、偏开 off 米。那儿是岸或去不成，就换一边、收近、拐个弯 */
  private spot(run: number, off: number): { a: number; x: number; z: number } {
    const b = this.s.boat, r0 = wrapPi(this.s.ref + clamp(wrapPi(this.head - this.s.ref), -0.2, 0.2)); let best = Infinity, a = r0, x = b.x, z = b.z;
    for (const [da, kr, ko] of SPOTS) { const q = r0 + da, ux = b.x + fx(q) * run * kr + rx(q) * off * ko, uz = b.z + fz(q) * run * kr + rz(q) * off * ko, c = this.path(b.x, b.z, ux, uz, 2.2); if (c < best) { best = c; a = q; x = ux; z = uz; } if (!c) break; }
    return { a: wrapPi(a), x, z };
  }
  /** 这一回蓄满过几次 */ private tops = 0;
  private toss(perfect: boolean, charge = this.s.charge) {
    const s = this.s, f = s.fish!, b = s.boat, p = FISH[f.id], T = s.tally, power = perfect ? 1 : 0.55 + 0.33 * charge, over = f.id === 'whaleshark'; this.hot = perfect ? this.hot + 1 : 0; if (perfect) T.full++;
    const dur = p.air * (0.72 + 0.28 * power) * (perfect ? 1.1 : 1), h = p.high * (0.6 + 0.4 * power) * (perfect ? 1.15 + 0.07 * Math.min(4, this.hot - 1) : 1), v = over ? 12 : 11, up: FishId | null = f.id === 'sardine' ? 'mahi' : f.id === 'mahi' || f.id === 'mako' ? 'whaleshark' : null;
    // 开场第一条沙丁稳稳送到手里，第二条准被抢；之后两三条里来一次
    this.gift = f.id === 'sardine' && T.fish === 0; this.sealed = -1; this.parked = false;
    const sure = f.id === 'sardine' && T.fish > 0 && !this.robbed && s.chain === 1, can = !!up && T.fish >= (f.id === 'sardine' ? 1 : 2) && (up !== 'whaleshark' || this.calms - this.lastBig >= 2), steal = sure || (can && this.due <= 0 && (s.chain > 1 || this.busy > G.bout * G.late)); if (sure) this.robbed = true; if (steal) this.due = this.rng.int(1, 2); else if (can) this.due--;
    // 偏开一点，让人把船开过去接；压着哪边松手就往哪边落。有大鱼等着时偏得更远，不去接就归它
    const way = Math.abs(b.lean) > 0.35 ? Math.sign(b.lean) : this.coin(), off = way * (over ? 11 : f.id === 'sardine' ? (steal ? 5.2 : this.gift ? 1.2 : this.rng.range(0.5, 2.6)) : steal ? 5.8 : this.rng.range(3.6, 5.6)), q = this.spot(over ? v * dur + 4 : v * dur, off);
    this.miss = off; this.airRef = q.a; this.from = { x: f.x, y: Math.max(0, f.y), z: f.z, bx: (f.x - b.x) * fx(q.a) + (f.z - b.z) * fz(q.a), bz: (f.x - b.x) * rx(q.a) + (f.z - b.z) * rz(q.a) }; this.abeam = Math.sign((q.x - b.x) * rx(q.a) + (q.z - b.z) * rz(q.a)) * 11; this.high0 = T.high; T.high = Math.max(T.high, h); s.line.mode = 'loose'; f.daze = 0; f.flash = 0; f.act = 'swim'; s.charge = 0; b.surge = 1; this.jump(2.6);
    s.air = { t: 0, dur, h, lx: q.x, lz: q.z, off, r: G.reach[f.id], bounce: 0, power, full: perfect, steal: steal ? { id: up!, k: 0, x: q.x, y: -2.4, z: q.z, yaw: s.ref + 2, pitch: 0, go: false, sure, draw: this.rng.range(FISH[up!].len[0], FISH[up!].len[1]) * FISH[up!].big, dip: 0 } : null, over };
    this.emit({ k: 'toss', power, full: perfect, id: f.id }); this.emit({ k: 'leave', x: f.x, z: f.z, size: clamp(f.draw * 0.9, 1.2, 7) }); this.hit(0.12, perfect || over || steal ? 0.1 : 0.04); this.to('air');
  }

  // ───── 天上 ─────
  private air(dt: number) {
    const s = this.s, a = s.air!, f = s.fish!, b = s.boat, o = a.t; a.t += dt; const k = clamp(a.t / a.dur), k0 = o / a.dur, left = Math.max(0.05, a.dur - a.t), ox = f.x, oy = f.y, oz = f.z, c = this.from;
    { const q = this.sealed >= 0 || a.bounce === 2 ? 7 : this.gift && k > 0.4 ? 3 : 0; if (q) { a.lx = damp(a.lx, b.x + b.vx * left, q, dt); a.lz = damp(a.lz, b.z + b.vz * left, q, dt); } } // 稳进圈里的、最后一弹、开场头一条：直奔船上来，不丢鱼
    if (a.over) this.arch(k); else { f.x = lerp(c.x, a.lx, k); f.z = lerp(c.z, a.lz, k); }
    f.y = lerp(c.y, 0, k) + 4 * a.h * k * (1 - k); this.moved(ox, oy, oz, dt); const sp = f.id === 'sardine' ? 1.6 : a.full ? 1.5 : 1; f.roll += (a.over ? TAU / a.dur : sp * 3.2) * dt; f.yaw = a.over ? wrapPi(f.yaw + wrapPi(this.airRef - f.yaw) * (1 - Math.exp(-3 * dt))) : wrapPi(f.yaw + sp * 1.7 * dt); f.pitch = a.over ? lerp(0.7, -0.6, k) : Math.sin(a.t * 3.1) * 0.8;
    b.surge = damp(b.surge, 0.25, 2, dt); s.line.tension = damp(s.line.tension, 0, 12, dt); s.line.heat = Math.max(0, s.line.heat - dt);
    if (!a.bounce && k0 < 0.5 && k >= 0.5) { this.emit({ k: 'apex' }); if (!a.steal) this.unhook(); }
    { const e = wrapPi(this.airRef - s.ref), top = Math.abs(e) > 0.6 ? 0.8 : 0.6; this.turnV = damp(this.turnV, clamp(e * 2.5, -top, top), 6, dt); s.ref = wrapPi(s.ref + this.turnV * dt); } this.course = s.ref; const dx = a.lx - b.x, dz = a.lz - b.z, along = dx * fx(s.ref) + dz * fz(s.ref); a.off = dx * rx(s.ref) + dz * rz(s.ref); this.miss = dx * rx(this.airRef) + dz * rz(this.airRef);
    if (a.over) { if (k0 < 0.44 && k >= 0.44) this.emit({ k: 'overhead' }); this.drive(dt, s.ref, 0.5, 12, 3); if (k >= 1) { this.emit({ k: 'slam', x: f.x, z: f.z, size: 9 }); this.emit({ k: 'wave' }); this.swell = { x: f.x, z: f.z, t: s.t }; this.grab(a.full ? 'perfect' : 'good'); } return; }
    // 油门自己配合着落点，人只管左右：压过去船就横着切，快到圈心自己收住；过了圈心还压着，也只慢慢往外蹭，按着箭头不放的人照样接得到，只是没那么稳；手不碰就一点不挪。站进圈里以后船被轻轻吸向圈心
    const go = clamp(along / left, 5.5, 22), out = b.lean * a.off < 0, room = out ? (Math.abs(a.off) < a.r ? G.drift : 2.5) : Math.abs(a.off) * G.settle + 0.8, side = clamp(b.lean * G.strafe, -room, room); this.drive(dt, s.ref - Math.atan2(side, go), 0, Math.hypot(go, side), 6);
    if (left < 0.7 && Math.abs(a.off) < a.r && !a.steal?.go) { const q = (a.off / left) * 0.5 * dt; b.x += rx(s.ref) * q; b.z += rz(s.ref) * q; }
    if (a.steal && this.prowl(dt, k)) return;
    // 眼看就落进手里了：这时候脱钩，鱼自己掉下来那一段没有线
    if (this.sealed < 0 && left < 0.32 && Math.abs(a.off) < a.r && Math.abs(along - b.speed * left) < 4 && !a.steal?.go) { this.sealed = Math.abs(a.off); if (s.line.mode === 'loose') this.unhook(); }
    if (k < 1) return; const miss = this.sealed < 0 ? Math.abs(a.off) : this.sealed, near = this.sealed >= 0 || (miss < a.r && Math.abs(along) < 5);
    if (near || a.bounce === 2) this.grab(a.bounce ? (a.bounce === 1 && miss < a.r * 0.4 ? 'good' : 'ok') : miss < a.r * (this.gift ? 0.9 : 0.4) ? 'perfect' : miss < a.r * 0.75 ? 'good' : 'ok');
    else { // 没接到：在水面弹起来，往船这边凑，再给两回
      this.emit({ k: 'bounce', x: f.x, z: f.z }); if (!a.steal && s.line.mode === 'loose') this.unhook(); const d = Math.max(0.95, a.dur * 0.62), q = this.spot(11 * d, (Math.sign(a.off) || 1) * Math.min(miss * 0.45, 3.2)); this.airRef = q.a; Object.assign(c, { x: f.x, y: 0, z: f.z }); a.t = 0; a.dur = d; a.h *= 0.45; a.lx = q.x; a.lz = q.z; a.bounce++; a.r += 0.5; this.sealed = -1;
    }
  }
  /** 巨物的弧线，跟着船算：不管人怎么打方向，飞到一半它正好在船的头顶上，最后落在船侧前方，砸不着人。身子顺着船的去向慢慢滚一整圈，侧面看得全 */
  private arch(k: number) {
    const f = this.s.fish!, a = this.s.air!, b = this.s.boat, c = this.from, r = this.airRef, p = (1 - k) * (1 - 2 * k), q = k * (2 * k - 1), F = c.bx * p + 6 * q, S = c.bz * p + this.abeam * q;
    f.x = b.x + fx(r) * F + rx(r) * S; f.z = b.z + fz(r) * F + rz(r) * S; const go = 12 * a.dur * (1 - k) + 6; a.lx = b.x + fx(r) * go + rx(r) * this.abeam; a.lz = b.z + fz(r) * go + rz(r) * this.abeam;
  }
  /** 大影子在落点下面绕圈；没人去接，或者躲不掉的那次，它就蹿起来在半空一口吞掉。返回真表示已经换了鱼 */
  private prowl(dt: number, k: number): boolean {
    const s = this.s, a = s.air!, q = a.steal!, f = s.fish!, b = s.boat;
    if (!q.go) {
      const was = q.k, c = s.t * 1.8, r = 1.2 + q.draw * 0.3, x = a.lx + Math.cos(c) * r, z = a.lz + Math.sin(c) * r; q.k = a.bounce ? 1 : smooth(0.2, 0.55, k); if (was === 0 && q.k > 0) this.emit({ k: 'shade' });
      q.x = a.bounce ? damp(q.x, x, 5, dt) : x; q.z = a.bounce ? damp(q.z, z, 5, dt) : z; q.y = lerp(-3.2, -1.1, q.k); q.yaw = -c; q.pitch = 0; q.dip = damp(q.dip, (0.9 + q.draw * 0.2) * smooth(q.draw * 0.5 + 6, q.draw * 0.5 + 1, Math.hypot(b.x - q.x, b.z - q.z)), 5, dt);
      if (this.sealed < 0 && (a.bounce ? k > 0.3 : k > (q.sure ? 0.68 : 0.74) && (q.sure || Math.abs(a.off) > a.r * 1.35))) { this.lungeD = (a.bounce ? 0.32 : 0.16) * a.dur; this.lunge(); }
      return false;
    }
    const u = clamp((a.t - this.lungeT) / this.lungeD), l = this.lungeAt; q.x = lerp(l.x, f.x, u); q.z = lerp(l.z, f.z, u); q.y = lerp(l.y, f.y, Math.sin(u * Math.PI * 0.5)); q.yaw = toward(l.x, l.z, f.x, f.z); q.pitch = lerp(1.25, 0.5, u); if (u < 1) return false;
    const id = q.id, y = f.y; s.chain++; s.tally.chain = Math.max(s.tally.chain, s.chain); this.bite(id, f.x, f.z, q.sure ? 0.55 : 0.9, y, q.draw / FISH[id].big); this.emit({ k: 'steal', id, chain: s.chain }); return true;
  }
  private lungeAt = { x: 0, y: 0, z: 0 };
  private lunge() { const a = this.s.air!, q = a.steal!; q.go = true; q.k = 1; this.lungeT = a.t; this.lungeAt = { x: q.x, y: q.y, z: q.z }; this.emit({ k: 'lunge', id: q.id, x: q.x, z: q.z }); this.emit({ k: 'leave', x: q.x, z: q.z, size: clamp(q.draw * 0.6, 1, 6) }); this.hit(0.3, 0.45); }
  private unhook() { const l = this.s.line; this.emit({ k: 'unhook' }); l.mode = 'reel'; l.k = 0; }
  private grab(grade: Grade) {
    const s = this.s, f = s.fish!, a = s.air!, p = FISH[f.id], T = s.tally, n = 1 + f.mates, snatch = !!a.steal && !a.steal.go; T.streak = a.bounce ? 0 : T.streak + 1; if (snatch) T.snatch++;
    const score = Math.round(p.score * n * (0.6 + (0.4 * f.len) / p.len[1]) * (grade === 'perfect' ? 1.5 : grade === 'good' ? 1.2 : 1) * (1 + 0.5 * (s.chain - 1)) * (a.full ? 1.2 : 1) * (1 + 0.06 * Math.min(10, this.right)) * (snatch ? 1.6 : 1) * (1 + 0.1 * Math.min(10, Math.max(0, T.streak - 1)))), old = T.best[f.id] ?? 0, record = old > 0 && f.len > old ? 'len' : this.high0 > 0 && a.h > this.high0 + 0.05 ? 'high' : null;
    s.caught = { id: f.id, len: f.len, n, grade, score, h: a.h, chain: s.chain, snatch, record }; T.fish++; T.score += score; T.best[f.id] = Math.max(old, f.len); if (s.line.mode === 'loose') this.unhook(); this.emit({ k: 'catch', grade, id: f.id }); this.hit(a.over ? 0.5 : 0.12, a.over ? 0.5 : snatch || grade === 'perfect' ? 0.12 : 0.05); if (!a.over) s.boat.vy = 0; this.to('caught');
    // 虎口夺食：大鱼晚了一口，从船侧前方蹿出来咬了个空，记下这笔账，下一群里还有它
    if (snatch) { const q = a.steal!; this.emit({ k: 'snatch', id: q.id }); this.grudge = q.id; this.dodged(); }
  }
  /** 扑空的那条：它正在船底下绕圈，先贴着水面从船侧游出去，再蹿起来咬个空，一头扎回水里。每一步都接着上一步走，不许换地方 */
  private miss2 = { t: 0, x: 0, z: 0, yaw: 0, side: 1, up: false, down: false, dry: false };
  private dodged() {
    const s = this.s, q = s.air!.steal!, b = s.boat, h = this.head, dx = q.x - b.x, dz = q.z - b.z, m = this.miss2; Object.assign(m, { t: 0, x: dx * rx(h) + dz * rz(h), z: dx * fx(h) + dz * fz(h), yaw: wrapPi(q.yaw - h), up: false, down: false, dry: false }); m.side = m.x < 0 ? -1 : 1;
    // 哪边水深就从哪边走，先挑它本来就在的那边；两边都浅，就在原地沉下去
    const deep = (e: number) => [0, 0.7, 1].every((k) => { const o = b.speed * (0.5 + 1.3 * k), n = lerp(4 + q.draw * 0.35, -1, k) + o, w = e * (5 + q.draw * 0.4); return this.w.depth(b.x + fx(h) * n + rx(h) * w, b.z + fz(h) * n + rz(h) * w) >= 0.8; }); if (!deep(m.side)) { if (deep(-m.side)) m.side *= -1; else m.dry = true; }
  }
  private whiff(dt: number) {
    const s = this.s, a = s.air!, q = a.steal!, b = s.boat, m = this.miss2, h = this.head, IN = 0.5, T = 1.25; m.t += dt;
    if (m.dry) { q.x += b.vx * 0.5 * dt; q.z += b.vz * 0.5 * dt; q.k -= 2.2 * dt; if (q.k <= 0) a.steal = null; return; }
    const side = m.side * (5 + q.draw * 0.4), front = 4 + q.draw * 0.35, w = clamp(m.t / IN), e = w * w * (3 - 2 * w), u = Math.max(0, (m.t - IN) / T), across = lerp(m.x, side, e), ahead = w < 1 ? lerp(m.z, front, e) : lerp(front, -1, u);
    q.x = b.x + fx(h) * ahead + rx(h) * across; q.z = b.z + fz(h) * ahead + rz(h) * across; q.yaw = wrapPi(h + m.yaw + wrapPi(-m.side * 0.3 - m.yaw) * e); const top = 3 + q.draw * 0.3;
    q.dip = damp(q.dip, w < 0.6 ? 0.9 + q.draw * 0.2 : 0, w < 0.6 ? 5 : 9, dt); if (w < 1) { q.k = 1; q.y = -1.1; q.pitch = 0; return; }
    if (!m.up) { m.up = true; this.lunge(); } q.y = lerp(-1.1, -0.6, u) + top * 4 * u * (1 - u); q.pitch = Math.atan2(top * 4 * (1 - 2 * u), 4.6) * 0.95;
    if (!m.down && u > 0.6 && q.y < 0.4) { m.down = true; this.emit({ k: 'slam', x: q.x, z: q.z, size: clamp(q.draw * 0.7, 1, 6) }); }
    if (q.y < -0.5 * q.draw || u > 1.4) a.steal = null; // 整条都没进水里了才收走
  }
  private held(dt: number, hold: boolean) {
    const s = this.s, b = s.boat, f = s.fish!, over = !!s.air?.over; this.clearShades(); b.surge = damp(b.surge, this.surf > 0 ? 1 : 0, 2, dt); this.turnV = damp(this.turnV, clamp(this.shy * 1.5, -0.7, 0.7) - b.lean * 0.4, 5, dt); s.ref = wrapPi(s.ref + this.turnV * dt); this.course = s.ref; this.drive(dt, s.ref, 0.42, this.swell ? 8 : G.cruise, 2.5); if (this.swell) this.lift(); if (s.air?.steal) this.whiff(dt); if (!over) { f.x = b.x; f.z = b.z; f.y = 1.8; } else { if (f.y > -9) f.y -= dt * 5; if (this.surf > 0.3 && b.hop <= 0) this.jump(1.6 + 1.2 * this.surf); } // 骑着它掀起的浪，一颠一颠冲出去
    if (s.air?.steal && s.pt < 3) return; // 扑空那条还没落回水里：等它演完
    if (s.pt > (over ? 3.4 : 2) || (this.eager && !hold && s.pt > (over ? 2.6 : 1.1))) { const long = this.busy >= G.bout || over || s.tally.fish === 2; s.fish = null; s.air = null; s.caught = null; s.chain = 1; this.spawnT = 0; this.emit({ k: 'done' }); this.to('cruise'); if (long) this.calmDown(); }
  }
  /** 浪圈一路推过来，推到船底才把船托起来往前冲。快慢与画面里那圈浪是同一个数 */
  private lift() {
    const s = this.s, b = s.boat, q = this.swell!, t = s.t - q.t; if (Math.hypot(b.x - q.x, b.z - q.z) > 1.05 + G.wave * t + 0.9 && t < 1.8) return;
    this.swell = null; this.surf = 2.2; b.surge = 1; this.jump(8.5); this.emit({ k: 'boost' });
  }
  private gone(dt: number) {
    const s = this.s, f = s.fish; if (f) { this.homing(dt, 1.6); this.swim(dt, this.home, 19, 3); if (this.ballistic(dt)) this.depthTo(dt, -3, 1.2); } s.line.tension = damp(s.line.tension, 0, 8, dt); s.line.heat = Math.max(0, s.line.heat - dt); s.ref = wrapPi(s.ref + clamp(this.shy * 2, -1, 1) * dt); this.course = s.ref; this.drive(dt, s.ref, 0.5, G.cruise, 2); this.clearShades();
    if (s.pt > 2.1) { s.fish = null; this.leap = null; s.line.tips = 0; s.line.heat = 0; s.chain = 1; this.spawnT = 0; this.to('cruise'); /* 跑了鱼不静：让他马上报仇 */ }
  }

  // ───── 看路 ─────
  /** 每帧看一次就够：船前头要不要让开，鱼前头要不要拐弯 */
  private look(dt: number) {
    const s = this.s, b = s.boat, f = s.fish, a = s.phase === 'air' ? s.air : null, far = clamp(b.speed * (a ? Math.min(1.15, a.dur - a.t + 0.2) : 1.15), a ? 5 : 9, 24), e = wrapPi(this.safe(b.x, b.z, this.aimed, a ? 1.4 : 1.8, far, this.shy) - this.aimed); this.shy = damp(this.shy, clamp(e, -2.2, 2.2), 9, dt);
    if (f && s.phase !== 'air' && s.phase !== 'caught') this.veer = wrapPi(this.safe(f.x, f.z, this.home, 3, s.phase === 'dizzy' || f.act === 'run' ? 55 : 34, this.veer) - this.home);
  }
  /** 从 (x,z) 往 want 走，前头水浅就偏开。lean 是上一回偏的方向：两边差不多时不来回改主意 */
  private safe(x: number, z: number, want: number, min: number, far: number, lean = 0): number {
    if (!this.cost(x, z, want, min, far)) return want; let best = want, bc = Infinity;
    for (let i = -9; i <= 9; i++) { const a = want + i * 0.33, c = this.cost(x, z, a, min, far) * 2 + Math.abs(i) * 0.12 - (i * lean > 0 ? 0.4 : 0); if (c < bc) { bc = c; best = a; } }
    return wrapPi(best);
  }
  private cost(x: number, z: number, a: number, min: number, far: number): number { return 3 * this.block(x + fx(a) * far * 0.14, z + fz(a) * far * 0.14, min) + 3 * this.block(x + fx(a) * far * 0.32, z + fz(a) * far * 0.32, min) + 2 * this.block(x + fx(a) * far * 0.62, z + fz(a) * far * 0.62, min) + this.block(x + fx(a) * far, z + fz(a) * far, min); }
  private block(x: number, z: number, min: number): number { const d = this.w.depth(x, z); return (d < min ? 1 + (min - d) * 0.2 : 0) + (Math.hypot(x, z) > this.w.radius * 0.92 ? 1.5 : 0) + (this.w.collide(x, z, 2) ? 1.5 : 0); }

  /** 此刻的正解。规矩只有三条：要推的时候给一个从头到尾不变的方向；拉扯时一直按着；鱼闪光就松手 */
  private parked = false;
  private wants() {
    const s = this.s, w = s.want, f = s.fish, b = s.boat; s.swing = !!this.swing && s.phase === 'fight'; w.steer = null; w.hold = null; w.whip = false;
    if (s.phase === 'cruise' && s.calm > 0) { this.aim = null; this.onAim = false; s.cast.aim = -1; } // 静着：不指路，不催
    else if (s.phase === 'cruise') { // 往最近的鱼影开，亮了就按
      let bd = 1e9, to = null as Shade | null; s.shades.forEach((q, i) => { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz) - (i === s.cast.lock ? 99 : q === this.aim ? 12 : 0); if (q.away || q.k < 0.3 || dx * fx(this.course) + dz * fz(this.course) < 4 || d > bd) return; bd = d; to = q; });
      if (to !== this.aim) { this.aim = to; this.onAim = false; } if (this.aim) { const q = this.aim, e = wrapPi(toward(b.x, b.z, q.x, q.z) - this.course); this.onAim = Math.abs(e) < (this.onAim ? 0.45 : 0.12); w.steer = this.onAim ? 0 : e > 0 ? -1 : 1; } s.cast.aim = this.aim ? s.shades.indexOf(this.aim) : -1; if (s.cast.lock >= 0) w.hold = true;
    } else if (s.phase === 'hook') w.hold = true;
    else if (s.phase === 'fight' && f) {
      w.hold = true; if (this.swing) return; if (f.flash > 0.12) { w.whip = true; w.hold = false; return; } if (f.phase === 'win' || b.stun > 0) return;
      if (f.act === 'cut') w.steer = -f.side as -1 | 1; else if (f.act === 'run') w.steer = f.side as -1 | 1; else if (f.act === 'charge') { const a = this.seenAt(), r = s.ref, n = a + ((f.vx - b.vx) * rx(r) + (f.vz - b.vz) * rz(r)) * 0.45, o = Math.abs(a) > 1.2 ? a : n; /* 差不多正对着时，看它马上要到哪一侧 */ this.flee ||= Math.abs(o) > 0.9 ? -Math.sign(o) : Math.abs(b.lean) > 0.3 ? Math.sign(b.lean) : -f.side || 1; w.steer = this.flee as -1 | 1; } // 躲，永远背着鱼躲：画面里它在左前方就往右。正对着船头时，他正推着哪边就说哪边。说了就不改口
    } else if (s.phase === 'dizzy') { w.whip = this.meter === 'top'; w.hold = !w.whip; }
    else if (s.phase === 'air' && s.air && !s.air.over && !s.air.steal?.sure) { const o = this.miss; this.parked = Math.abs(o) < s.air.r * (this.parked ? 0.92 : 0.66); w.steer = this.parked ? 0 : o > 0 ? 1 : -1; } // 站进圈里就别再指来指去，真冲出去了才指回来。躲不掉的那次不指路，免得照做了还被抢
  }
}
export type { Shade };
