// 分镜机：一格一格往下演。每一格是一段按顺序写的戏（story/part*.ts），这里给它们一套词：等、说、走、推镜头、教一手、点一下。
// 纯逻辑，不碰画面。画面照 show 演，声音和水花照 cues 响；规则照旧在 sea 里。
import { clamp, lerp, wrapPi } from '../../src/core/math';
import type { FishState, SeaEvent, SeaInput, World } from '../api';
import { FIRST, SECOND } from '../chart';
import { K } from '../map';
import { OLD, Sea1, type Gear } from '../sea1';
import type { Actor, Beat, Catch, Cue, Dong, Hands, Lang, Play, Prop, Saved, Shot, Show, Spot, Thing, V3, Who } from './types';

const fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a);
export const face = (x: number, z: number) => Math.atan2(-x, -z);
/** 一样东西值多少贝币：沙丁按桶 */
export const PRICE: Record<Catch['sp'], number> = { sard: 50, fry: 20, mahi: 140, tuna: 180, bass: 140, star: 0 };
export const COST = { line: 40, reel: 120, motor: 200, net: 300, stove: 30, stall: 200, bigboat: 12000 } as const;
/** 一句话留多久：看完它要的工夫 */
export const life = (s: string) => 1.3 + 0.17 * s.length;
const ease = (k: number) => k * k * (3 - 2 * k);
const blank = (): Show => ({ age: 'teen', hull: 'skiff', hour: 10, fade: 0, flash: 0, cam: { mode: 'sea' }, ease: 0, shotN: 0, shake: 0, actors: {}, props: {}, hands: { stick: 'on', key: true, any: false, bigKey: false, wide: false }, faces: { on: false, lang: 'xiao', dong: 'ping' }, hud: true, line: null, teach: { key: '', stick: null }, spots: [], purse: { on: false, goal: null }, mark: null, ring: null, silver: { on: false, x: 0, y: -1.6, z: 0, yaw: 0, v: 0, red: false, glow: 1 }, toss: { y: 0, pitch: 0, roll: 0 }, boil: { x: 0, z: 0, r: 0, k: 0 }, title: 0, end: false, music: 'silence', boom: null, boomAt: null, power: true, crowd: 0 });
/** 没存过的样子 */
export const fresh = (at: string): Saved => ({ v: 1, at, coins: 0, gear: { ...OLD }, hold: [], has: [], learnt: [], n: {} });

export class Game {
  readonly sea: Sea1; show: Show = blank(); cues: Cue[] = []; save: Saved;
  /** 正演哪一格、演了几秒（真实秒）；整局多久 */ beat!: Beat; t = 0; clock = 0; /** 这一帧海里走了多久；真实走了多久 */ dt = 0; rdt = 0;
  /** 手这会儿在干什么；手多久没动了 */ hands: Hands = { x: 0, y: 0, reel: false }; idle = 0;
  /** 没人管方向盘时谁来开：世界方向，长短就是油门（老爸掌舵、船自己漂过去） */ drive: { x: number; z: number; dash?: boolean } | null = null;
  /** 海里停住，规则不走（上街、近镜头） */ still = false; /** 大键这会儿另有用处（翻面），别拿去甩竿 */ deaf = false; /** 镜头往西转了多少（弧度，负的朝西）：出了湾朝着第二道浪 */ veer = 0; /** 海慢下来几成：只许教新一手、浪尖上用 */ slow = 1;
  /** 机器人照它开船：想让人去哪儿、冲不冲；画面不看它 */ want: { x: number; z: number; r: number; dash?: boolean } | null = null;
  /** 存一次。画面那头接上 */ onSave: (s: Saved) => void = () => {};
  /** 正在买卖：船上的鱼由那段戏摆，别的段先别碰 */ trading = false; private named = new Map<string, Play>();
  private play: Play | null = null; private side: Play[] = []; private lineN = 0; private order: Map<string, number>; private was = false; private slowK = 1;
  constructor(readonly world: World, readonly beats: Beat[], seed = 1, save?: Saved | null, at?: string) {
    this.order = new Map(beats.map((b, i) => [b.id, i])); this.save = save ?? fresh(beats[0]!.id); this.sea = new Sea1(world, seed); this.sea.raise([...FIRST, ...SECOND]); this.goto(at ?? this.save.at);
  }
  // ───── 走表 ─────
  /** 跳到这一格开头，把台子摆好 */
  goto(id: string) { const b = this.beats[this.order.get(id) ?? this.before(id)]!; this.trading = false; this.named.clear(); this.show = { ...blank(), shotN: this.show.shotN + 1 }; this.side = []; this.drive = this.want = null; this.still = this.deaf = false; this.veer = 0; this.slow = this.slowK = 1; const s = this.sea; s.ease = 1; s.rookie = true; s.clear(); s.s.schools.length = 0; s.stock = []; s.stand = s.haul = s.post = null; s.helm = true; s.breaks = s.rolling = false; s.raise([...FIRST, ...SECOND]); s.fit(this.save.gear); b.set(this); this.cue({ k: 'cut' }); this.enter(b); }
  /** 自由钓里「碰上才有」的那几格没有单独的开头：从它前头最近的那一格进 */
  private before(id: string) { const sec = (t: string) => { const [m, s] = t.split(':').map(Number); return (m || 0) * 60 + (s || 0); }; let k = 0; this.beats.forEach((b, i) => { if (sec(b.id) <= sec(id)) k = i; }); return k; }
  private enter(b: Beat) { for (const p of this.own_.splice(0)) this.drop(p); this.beat = b; this.t = 0; this.show.teach = { key: '', stick: null }; this.show.spots = []; this.want = null; this.slow = 1; this.save.at = b.id; this.cue({ k: 'beat', id: b.id }); this.onSave(this.save); this.play = b.run(this); }
  /** 推进一帧，返回海里走了多久 */
  tick(rdt: number, h: Hands): number {
    this.cues = []; this.rdt = rdt; this.clock += rdt; this.t += rdt; const S = this.show, H = S.hands, busy = !!h.touch || h.reel || Math.hypot(h.x, h.y) > 0.12 || S.spots.some((q) => q.p); this.idle = busy ? 0 : this.idle + rdt; this.hands = h;
    const i: SeaInput = { x: 0, y: 0, reel: false, look: h.look, pull: h.pull, bail: h.bail, cancel: h.cancel }; if (S.hud && H.stick === 'on') { i.x = h.x; i.y = h.y; i.dash = h.dash; } if (S.hud && H.key && !this.deaf) i.reel = h.reel; if (!i.reel) i.cancel = false;
    if (this.drive) { const d = this.drive, a = K + (h.look ?? 0), c = Math.cos(a), n = Math.sin(a); i.x = c * d.x - n * d.z; i.y = -n * d.x - c * d.z; i.dash = d.dash; } // 世界方向换成画面方向
    this.slowK += (this.slow - this.slowK) * (1 - Math.exp(-7 * rdt)); if (Math.abs(this.slowK - this.slow) < 0.01) this.slowK = this.slow; this.dt = this.still ? 0 : this.sea.tick(rdt * this.slowK, i); if (this.still) this.sea.ev = [];
    for (const a of Object.values(S.actors)) a.age += rdt; if (S.line && (S.line.t += rdt) > S.line.life) S.line = null; this.was = i.reel;
    for (const p of [...this.side]) if (this.side.includes(p) /* 半路被喊停的就不演了 */ && p.next().done) this.drop(p); const P = this.play; if (P?.next().done && this.play === P) { const n = this.beat.next?.(this) ?? this.beats[this.order.get(this.beat.id)! + 1]?.id; const B = n ? this.beats[this.order.get(n) ?? -1] : null; if (B) this.enter(B); else { this.play = null; S.end = true; /* 做到这儿为止：亮收尾那张牌 */ } } for (const q of S.spots) q.done = false; return this.dt;
  }
  get over() { return !this.play; }
  /** 收尾牌上点了「接着钓」：换上这一段戏接着演 */ linger(p: Play) { this.show.end = false; this.play = p; }
  cue(c: Cue) { this.cues.push(c); }
  /** 这一帧海里出过这件事吗 */ saw<T extends SeaEvent['k']>(k: T) { return this.sea.ev.find((e) => e.k === k) as Extract<SeaEvent, { k: T }> | undefined; }
  get boat() { return this.sea.s.boat; } get hooked() { return this.sea.s.hooked; } get rng() { return this.sea.rng; }
  // ───── 写戏用的词 ─────
  /** 同时演着的另一段；这一格完了它还会演完，除非 mute */ also(p: Play) { this.side.push(p); return p; } drop(p: Play | null | undefined) { if (p) this.side = this.side.filter((q) => q !== p); }
  /** 只在这一格里演：这一格完了就收掉（没完没了的引导都用它） */ during(p: Play) { this.own_.push(p); return this.also(p); } private own_: Play[] = [];
  /** 起了名字的那种：同名的换掉旧的 */ as(name: string, p: Play) { this.drop(this.named.get(name)); this.named.set(name, p); return this.also(p); } end(name: string) { this.drop(this.named.get(name)); this.named.delete(name); }
  *wait(sec: number): Play { for (let t = 0; t < sec; t += this.rdt) yield; }
  /** 等到它成；most 秒还没成也往下走（给 most 的时候才有） */ *until(ok: () => unknown, most = Infinity): Play { for (let t = 0; t < most; t += this.rdt) { yield; if (ok()) return; } }
  /** sec 秒里把 k 从 0 推到 1 */ *over_(sec: number, f: (k: number, raw: number) => void, e = ease): Play { for (let t = 0; t < sec; t += this.rdt) { f(e(clamp(t / sec)), t / sec); yield; } f(1, 1); }
  /** 谁说一句。返回那句话 */ say(text: string, by: Who | '' = 'hero', more = 0) { const l = (this.show.line = { id: ++this.lineN, by, text, t: 0, life: life(text) + more }); this.cue({ k: 'say', line: l }); return l; }
  /** 说完一句再往下 */ *tell(text: string, by: Who | '' = 'hero', more = 0): Play { const l = this.say(text, by, more); yield* this.until(() => this.show.line !== l); }
  who(w: Who, a: Partial<Actor> = {}): Actor { const A = this.show.actors, o = (A[w] ??= { on: 'world', x: 0, y: 0, z: 0, yaw: 0, act: w === 'hero' ? 'auto' : 'idle', age: 0, k: 0, look: null, talk: 0 }); if (a.act && a.act !== o.act) o.age = 0; return Object.assign(o, a); }
  act(w: Who, act: string, k = 0) { return this.who(w, { act, k }); } gone(...w: Who[]) { for (const q of w) delete this.show.actors[q]; }
  put(t: Thing, p: Partial<Prop> = {}): Prop { const P = this.show.props; return Object.assign((P[t] ??= { on: 'world', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, k: 0, n: 0, float: false }), p); } away(...t: Thing[]) { for (const q of t) delete this.show.props[q]; }
  /** 东西划个弧飞过去：到 (x,y,z)，最高再拱起 up 米 */ *fly(p: Prop, to: V3, sec: number, up = 2, turn: Partial<Pick<Prop, 'yaw' | 'pitch' | 'roll'>> = {}): Play { const a = { ...p }; yield* this.over_(sec, (k) => { p.x = lerp(a.x, to[0], k); p.z = lerp(a.z, to[2], k); p.y = lerp(a.y, to[1], k) + up * 4 * k * (1 - k); for (const n of ['yaw', 'pitch', 'roll'] as const) if (turn[n] !== undefined) p[n] = lerp(a[n], turn[n]!, k); }, (k) => k); }
  /** 换镜头 */ cam(c: Shot, ease = 0.9) { this.show.cam = c; this.show.ease = ease; this.show.shotN++; if (!ease) this.cue({ k: 'cut' }); }
  /** 船边镜头：离船 dist 米、高 h 米，从哪边看（世界朝向角：镜头在船的哪个方向） */ near(from: number, dist = 10, h = 3.5, on: 'me' | Thing = 'me', ease = 0.9, look: V3 = [0, 1, 0], fov = 50) { this.cam({ mode: 'fix', on, pos: [fx(from) * dist, h, fz(from) * dist], at: look, fov }, ease); }
  *dark(sec = 0.5): Play { const S = this.show, a = S.fade; yield* this.over_(sec, (k) => { S.fade = lerp(a, 1, k); }); } *light(sec = 0.6): Play { const S = this.show, a = S.fade; yield* this.over_(sec, (k) => { S.fade = lerp(a, 0, k); }); }
  /** 天慢慢走到几点 */ *drift(h: number, sec: number): Play { const S = this.show, a = S.hour; yield* this.over_(sec, (k) => { S.hour = lerp(a, h, k); }, (k) => k); }
  face(l: Lang | null, d: Dong | null = null) { if (l) this.show.faces.lang = l; if (d) this.show.faces.dong = d; }
  /** 头一回教这一手吗；教过就记下 */ learnt(id: string) { return this.save.learnt.includes(id); } learn(id: string) { if (!this.learnt(id)) this.save.learnt.push(id); }
  thumb(key: '' | 'down' | 'up' | 'out') { this.show.teach.key = key; } lead(x: number, y: number, dash = false) { this.show.teach.stick = { x, y, dash }; } hush() { this.show.teach = { key: '', stick: null }; }
  /** 摇杆上的拇指朝世界里这个方向推（镜头转到哪儿都对） */ point(dx: number, dz: number, dash = false) { const a = K + (this.hands.look ?? 0), c = Math.cos(a), n = Math.sin(a), l = Math.hypot(dx, dz) || 1; this.lead((c * dx - n * dz) / l, (-n * dx - c * dz) / l, dash); }
  /** 手这会儿往世界里哪边推；没推是 null */ get push() { const h = this.hands, l = Math.hypot(h.x, h.y); if (l < 0.25) return null; const a = K + (h.look ?? 0), c = Math.cos(a), n = Math.sin(a); return { x: (c * h.x - n * h.y) / l, z: (-n * h.x - c * h.y) / l, k: l }; }
  /** 手停了 sec 秒就做一遍 f，一直没动就每隔 sec 秒再来一遍 */ *nag(sec: number, f: () => void): Play { for (let n = 1; ; ) { yield; if (this.idle < sec * n) { if (this.idle < sec) n = 1; continue; } n++; f(); } }
  /** 放一个要点、要拖的，等他做完 */
  *touch(q: Pick<Spot, 'id' | 'kind' | 'at'> & Partial<Spot>, move?: (q: Spot) => void): Play { const s: Spot = { r: 110, k: 0, p: null, done: false, show: true, ...q }; this.show.spots.push(s); let ok = false; while (!ok) { yield; move?.(s); ok = s.done; } const A = this.show.spots, i = A.indexOf(s); if (i >= 0) A.splice(i, 1); }
  /** 船身（或者某件东西）坐标 → 世界坐标 */
  spot(on: 'world' | 'me' | Thing, x: number, y: number, z: number): V3 { if (on === 'world') return [x, y, z]; const b = this.boat, p = on === 'me' ? null : this.put(on), [px, py, pz, a] = p ? [p.x, p.y, p.z, p.yaw] : [b.x, b.y, b.z, b.yaw], c = Math.cos(a), n = Math.sin(a), q: V3 = [px + c * x + n * z, py + y, pz - n * x + c * z]; return p && p.on !== 'world' ? this.spot(p.on, ...q) : q; }
  /** 一个人从这儿跳到那儿（世界坐标），落地以后就站在世界里 */
  *leap(w: Who, to: V3, yaw: number, sec = 0.7, up = 1.4): Play { const a = this.who(w), f: V3 = a.on === 'world' ? [a.x, a.y, a.z] : this.spot(a.on, a.x, a.y, a.z), y0 = a.on === 'me' ? a.yaw + this.boat.yaw : a.yaw; a.on = 'world'; yield* this.over_(sec, (k) => { a.x = lerp(f[0], to[0], k); a.z = lerp(f[2], to[2], k); a.y = lerp(f[1], to[1], k) + up * 4 * k * (1 - k); a.yaw = y0 + wrapPi(yaw - y0) * k; }, (k) => k); }
  /** 别人掌舵：一点一点开过去。gas 油门，near 到多近算到 */
  *go(pts: [number, number][], gas = 0.3, near = 4): Play { for (const [x, z] of pts) while (this.dist(x, z) > near) { const b = this.boat, l = Math.hypot(x - b.x, z - b.z) || 1; this.drive = { x: ((x - b.x) / l) * gas, z: ((z - b.z) / l) * gas }; yield; } this.drive = null; }
  /** 手一直在推，可老也靠不近（绕进死胡同、给石头挡住了）：暗一下，挪到近处接着来。愣着不动的不算 */
  *astray(to: () => { x: number; z: number }, home: () => [x: number, z: number, yaw: number], sec = 35): Play { let best = Infinity, t = 0; for (;;) { yield; const p = to(), d = this.dist(p.x, p.z); if (d < best - 4 || d < 22) { best = Math.min(best, d); t = 0; } else if (this.idle < 0.5) t += this.rdt; if (t < sec) continue; yield* this.dark(0.4); this.sea.calm(); this.sea.put(...home()); this.cue({ k: 'cut' }); best = Infinity; t = 0; yield* this.light(0.5); } }
  /** 稳稳停住 */ *halt(k = 2.5): Play { this.drive = null; this.sea.haul = { vx: 0, vz: 0, k }; yield* this.until(() => this.boat.speed < 0.4, 3); this.sea.haul = null; }
  /** 把鱼圈在这一小片里慢慢转，等人来钓；咬钩以后就不管了 */
  *pin(f: FishState, x: number, z: number, r = 1.6): Play { let a = 0; while (f.mood === 'roam' && this.sea.s.fish.includes(f)) { a += (0.9 / r) * this.dt; const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, k = 1 - Math.exp(-1.5 * this.dt), ox = f.x, oz = f.z; f.x += (tx - f.x) * k; f.z += (tz - f.z) * k; if (this.dt > 0) { f.vx = (f.x - ox) / this.dt; f.vz = (f.z - oz) / this.dt; } f.yaw = wrapPi(f.yaw + clamp(wrapPi(face(-Math.sin(a), Math.cos(a)) - f.yaw), -2 * this.dt, 2 * this.dt)); this.sea.lure(f); yield; } }
  /** 等他甩出去、落了水 */ *cast(): Play { yield* this.until(() => this.saw('splash')); }
  /** 岸上、礁石上这一点有多高 */ high(x: number, z: number, or = 1) { const w = this.world as World & { top?(x: number, z: number): number }; return w.top ? w.top(x, z) : or; }

  // ───── 钱、鱼、家伙 ─────
  get coins() { return this.save.coins; } has(x: string) { return this.save.has.includes(x); } own(x: string) { if (!this.has(x)) this.save.has.push(x); }
  /** 船上的鱼一共值多少（不算留着不卖的） */ worth() { return this.save.hold.reduce((a, c) => a + (c.kept ? 0 : PRICE[c.sp] * c.n), 0); }
  /** 刚到手的是哪条（钓上来的、接住的） */ caught() { const e = this.saw('catch'); return e ? this.sea.s.fish.find((f) => f.id === e.id) ?? null : null; }
  unload(sp: Catch['sp'], n: number) { const h = this.save.hold; for (const c of h) if (c.sp === sp && !c.kept && n > 1e-6) { const d = Math.min(n, c.n); c.n = Math.round((c.n - d) * 100) / 100; n -= d; } this.save.hold = h.filter((c) => c.n > 1e-6); }
  load(sp: Catch['sp'], n = 1, kept = false) { const h = this.save.hold, o = h.find((c) => c.sp === sp && !!c.kept === kept); if (o) o.n = Math.round((o.n + n) * 100) / 100; else h.push(kept ? { sp, n, kept } : { sp, n }); }
  holds(sp: Catch['sp']) { return this.save.hold.reduce((a, c) => a + (c.sp === sp ? c.n : 0), 0); }
  /** 换上一样：旧的扔、静半秒、新的响。画面各格自己演，这里只改数 */ equip(w: keyof Gear) { this.save.gear[w] = 1; this.sea.fit({ [w]: 1 }); if (w === 'reel') this.show.hands.bigKey = true; if (w === 'motor') this.show.hands.wide = true; }
  // ───── 小银鱼 ─────
  /** 沿着这几个点在水底下游过去。v 米每秒；pace 每帧问一次此刻该多快（等人、甩人）。y 一直在水面以下 */
  *swim(pts: [number, number][], v: number | (() => number), y = -1.5): Play {
    const q = this.show.silver; q.on = true; let i = 0; while (i < pts.length) { const sp = typeof v === 'number' ? v : v(), [tx, tz] = pts[i]!, dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz), a = face(dx, dz), turn = clamp(wrapPi(a - q.yaw), -5 * this.rdt, 5 * this.rdt); if (d < Math.max(1.6, sp * this.rdt * 1.5)) { i++; continue; }
      q.yaw = wrapPi(q.yaw + turn); const go = Math.abs(wrapPi(a - q.yaw)) > 1.2 ? 0.55 : 1, s = sp * go * this.slowK * this.rdt, blend = d < 5 ? 0.6 : 0.15, mx = lerp(fx(q.yaw), dx / d, blend), mz = lerp(fz(q.yaw), dz / d, blend), l = Math.hypot(mx, mz) || 1; q.x += (mx / l) * s; q.z += (mz / l) * s; q.v = sp * go; q.y += (Math.min(-0.6, y) - q.y) * (1 - Math.exp(-3 * this.rdt)); yield; } q.v = 0;
  }
  silver(x: number, z: number, yaw: number, red = true, glow = 1) { Object.assign(this.show.silver, { on: true, x, z, yaw, red, glow, y: -1.5, v: 0 }); return this.show.silver; }
  dist(x: number, z: number) { return Math.hypot(this.boat.x - x, this.boat.z - z); } ahead(d: number, off = 0) { const b = this.boat, a = b.yaw + off; return { x: b.x + fx(a) * d, z: b.z + fz(a) * d }; }
  /** 手刚按下去那一下 */ get tapped() { return this.hands.reel && !this.was; }
}
