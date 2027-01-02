// 第一片海的规则：在手感样片那套（sim.ts）上头，换海图、加浪墙、加鱼种、分装备。这里只管海里的事，剧情、买卖、对白一概不写。
// 手感要改还是改 sim.ts；这儿只覆写 sim.ts 里留好的口子。
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { FishState, SeaInput, Sp, Swell, World } from './api';
import { BAYMAP, MIST, type Wall } from './chart';
import { copy, type SeaMap, type Spec } from './kit';
import { K } from './map';
import { Sea, type Mind } from './sim';
import { BELOW, GIANT, TRAIT, type FISH, type Trait } from './spec';

const fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a), face = (x: number, z: number) => Math.atan2(-x, -z);
/** 照着白印往回拽，一秒拖过来几米：旧线轮、金线轮 */ const DRAG = [1.6, 4.2] as const;
type D = (typeof FISH)['mahi']; type Course = [number, number, number, boolean];
/** 身上换了几样：0 是旧的，1 是换过的 */
export interface Gear { line: number; reel: number; motor: number; net: number }
export const OLD: Gear = { line: 0, reel: 0, motor: 0, net: 0 };
/** 一种鱼：身板、线吃得住几斤、累得快几倍、脾气；deep 多深；cash 卖多少（沙丁按桶） */
interface Kin { body: Partial<D>; trait?: Partial<Trait>; full: number; soft: number; temper: FishState['temper']; deep: number }
export const KIN: Record<Sp, Kin> = {
  sard: { body: { len: [0.28, 0.34], big: 2.6, mass: 0.35, power: 8, top: 7, turn: 4 }, full: 30, soft: 4, temper: 'high', deep: 0.5 },
  fry: { body: { len: [0.35, 0.5], big: 2.2, mass: 0.5, power: 14, top: 9, turn: 3.6 }, full: 30, soft: 3.2, temper: 'high', deep: 1.4 },
  mahi: { body: {}, full: 32, soft: 1, temper: 'high', deep: 1.6 },
  tuna: { body: { len: [1.5, 1.9], big: 1.9, mass: 1.9, power: 44, top: 14.5, turn: 2.2 }, full: 40, soft: 1, temper: 'high', deep: 2 },
  bass: { body: { len: [1.3, 1.7], big: 2, mass: 1.6, power: 38, top: 9, turn: 2.2 }, full: 40, soft: 1, temper: 'dive', deep: 3 },
  star: { body: { len: [2, 2.2], big: 2.1, mass: 1.5, power: 40, top: 13, turn: 2.4 }, full: 40, soft: 0.5, temper: 'high', deep: 2.4 },
  rig: { body: { len: [3, 3], big: 1, mass: 4, power: 60, top: 8, turn: 1 }, full: 60, soft: 2, temper: 'plain', deep: 2.2 },
  glim: { body: { len: [0.3, 0.3], big: 1, mass: 3, power: 60, top: 15, turn: 2.6 }, full: 34, soft: 0.02, temper: 'plain', deep: 1.6 },
};
/** 自由钓的时候海里养着什么：离船多远以内一直有几条；on 说这地方能不能有 */
export interface Stock { sp: Sp; n: number; len?: [number, number]; on?: (x: number, z: number) => boolean }

/** 在雾圈外头几米（负的、0 是还在里头），往外是哪个方向 */
export function fogged(x: number, z: number): [number, number, number] {
  let inn = false; const P = MIST, n = P.length, Q = (i: number): [number, number] => i < n ? P[i]! : i === n ? [-1420, 4000] : [1500, 4000]; for (let i = 0, j = n + 1; i < n + 2; j = i++) { const [ax, az] = Q(i), [bx, bz] = Q(j); if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inn = !inn; } if (inn) return [0, 0, 0];
  let d = 1e9, nx = 0, nz = 0; for (let i = 1; i < n; i++) { const [ax, az] = P[i - 1]!, [bx, bz] = P[i]!, ex = bx - ax, ez = bz - az, k = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)), rx = x - ax - ex * k, rz = z - az - ez * k, l = Math.hypot(rx, rz); if (l < d) { d = l; nx = rx / (l || 1); nz = rz / (l || 1); } } return [d, nx, nz];
}

export class Sea1 extends Sea {
  gear: Gear = { ...OLD }; /** 这台马达翻得过多高的浪：慢慢开、冲着，各几米 */ brow: [number, number] = [2.1, 2.4];
  /** 动次抓着舵。撒了手，摇杆就是灰的 */ helm = true;
  /** 红太久：真断，还是只脱钩 */ breaks = false; /** 写死的鱼：怎么折腾都不许跑、不许断，红归红 */ fast: FishState | null = null;
  /** 人站在礁石上：船就钉在这块石头上，谁也拖不动 */ stand: { x: number; z: number; y: number } | null = null;
  /** 有东西硬拖着船走：世界方向的速度，k 是多快跟上。turn 是真让鱼拖着跑，船头才跟着转；不写就只是平着漂，船头不动 */ haul: { vx: number; vz: number; k: number; turn?: boolean } | null = null;
  /** 手也按着、左手照白印往回推着：劲全使在把它拖过来上，船不往外跑。0..1 */ heft = 0;
  /** 谁来抢钩上的 */ thief: FishState | null = null;
  /** 隔一会儿滚来一道能飞的浪；关着就不来 */ rolling = false;
  /** 海里养着什么；空着就什么都不补 */ stock: Stock[] = [];
  /** 浪墙 */ walls: Wall[] = []; /** 爬不上去正往下滑；滑过几回 */ slid = 0; stall = 0;
  /** 金枪鱼绕哪根柱子：中心、隔多远、拖多快、绕了几弧度、绕多少才松手 */ post: { x: number; z: number; r: number; tow: number; turned: number; last: number | null; side: number; one: number } | null = null;
  /** 先轻轻点几秒再咬的鱼；按早了几回 */ tease = new Map<number, number>(); early = 0;
  /** 桶里还装得下几条沙丁 */ room = 10;
  /** 还没教过浪尖上那一手：一直当头一条鱼让着他，断得慢、海不慢、也不掀鱼 */ rookie = true;
  /** 甩竿对准这儿（教甩竿、朝小银鱼甩）；空着就照船头和影子自己找 */ aimAt: { x: number; z: number } | null = null;
  /** 牵着走的鱼：位置由分镜机每帧写好，规则不推它。头二十分钟里写死的那几回用 */ puppet: FishState | null = null;
  /** 线有多红也由分镜机说了算（小银鱼拖船、细线快断那会儿）：几成劲、真红没红、毛了几成 */ mock: { heat: number; red: boolean; fray: number } | null = null;
  /** 沙丁圈在这一片里，别给赶跑了 */ pen: { x: number; z: number; r: number } | null = null; /** 教冲刺那一回：冲着过去，前头的沙丁一定往上蹦，正好落进船里 */ gush = false;
  /** 指定要钓的那条：跑一回，它累一点，往后磨它快几成 */ ease = 1;
  private base = copy().G;
  constructor(w: World, seed = 1, o: { spec?: Spec; map?: SeaMap } = {}) {
    const spec = o.spec ?? copy(); (spec.G.show as { slow: number[] }).slow = [1, 1, 1, 1]; /* 提上来亮相，海不慢 */ const G = spec.G.swell; G.first = G.again = G.every = 1e9; /* 自带的浪全关掉，浪由这儿放 */
    const Z = GIANT.mahi.stages, M = GIANT.mako.stages[1]!; (spec as { GIANT: unknown }).GIANT = { ...spec.GIANT, mahi: { ...spec.GIANT.mahi, len: 2.1, soft: 0.34, stages: [{ ...Z[1]!, to: 0.34 }, { ...M, as: 'dive', to: 0.66 }, { ...Z[2]!, to: 1 }] } };
    super(w, seed, { spec, map: o.map ?? BAYMAP }); this.s.fish.length = 0; this.mind.clear(); this.s.swells.length = 0; this.bigT = this.swellT = 1e9; this.fit(OLD);
  }
  // ───── 装备 ─────
  /** 换一样家伙：只改这一局自己的数，下一帧就生效 */
  fit(g: Partial<Gear>) {
    Object.assign(this.gear, g); const A = this.base, G = this.G, E = this.gear, thin = E.line ? 1 : 0.75, thin2 = E.line ? 1 : 0.69, w = E.reel ? 1 : 0.45;
    Object.assign(G.line.full, { mahi: A.line.full.mahi * thin, big: A.line.full.big * thin, mako: A.line.full.mako * thin2, huge: A.line.full.huge * thin2 });
    G.line.wind = A.line.wind * w; G.line.slack = A.line.slack * w; G.line.haul = A.line.haul * w; G.haul.pull = A.haul.pull * w; G.haul.near = E.reel ? A.haul.near : 9; const h = G.bait.hand as unknown as number[], h0 = A.bait.hand as unknown as number[]; h[0] = h0[0]! * w; h[1] = h0[1]! * w;
    Object.assign(G.boat.dash, E.motor ? { cost: 0.16, top: 1.6 } : { cost: A.boat.dash.cost, top: A.boat.dash.top }); this.brow = E.motor ? [2.4, 3.3] : [2.1, 2.4]; G.ring.r = E.net ? 5 : A.ring.r; G.net.r = A.net.r * (E.net ? 1.45 : 1);
  }
  // ───── 放鱼、收鱼 ─────
  get kinds() { return KIN; }
  /** 放一条在这儿。号码用空出来的最小那个：画面按号码认模型 */
  /** 走远了、看不见了的，收掉 */ private sweep() { const s = this.s; for (let i = s.fish.length - 1; i >= 0; i--) { const q = s.fish[i]!; if (q.mood === 'gone' && q.show < 0.02 && q !== s.hooked) { s.fish.splice(i, 1); this.mind.delete(q.id); } } }
  add(sp: Sp, x: number, z: number, o: { len?: number; big?: boolean; temper?: FishState['temper'] } = {}): FishState {
    const s = this.s; this.sweep(); let id = 1; while (s.fish.some((q) => q.id === id)) id++;
    const f = this.spawn('mahi', 0, 0, !!o.big, id), k = KIN[sp], d = { ...this.FISH.mahi, ...k.body }; f.sp = sp; f.temper = o.temper ?? k.temper; f.x = x; f.z = z; f.len = o.len ?? this.rng.range(d.len[0], d.len[1]); f.draw = f.len * d.big; f.depth = k.deep; f.y = -k.deep; f.coat = sp === 'star' ? 3 : 0; f.seen = 0; f.bared = false; const m = this.mind.get(id)!; m.home = { x, z }; m.bay = false; return f;
  }
  mindOf(f: FishState) { return this.mind.get(f.id)!; } hookedIs(f: FishState) { return this.s.hooked === f; }
  /** 直接挂上钩（写死的鱼，或者钩子挂错了东西） */
  hook(f: FishState) { const s = this.s; s.cast.phase = 'idle'; s.rope.tail = 'bait'; s.bait.x = f.x; s.bait.z = f.z; s.bait.y = 0; s.bait.air = false; this.nip = null; this.bite(f, false, 1); }
  /** 这条鱼不要了 */ remove(f: FishState) { const s = this.s; if (s.hooked === f) { this.fast = null; super.drop(); } const i = s.fish.indexOf(f); if (i >= 0) s.fish.splice(i, 1); this.mind.delete(f.id); this.tease.delete(f.id); if (this.fast === f) this.fast = null; if (this.thief === f) this.thief = null; if (this.puppet === f) this.puppet = null; }
  /** 海里清干净，竿收回来 */
  clear() { for (const f of [...this.s.fish]) this.remove(f); this.calm(); }
  /** 竿收回来，什么都不挂 */ calm() { const s = this.s; this.fast = this.thief = this.puppet = null; this.mock = null; if (s.hooked) super.drop(); s.rope.tail = 'none'; s.cast.phase = 'idle'; s.cast.k = 0; s.rope.wraps.length = 0; s.ring = null; s.soar = null; s.held = null; this.nip = null; this.slowT = 0; this.wait = 0.3; }
  /** 线断了：漂留在它嘴上 */ cut() { const f = this.s.hooked; this.fast = null; this.emit({ k: 'snap' }); super.drop(); if (f) f.bob = true; }
  /** 把船摆到这儿，停住 */
  put(x: number, z: number, yaw: number) { const b = this.s.boat; Object.assign(b, { x, z, yaw, vx: 0, vz: 0, vy: 0, speed: 0, y: 0, air: false, spin: 0, stun: 0, gas: 0, dash: 0, lean: 0, wind: 1, spent: false }); }
  /** 在这儿放一群沙丁（i 是第几群，最多四群） */
  shoal(i: number, x: number, z: number, n = 44) { const p = this.M.uv(x, z); this.school(i, p.u, p.v, n, false); return this.s.schools.find((q) => q.id === i)!; }
  /** 从 (x, z) 起一道往 yaw 推的浪，走 run 米 */
  send(x: number, z: number, yaw: number, o: { top?: number; half?: number; w?: number; run?: number; speed?: number } = {}): Swell { const q: Swell = { id: ++this.swellN + 100, big: false, open: true, far: 0, v0: 0, v1: o.run ?? 90, top: o.top ?? 1.7, x, z, yaw, half: o.half ?? 26, w: o.w ?? this.G.swell.roll.w, h: 0, speed: o.speed ?? this.G.swell.roll.v }; this.s.swells.push(q); return q; }
  /** 立起（或者换掉）浪墙 */
  raise(walls: Wall[]) { this.walls = walls; const s = this.s; s.swells = s.swells.filter((q) => !q.wall); for (const w of walls) s.swells.push({ ...w, big: false, open: true, wall: true, far: 0, v0: -1e3, v1: 1e9, h: w.top, speed: 0.01 }); }

  // ───── 口子 ─────
  override tick(rdt: number, i: SeaInput) {
    const dt = super.tick(rdt, this.helm && !this.stand ? i : { ...i, x: 0, y: 0, dash: false }), q = this.mock, t = this.s.tug;
    if (q && this.s.hooked) { t.heat = q.heat; t.red = q.red; t.strain = this.s.rope.fray = q.fray; this.s.rope.tension = Math.min(1.2, q.heat * 1.1); t.lax = false; this.ev = this.ev.filter((e) => e.k !== 'red' && e.k !== 'lax'); if (q.red && !this.wasRed) this.emit({ k: 'red' }); } this.wasRed = !!q?.red; return dt;
  }
  private wasRed = false;
  /** 海慢下来只许两种时候：教新一手（分镜机管）、浪尖上飞起来等他按住（soar 自己管）。样片别处那些一顿一顿的，这儿都不要 */ protected override slowly() {}
  /** 让手只有一种，不看这一局钓上来过没有：关掉重开，同一卷线还是一样好钓 */ protected override green() { return false; }
  /** 旧线轮收得慢，它缓过劲来能把你刚收的全抢回去；金线轮抢不回去多少，一趟就到船边 */ protected override steal(f: FishState, m: Mind) { return this.gear.reel ? Math.min(lerp(4, 2, f.tired), Math.max(1.2, m.won * 0.22)) : Math.min(lerp(14, 6, f.tired), Math.max(2.5, m.won * lerp(1, 0.6, f.tired))); }
  /** 让着他：浪尖那一手没教过之前，都当头一条鱼 */ protected override get first() { return this.rookie; }
  /** 猛拽归金线轮：旧线轮从来攒不满 */ protected override brew(f: FishState, k: number) { const o = this.s.tug; if (!this.gear.reel || o.pow >= 1 || k <= 0 || f === this.fast) return; o.pow = Math.min(1, o.pow + k); if (o.pow >= 1) this.emit({ k: 'ripe', id: f.id }); }
  protected override fish(f: FishState, dt: number) {
    if (f === this.puppet) { f.t += dt; f.show = Math.min(1, f.show + dt * 2); return; } super.fish(f, dt);
    if (this.heft > 0.01 && f === this.s.hooked && f.mood === 'hooked' && !f.surge) { const b = this.s.boat, m = this.mind.get(f.id)!, dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz) || 1, v = (this.gear.reel ? DRAG[1] : DRAG[0]) * this.heft * smooth(4.5, 8, d) * dt; if (m.wr <= 0 && m.gold <= 0) { f.x += (dx / d) * v; f.z += (dz / d) * v; this.s.rope.len = Math.max(this.G.rope.min, this.s.rope.len - v); m.won += v; } }
    if (this.hefty(f) && f === this.s.hooked && (f.mood === 'hooked' || f.mood === 'belly') && f.tired >= this.tame(f) && !this.low(f)) this.vault(f, dt);
    if (f === this.fast && f.mood === 'hooked' && f.tired >= this.tame(f)) { const b = this.s.boat, dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz), v = Math.min(3, d - this.G.haul.near + 2.5); if (v > 0) { f.x += (dx / d) * v * dt; f.z += (dz / d) * v * dt; } } // 没劲了的就赖在够得着的地方等你，愣多久都行
  }
  /** 太沉提不动、只能拿船接的：大鲯鳅、金枪鱼、星空鱼 */ hefty(f: FishState) { return f.sp === 'mahi' || f.sp === 'tuna' || f.sp === 'star'; }
  /** 没劲了、也拽到跟前了：最后拼一下，高高蹿起来，落在船头正前。没接着，缓一口气再来一回 */
  private vault(f: FishState, dt: number) {
    const b = this.s.boat, m = this.mind.get(f.id)!, G = this.G, d = Math.hypot(f.x - b.x, f.z - b.z); if (d > G.haul.near + 1 || b.stun > 0 || b.air || this.s.soar) { this.gird = 0.7; return; } if ((this.gird -= dt) > 0) return; this.gird = 1.4;
    const T = 1.9, run = Math.min(b.speed, 7) * T * 0.75, near = 8.2; for (const o of [0, 0.45, -0.45, 0.95, -0.95, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const a = b.yaw + o, x = b.x + fx(a) * (near + (o ? 0 : run)), z = b.z + fz(a) * (near + (o ? 0 : run)), vx = (x - f.x) / T, vz = (z - f.z) / T; if (Math.hypot(vx, vz) > 20 || this.w.depth(x, z) < 2 || this.s.rocks.some((c) => { for (let k = 0; k <= 1; k += 0.25) if (Math.hypot(lerp(f.x, x, k) - c.x, lerp(f.z, z, k) - c.z) < c.r + 1.5) return true; return false; })) continue;
      this.mood(f, 'leap'); f.roll = wrapPi(f.roll); f.tilt = 0; f.hops = 0; f.vx = vx; f.vz = vz; f.vy = (G.g * T) / 2 - f.y / T; m.leaps = Math.max(m.leaps + 1, G.ring.from); m.push = 0; this.aim(f); this.emit({ k: 'leap', id: f.id, kind: f.kind, x: f.x, z: f.z, size: f.draw }); this.vaults++; this.stuckN = 0; return;
    }
    if (++this.stuckN > 2) { this.stuckN = 0; m.spent = true; this.hoist(f, m); } // 四面都是石头，落不下来：绕着柱子转个没完可不行，直接挑上来
  }
  private stuckN = 0;
  private gird = 0.7; /** 拼过几回命了 */ vaults = 0;
  protected override toward(yaw: number, spread: number) { const a = this.aimAt, b = this.s.boat; return a ? face(a.x - b.x, a.z - b.z) : super.toward(yaw, spread); }
  protected override swell() { /* 不要样片自带的浪 */ }
  protected override hush() { return false; }
  /** 你不推，船头不许自己拐。没人抓舵的时候随它拽 */ protected override sway(m: number) { return this.helm ? (m > 0.05 ? 1 : 0) : 1.6; }
  protected override old() { return 0; }
  protected override returns() { /* 鱼由 stock 养，不照样片那套回场 */ for (const c of this.s.schools) { let n = 0; for (let k = 0; k < c.n; k++) n += c.on[k]!; if (n < c.n * 0.45 && Math.hypot(c.cx - this.s.boat.x, c.cz - this.s.boat.z) > 46) this.school(c.id, this.M.uv(c.cx, c.cz).u, this.M.uv(c.cx, c.cz).v, c.n, false); } }
  protected override flocks(dt: number) {
    super.flocks(dt); const P = this.pen, b = this.s.boat, v = b.speed, g = this.gush && b.dash > 0.25 && v > 11; if (dt <= 0 || (!P && !g)) return; const ux = b.vx / (v || 1), uz = b.vz / (v || 1);
    for (const c of this.s.schools) for (let i = 0; i < c.n; i++) {
      if (!c.on[i] || c.y[i]! > 0) continue; const x = c.x[i]!, z = c.z[i]!; if (P) { const ex = P.x - x, ez = P.z - z, e = Math.hypot(ex, ez); if (e > P.r) { const k = (9 * dt * Math.min(3, e - P.r)) / e; c.vx[i]! += ex * k; c.vz[i]! += ez * k; } } if (!g) continue;
      const dx = x - b.x, dz = z - b.z, a = dx * ux + dz * uz, l = -dx * uz + dz * ux, T = a / v; if (T < 0.5 || T > 0.95 || Math.abs(l) > 4 || !this.rng.chance(1 - Math.exp(-4 * dt))) continue; c.y[i] = 0.05; c.vy[i] = (this.G.g * T) / 2 + 0.7 / T; const k = (-l + this.rng.range(-0.8, 0.8)) / T; c.vx[i] = -uz * k; c.vz[i] = ux * k;
    }
  }
  /** 桶满了，多的掉回海里 */ spilt = 0;
  protected override scoop(x: number, z: number) { if (this.room <= 0) { this.spilt++; return; } this.room--; super.scoop(x, z); }
  protected override giant() { /* 远海巨鲨不来 */ }
  /** 摘掉浪墙再办事：别拿围栏当能飞的浪，也别因为有它就不起浪 */
  private sans<T>(f: () => T): T { const s = this.s, w = s.swells.filter((q) => q.wall); if (!w.length) return f(); s.swells = s.swells.filter((q) => !q.wall); const r = f(); s.swells.push(...w); return r; }
  protected override roll(only?: number) { return this.rolling ? this.sans(() => super.roll(only)) : true; }
  protected override foresee() { if (this.rolling) this.sans(() => super.foresee()); else this.s.crest = null; }
  /** 翻不过去的浪：越往上爬越慢，爬到头就顺着坡滑下来。只看马达和浪高，不看这一下冲得多快，次次一样 */
  protected override climb(dt: number) {
    const b = this.s.boat, lim = lerp(this.brow[0], this.brow[1], clamp(b.dash * 1.3)); this.slid = Math.max(0, this.slid - dt); this.mist(dt);
    for (const q of this.s.swells) {
      /* 换了大马达，冲着头一道浪去的时候不费力气：滑回来了立刻还能再冲，不用先歇够 */ if (q.wall && this.gear.motor && q.top > this.brow[0] && q.top <= this.brow[1] && Math.abs((b.x - q.x) * fx(q.yaw) + (b.z - q.z) * fz(q.yaw)) < 26 && b.wind < 0.5) { b.wind = 0.5; b.spent = false; }
      if (q.h < 1 || q.top <= lim) continue; const ax = fx(q.yaw), az = fz(q.yaw), rx = b.x - q.x, rz = b.z - q.z, d = rx * ax + rz * az, side = Math.abs(-rx * az + rz * ax); if (d < -0.2 * q.w || d > 2.4 * q.w || side > q.half * 1.02) continue;
      const up = Math.exp(-((Math.max(0, d) / q.w) ** 2)), top = clamp(lim / q.top, 0.3, 0.72), rel = b.vx * ax + b.vz * az - q.speed, most = this.slid > 0 ? 3.5 : -13 * Math.sqrt(Math.max(0, 1 - up / top)); // rel 负的就是正往上爬
      if (rel < most) { const k = most - rel, g = up > 0.3 * top || this.slid > 0 ? 1 : 1 - Math.exp(-6 * dt); b.vx += ax * k * g; b.vz += az * k * g; b.vy = Math.min(b.vy, 1.2); }
      if (up > 0.94 * top && this.slid <= 0) { this.slid = 1.1; this.stall++; }
    }
  }
  /** 开进雾里：里头的浪一道比一道高，越往里越慢，三十几米就给送回来。朝外看是雾，船头还是你的，只是过不去 */
  private mist(dt: number) {
    const b = this.s.boat; if (b.x > -400 && b.x < 300 && b.z > -380 && b.z < 250) return; const [e, nx, nz] = fogged(b.x, b.z); if (e <= 0) return; const out = b.vx * nx + b.vz * nz, most = this.slid > 0 ? -3.5 : 13 * Math.sqrt(Math.max(0, 1 - e / 36)); if (out > most) { const k = (out - most) * (this.slid > 0 || e > 12 ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-5 * dt)); b.vx -= nx * k; b.vz -= nz * k; } if (e > 34 && this.slid <= 0) { this.slid = 1.4; this.stall++; }
    if (e > 60) { b.x -= nx * (e - 60) * 0.1; b.z -= nz * (e - 60) * 0.1; }
  }
  /** 红太久：头二十分钟里只是脱钩跑开，过一会儿又游回来；力气留着一多半 */
  protected override parted(f: FishState) { if (f === this.fast) return this.drop(); if (this.breaks) return super.parted(f); this.emit({ k: 'spit', kind: f.kind }); const t = f.tired, seen = f.seen; this.drop(); if (this.s.hooked === f) return; f.tired = this.keepT[f.id] = t * 0.6; f.seen = seen; f.dur = 1.6; f.appetite = 0.6; this.mind.get(f.id)!.scent = 8; }
  private keepT: Record<number, number> = {};
  protected override bite(f: FishState, steal: boolean, grade: 0 | 1 | 2 = 0) { super.bite(f, steal, grade); const k = this.keepT[f.id]; if (k) { f.tired = k; delete this.keepT[f.id]; } }
  protected override robs(f: FishState, h: FishState) { return f === this.thief && h.sp === 'sard'; }
  /** 从浪尖上一把拽出来的海鲈，直接到手 */ protected override sure(f: FishState, m: Mind) { return f.sp === 'bass' || super.sure(f, m); }
  protected override data(f: FishState) { return f.sp ? ({ ...super.data(f), ...KIN[f.sp].body } as D) : super.data(f); }
  protected override full(f: FishState) { const t = this.gear.line ? 1 : 0.75; return f.sp && f.sp !== 'mahi' ? KIN[f.sp].full * t : super.full(f); }
  protected override soft(f: FishState) { return super.soft(f) * (this.gear.reel || f.sp !== 'mahi' ? 1 : 0.42) /* 旧线轮摇得没劲，磨它也磨得慢 */ * (f.sp && !f.big ? KIN[f.sp].soft : 1) * (f.sp === 'star' ? this.ease : 1); }
  /** 海鲈一辈子不露头：没累垮之前都在深处。小鱼、金枪鱼、动次的船不打水下那半场 */
  protected override low(f: FishState) { const k = f.sp; return k === 'bass' ? f.mood === 'hooked' && f.tired < this.tame(f) && !this.mind.get(f.id)!.up : k && k !== 'mahi' && k !== 'star' ? false : super.low(f); }
  /** 旧线轮：它歇不了一会儿就缓过来；金线轮：歇得长一点 */ private old0 = new WeakMap<Trait, Trait>(); private new0 = new WeakMap<Trait, Trait>(); private tired0(t: Trait): Trait { const r = this.gear.reel, W = r ? this.new0 : this.old0; let o = W.get(t); if (!o) W.set(t, (o = { ...t, rest: t.rest * (r ? 1.2 : 0.62), puff: t.puff * (r ? 1 : 1.15), power: t.power * (r ? 1 : 1.15), top: t.top * (r ? 1 : 1.12) })); return o; }
  private kin = new Map<string, Trait>();
  protected override trait(f: FishState): Trait { return this.tired0(this.trait0(f)); } private trait0(f: FishState): Trait { const k = f.sp; return k === 'bass' ? { ...BELOW.dive } : k && !f.big && k !== 'mahi' ? { ...TRAIT[f.temper], ...KIN[k].trait } : super.trait(f); }
  protected override brain(f: FishState, d: (typeof FISH)['mako'], m: Mind, dt: number, dx: number, dz: number, dist: number, away: number): Course {
    const k = f.sp, zig = (a: number, every: [number, number], top: number): Course => { if ((m.wantT -= dt) <= 0) { m.wantT = this.rng.range(...every); m.side = -m.side; m.course = away + m.side * this.rng.range(0.4, a); } return [m.course, top * (1 - 0.3 * f.tired), d.turn, true]; };
    if (k === 'sard' || k === 'fry' || k === 'rig' || k === 'glim') { f.t = Math.min(f.t, 0.6); return zig(k === 'rig' ? 0.6 : 1, [1, 1.6], d.top); } // 一直在水里挣，不跳
    if (k === 'bass') { f.t = Math.min(f.t, 0.6); return zig(0.7, [1.6, 2.6], d.top); }
    if (k === 'tuna') {
      const P = this.post; if (P && P.turned < P.one) { // 头一圈：绕着柱子跑，动次的舵撒了手
        const rx = f.x - P.x, rz = f.z - P.z, r = Math.hypot(rx, rz) || 1, a = Math.atan2(rz, rx); if (P.last === null) { P.side = -rz * f.vx + rx * f.vz >= 0 ? 1 : -1; P.last = a; } P.turned += Math.max(0, wrapPi(a - P.last) * P.side); P.last = a; this.helm = false; f.t = 0; f.dur = 9; m.puff = 1; if (P.turned >= P.one) { this.helm = true; m.puff = 0.5; }
        const tx = (-rz / r) * P.side, tz = (rx / r) * P.side, e = clamp((P.r - r) / 5, -0.8, 0.8); return [face(tx + (rx / r) * e, tz + (rz / r) * e), P.tow, 3, true];
      }
      if (f.tired < 0.6) { f.t = Math.min(f.t, 0.6); return zig(1.3, [1.8, 3], d.top); } // 横着跑，等你扳；快不行了才往上跳
    }
    return super.brain(f, d, m, dt, dx, dz, dist, away);
  }
  /** 先轻轻点两下再咬：试的时候按了，它就缩回去，过会儿再来 */
  protected override biting(dt: number, i: SeaInput) {
    const n = this.nip as { id: number; t: number; held: boolean; soft?: boolean } | null, T = n ? this.tease.get(n.id) : undefined; if (n && T && !n.soft) { n.soft = true; n.t = -T; n.held = false; }
    if (n && T && n.t < 0 && i.reel && !this.was) { const f = this.s.fish.find((q) => q.id === n.id); this.nip = null; this.early++; this.s.float.dip = 0; if (f) { this.mood(f, 'miss', 1.2); f.appetite = 0.5; } return; }
    super.biting(dt, i); const q = this.nip; if (q && T && q.t < 0) { const u = 1 + q.t / T; this.s.float.dip = 0.35 * Math.max(0, Math.sin(u * Math.PI * 4)) * (u < 0.85 ? 1 : 0); }
  }
  protected override drop() { const f = this.s.hooked; if (!f || f !== this.fast) return super.drop(); f.loose = this.s.rope.fray = this.s.tug.worn = 0; const m = this.mind.get(f.id)!; m.bored = m.woke = 0; this.s.tug.red = this.s.tug.lax = false; this.hot = 0; }
  /** 头一圈只许让它拖着，提不了。大的太沉，提不动，只能等它跳、拿船接。小银鱼谁也提不上来 */
  protected override reach(f: FishState, m: Mind) { return !this.helm || this.hefty(f) || f.sp === 'glim' ? 0 : super.reach(f, m); }
  /** 按住甩竿之前船在往哪儿走（世界方向，几成油门） */ private cruise = { x: 0, z: 0, dash: false };
  protected override boat(dt: number, i: SeaInput) {
    { const a = K + (i.look ?? 0), c = Math.cos(a), n = Math.sin(a), q = this.cruise; if (this.s.cast.phase === 'charge') i = { ...i, x: c * q.x - n * q.z, y: -n * q.x - c * q.z, dash: q.dash }; /* 按住甩竿：船照原来的方向快慢接着走，左手这会儿只管往哪儿甩 */ else { q.x = c * i.x - n * i.y; q.z = -n * i.x - c * i.y; q.dash = !!i.dash; } }
    const b = this.s.boat, p = this.stand; if (p) { this.K = K + (i.look ?? 0); Object.assign(b, { x: p.x, z: p.z, y: p.y, vx: 0, vz: 0, vy: 0, speed: 0, gas: 0, stun: 0, air: false, shoveX: 0, shoveZ: 0 }); return; }
    const P = this.post, f = this.s.hooked; let h = this.haul; if (!this.helm && P && f?.sp === 'tuna') { const a = Math.atan2(f.z - P.z, f.x - P.x) - P.side * 0.95, R = P.r + 1.5, ux = -Math.sin(a) * P.side * P.tow + (P.x + Math.cos(a) * R - b.x) * 1.1, uz = Math.cos(a) * P.side * P.tow + (P.z + Math.sin(a) * R - b.z) * 1.1, l = Math.hypot(ux, uz) || 1, q = Math.min(1, (P.tow + 6) / l); h = { vx: ux * q, vz: uz * q, k: 3.5, turn: true }; }
    if (h) { const k = 1 - Math.exp(-h.k * dt); b.vx += (h.vx - b.vx) * k; b.vz += (h.vz - b.vz) * k; if (h.turn && Math.hypot(b.vx, b.vz) > 1) b.yaw = wrapPi(b.yaw + clamp(wrapPi(face(b.vx, b.vz) - b.yaw) * 4, -3, 3) * dt); } super.boat(dt, i);
    { const q = this.s.hooked, l = Math.hypot(i.x, i.y); let k = 0, ux = 0, uz = 0; if (q && q.mood === 'hooked') { const dx = b.x - q.x, dz = b.z - q.z, d = Math.hypot(dx, dz) || 1; ux = dx / d; uz = dz / d; if (!q.surge && this.grip && !b.air && b.stun <= 0 && !this.s.rope.wraps.length && l > 0.2) { const c = Math.cos(this.K), n = Math.sin(this.K); k = smooth(0.35, 0.75, ((c * i.x - n * i.y) * ux + (-n * i.x - c * i.y) * uz) / l) * clamp(l / 0.6); } } this.heft = damp(this.heft, k, k > this.heft ? 7 : 12, dt); if (this.heft > 0.01) { const v = b.vx * ux + b.vz * uz, e = Math.max(0, v - 0.6) * this.heft; b.vx -= ux * e; b.vz -= uz * e; } }
  }
  /** 船走到哪儿，附近总有几条：照 stock 养。新来的从看不见的地方浮上来，远了的收走 */
  protected override stream(dt: number) {
    if ((this.streamT -= dt) > 0) return; this.streamT = 0.4; const s = this.s, b = s.boat; this.sweep(); if (!this.stock.length) return;
    for (const f of s.fish) if (f.mood === 'roam' && f.sp && f !== this.thief && f !== this.fast && !this.tease.has(f.id) && Math.hypot(f.x - b.x, f.z - b.z) > 95 && !this.seen(f.x, f.z)) this.mood(f, 'gone');
    for (const q of this.stock) { const n = s.fish.filter((f) => f.sp === q.sp && f.mood !== 'gone').length; if (n >= q.n || s.fish.length > 14) continue;
      for (let t = 0; t < 16; t++) { const a = this.rng.range(0, 6.283), r = this.rng.range(24, 52), x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; if (this.w.depth(x, z) < KIN[q.sp].deep + 2 || (q.on && !q.on(x, z)) || s.rocks.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 3) || s.fish.some((o) => o.mood !== 'gone' && Math.hypot(o.x - x, o.z - z) < 9)) continue; this.add(q.sp, x, z, q.len ? { len: this.rng.range(...q.len) } : {}); break; } break; }
  }
  /** 老钓不着，鱼自己凑近：漂在水里没人理，最近的那条起意；附近没有就从边上浮一条上来 */
  protected override call(dt: number) {
    const s = this.s, q = s.bait; if (s.rope.tail !== 'bait' || s.cast.phase === 'fly' || this.nip || !this.stock.length) { this.idleT = 0; return; } if ((this.idleT += dt) < this.G.lure.call) return; this.idleT = this.G.lure.call - 0.5; if (s.fish.some((f) => f.mood === 'keen' || f.mood === 'strike')) return;
    let best: FishState | null = null, top = 34; for (const f of s.fish) { if (f.mood !== 'roam' || f === this.thief || this.mind.get(f.id)!.dash > 0) continue; const d = Math.hypot(f.x - q.x, f.z - q.z); if (d < top) { top = d; best = f; } } if (!best) { const ok = this.stock.filter((k) => !k.on || k.on(q.x, q.z)); if (!ok.length || s.fish.length > 16) return; const k = this.rng.pick(ok); for (let t = 0; t < 12 && !best; t++) { const a = this.rng.range(0, 6.283), x = q.x + Math.cos(a) * 13, z = q.z + Math.sin(a) * 13; if (this.w.depth(x, z) > 3 && !s.rocks.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 2)) best = this.add(k.sp, x, z, k.len ? { len: this.rng.range(...k.len) } : {}); } } if (best) this.mind.get(best.id)!.scent = 3;
  }
  /** 手里没饵的时候饵一落水，这条就奔它去：写死的那几竿，不管甩得准不准 */
  lure(f: FishState) { const s = this.s; if (s.rope.tail === 'bait' && s.cast.phase !== 'fly' && f.mood === 'roam') this.mind.get(f.id)!.scent = 3; }
}
