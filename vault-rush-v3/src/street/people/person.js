// 街上的一个人：站在哪、在干什么、正往哪走。只算位置和姿势，画在 doll.js，谁来上岗在 folk.js。
// 别人能叫的：act(名, 秒) 临时做个动作 · walk(去哪) 走过去 · face(x, z) 转过去 · carry(东西) 抱着 · home() 回自己的岗位。都还 Promise，靠 update 推进，不用计时器
import { damp, clamp, wrapAngle } from '../../core/util.js';
import { STAND } from '../../data/tune/neighbours.js';
import { NODES } from '../../data/town.js';
import { ACTS, I, N, WALKABLE, pose } from './acts.js';
import { Track, turnTo } from './paths.js';
import { grip } from './grip.js';

const TAU = Math.PI * 2, hyp = Math.hypot, P = { x: 0, z: 0, i: 0 };
let serial = 0;

export class Person {
  /** e 是 data/cast.js 排出来的一条；key 外形键；spec 高矮胖瘦 */
  constructor(folk, e, key, spec) {
    this.folk = folk; this.key = key; this.spec = spec; this.id = e.id; this.i = this.slot = -1; this.gone = false; this.item = this.hands = null;
    // 漫步、驻足和上岗只改值，切换时不用临时给某几个人加字段。
    this.x = this.y = this.z = this.yaw = this.sp = this.v = this.ph = this.s0 = this.pop = this.talk = this.talkT = this.hush = this.eyeLeft = 0; this.s = 1;
    this.next = 0; this.stopAct = this.stopYaw = this.doing = null; this.seed = serial++; this.t = this.seed * 1.37 % 9; this.at = 0; this.blink = 1 + this.seed % 4;
    this.cur = new Float32Array(N); this.T = new Float32Array(N); this.g = { ph: 0, sp: 0, t: 0, blink: 1, talk: 0 }; this.pos = { x: 0, y: 0, z: 0, yaw: 0, s: 1 }; this.eye = 0; this.eyeT = null; this.shy = null; this.hi = false; this.go = null; this.temp = null; this.own = null; this.turn = null; this.nap = 0; this.assign(e); this.put();
  }
  get who() { return this.e.who; } get named() { return !this.id.startsWith('walk') && this.e.who !== 'any'; }
  /** 换岗位 */
  assign(e) {
    if (this.spec.frame && !e.loop && Number.isFinite(e.x)) {
      const shift = STAND[e.act];
      if (e.act === 'drum' || e.act === 'tell') e = { ...e, x: e.x + shift[0], z: e.z + shift[1] };
      if (this.id === 'bean' && e.seat) e = { ...e, x: e.x + Math.sin(e.yaw) * STAND.step, z: e.z + Math.cos(e.yaw) * STAND.step };
    }
    if (e.act === 'tell' && this.key.endsWith('#erhu')) e = { ...e, act: 'erhu' };
    this.e = e; this.stop = null; this.loop = null; this.leg = 0; this.name = e.act; }
  /** 沿着走的圈，folk 算好路给进来。from 0..1 从哪一截开始 */
  follow(loop, from = 0) { this.loop = loop; this.s0 = from * loop.track.len; this.next = 0; const S = loop.stops; while (this.next < S.length && S[this.next] < this.s0) this.next++; this.nap = 0; }
  /** 站在岗位上根有多高：楼上、床上写死；坐着的 = 座面高 − 坐下以后屁股离脚底多高；其余踩在地上（猫座的石阶也算地） */
  get base() { const e = this.e; return (e.y || (e.seat ? 0 : this.folk.floor(e.x ?? this.x, e.z ?? this.z))) + (e.seat ? e.seat - (this.spec.seat ?? .445) * this.spec.scale : 0); }
  /** 直接放到岗位上，什么都不演 */
  put() {
    this.ride = this.hands = null; this.done(); const e = this.e; this.temp = null; this.s = 1; this.hush = 0; this.sp = this.v = 0; this.own = null; this.eyeT = null; this.name = e.act; this.stop = null; this.leg = 0;
    if (this.loop) { const q = this.loop.track.at(this.s0, P); this.x = q.x; this.z = q.z; this.yaw = this.loop.track.yaw(this.s0); this.y = 0; } else { this.x = e.x ?? 0; this.z = e.z ?? 0; this.yaw = e.yaw || 0; this.y = this.base; } this.home0 = true; this.turn = null; this.nap = 0; this.carry(null); pose(this.name, this.t, this.cur, this.spec.frame); return this;
  }

  // ---------------------------------------------------------------- 别人叫他做事
  /** 临时换个动作。secs 不写：动作自己有多长就多长，没有就一直做到 rest() */
  act(name, secs = ACTS[name]?.once ?? null) { this.temp?.ok?.(); this.at = 0; if (!name) { this.temp = null; return Promise.resolve(); } return new Promise((ok) => { this.temp = { name, left: secs ?? Infinity, ok }; if (secs === null) ok(); }); }
  rest() { this.temp?.ok?.(); this.temp = null; return this; }
  /** 走到 to（节点名或 [x, z]）。speed 米/秒；act 走着时上身什么样；yaw 到了朝哪 */
  walk(to, { speed = 1.6, act = null, yaw = null, pts = null } = {}) {
    this.done(); const b = typeof to === 'string' ? NODES[to] : to, way = pts || this.folk.paths.route([this.x, this.z], b) || [[this.x, this.z], b], track = new Track(way); this.home0 = false; this.own = act; this.turn = null;
    return new Promise((ok) => { this.go = { track, s: 0, speed, yaw, ok }; if (track.len < .05) this.arrive(); });
  }
  arrive() { const g = this.go; if (!g) return; if (g.yaw !== null) this.turn = g.yaw; this.go = null; this.own = null; g.ok(true); }
  /** 手头的走路算走完（不挪位置） */
  done() { const g = this.go; this.go = null; this.own = null; g?.ok(false); }
  face(x, z) { this.turn = Math.atan2(x - this.x, z - this.z); this.home0 = false; return this; }
  /** 眼睛看着一点；null 不看了 */
  look(p) { this.eyeT = p; return this; }
  /** 抱着一样东西（Object3D）：跟着两只手走；null 放下 */
  carry(obj, { up = -.12, out = .1, act = 'hold' } = {}) { if (this.item) this.folk.group.remove(this.item.obj); this.item = obj ? { obj, up, out } : null; if (obj) { this.folk.group.add(obj); this.act(act); } else if (this.temp?.name === 'hold') this.rest(); return this; }
  /** 两只手各握住世界里的一个点（{x,y,z}，跟着它动）；都不给就松手 */
  hold(L = null, R = null) { this.hands = L || R ? grip(L, R) : null; return this; }
  /** 走回岗位接着干 */
  async home(speed = 1.5) {
    this.hands = null; this.rest(); const e = this.e, l = this.loop; let to = [e.x, e.z]; if (l) { let best = 1e9; for (let s = 0; s < l.track.len; s += .5) { const q = l.track.at(s, P), d = hyp(q.x - this.x, q.z - this.z); if (d < best) { best = d; this.s0 = s; to = [q.x, q.z]; } } }
    if (e.y || !Number.isFinite(to[0])) { this.put(); return; } const ok = await this.walk(to, { speed, yaw: l ? null : e.yaw || 0 }); if (ok) { if (l) this.follow(l, this.s0 / l.track.len); this.home0 = true; this.y = this.loop ? 0 : this.base; }
  }
  /** 说话的样子：嘴动多久 */
  speak(secs) { this.talkT = secs; }

  // 只有到站时才要建回调，平时迈步不用留着这一帧的上下文。
  _next(e) {
    this.nap = 0; this.leg = (this.leg + 1) % e.stops.length; const q = e.stops[this.leg];
    this.walk([q[0], q[1]], { speed: e.walk || 1.4, act: e.act, yaw: q[2] }).then((ok) => { if (ok) this.home0 = true; });
  }
  // ---------------------------------------------------------------- 每帧
  step(dt) {
    this.t += dt; this.at += dt; let want = 0, yaw = null, name = this.name; const e = this.e, g = this.go;
    if (this.temp) { this.temp.left -= dt; if (this.temp.left <= 0) { const q = this.temp; this.temp = null; this.at = 0; q.ok(); } }
    if (g) {
      const left = g.track.len - g.s; want = Math.min(g.speed, .35 + left * 3); g.s += this.v * dt; const q = g.track.at(g.s, P); this.x = q.x; this.z = q.z; yaw = g.track.yaw(Math.min(g.s + .15, g.track.len)); this.y = damp(this.y, this.folk.floor(this.x, this.z), 14, dt); name = this.own || (WALKABLE.has(this.name) ? this.name : 'walk'); if (left < .06) { this.v = 0; this.arrive(); }
    } else if (this.home0 && this.loop) {
      if (this.nap > 0) { this.nap -= dt; name = this.stopAct; yaw = this.stopYaw; } else {
        const l = this.loop; want = (e.walk || 1.2) * this.folk.pace(this); this.s0 += this.v * dt; const S = l.stops, q = l.track.at(this.s0, P); this.x = q.x; this.z = q.z; yaw = l.track.yaw(this.s0 + .1); if (this.s0 >= l.track.len) { this.s0 -= l.track.len; this.next = 0; }
        if (this.next < S.length && this.s0 >= S[this.next]) { if (this.folk.pause(this, this.next)) { this.nap = this.stopAct === 'throw' ? 1.2 : 1.8 + (this.seed * 7 % 5) * .5; this.at = 0; this.v *= .2; } this.next++; }
      }
    } else if (this.home0 && e.stops) { // 几个点之间跑：到了做一会儿，再去下一个
      const stop = e.stops[this.leg]; name = stop[3]; yaw = stop[2]; this.nap = (this.nap || 0) + dt; if (this.nap > stop[4]) this._next(e);
    }
    if (this.temp) name = this.temp.name; else if (this.home0 && !this.loop && !e.stops) name = this.name;
    if (yaw === null && this.turn === null && this.home0 && !this.loop && !e.stops && !g) yaw = e.yaw || 0; if (yaw === null && this.turn !== null) { yaw = this.turn; if (Math.abs(wrapAngle(this.yaw - yaw)) < .02) this.turn = null; } if (yaw !== null) this.yaw = wrapAngle(turnTo(this.yaw, yaw, dt * (this.v > .3 ? 7 : 5)));
    this.v = damp(this.v, want, want ? 7 : 14, dt); if (!g && !want && this.v < .02) this.v = 0; this.sp = this.v; this.ph = (this.ph + dt * (this.sp < .05 ? 0 : TAU * this.sp / (.85 + this.sp * .2) / Math.max(.7, this.spec.scale))) % (TAU * 64);
    this.blink -= dt; if (this.blink < -.12) this.blink = 1.6 + (this.t * 7.3) % 3.4; this.talkT = Math.max(0, this.talkT - dt); this.talk = this.talkT ? .25 + .75 * Math.abs(Math.sin(this.t * 17) * Math.sin(this.t * 7.1 + 1)) : 0; this.pop = Math.max(0, this.pop - dt / .2); this.doing = name; return this;
  }
  /** 目标姿势 → 平滑过渡 → g、pos 备好给 bones.solve */
  form(dt) {
    const T = this.T, c = this.cur, sync = ACTS[this.doing]?.sync, one = this.temp || ACTS[this.doing]?.once, a = pose(this.doing, sync ? this.folk.t : one || this.nap > 0 && this.home0 && this.loop || this.home0 && this.e.stops ? this.at : this.t, T, this.spec.frame);
    if (this.spec.frame && this.key.endsWith('#tray') && this.held === undefined && this.doing === 'idle') T.set(ACTS.serve.base);
    if (this.home0 && this.e.seat && this.temp && ['clap', 'cheer', 'ears'].includes(this.doing)) T[I.sit] = 1;
    // 小豆在窄石阶上坐着打盹，躺倒会把头埋进上一级。起身时脚也要站在阶面上。
    const step = this.spec.kind === 'bean' && this.home0 && this.e.seat;
    if (step && this.doing === 'sleep') { T[I.sit] = 1; T[I.roll] = T[I.crouch] = 0; T[I.lean] = STAND.doze; }
    if (this.talkT) { T[I.headX] += Math.sin(this.t * 7) * .05; T[I.shut] = 0; } if (this.eyeT) { const p = this.eyeT, w = clamp(wrapAngle(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw), -1.15, 1.15); this.eye = damp(this.eye, w, 6, dt); T[I.headX] *= .4; } else this.eye = damp(this.eye, 0, 4, dt); T[I.headY] += this.eye; if (Math.abs(this.eye) > .7) T[I.twist] += (this.eye - Math.sign(this.eye) * .7) * .5;
    if (this.sp > .4 && !this.temp) { T[I.sit] = 0; T[I.crouch] *= .3; } const k = 1 - Math.exp(-(a.rate || 9) * dt); for (let i = 0; i < N; i++) c[i] += (T[i] - c[i]) * k; c[I.spin] = T[I.spin]; // 转圈不能插值，不然最后一格会倒着拧回来
    const g = this.g, p = this.pos; g.ph = this.ph; g.sp = this.sp / Math.max(.75, this.spec.scale); g.t = this.t; g.blink = this.blink; g.talk = this.talk; p.x = this.x; p.y = this.y + (step ? (1 - c[I.sit]) * this.spec.seat * this.spec.scale : 0); p.z = this.z; p.yaw = this.yaw; p.s = this.s * (1 - this.pop * .08); this.ride?.(c, p); this.hands?.(c, p, this.spec); return this;
  }
  /** 头顶离地多高（气泡、点选用） */
  get tall() { return this.spec.scale * (this.spec.ghost ? 2 : 1.72) - (this.e.seat && this.home0 ? .3 * this.spec.scale : 0); }
}
