// 海上的规则。只有四样东西：船（冲劲）、绳（绷紧、绕柱）、浪（托起来）、鱼（追、逃、聚群）。
// 线太紧会断，太松会脱钩：只看真实的拉力和真实多出来的线，从不看鱼在干什么。
// 翻鱼、上船的判定只有三种，对谁都一样：横着或往上拽得够狠就翻（失衡）、落进船里就接住（落网）、翻着肚皮拉到船边就上船（收线）。
// 程序不知道玩家用的是哪一招，只知道力有多大、朝哪儿。
import { TAU, clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../src/core/math';
import { Rng } from '../src/core/rng';
import type { CastState, Coat, FloatState, RevealHow, RingState, FishState, Kind, Mood, Rock, School, SeaEvent, SeaInput, SeaState, Swell, Tally, Temper, Trick, World } from './api';
import { BAY, BIGWAVE, BIG_MAHI, EDGE, GATE, K, MAHI, MAKO, MOOR, O, REEFS, ROCKS, SCHOOLS, START, SURF, at, uv } from './map';
import { lay, pulls, turns, type End } from './rope';
import { FISH, G } from './spec';
import { swellAt } from './swell';

/** 再使劲，歪到翻至少也要这么久：看得见它正歪过去 */
const TIP = 0.22;
const STEP = 1 / 120, fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a), face = (x: number, z: number) => Math.atan2(-x, -z);
/** 规则记着、画面用不着的那些 */
interface Mind { home: { x: number; z: number }; /** 想去的方向，闲逛用 */ want: number; wantT: number; /** 横拽攒了多少 */ push: number; /** 撞过几回 */ rams: number; /** 上回擦身过去多久了 */ passed: number; /** 冲锋时离船最近多少 */ near: number; /** 刚撞完，缓一缓：这阵子拽不翻 */ calm: number; /** 贴身冲锋前先蜷多久 */ coil: number; /** 第几个回合（逃一次算一回） */ round: number; /** 这一回合已经擦过去几下、假动作做过没有 */ combo: number; faked: boolean; /** 绕着船兜的方向 */ side: number; /** 翻过几回 */ flips: number; /** 刚才游得多快（记半秒） */ fast: number; /** 翻着肚皮被石头挡住多久了（负数是正从石头上滑过去） */ stuck: number; /** 冲过来时哪一刻锁死了方向 */ sure: number; /** 一口劲还剩几成 */ puff: number; /** 被死死拽着，疯到几成 */ rage: number; /** 认准了往哪边跑；被扳过去就改认那边 */ course: number; /** 从船底往上拽，拽上来几成 */ hoist: number; /** 正被一竿子挑上船 */ lift: boolean; /** 体力耗光才翻的 */ spent: boolean; /** 正闻着饵味赶过来，还有几秒 */ scent: number; /** 馋到头了多久 */ full: number; /** 没人收，自己又缓过来几回 */ woke: number; /** 这一阵最多跑到离船多远、这一回喘开始时离多远、这一回收了几米、连着几回没收 */ leash: number; rest0: number; won: number; bored: number; /** 金区长到多长、金光还剩几秒、拼过最后一回没有 */ zone: number; gold: number; fought: boolean; /** 上钩后朝船猛窜还剩几秒；窜完还有一小会儿线自己跟着收，不算松 */ rush: number; easy: number; /** 船碰到圈了：必接 */ lock: boolean; /** 跳过几回了 */ leaps: number; /** 起飞的地方 */ x0: number; z0: number; y0: number; /** 怕到几成、还要窜几秒 */ fear: number; dash: number; /** 好货闪过冷光没有 */ glint: boolean; /** 喘的这一回一口气按了多久 */ held: number; /** 金光亮了多久、按过了等着提 */ lit: number; yank: boolean; /** 提到最高点还要停多久（世界时间）、弧线往旁边鼓出去几米（绕开石头） */ hang: number; bx: number; bz: number; /** 回马枪：还有几秒亮那一截（负数是亮过去多久了） */ flash: number; bay: boolean; from: Trick; slack: number; seen: number }

export class Sea {
  readonly s: SeaState; ev: SeaEvent[] = []; readonly rng: Rng;
  private mind = new Map<number, Mind>(); private rest = 0; private swellT = 0; private swellN = 0; private hopCool = 0; private was = false; /** 几秒后竿才认键；松过手没有；空收按了多久；正咬着饵的那条 */ private wait = 0.4; private armed = false; /** 刚收了场，手可能还在乱点；手停了多久、按住多久 */ private numb = false; private still = 9; private down = 0; private pullT = 0; private nip: { id: number; t: number; held: boolean } | null = null; private streamT = 0; /** 大鱼抢钩上的小鱼：偶尔一回，太勤就烦了 */ private stealT = 0; private slowT = 0; private slowK = 1;
  private pullA: End = { x: 0, y: 0, z: 0 }; private pullB: End = { x: 0, y: 0, z: 0 }; private haulN = 0; private haulT = 0; private skimmed = 0; private bumpT = 0; private homeLeg = 0; private back: { kind: 'mahi' | 'mako'; big: boolean; t: number; id: number }[] = []; private lastT = 0; private reefT = 9; private tautAt = -9; private flying = false;
  private bigT: number = G.swell.first; private shyT = 0; private tieT = 0; private lastTemper: Temper | '' = '';
  /** 这一刻手上真按着（没被撞懵）、压到几成、轮子转多快、红线连着越了多久、最后甩头甩了多久、线刚才几时还松着、多久没鱼搭理 */ private grip = false; private press = 0; private offT = 9; private reel = 0; private hot = 0; private last = 0; private slackAt = -9; private idleT = 0; /** 竿尖往两边压出去几米（世界坐标），横着使了几成劲 */ private tipX = 0; private tipZ = 0; private side = 0;
  constructor(private w: World, seed = 1, o: { freed?: boolean; /** 上回存下的收获：钓过的多了，来的鱼就更刁 */ tally?: Partial<Tally> } = {}) {
    this.rng = new Rng(seed); const p = at(START.u, START.v), g = at(GATE.u, GATE.v), m = at(MOOR.u, MOOR.v), free = !!(o.freed || o.tally?.freed);
    this.s = {
      t: 0, slow: 1, boat: { x: p.x, z: p.z, vx: 0, vz: 0, speed: 0, yaw: K, y: 0, vy: 0, air: false, airT: 0, lean: 0, gas: 0, stun: 0, spin: 0, tow: 0 },
      rope: { tail: 'none', len: G.bait.near, span: G.bait.near, tension: 0, reeling: false, fray: 0, wraps: [] }, tug: { heat: 0, red: false, strain: 0, slack: 0, lax: false, shake: 0, gain: 0, lift: 0, zone: 0, gold: false }, bait: { x: p.x, y: 0, z: p.z, vx: 0, vy: 0, vz: 0, yaw: K, air: false, skim: 0, swing: 0 }, cast: { phase: 'idle', k: 0, x: p.x, z: p.z, far: 0, yaw: K, t: 0 }, float: { dip: 0, sunk: false, left: 0 }, ring: null, baits: 0,
      fish: [], hooked: null, schools: [], swells: [], held: null, rocks: ROCKS, reefs: REEFS,
      frenzy: null,
      skiff: { x: free ? m.x : g.x, z: free ? m.z : g.z, yaw: free ? K + 0.7 : GATE.yaw, vx: 0, vz: 0, mood: free ? 'moor' : 'stuck', loose: free ? 1 : 0, lift: 0, jolt: 0, t: 0 },
      tally: { sardine: 0, mahi: 0, mako: 0, bestMako: 0, bestMahi: 0, haul: 0, dry: 0, dryStar: 0, perfect: 0, ...o.tally, tricks: { ...o.tally?.tricks }, tempers: { ...o.tally?.tempers }, coats: { ...o.tally?.coats }, freed: free }, // 存档坏了缺了也开得起来；传进来的那份不许改
    };
    for (const q of MAHI) this.spawn('mahi', q.u, q.v); this.spawn('mahi', BIG_MAHI.u, BIG_MAHI.v, true); for (const q of MAKO) this.spawn('mako', q.u, q.v);
    SCHOOLS.forEach((q, i) => this.school(i, q.u, q.v, q.n, q.bay)); this.swellT = G.swell.every; for (let i = 0; i < 2; i++) this.swell(i * G.swell.every);
  }

  // ───── 造东西 ─────
  private spawn(kind: 'mahi' | 'mako', u: number, v: number, big = false, id = this.s.fish.length + 1): FishState {
    const d = FISH[kind], n = kind === 'mako' ? this.old() : 0; for (let i = 0; i < 20 && !big; i++) { const q = at(u, v); if (this.w.depth(q.x, q.z) > 4 && this.s.rocks.every((c) => Math.hypot(q.x - c.x, q.z - c.z) > c.r + 3)) break; u += this.rng.range(-6, 6); v += this.rng.range(-6, 6); } const p = at(u, v), len = big ? 2.1 : this.rng.range(d.len[0] + 0.4 * n, d.len[1] - 0.4 + 1.1 * n), f: FishState = { id, kind, len, draw: len * d.big, big, x: p.x, y: -0.3, z: p.z, vx: 0, vy: 0, vz: 0, yaw: this.rng.range(0, TAU), pitch: 0, roll: 0, temper: this.temper(kind, big), loose: 0, hops: 0, mood: 'roam', deed: 'flee', t: 0, dur: 0, tilt: 0, tired: 0, surge: false, brew: 0, appetite: 0, landX: 0, landZ: 0, landT: 0, show: 0, depth: big ? 0.8 : 2, coat: big ? 3 : 0, seen: big ? 1 : 0, bared: big }; f.depth = big ? 0.8 : G.shade.depth[f.temper]; f.y = -f.depth;
    const i = this.s.fish.findIndex((q) => q.id === id); if (i >= 0) this.s.fish[i] = f; else this.s.fish.push(f);
    this.mind.set(id, { home: p, want: f.yaw, wantT: 0, push: 0, rams: 0, passed: 9, near: 9, calm: 0, coil: 0, round: 0, combo: 0, faked: false, side: 1, flips: 0, fast: 0, stuck: 0, sure: 0, puff: 1, rage: 0, course: 0, hoist: 0, lift: false, spent: false, scent: 0, full: 0, woke: 0, leash: 99, rest0: 0, won: 0, bored: 0, zone: 0, gold: 0, fought: false, rush: 0, easy: 0, lock: false, leaps: 0, x0: 0, z0: 0, y0: 0, fear: 0, dash: 0, glint: false, held: 0, lit: 0, yank: false, hang: 0, bx: 0, bz: 0, flash: -9, bay: big, from: 'turn', slack: 0, seen: 0 }); return f;
  }
  /** 0..1 鲨鱼钓得越多，来的越大、掉头越快、冲得越猛 */
  private old() { return clamp((this.s.tally.mako - 1) / 11); }
  /** 挑一种脾气：头一条总是最好懂的；钓过一条以后才放出别的，没见过的先来，不连着来同一种 */
  private temper(kind: 'mahi' | 'mako', big: boolean): Temper {
    const T = this.s.tally, n = T[kind]; if (big) return 'high'; const all: Temper[] = kind === 'mahi' ? (n < 1 ? ['high'] : ['high', 'skip']) : n < 1 ? ['plain'] : n < 3 ? ['plain', 'double', 'feint'] : ['plain', 'double', 'feint', 'dive'], here = this.s.fish.filter((f) => f.kind === kind && f.mood !== 'gone').map((f) => f.temper);
    let pool = all.filter((q) => !T.tempers[q] && !here.includes(q)); if (!pool.length || n < 1) pool = all.filter((q) => all.length < 2 || (kind === 'mahi' ? true : q !== this.lastTemper && !here.includes(q))); if (!pool.length) pool = all; const q = this.rng.pick(pool); if (kind === 'mako') this.lastTemper = q; return q;
  }
  private school(i: number, u: number, v: number, n: number, bay: boolean) {
    const F = () => new Float32Array(n), q: School = { id: i, n, x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), on: new Uint8Array(n).fill(1), cx: 0, cz: 0, spread: 3, fear: 0, sink: 0, ball: bay ? 0.5 : 0, bay }, p = at(u, v);
    for (let k = 0; k < n; k++) { const a = this.rng.range(0, TAU), r = Math.sqrt(this.rng.next()) * (bay ? 9 : 5.5); q.x[k] = p.x + Math.cos(a) * r; q.z[k] = p.z + Math.sin(a) * r; q.y[k] = -0.25; q.vx[k] = this.rng.range(-1, 1); q.vz[k] = this.rng.range(-1, 1); } q.cx = p.x; q.cz = p.z;
    const j = this.s.schools.findIndex((s) => s.id === i); if (j >= 0) this.s.schools[j] = q; else this.s.schools.push(q);
  }
  private swell(age = 0, big = false) { const S = big ? BIGWAVE : SURF, W = G.swell, sp = big ? W.v2 : W.v, v = S.v0 + sp * age, p = at(S.u, v); this.s.swells.push({ id: this.swellN++, big, v0: S.v0, v1: S.v1, top: big ? W.h2 : W.h, x: p.x, z: p.z, yaw: SURF.yaw, half: S.half, w: big ? W.w2 : W.w, h: 0, speed: sp }); if (big) this.emit({ k: 'bigwave' }); }
  /** 还没推完的零头（秒）：画面照速度往前挪这么一点，慢动作里才不一顿一顿 */ get ahead() { return this.rest; }
  private emit(e: SeaEvent) { this.ev.push(e); }
  private slowly(k: number, t: number) { if (this.slowT <= 0 || k <= this.slowK) { this.slowK = k; this.slowT = Math.max(this.slowT, t); } }

  // ───── 浪 ─────
  /** 长浪在这一点抬多高 */
  wave(x: number, z: number) {
    return swellAt(this.s.swells, x, z);
  }
  private swells(dt: number) {
    const s = this.s; this.swellT -= dt; if (this.swellT <= 0) { this.swellT += G.swell.every; this.swell(); } if ((this.bigT -= dt) <= 0) { this.bigT = G.swell.again + this.rng.range(-15, 15); this.swell(0, true); }
    for (let i = s.swells.length - 1; i >= 0; i--) { const q = s.swells[i]!, v0 = uv(q.x, q.z).v; q.x += fx(q.yaw) * q.speed * dt; q.z += fz(q.yaw) * q.speed * dt; const v = uv(q.x, q.z).v, at1 = SURF.v1 - 3.5; if (q.big) { q.h = q.top * smooth(q.v0, q.v0 + 26, v) * smooth(q.v1, q.v1 - 30, v); if (v > q.v1) s.swells.splice(i, 1); continue; } q.h = q.top * smooth(SURF.v0, SURF.v0 + 14, v) * (1 + 0.3 * smooth(at1 - 8, at1, v)) * smooth(SURF.v1 + 4, SURF.v1 - 3, v); // 到了浅水，浪陡然立起来，然后碎掉
      if (v0 < at1 && v >= at1) this.toss(q); if (v > SURF.v1 + 4) s.swells.splice(i, 1); }
  }

  /** 浪碎的那一下：骑在它上头的船被抛出去 */
  private toss(q: { x: number; z: number; yaw: number; w: number; h: number }) { const b = this.s.boat, d = (b.x - q.x) * fx(q.yaw) + (b.z - q.z) * fz(q.yaw); if (b.air || Math.abs(d) > q.w * 1.25 || this.wave(b.x, b.z) < 0.35 * q.h) return; const k = Math.max(0, Math.cos(wrapPi(b.yaw - q.yaw))); b.air = true; b.airT = 0; b.vy = 7.2; b.vx += fx(b.yaw) * 6 * k * b.gas; b.vz += fz(b.yaw) * 6 * k * b.gas; this.emit({ k: 'jump', v: 1 }); }

  // ───── 主循环 ─────
  /** 推进一帧真实时间，返回世界走了多久 */
  tick(rdt: number, i: SeaInput): number {
    this.ev = []; const s = this.s; if (this.slowT > 0) this.slowT -= rdt; s.slow = damp(s.slow, this.slowT > 0 ? this.slowK : 1, this.slowT > 0 ? 40 : 9, rdt); const dt = rdt * s.slow; this.rest += dt; let n = Math.min(24, Math.floor(this.rest / STEP + 1e-6)); this.rest = Math.max(0, this.rest - n * STEP); for (; n > 0; n--) this.step(STEP, i);
    this.flocks(dt); this.returns(dt); this.call(dt); this.stream(dt); if (s.frenzy && (s.frenzy.t -= dt) <= 0) s.frenzy = null; this.shyT -= dt; if (s.held && (s.held.t += dt) > 1.7) s.held = null; if (this.haulT > 0 && (this.haulT -= dt) <= 0) { this.emit({ k: 'haul', n: this.haulN }); s.tally.haul = Math.max(s.tally.haul, this.haulN); if (this.haulN >= G.frenzy.n && !this.inBay(s.boat.x, s.boat.z)) this.feast(); this.haulN = 0; } return dt;
  }
  private step(dt: number, i: SeaInput) {
    const s = this.s; s.t += dt; this.swells(dt); this.boat(dt, i); this.cast(dt, i); this.bait(dt, i); this.biting(dt, i); for (const f of s.fish) this.fish(f, dt); this.skiff(dt); this.rope(dt, i); this.was = i.reel;
  }

  /** 捞得太狠，血腥味散开：附近的大鱼全往这儿赶，走了的也提前回来 */
  private feast() { const s = this.s, b = s.boat; s.frenzy = { x: b.x, z: b.z, t: G.frenzy.t }; for (const q of this.back) if (!q.big) q.t = Math.min(q.t, 1.5); this.emit({ k: 'frenzy', x: b.x, z: b.z }); }

  // ───── 船 ─────
  private boat(dt: number, i: SeaInput) {
    const b = this.s.boat, B = G.boat, aim = this.s.cast.phase === 'charge', m = b.stun > 0 || aim ? 0 : Math.min(1, Math.hypot(i.x, i.y)); if (aim) { const e = Math.exp(-1.8 * dt); b.vx *= e; b.vz *= e; } b.stun = Math.max(0, b.stun - dt); this.bumpT -= dt; this.reefT += dt; const want = m > 0.05 ? face(Math.cos(K) * i.x - Math.sin(K) * i.y, -Math.sin(K) * i.x - Math.cos(K) * i.y) : b.yaw, off = wrapPi(want - b.yaw);
    b.speed = Math.hypot(b.vx, b.vz); b.gas = damp(b.gas, m, 9, dt); let turn = clamp(off * 7, -1, 1) * lerp(B.turn, B.fast, clamp(b.speed / B.top)) * (b.air ? 0.35 : 1) * (m > 0.05 ? 1 : 0);
    // 绳子拽着船头转：没推摇杆时船自己顺过去，推着就拗得过
    const T = this.lastT, r = this.s.rope; if (T > 6 && !b.air) { const a = wrapPi(face(this.pullA.x, this.pullA.z) - b.yaw); turn += clamp(T / 40) * 2.6 * Math.sin(a) * (1 - 0.75 * m) * (r.tail === 'bait' ? 0 : 1); }
    b.yaw = wrapPi(b.yaw + turn * dt); b.lean = damp(b.lean, clamp(-turn / 2.4) * clamp(b.speed / 7) || clamp(-turn / 2.4, -1, 1) * clamp(b.speed / 7), 8, dt);
    if (Math.abs(b.spin) > 0.01) b.spin *= Math.exp(-3.2 * dt); else b.spin = 0;
    let vf = b.vx * fx(b.yaw) + b.vz * fz(b.yaw); let sx = b.vx - fx(b.yaw) * vf, sz = b.vz - fz(b.yaw) * vf;
    if (!b.air) { const side = r.tail === 'fish' && T > 4 ? Math.abs(fx(b.yaw) * this.pullA.z - fz(b.yaw) * this.pullA.x) : 0, push = B.power * m * (0.3 + 0.7 * Math.max(0, Math.cos(off))) * (1 + 0.45 * side) /* 横着顶线开，桨咬得更狠 */, top = B.top; vf += (push - B.power * (vf / top) * Math.abs(vf / top) * (m > 0.05 ? 1 : 0.35)) * dt; if (m <= 0.05) vf *= Math.exp(-B.coast * dt); const g = Math.exp(-B.grip * dt); sx *= g; sz *= g; }
    b.vx = fx(b.yaw) * vf + sx; b.vz = fz(b.yaw) * vf + sz;
    // 出了界，洋流把船推回来
    const ex = b.x - O.x, ez = b.z - O.z, er = Math.hypot(ex, ez); if (er > EDGE) { const k = (er - EDGE) * 2.8; b.vx -= (ex / er) * k * dt; b.vz -= (ez / er) * k * dt; }
    const h0 = this.wave(b.x, b.z); if (!b.air && h0 > 0.05) { const e = 0.5, k = G.swell.push * dt, gx = (this.wave(b.x + e, b.z) - this.wave(b.x - e, b.z)) / (2 * e), gz = (this.wave(b.x, b.z + e) - this.wave(b.x, b.z - e)) / (2 * e); if (gx * fx(b.yaw) + gz * fz(b.yaw) < 0) { b.vx -= gx * k; b.vz -= gz * k; } } /* 船头朝着坡下时，浪推着你走 */ b.x += b.vx * dt; b.z += b.vz * dt;
    // 浪托着船走；坡够陡、冲得够快就飞出去
    const h = this.wave(b.x, b.z), up = (h - h0) / dt; if (b.air) { b.airT += dt; b.vy -= G.g * dt; b.y += b.vy * dt; if (b.y <= h) { this.emit({ k: 'land', v: clamp(-b.vy / 9) }); b.air = false; b.y = h; b.vy = 0; if (this.flying) { this.flying = false; } } }
    else { const fall = b.vy - up; if (fall > 0 && b.vy > 1.9 && up < b.vy * 0.72 && h > 0.5) { b.air = true; b.airT = 0; b.vy = Math.min(G.swell.cap, b.vy * G.swell.kick); b.y = h; b.vx += fx(b.yaw) * G.swell.fling * b.gas; b.vz += fz(b.yaw) * G.swell.fling * b.gas; this.emit({ k: 'jump', v: clamp(b.vy / G.swell.cap) }); } else { b.vy = Math.max(up, b.vy * Math.exp(-7 * dt)); b.y = h; } }
    this.collide();
  }
  /** 礁石、浅礁、小船、岸 */
  private collide() {
    const s = this.s, b = s.boat, R = G.boat.r; const hit = (nx: number, nz: number, deep: number, soft = false) => { const o = Math.min(deep, 0.1); /* 落在石头上也是滑下来，不许一下子闪到旁边 */ b.x += nx * o; b.z += nz * o; const vn = b.vx * nx + b.vz * nz; if (vn < 0) { const k = soft ? 1 : 1.35; b.vx -= nx * vn * k; b.vz -= nz * vn * k; if (vn < -3.5 && this.bumpT <= 0) { this.bumpT = 0.4; if (soft) this.emit({ k: 'ground', x: b.x - nx * R, z: b.z - nz * R }); else this.emit({ k: 'bump', x: b.x - nx * R, z: b.z - nz * R, v: clamp(-vn / 14) }); } } };
    for (const c of s.rocks) { if (b.air && b.y > c.h - (b.vy > 0 ? 1.1 : 0)) continue; const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), m = c.r + R; if (d >= m || d < 1e-4) continue; if (b.air && b.vy < 0 && d < c.r && b.y > c.h - 1) { b.vy = Math.sqrt(19.4 + 2 * G.g * Math.max(0, c.h - b.y)); const v = Math.hypot(b.vx, b.vz) || 1, k = Math.max(1, 6 / v); b.vx *= k; b.vz *= k; this.emit({ k: 'land', v: 0.7 }); continue; } /* 落在矮石头顶上：蹦一下弹开 */ hit(dx / d, dz / d, m - d); }
    let over = false; for (const q of s.reefs) { const [d, nx, nz] = seg(b.x, b.z, q.x0, q.z0, q.x1, q.z1), m = q.r + 0.4; if (d < m) { if (b.air && b.y > 0.25) over = true; else hit(nx, nz, m - d, true); } } if (over) this.flying = true; else if (this.flying && !b.air) this.flying = false; if (over && this.reefT > 3) { this.reefT = 0; this.emit({ k: 'overreef' }); this.trick('hop'); }
    const k = s.skiff; if (k.mood !== 'home') { const L = 1.9, [d, nx, nz] = seg(b.x, b.z, k.x + fx(k.yaw) * L, k.z + fz(k.yaw) * L, k.x - fx(k.yaw) * L, k.z - fz(k.yaw) * L), m = 1 + R; if (d < m && !(b.air && b.y > 1.6)) { const vo = b.vx * fx(GATE.out) + b.vz * fz(GATE.out); if (k.mood === 'stuck' && -(nx * fx(GATE.out) + nz * fz(GATE.out)) > 0.4 && (vo > 3 || b.gas > 0.5)) this.shove(vo); /* 从里头往外顶，也能把它顶松 */ hit(nx, nz, m - d); if (k.mood === 'tow') { k.vx -= nx * 1.2; k.vz -= nz * 1.2; } } }
    if (this.w.depth(b.x, b.z) < 0.9) { const e = 1.5, gx = this.w.depth(b.x + e, b.z) - this.w.depth(b.x - e, b.z), gz = this.w.depth(b.x, b.z + e) - this.w.depth(b.x, b.z - e), l = Math.hypot(gx, gz) || 1; hit(gx / l, gz / l, 0.12, true); }
  }

  // ───── 饵 ─────
  /** 甩竿：按住蓄力，落点顺着方向越走越远；松手甩出去；拇指滑出键就不甩了 */
  private cast(dt: number, i: SeaInput) {
    const s = this.s, c = s.cast, r = s.rope, b = s.boat, C = G.cast, q = s.bait; if (!i.reel) this.armed = true; this.still = i.reel ? 0 : this.still + dt; this.down = i.reel && this.armed ? this.down + dt : 0; if (this.still > C.calm) this.numb = false; if (c.phase === 'idle') { if (r.tail !== 'none') return; if (this.wait > 0) { if ((this.wait -= dt) <= 0) this.emit({ k: 'ready' }); return; } if (!i.reel || !this.armed || b.stun > 0 || (this.numb && this.down < C.firm)) return; this.numb = false; c.phase = 'charge'; c.k = 0; c.yaw = this.toward(b.yaw, 0.95); this.emit({ k: 'charge0' }); }
    if (c.phase === 'charge') {
      if (i.cancel || b.stun > 0) { c.phase = 'idle'; c.k = 0; this.armed = false; return; } const m = Math.hypot(i.x, i.y); if (m > 0.3) { const want = this.toward(face(Math.cos(K) * i.x - Math.sin(K) * i.y, -Math.sin(K) * i.x - Math.cos(K) * i.y), 0.2); c.yaw = wrapPi(c.yaw + clamp(wrapPi(want - c.yaw), -7 * dt, 7 * dt)); }
      const near = s.fish.some((f) => f.mood === 'roam' && Math.hypot(f.x - c.x, f.z - c.z) < C.slow); if (i.reel) { c.k = Math.min(1, c.k + (dt / C.full) * (near ? 0.5 : 1)); } this.spot(c); if (i.reel) return;
      c.phase = 'fly'; c.t = 0; r.tail = 'bait'; r.wraps.length = 0; r.fray = 0; q.x = b.x; q.z = b.z; q.y = b.y + 2.2; q.vx = q.vz = q.vy = 0; q.air = true; q.swing = q.skim = 0; this.hold0 = { x: b.x, z: b.z }; this.emit({ k: 'cast', far: c.far }); return;
    }
    // 在天上：一道高高的弧
    const T = lerp(C.fly[0], C.fly[1], clamp((c.far - C.near) / (C.far - C.near))); c.t = Math.min(1, c.t + dt / T); const u = c.t, x = lerp(this.hold0.x, c.x, u), z = lerp(this.hold0.z, c.z, u), hi = 2.5 + c.far * 0.17; q.vx = (c.x - this.hold0.x) / T; q.vz = (c.z - this.hold0.z) / T; q.x = x; q.z = z; q.y = lerp(b.y + 2.2, 0, u) + 4 * hi * u * (1 - u); q.vy = 0; q.yaw = face(q.vx, q.vz); r.wraps.length = 0; r.span = r.len = Math.max(G.bait.near, Math.hypot(q.x - b.x, q.z - b.z)); if (u < 1) return;
    c.phase = 'idle'; c.k = 0; q.air = false; q.y = 0; q.vx = q.vz = 0; this.lay(); r.len = Math.max(G.bait.near + 0.6, r.span + 0.3); this.idleT = 0; this.pullT = 0; this.nip = null; this.emit({ k: 'splash', x: q.x, z: q.z, far: c.far }); for (const f of s.fish) { if (f.mood !== 'roam' || f.big) continue; const d = Math.hypot(f.x - q.x, f.z - q.z), m = this.mind.get(f.id)!; if (d < C.splat && f.temper === 'feint') this.spook(f, m); else if (d < C.splat) m.fear = 0.5; } // 砸在头上：滑头扭头就跑，别的愣一下
  }
  private hold0 = { x: 0, z: 0 }; /** 上一下是几时按的、水里那饵上一下又是几时点的 */ private pressAt = -9; private tapAt = -9;
  /** 往这边甩：正好有影子在附近的方向上，就对准它。spread 为左右各让多少 */
  private toward(yaw: number, spread: number) { const b = this.s.boat; let best = yaw, top = spread; for (const f of this.s.fish) { if (f.mood !== 'roam' || f.big) continue; const d = Math.hypot(f.x - b.x, f.z - b.z); if (d > G.cast.far || d < 5) continue; const a = face(f.x - b.x, f.z - b.z), e = Math.abs(wrapPi(a - yaw)) * (0.6 + d / 60); if (e < top) { top = e; best = a; } } return best; }
  /** 会落在哪：石头上、岸上、海外头都不行，往回缩到能落的地方 */
  private spot(c: CastState) { const b = this.s.boat, C = G.cast, inn = this.inBay(b.x, b.z), ok = (d: number, a: number) => { const x = b.x + fx(a) * d, z = b.z + fz(a) * d; return this.w.depth(x, z) > 1 && this.inBay(x, z) === inn && Math.hypot(x - O.x, z - O.z) < EDGE + 6 && this.s.rocks.every((q) => Math.hypot(x - q.x, z - q.z) > q.r + 0.8) && this.s.reefs.every((q) => seg(x, z, q.x0, q.z0, q.x1, q.z1)[0] > q.r + 0.4); }; const top = lerp(C.near, C.far, c.k); let d = top, a = c.yaw; for (let j = 0; j < 17; j++) { a = c.yaw + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.35; for (d = top; d > 4 && !ok(d, a); ) d -= 1; if (ok(d, a)) break; } /* 正对着石头：往旁边偏到能落的地方 */ c.far = d; c.x = b.x + fx(a) * d; c.z = b.z + fz(a) * d; }
  private spook(f: FishState, m: Mind) { if (m.dash > 0) return; m.fear = 0; m.dash = G.shade.dash; m.want = face(f.x - this.s.boat.x, f.z - this.s.boat.z) + this.rng.range(-0.5, 0.5); f.appetite = 0; if (f.mood === 'keen') this.mood(f, 'roam'); this.emit({ k: 'spook', id: f.id, x: f.x, z: f.z }); }
  /** 咬钩：漂点一下，沉下去；沉的那一刻新按一下就是刺中，越准越好，像赛车起步。不按也自己挂上，绝不磨蹭 */
  private biting(dt: number, i: SeaInput) {
    const s = this.s, n = this.nip, o = s.float, H = G.hook; if (i.reel && !this.was && !o.sunk) this.tapAt = s.t; if (!n || s.rope.tail !== 'bait') { o.sunk = false; o.left = 0; o.dip = damp(o.dip, 0, 10, dt); this.nip = null; return; } const f = s.fish.find((q) => q.id === n.id); if (!f || f.mood !== 'strike') { this.nip = null; return; }
    const t0 = n.t; n.t += dt; const q = s.bait; { const ex = q.x - fx(f.yaw) * f.draw * 0.42 - f.x, ez = q.z - fz(f.yaw) * f.draw * 0.42 - f.z, e = Math.min(1 - Math.exp(-14 * dt), (30 * dt) / (Math.hypot(ex, ez) || 1)); f.x += ex * e; f.z += ez * e; } f.vx = q.vx; f.vz = q.vz; f.t = 0; if (n.t < 0) { o.dip = 0.45 * Math.sin(Math.PI * clamp(1 + n.t / H.nip)); return; }
    if (t0 < 0) { o.sunk = true; this.emit({ k: 'gulp', id: f.id }); } o.dip = damp(o.dip, 1, 26, dt); o.left = Math.max(0, H.sink - n.t); if (i.reel && !this.was) this.bite(f, false, n.t <= H.perfect && s.t - this.tapAt > 0.3 ? 2 : 1); /* 一通狂点碰上的，不算完美 */ else if (n.t >= H.sink || (i.reel && n.held && n.t > 0.2)) this.bite(f, false, 0);
  }
  private bait(dt: number, i: SeaInput) {
    const s = this.s, q = s.bait, r = s.rope, b = s.boat, B = G.bait; this.hopCool -= dt; if (r.tail !== 'bait' || s.cast.phase === 'fly') return;
    // 按住空收，越收越快；开着船拖，线自己收到一截；别的时候甩多远就是多远
    const busy = !!this.nip; this.pullT = i.reel && !busy ? this.pullT + dt : 0; if (i.reel && !busy) r.len = Math.max(B.near, r.len - lerp(B.reel, B.rush, smooth(0.35, 1.3, this.pullT)) * dt); else if (b.speed > 4 && r.len > B.troll) r.len = Math.max(B.troll, r.len - 14 * dt); r.reeling = i.reel; if (r.len <= B.near + 0.05 && i.reel) { r.tail = 'none'; r.wraps.length = 0; this.wait = 0.12; this.armed = false; this.emit({ k: 'reeled' }); return; }
    if (i.reel && !this.was && !q.air && !busy && this.hopCool <= 0) { // 点一下，饵就蹦一下
      this.hopCool = B.gap; q.air = true; q.vy = B.hop; const dx = this.pullB.x, dz = this.pullB.z, l = Math.hypot(dx, dz) || 1; q.vx += (dx / l) * 2.2; q.vz += (dz / l) * 2.2; this.emit({ k: 'hopbait', x: q.x, z: q.z });
    }
    const h = this.wave(q.x, q.z), sp = Math.hypot(q.vx, q.vz); if (q.air) { q.vy -= G.g * dt; q.y += q.vy * dt; if (q.y <= h && q.vy < 0) { q.air = false; q.y = h; this.emit({ k: 'plop', x: q.x, z: q.z, v: 0.25 }); q.vy = 0; } } else { const e = Math.exp(-B.water * dt); q.vx *= e; q.vz *= e; q.y = damp(q.y, h + (sp > 5 ? 0.05 : -0.9 * smooth(5, 1, sp)), 6, dt); }
    q.x += q.vx * dt; q.z += q.vz * dt; for (const c of s.rocks) { const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz), m = c.r + 0.35; if (d < m && d > 1e-4) { const nx = dx / d, nz = dz / d, vn = q.vx * nx + q.vz * nz; q.x += nx * (m - d); q.z += nz * (m - d); if (vn < 0) { q.vx -= nx * vn; q.vz -= nz * vn; } } }
    // 绳子拉直了就拽着它走：只去掉往外的那份速度，横着的留着，所以急转弯会把它甩出去
    this.lay(); if (r.span > r.len) { const o = r.span - r.len, d = this.pullB, l = Math.hypot(d.x, d.z) || 1, nx = d.x / l, nz = d.z / l; q.x += nx * o; q.z += nz * o; const A = this.pullA, along = b.vx * -A.x + b.vz * -A.z, vn = q.vx * nx + q.vz * nz, need = Math.max(0, along) + (i.reel && !busy && r.len > B.near ? Math.min(14, lerp(B.reel, B.rush, smooth(0.35, 1.3, this.pullT))) : 0); if (vn < need) { q.vx += nx * (need - vn); q.vz += nz * (need - vn); } }
    const side = Math.abs(q.vx * -fz(b.yaw) + q.vz * fx(b.yaw)); q.swing = damp(q.swing, q.air ? 0 : clamp((side - 3) / 8), side > 3 ? 9 : 3, dt); q.skim = damp(q.skim, q.air ? 0 : smooth(5, 11, sp), 6, dt); if (sp > 0.6) q.yaw = dampAngle(q.yaw, face(q.vx, q.vz), 9, dt);
    r.tension = damp(r.tension, 0.1 + 0.1 * clamp(sp / 14) + (i.reel ? 0.08 : 0), 10, dt); this.lastT = 0;
    // 靠近搁浅的小船：船上的人一把抓住绳子
    const k = s.skiff; if (k.mood === 'stuck' && this.shyT <= 0 && (Math.hypot(k.x - q.x, k.z - q.z) < 3.4 || Math.hypot(k.x - b.x, k.z - b.z) < 6.8)) { r.tail = 'skiff'; this.nip = null; r.wraps.length = 0; r.len = Math.max(6.5, Math.hypot(k.x - b.x, k.z - b.z) + 0.5); r.fray = 0; this.tieT = 0; this.emit({ k: 'grab' }); }
  }
  private end(): End { const s = this.s, r = s.rope; if (r.tail === 'fish' && s.hooked) return s.hooked; if (r.tail === 'skiff') return SK(s.skiff.x, 0.3, s.skiff.z); return s.bait; }
  private lay() { const s = this.s, r = s.rope, a = BT(s.boat.x, s.boat.y + 0.6, s.boat.z), b = this.end(), o = lay(r, a, b, s.rocks); if (o.on) this.emit({ k: 'wrap', x: o.on.x, z: o.on.z }); else if (o.off) this.emit({ k: 'unwrap' }); pulls(r, a, b, this.pullA, this.pullB); }

  // ───── 线 ─────
  /** 竿弯 x 米时的拉力，和反过来拉力 T 时竿弯几米 */
  private load(x: number) { const R = G.line.rod; return x <= 0 ? 0 : R.k * x + R.k3 * x * x * x; }
  private bent(T: number) { const R = G.line.rod; if (T <= 0) return 0; let x = Math.cbrt(T / R.k3); for (let n = 0; n < 5; n++) x -= (this.load(x) - T) / (R.k + 3 * R.k3 * x * x); return Math.max(0, x); }
  /** 线上没鱼：松紧清掉 */
  private idle(dt: number) { const o = this.s.tug; o.red = o.lax = false; o.heat = damp(o.heat, 0, 8, dt); o.strain = o.shake = o.slack = o.lift = o.zone = 0; o.gold = false; this.s.ring = null; o.gain = damp(o.gain, 0, 8, dt); this.press = this.reel = this.hot = this.last = 0; this.grip = false; if (this.s.rope.tail !== 'skiff') this.s.boat.tow = damp(this.s.boat.tow, 0, 6, dt); }
  /** 头一条（鲨鱼、鲯鳅各算各的）让着新手 */
  private green(f: FishState) { return f.kind === 'mako' ? !this.s.tally.mako : !this.s.tally.mahi; }
  private rope(dt: number, i: SeaInput) {
    const s = this.s, r = s.rope, b = s.boat, L = G.line, o = s.tug, f = s.hooked; r.reeling = i.reel;
    if (r.tail === 'none') { r.tension = damp(r.tension, 0, 8, dt); r.span = r.len = G.bait.near; this.lastT = 0; r.fray = 0; this.idle(dt); return; } if (r.tail === 'bait') { this.idle(dt); return; } if (r.tail === 'skiff') { this.idle(dt); this.hawser(dt, i); return; } if (!f) { r.tail = 'none'; return; }
    const m = this.mind.get(f.id)!, old = this.grip, held = (this.grip = i.reel && b.stun <= 0), air = f.mood === 'leap' || f.mood === 'flip', under = f.mood === 'hooked' && (f.deed === 'sink' || f.deed === 'lurk' || f.deed === 'rise'), belly = f.mood === 'belly', q = f.big ? 0.85 : f.kind === 'mahi' ? 0.6 : 1, full = f.big ? L.full.big : L.full[f.kind as 'mahi'], was = r.span, len0 = r.len, T0 = this.lastT;
    if (f.mood !== 'hooked') m.rush = 0; if (m.rush > 0) { this.lay(); r.len = r.span; this.lastT = 0; r.tension = damp(r.tension, 0.12, 8, dt); r.fray = 0; o.heat = damp(o.heat, 0, 8, dt); o.red = o.lax = false; o.slack = 0; this.press = this.reel = 0; b.vx += this.pullA.x * 5 * dt; b.vz += this.pullA.z * 5 * dt; return; } // 它正朝船猛窜：不算松紧
    if (held && !old) this.pressAt = s.t; m.lit = m.gold > 0 ? m.lit + dt : 0; if (m.gold <= 0) m.yank = false; else if (held && s.t - this.pressAt < 0.2) m.yank = true; /* 亮之前一眨眼按的也算 */ if (m.yank && m.lit > G.haul.blink && !m.lift && !m.lock) { this.hoist(f, m); return; }
    this.lay(); if (m.easy > 0) { m.easy -= dt; r.len = Math.min(r.len, r.span); } const rate = clamp((r.span - was) / dt, -30, 30), hug = Math.exp(-G.rope.hug * turns(r)), low = f.mood === 'hooked' ? Math.max(G.rope.min, Math.min(1.4 + f.draw * 0.55, r.span + 0.1)) /* 它贴到船边来了，线也跟着收得这么短：按着就不许算松 */ : G.rope.min;
    // 竿：摇杆横着推，竿就往那边压，竿尖探出去好几米，鱼嘴立刻就觉着了
    { const u = b.stun > 0 ? 0 : Math.min(1, Math.hypot(i.x, i.y)), wx = Math.cos(K) * i.x - Math.sin(K) * i.y, wz = -Math.sin(K) * i.x - Math.cos(K) * i.y, A0 = this.pullA, l = Math.hypot(A0.x, A0.z) || 1, k = (wx * A0.z - wz * A0.x) / l, px = (A0.z / l) * k, pz = (-A0.x / l) * k; this.tipX = damp(this.tipX, px * L.reach, 7, dt); this.tipZ = damp(this.tipZ, pz * L.reach, 7, dt); const v = Math.abs(b.vx * A0.z - b.vz * A0.x) / l; this.side = damp(this.side, clamp(Math.max(Math.abs(k) * (u > 0.05 ? 1 : 0), (v - 2) / 7)), 9, dt); }
    // 手：按着就越压越紧，一松开闸就开
    this.offT = held ? 0 : this.offT + dt; this.press = held && T0 > 1.5 ? Math.min(1, this.press + dt / L.grip) : !held && this.offT < L.linger ? this.press : Math.max(0, this.press - dt / (held ? 0.35 : L.recall));
    // 摇轮子：线空着摇得飞快，吃上劲就沉，劲大到头就摇不动；手要先使一会儿劲才摇得起来
    const go = held ? (r.len > r.span + 0.3 ? L.slack : belly ? L.haul * clamp(1.6 - T0 / (L.stall * q), 0.6, 1) : (f.mood === 'hooked' && !f.surge ? G.haul.pull : L.wind) * clamp(1 - T0 / (L.stall * q))) : 0; this.reel = damp(this.reel, go, go > this.reel ? 1 / L.ramp : 16, dt); const l0 = r.len; r.len = Math.max(low, r.len - this.reel * dt);
    // 线不会伸长：两头多出来的那截全靠竿弯。劲比闸咬得住的大，线就往外滑，越猛滑得越快
    let x = r.span - r.len; const lim = Math.min(belly ? full * 0.62 : 99, (held ? lerp(L.drag, L.hold, this.press * this.press) : L.drag) * q * (b.stun > 0 ? 0.4 : 1)) / hug; /* 翻了肚皮的随便收，绷不断 */ if (x > 0 && r.len < L.max) { const over = this.load(x) - lim; if (over > 0) { r.len = Math.min(L.max, r.len + Math.min((over / (held ? lerp(L.free, L.thick, this.press) : L.free)) * dt, x - this.bent(lim))); x = r.span - r.len; } }
    const most = belly ? this.bent(full * 0.7) : f.deed === 'rise' && under ? this.bent(6) /* 它自己往上拱，线不吃劲 */ : !held && r.len < L.max ? Math.min(L.rod.max, this.bent(lim * 1.7)) /* 松着手：来多大劲都顺着放出去，不会绷 */ : L.rod.max; if (x > most) { r.len = r.span - most; x = most; } else if (r.len > L.max) r.len = Math.max(L.max, r.len - 20 * dt); // 竿弯到底，硬的也得往外滑
    const T = x > 0 ? clamp(this.load(x) + L.rod.c * rate * clamp(x) * (rate > 0 ? 1 : 0.5), 0, 80) : 0; this.lastT = T; r.tension = damp(r.tension, Math.min(1.3, T / full), 16, dt); if (T <= 0 && r.tension < 0.02) r.tension = 0; b.tow = damp(b.tow, clamp((T * hug - 7) / 16), 6, dt); o.gain = damp(o.gain, (len0 - r.len) / dt, 7, dt);
    // 喘着的时候，绷着线收回来的每一米都磨掉它一截力气；离得近了，金区跟着长。体力只降不涨
    const calm = (f.mood === 'hooked' && !f.surge) || belly; m.held = calm && held ? m.held + dt : 0; if (m.held > G.haul.tried) m.won = Math.max(m.won, 1); if (calm && held && T0 > 1) { const w = Math.max(0, l0 - r.len); m.won += w; if (f.mood === 'hooked') f.tired = clamp(f.tired + w * G.haul.grind); this.widen(f, m); } o.zone = m.zone;
    if (this.ripe(f, m)) { if (!m.fought && f.mood === 'hooked') this.stand(f, m); else { if (m.gold <= 0) { this.emit({ k: 'gold', id: f.id }); f.dur = Math.max(f.dur, f.t + G.haul.glow + 0.1); } m.gold = G.haul.glow; } } else m.gold = calm ? Math.max(0, m.gold - dt) : 0; /* 亮过就作数：漂出去了也还亮足一秒半 */ o.gold = m.gold > 0; if (m.lit > 2 * G.haul.blink && held && !m.lift && f.mood === 'hooked' && r.len <= low + 0.2 && Math.hypot(f.x - b.x, f.z - b.z) < low + 1) { this.hoist(f, m); return; } /* 一直按着拖到船边的，也挑上来 */
    // 由松变紧，两头又正猛地分开：啪的一下
    if (r.len > r.span + 0.05) this.slackAt = s.t; if (T > 2 && s.t - this.slackAt < 0.2 && rate > 3 && s.t - this.tautAt > 0.35) { this.tautAt = s.t; this.emit({ k: 'taut', v: clamp((rate - 2) / 15) }); }
    if (this.judge(f, m, T / full, Math.max(0, r.len - r.span), air, belly, dt)) return;
    // 两头受力
    const A = this.pullA, B = this.pullB, back = ((air ? Math.min(T, 7) : T) * hug * (belly ? 0.3 : f.kind === 'mahi' ? 0.7 : 1)) / L.hull; /* 翻了肚皮的是它漂过来，不是船被拽过去 */ b.vx += A.x * back * dt; b.vz += A.z * back * dt; if (b.air) b.vy += Math.max(-6, A.y * back * 0.35) * dt;
    if (r.span > L.max + 2 && rate > 0) { const v = rate * 0.5; f.vx += B.x * v; f.vz += B.z * v; b.vx += A.x * v * 0.5; b.vz += A.z * v * 0.5; } // 线放到头了，硬拽住
    const M = FISH[f.kind as 'mahi'].mass * (f.big ? 1.6 : 1), a = air && r.span <= L.max ? (held && m.leaps > 1 ? G.ring.pull : Math.min(T / M, G.rope.air)) /* 空中按住：把它往船边拽，落点跟着挪 */ : T / M; if (!m.lift) { f.vx += B.x * a * dt; f.vz += B.z * a * dt; } if (belly && held && T > 1) { const e = 1 - Math.exp(-5 * dt), l = Math.hypot(B.x, B.z) || 1; const w = r.wraps.length > 0, go = L.haul + (w ? Math.max(0, -(b.vx * A.x + b.vz * A.z)) : 0), tx = (B.x / l) * go + (w ? 0 : b.vx), tz = (B.z / l) * go + (w ? 0 : b.vz); f.vx += (tx - f.vx) * e; f.vz += (tz - f.vz) * e; } /* 没了力气的，按住就稳稳漂过来，船怎么转都行 */ m.rage = clamp(m.rage + (!f.surge ? -dt / 0.5 : !held ? -dt / L.soothe : T > full * 0.25 ? (dt / L.rage) * (b.gas > 0.5 && b.vx * A.x + b.vz * A.z > 4 ? 0.45 : 1) : -dt / L.sulk), 0, L.fury); /* 它使劲的时候一直拽着不放，它越来越疯，松一松才消气；它喘的时候随便收 */ m.hoist = f.deed === 'lurk' && f.mood === 'hooked' ? clamp(m.hoist + (held && T > 6 ? (dt / 1.3) * clamp(T / 22, 0.3, 1.2) : -0.7 * dt)) : 0; o.lift = m.hoist;
    if (f.mood === 'hooked' && !under) this.steer(f, m, T, M, dt); if (belly && f.mood === 'belly' && m.spent) f.t = Math.min(f.t, f.dur - (held ? 0.5 : 0)); if (m.gold > 0 && f.mood === 'hooked') { f.t = Math.min(f.t, f.dur - 0.05); f.brew = 0; } /* 金光亮着，它就耷着头不动 */ this.strain(f, T, M, dt);
    if (under && m.hoist >= 1) this.flip(f, 'yank'); // 趁它歇在船底下，一口气拽上来
  }
  /** 太紧还是太松。返回这条鱼跑了没有 */
  private judge(f: FishState, m: Mind, H: number, slack: number, air: boolean, belly: boolean, dt: number): boolean {
    const s = this.s, r = s.rope, o = s.tug, L = G.line, g = this.green(f) ? 0 : 1; o.heat = damp(o.heat, H, 18, dt); if (H <= 0 && o.heat < 0.01) o.heat = 0; o.slack = slack;
    if (!this.grip || belly || f.mood === 'flip' || m.lock) { o.red = false; this.hot = 0; } else if (!o.red) { this.hot = H > L.red ? this.hot + dt : 0; if (this.hot > L.blink) { o.red = true; this.emit({ k: 'red' }); } } else if (H < L.cool) { o.red = false; this.hot = 0; }
    r.fray = clamp(r.fray + (o.red && H > 0 ? (dt / L.snap[g]!) * (1 + L.over * clamp(H - L.red, 0, 0.6)) : H < L.quiet ? -(dt / L.ease) * (H <= 0.05 ? 2 : 1) : 0)); /* 真松下来了才算缓过来，绷着不红也不会自己好 */ o.strain = r.fray; if (r.fray >= 1) { this.emit({ k: 'snap' }); this.drop(); return true; }
    if (!o.lax) { if (slack > L.lax && !belly && !air) { o.lax = true; this.emit({ k: 'lax' }); } } else if (slack < L.snug || belly || m.lift) o.lax = false;
    const slip = o.lax && f.mood === 'hooked'; f.loose = clamp(f.loose + (slip ? (dt / L.shake[g]!) * (m.gold > 0 ? 0 : 1) * (1 + 0.6 * clamp((slack - 2.5) / 5)) * (f.deed === 'lurk' || f.deed === 'rise' || f.deed === 'sink' ? 0.5 : 1) : o.lax ? 0 : -dt / L.calm)); o.shake = f.loose;
    if (f.loose < 1 || !slip) { this.last = 0; return false; } if (this.last <= 0) this.emit({ k: 'shake', id: f.id }); this.last += dt; if (this.last < L.last[g]!) return false; this.emit({ k: 'spit', kind: f.kind }); this.drop(); return true;
  }
  /** 拉力拽在嘴上：正后方拽不转它，越靠侧面越扳得动；扳过去了，它就认了这个方向 */
  private steer(f: FishState, m: Mind, T: number, M: number, dt: number) {
    if (T < 1.5) return; const L = G.line, B = this.pullB, D = this.s.rope.wraps.length ? 0 : 1 / Math.max(4, this.s.rope.span), sn = Math.sin(wrapPi(face(B.x + this.tipX * D, B.z + this.tipZ * D) - f.yaw)), k = ((0.25 + 0.75 * this.side) / (1 + L.deaf * m.rage)) /* 疯了就扳不动，松一松再扳 */ * (f.surge ? (f.deed === 'flee' || f.deed === 'dart' ? 1 : 0.6) : 1.6), tq = clamp(L.nose * (T / Math.max(1.6, M)) * Math.sign(sn) * Math.abs(sn) ** L.sly * k, -L.spin, L.spin) * dt; f.yaw = wrapPi(f.yaw + tq); m.course = wrapPi(m.course + tq * L.keep); const W = G.wind, w = Math.abs(tq); m.puff -= w * W.puff.turn; f.tired = clamp(f.tired + w * W.tire.turn);
  }
  /** 小船那头是系死的硬绳子，不放线、不断 */
  private hawser(dt: number, i: SeaInput) {
    const s = this.s, r = s.rope, b = s.boat, k = s.skiff, R = G.rope, grip = i.reel && b.stun <= 0, was = r.span; this.lay(); const rate = (r.span - was) / dt, hug = Math.exp(-R.hug * turns(r)); let T = r.span > r.len ? R.k * (r.span - r.len) + R.c * Math.max(0, rate) : 0; if (grip) r.len = Math.max(6, r.len - (T < 1 ? R.slack : R.reel * clamp(1 - T / R.stall)) * dt); r.len = Math.max(r.len, r.span - 1.6); T = Math.min(T, 115);
    if (T > 26 && this.lastT < 8 && s.t - this.tautAt > 0.25) { this.tautAt = s.t; this.emit({ k: 'taut', v: clamp(T / 80) }); } this.lastT = T; r.tension = damp(r.tension, Math.min(0.8, T / R.full), 16, dt); r.fray = 0; const A = this.pullA, B = this.pullB, back = T * hug; b.vx += A.x * back * dt; b.vz += A.z * back * dt; if (b.air) b.vy += Math.max(-6, A.y * back * 0.35) * dt; b.tow = damp(b.tow, clamp((back - 14) / 26), 6, dt);
    if (k.mood === 'tow') { k.vx += (B.x * T * dt) / G.skiff.mass; k.vz += (B.z * T * dt) / G.skiff.mass; return; } const loose = k.loose; this.pry(T, dt); if (k.mood === 'stuck') { this.tieT = k.loose > loose ? 0 : T > 5 || b.gas > 0.5 ? this.tieT + dt : this.tieT; if (this.tieT > 4) { this.tieT = 0; this.shyT = 12; this.emit({ k: 'letgo' }); this.drop(); } }
  }
  /** 横着拽、往上提，都能让它歪。攒够了就翻 */
  private strain(f: FishState, T: number, m: number, dt: number) {
    const d = FISH[f.kind as 'mahi'], q = this.mind.get(f.id)!, b = this.s.boat; if (f.mood !== 'hooked') { f.tilt = damp(f.tilt, 0, 3, dt); q.push = 0; return; } const B = this.pullB, sp = Math.hypot(f.vx, f.vz), lat = Math.abs(B.x * -fz(f.yaw) + B.z * fx(f.yaw)), lift = b.air && b.stun <= 0 && b.y > 1 ? clamp(B.y * 5) : 0;
    if (q.calm > 0 || q.lift) { q.push = 0; f.tilt = damp(f.tilt, 0, 5, dt); return; } q.fast = Math.max(sp, damp(q.fast, sp, 2.5, dt)); const back = Math.max(0, -(B.x * fx(f.yaw) + B.z * fz(f.yaw))), a = (T / m) * lat * clamp((sp - 3) / 9), up = (T / m) * lift * 1.5, round = this.s.rope.wraps.length > 0, plain = f.kind === 'mako' && f.deed === 'flee' && q.passed > 2.2 && !round, /* 它一门心思往外逃的时候站得最稳，得等它冲过来、擦过去，或者绕上柱子、借着浪 */ trip = plain ? 0 : ((T / m) * back - d.trip * (round ? 0.85 : 1)) * clamp((q.fast - 6) / 6); /* 跑得正快，绳子被柱子死死别住：一头栽倒 */ const guard = plain ? G.mako.firm : f.kind === 'mako' && ((f.temper === 'double' && q.combo < G.mako.again) || (f.temper === 'feint' && !q.faked)) ? G.mako.guard : 1, firm = d.firm * (1 - 0.5 * f.tired) * (f.big ? 1.3 : 1) * (f.kind === 'mako' && q.passed < 2.2 ? 0.8 : 1); /* 刚冲过头，脚底下没根：这会儿横着一拽最容易翻 */ q.push += Math.min(firm / TIP, Math.max(0, a - d.give * guard, up - d.give * 0.4, trip)) * dt; q.push *= Math.exp(-0.9 * dt); f.tilt = clamp(q.push / firm); if (q.push < firm) return;
    this.flip(f, this.s.rope.wraps.length ? 'pillar' : up > a ? 'wave' : f.kind === 'mako' && (q.passed < 2.2 || f.deed === 'charge') ? 'turn' : 'yank');
  }
  /** 失衡：翻出水面，打着滚飞起来 */
  private flip(f: FishState, how: Trick) {
    const q = this.mind.get(f.id)!, B = this.pullB, hooked = this.s.hooked === f; this.mood(f, 'flip'); q.push = 0; q.from = how; q.flips++; f.tilt = 1; const charging = f.deed !== 'flee' && f.deed !== 'burst'; f.tired = clamp(f.tired + (how === 'breach' ? G.haul.breach : G.haul.flip)); q.hoist = 0; q.puff = 0; if (hooked && this.s.rope.wraps.length) q.spent = true; /* 线还绕着柱子，得一圈圈退出来：你按着它就一直躺着 */ const up = how === 'crash' ? 5 : how === 'breach' ? 11.5 : 9.2; f.vy = up; f.y = Math.max(f.y, Math.min(f.y + 0.3, this.wave(f.x, f.z) - 0.35)); const l = Math.hypot(B.x, B.z) || 1; f.vx *= how === 'crash' ? 0.3 : 0.35; f.vz *= how === 'crash' ? 0.3 : 0.35; if (hooked && how !== 'crash' && how !== 'breach') { f.vx += (B.x / l) * 5; f.vz += (B.z / l) * 5; } this.aim(f); this.emit({ k: 'flip', id: f.id, kind: f.kind, x: f.x, z: f.z, how, size: f.draw }); if (how !== 'crash' || charging) this.trick(how); this.slowly(0.3, 0.32); if (hooked) this.s.rope.len = Math.max(this.s.rope.len, this.s.rope.span);
  }
  private aim(f: FishState) { const t = (f.vy + Math.sqrt(Math.max(0, f.vy * f.vy + 2 * G.g * Math.max(0, f.y - 0.6)))) / G.g; f.landT = t; f.landX = f.x + f.vx * t; f.landZ = f.z + f.vz * t; }
  private trick(id: Trick) { const n = (this.s.tally.tricks[id] ?? 0) + 1; this.s.tally.tricks[id] = n; if (n === 1) this.emit({ k: 'trick', id }); }
  private drop() { const s = this.s, f = s.hooked; s.hooked = null; s.rope.tail = 'none'; s.rope.wraps.length = 0; s.rope.fray = 0; this.lastT = 0; this.wait = 0.7; this.armed = false; this.numb = true; this.nip = null; s.ring = null; if (f) { if (f.mood === 'hooked') this.mood(f, 'miss', 2.5); f.appetite = 0; } if (s.skiff.mood === 'tow') this.thank(); }

  // ───── 小船 ─────
  private pry(T: number, dt: number) {
    const k = this.s.skiff, S = G.skiff, B = this.pullB, along = B.x * fx(GATE.out) + B.z * fz(GATE.out), hold = S.hold * (1 - S.lift * k.lift), f = Math.max(0, T * along - hold); k.jolt = Math.max(k.jolt, clamp(f / 30)); if (f <= 0) return; const was = k.loose; k.loose = clamp(k.loose + (f + (f * f) / 3.5) * S.give * dt); /* 猛的一下比慢慢拽管用 */ if (Math.floor(was * 5) !== Math.floor(k.loose * 5)) this.emit({ k: 'jolt', v: clamp(f / 40), loose: k.loose });
    if (k.loose >= 1) { k.mood = 'tow'; k.t = 0; k.vx = B.x * 5; k.vz = B.z * 5; this.s.tally.freed = true; this.emit({ k: 'freed' }); this.slowly(0.4, 0.3); }
  }
  /** 从内湾里头往外撞它：顶一下松一点。飞进来的人不会被关在里头 */
  private shove(v: number) { const k = this.s.skiff, bang = v > 3; k.jolt = Math.max(k.jolt, bang ? 1 : 0.25); k.loose = clamp(k.loose + (bang ? v * 0.032 : 0.07 * STEP)); if (bang) this.emit({ k: 'jolt', v: clamp(v / 12), loose: k.loose }); if (k.loose < 1) return; k.mood = 'tow'; this.s.tally.freed = true; this.emit({ k: 'freed' }); this.slowly(0.4, 0.3); if (this.s.rope.tail === 'skiff') this.drop(); else this.thank(); }
  private thank() { const s = this.s, k = s.skiff; k.mood = 'home'; k.t = 0; this.homeLeg = 0; s.baits = Math.min(G.keep, s.baits + 5); this.emit({ k: 'thanks' }); }
  private skiff(dt: number) {
    const s = this.s, k = s.skiff, g = at(GATE.u, GATE.v); k.t += dt; k.jolt *= Math.exp(-6 * dt); const v = uv(k.x, k.z).v; k.lift = 0; for (const q of s.swells) { const d = uv(q.x, q.z).v; void d; } k.lift = smooth(0.55, 0.95, 0.5 + 0.5 * Math.cos((TAU * (s.t - 1.2)) / G.swell.every)); void v; // 外头的浪绕进来，每隔几秒把它托一下
    if (k.mood === 'stuck') { const o = k.loose * 2.2 + k.jolt * 0.35; k.x = g.x + fx(GATE.out) * o; k.z = g.z + fz(GATE.out) * o; k.yaw = GATE.yaw + 0.05 * Math.sin(s.t * 1.7) * (0.4 + k.lift) + k.loose * 0.35; return; }
    if (k.mood === 'moor') { const m = at(MOOR.u, MOOR.v); k.x = m.x + 0.3 * Math.sin(s.t * 0.5); k.z = m.z + 0.3 * Math.cos(s.t * 0.4); k.yaw = K + 0.7 + 0.1 * Math.sin(s.t * 0.6); return; }
    if (k.mood === 'tow') { const sp = Math.hypot(k.vx, k.vz); if (sp > 0.8) k.yaw = dampAngle(k.yaw, face(k.vx, k.vz), 2.6, dt); const e = Math.exp(-0.8 * dt); k.vx *= e; k.vz *= e; k.x += k.vx * dt; k.z += k.vz * dt; for (const c of s.rocks) { const dx = k.x - c.x, dz = k.z - c.z, d = Math.hypot(dx, dz), m = c.r + 1.7; if (d < m && d > 1e-4) { const nx = dx / d, nz = dz / d, vn = k.vx * nx + k.vz * nz; k.x += nx * (m - d); k.z += nz * (m - d); if (vn < 0) { k.vx -= nx * vn * 1.4; k.vz -= nz * vn * 1.4; } } } if (Math.hypot(k.x - g.x, k.z - g.z) > G.skiff.clear && k.t > 1.2) this.drop(); return; }
    // home：先绕到水道口外，再穿进去，停到内湾里
    const legs = [at(GATE.u + 11, GATE.v - 1), at(GATE.u, GATE.v - 0.3), at(GATE.u - 8, GATE.v + 3), at(MOOR.u, MOOR.v)], p = legs[Math.min(this.homeLeg, 3)]!, dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz), wait = k.t < 1.6; k.yaw = dampAngle(k.yaw, face(dx, dz), 2.4, dt); const v0 = wait ? 0 : Math.min(6.5, 1.5 + d) * Math.max(0.15, Math.cos(wrapPi(face(dx, dz) - k.yaw))); k.vx = damp(k.vx, fx(k.yaw) * v0, 3, dt); k.vz = damp(k.vz, fz(k.yaw) * v0, 3, dt); k.x += k.vx * dt; k.z += k.vz * dt; if (d < (this.homeLeg === 3 ? 0.8 : 2.2)) { if (++this.homeLeg > 3) { k.mood = 'moor'; k.t = 0; this.emit({ k: 'moor' }); } }
  }

  // ───── 鱼 ─────
  private mood(f: FishState, m: Mood, dur = 0) { f.mood = m; f.t = 0; f.dur = dur; }
  /** 会躲礁石、浅礁、岸，也不出界；bay 里的不出内湾 */
  private avoid(f: FishState, want: number, look: number) {
    const m = this.mind.get(f.id)!; let x = fx(want), z = fz(want); const push = (nx: number, nz: number, k: number) => { x += nx * k; z += nz * k; };
    for (const c of this.s.rocks) { const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz) - c.r - f.draw * 0.25; if (d < look && d > -2) push(dx / (d + c.r + 1), dz / (d + c.r + 1), 1.8 * (1 - d / look) ** 2); }
    for (const q of this.s.reefs) { const [d0, nx, nz] = seg(f.x, f.z, q.x0, q.z0, q.x1, q.z1), d = d0 - q.r - f.draw * 0.2; if (d < look) push(nx, nz, 2.2 * (1 - Math.max(0, d) / look) ** 2); }
    if (f.mood === 'roam' && !f.big) for (const o of this.s.fish) { if (o === f || o.mood !== 'roam' || o.big) continue; const dx = f.x - o.x, dz = f.z - o.z, d = Math.hypot(dx, dz), R = (f.draw + o.draw) * 0.6 + 5; if (d < R && d > 1e-3) push(dx / d, dz / d, 2.4 * (1 - d / R)); } /* 影子各走各的，别叠在一起 */ if (m.bay) { const c = at(BAY.u, BAY.v), dx = c.x - f.x, dz = c.z - f.z, d = Math.hypot(dx, dz); if (d > BAY.r - 13) push(dx / d, dz / d, 0.16 * (d - BAY.r + 13)); } else { const g = at(GATE.u - 4, GATE.v), dx = f.x - g.x, dz = f.z - g.z, d = Math.hypot(dx, dz); if (d < 14) push(dx / d, dz / d, 2.4 * (1 - d / 14)); }
    const ex = O.x - f.x, ez = O.z - f.z, e = Math.hypot(ex, ez); if (e > EDGE - 14) push(ex / e, ez / e, 0.12 * (e - EDGE + 14)); if (this.w.depth(f.x + fx(want) * 8, f.z + fz(want) * 8) < 2.5) push(ex / e, ez / e, 2); return face(x, z);
  }
  private fish(f: FishState, dt: number) {
    const s = this.s, d = FISH[f.kind as 'mahi'], m = this.mind.get(f.id)!, b = s.boat; f.t += dt; m.passed += dt; m.calm -= dt; if (f.mood === 'gone') { f.show = damp(f.show, 0, 3, dt); f.x += fx(f.yaw) * 6 * dt; f.z += fz(f.yaw) * 6 * dt; f.y = damp(f.y, -5, 0.8, dt); return; } f.show = damp(f.show, 1, 2, dt);
    if (f.mood === 'leap' || f.mood === 'flip') return this.fly(f, dt); if (f.mood === 'belly') return this.belly(f, dt);
    let want = f.yaw, sp = 0, rate: number = d.turn, free = true;
    if (f.mood === 'hooked') { [want, sp, rate, free] = this.fight(f, d, m, dt); if ((f.mood as Mood) !== 'hooked') return; }
    else if (f.mood === 'miss') { sp = lerp(d.dash * 0.7, d.roam, clamp(f.t / Math.max(0.1, f.dur))); rate = 0.8; if (f.t > f.dur) this.mood(f, 'roam'); }
    else [want, sp, rate, free] = this.hunt(f, d, m, dt);
    if (free) want = this.avoid(f, want, 7 + f.draw * 0.5); const off = wrapPi(want - f.yaw), w = clamp(off * 5, -rate, rate); f.yaw = wrapPi(f.yaw + w * dt); if (!(f.mood === 'hooked')) f.roll = damp(f.roll, -w * 0.25, 6, dt);
    // 沿身子往前使劲，横着的速度很快被水咬住
    const v0 = f.vx * fx(f.yaw) + f.vz * fz(f.yaw), hooked = f.mood === 'hooked', A = hooked ? ((d.power * (1 - 0.35 * f.tired)) / d.mass) * (f.surge ? 1 + G.line.mad * m.rage : G.wind.limp) : 26, vs = Math.max(1, sp * (hooked && f.surge && f.deed !== 'charge' ? 1 + G.line.bolt * m.rage : 1)) /* 疯起来船也追不上 */, vf = v0 + A * Math.max(-2.6, 1 - (v0 / vs) * Math.abs(v0 / vs)) * dt /* 急刹也只能刹这么狠，不然一步就刹过头 */, lx = f.vx - fx(f.yaw) * v0, lz = f.vz - fz(f.yaw) * v0, g = Math.exp(-(hooked ? 3.2 : 5) * dt);
    f.vx = fx(f.yaw) * vf + lx * g; f.vz = fz(f.yaw) * vf + lz * g;
    if (hooked && m.rush > 0) { const b = this.s.boat, dx = b.x - f.x, dz = b.z - f.z, l = Math.hypot(dx, dz) || 1; m.rush = l > G.rush.to ? m.rush - dt : 0; const e = 1 - Math.exp(-7 * dt); f.vx += ((dx / l) * G.rush.v + b.vx - f.vx) * e; f.vz += ((dz / l) * G.rush.v + b.vz - f.vz) * e; /* 船在往外开也追得上 */ f.yaw = dampAngle(f.yaw, face(dx, dz), 8, dt); if (m.rush <= 0) { m.easy = 1.1; m.course = face(-dx, -dz); m.wantT = 0.6; f.t = 0; } } // 上钩太远：它先朝船猛窜一段，再开打
    else if (hooked && f.surge && (f.deed === 'flee' || f.deed === 'dart' || f.deed === 'burst')) { const b = this.s.boat, ox = f.x - b.x, oz = f.z - b.z, o = Math.hypot(ox, oz) || 1, v = (f.vx * ox + f.vz * oz) / o; if (o > m.leash && v > 0) { const k = v * (1 - Math.exp(-8 * Math.min(2.4, o - m.leash) * dt)), sp0 = Math.hypot(f.vx, f.vz); f.vx -= (ox / o) * k; f.vz -= (oz / o) * k; const sp1 = Math.hypot(f.vx, f.vz) || 1, w = Math.min(1.25, sp0 / sp1); f.vx *= w; f.vz *= w; m.course = wrapPi(m.course + clamp(wrapPi(face(f.vx, f.vz) - m.course), -2 * dt, 2 * dt)); } } f.x += f.vx * dt; f.z += f.vz * dt; const under = hooked && (f.deed === 'sink' || f.deed === 'lurk'), deep = under ? -G.mako.deep * (1 - 0.86 * smooth(0, 1, m.hoist)) : hooked && f.deed === 'rise' ? lerp(-0.4, -G.mako.deep, smooth(0, 0.35, f.landT)) : f.mood === 'roam' || f.mood === 'miss' ? -f.depth : f.mood === 'keen' ? -lerp(f.depth, 0.7, smooth(0, 0.9, f.appetite)) : hooked ? (f.deed === 'charge' || f.deed === 'turn' || f.deed === 'veer' || Math.abs(m.flash) < 0.6 /* 擦过去亮一截：贴着水面露出背来 */ ? -0.12 : m.rush > 0 ? -1.2 : f.surge ? -1.5 : -0.75) : -0.25; f.y = hooked && f.deed === 'rise' ? f.y + clamp(this.wave(f.x, f.z) + deep - f.y, -20 * dt, 20 * dt) : damp(f.y, this.wave(f.x, f.z) + deep, under ? 3 : f.mood === 'roam' ? 8 /* 浪来了跟着沉浮，别露出背 */ : 5, dt); f.pitch = damp(f.pitch, 0, 6, dt); this.bang(f, d.top, dt); if (hooked) this.rub(f, m); if (hooked) f.roll = damp(f.roll, f.tilt * 1.5 * (this.pullB.x * -fz(f.yaw) + this.pullB.z * fx(f.yaw) > 0 ? -1 : 1) - w * 0.2, 10, dt); void b; void TAU;
  }
  /** 撞上礁石、浅礁：冲得快就撞晕 */
  private bang(f: FishState, top: number, dt: number) {
    const s = this.s; void dt; for (const c of s.rocks) { const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), m = c.r + 0.5 + f.draw * 0.12; if (d >= m || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = f.vx * nx + f.vz * nz, o = Math.min(m - d, 0.09); /* 慢慢挤出来，不许一下弹开几米 */ f.x += nx * o; f.z += nz * o; if (vn < 0) { f.vx -= nx * vn; f.vz -= nz * vn; if (f.kind === 'mako' && vn < -0.62 * top && f.t > 0.2 && (f.mood === 'strike' || (f.mood === 'hooked' && (f.deed === 'flee' || f.deed === 'burst' || f.deed === 'charge' || f.deed === 'veer')))) { this.emit({ k: 'bump', x: c.x + nx * c.r, z: c.z + nz * c.r, v: 1 }); f.vx = nx * 14 - nz * 6; f.vz = nz * 14 + nx * 6; this.flip(f, 'crash'); return; } } }
    for (const q of s.reefs) { const [d, nx, nz] = seg(f.x, f.z, q.x0, q.z0, q.x1, q.z1), m = q.r + 0.4; if (d < m) { const o = Math.min(m - d, 0.09); f.x += nx * o; f.z += nz * o; const vn = f.vx * nx + f.vz * nz; if (vn < 0) { f.vx -= nx * vn; f.vz -= nz * vn; } } }
  }
  /** 鱼身子不许长在船上：贴上了就擦着船帮让开。真冲过来、从船底顶上来的不算 */
  private rub(f: FishState, m: Mind) {
    const b = this.s.boat; if (f.mood !== 'hooked' || f.deed === 'sink' || f.deed === 'lurk' || f.deed === 'rise' || (f.deed === 'charge' && f.t > m.coil) || b.y - this.wave(b.x, b.z) > 1.2) return; const bx = fx(b.yaw) * 1.4, bz = fz(b.yaw) * 1.4, need = 0.65 + 0.1 * f.draw; let best = need, nx = 0, nz = 0;
    if (Math.hypot(f.x - b.x, f.z - b.z) > 2 + need + f.draw * 0.4) return; for (let i = -2; i <= 2; i++) { const k = i * 0.2 * f.draw, [d, ux, uz] = seg(f.x + fx(f.yaw) * k, f.z + fz(f.yaw) * k, b.x + bx, b.z + bz, b.x - bx, b.z - bz); if (d < best) { best = d; nx = ux; nz = uz; } }
    if (best >= need) return; const o = Math.min(need - best, 0.09); f.x += nx * o; f.z += nz * o; const vn = (f.vx - b.vx) * nx + (f.vz - b.vz) * nz; if (vn < 0) { f.vx -= nx * vn; f.vz -= nz * vn; }
  }
  /** 没上钩的：闲逛、盯上、扑咬 */
  private hunt(f: FishState, d: (typeof FISH)['mako'], m: Mind, dt: number): [number, number, number, boolean] {
    const s = this.s, r = s.rope, q = s.bait, prey = r.tail === 'bait' && s.cast.phase !== 'fly' && (!this.nip || this.nip.id === f.id) ? q : r.tail === 'fish' && f.kind === 'mako' && s.hooked && s.hooked.kind === 'mahi' && s.hooked !== f && s.t > this.stealT && s.hooked.mood === 'hooked' && this.mind.get(s.hooked.id)!.zone <= 0 && !(s.hooked.bared && s.hooked.coat > 1) /* 眼看要提的、亮出来是好货的，不许抢 */ ? s.hooked : null;
    const z = s.frenzy && !m.bay && Math.hypot(s.frenzy.x - f.x, s.frenzy.z - f.z) < G.frenzy.far ? s.frenzy : null, rush = z && Math.hypot(z.x - f.x, z.z - f.z) > 13; const roam = (): [number, number, number, boolean] => { if (f.mood !== 'roam') this.mood(f, 'roam'); if ((m.wantT -= dt) <= 0) { m.wantT = this.rng.range(1.5, 3.5); const hx = m.home.x - f.x, hz = m.home.z - f.z, far = Math.hypot(hx, hz); let lure: { x: number; z: number } | null = null; for (const c of s.schools) if (c.fear > 0.5 && !c.bay) { const e = Math.hypot(c.cx - f.x, c.cz - f.z); if (e < 55) lure = { x: c.cx, z: c.cz }; } if (z) lure = z; m.want = lure ? face(lure.x - f.x, lure.z - f.z) : far > 16 ? face(hx, hz) + this.rng.range(-0.5, 0.5) : f.yaw + this.rng.range(-1.2, 1.2); } if (rush) { m.want = face(z!.x - f.x, z!.z - f.z); m.wantT = 0.4; } else if ((m.scent -= dt) > 0) { m.want = face(q.x - f.x, q.z - f.z); m.wantT = 0.4; return [m.want, d.keen, 2.4, true]; } return this.swim(f, d, m, !!rush, !!z); };
    if (m.dash > 0) { m.dash -= dt; return [m.want, 14 * smooth(0, 0.5, m.dash) + 3, 3, true]; } if (!f.big && f.mood !== 'strike') this.shy(f, m, dt);
    if (!prey) { f.appetite = damp(f.appetite, 0, 0.5, dt); return roam(); }
    const calm0 = prey === q && Math.hypot(q.vx, q.vz) < 1.8, nose = f.draw * 0.42, mx = f.x + fx(f.yaw) * nose, mz = f.z + fz(f.yaw) * nose, dx = prey.x - f.x, dz = prey.z - f.z, dist = Math.hypot(dx, dz), near = Math.hypot(prey.x - mx, prey.z - mz), pv = Math.hypot(prey.vx, prey.vz), live = prey !== q, V = G.lure, [still, drag, hop] = G.taste[f.temper], calm = !live && !q.air && pv < 1.8 && s.boat.speed < 2.5;
    const way = q.air ? 2 : pv > 2.2 ? 1 : 0, far = live ? d.eye : Math.max(m.scent > 0 ? 60 : 0, V.hear[way]!) * (f.mood === 'keen' ? 1.5 : 1); if (dist > far || (m.bay && !this.inBay(prey.x, prey.z)) || (!m.bay && this.inBay(prey.x, prey.z))) { f.appetite = damp(f.appetite, 0, 0.5, dt); return roam(); }
    // 兴头：静静泡着的、拖着跑的、一下一下蹦的，各有各爱的；不是最爱的那种也会来，慢一点。别让人干等
    m.seen += dt; f.appetite = clamp(f.appetite + dt * (live ? 0.45 : Math.max(V.least, [still * V.still, drag * V.drag, hop * V.hop][way]!) * (dist < 13 ? 1 : 0.5))); this.idleT = 0;
    if (z && dist < 24 && pv > 2) f.appetite = clamp(f.appetite + 0.5 * dt); // 抢食的时候，什么都想咬一口
    if (f.mood !== 'strike') {
      if (f.mood !== 'keen') { this.mood(f, 'keen'); this.emit({ k: 'keen', id: f.id, kind: f.kind }); }
      m.full = calm && f.appetite >= 1 ? m.full + dt : 0; if (calm && f.appetite >= 1 && m.full < 0.8 && Math.abs(wrapPi(face(dx, dz) - f.yaw)) > 0.45) return [face(dx, dz), 4, 5, false]; // 静饵：先转正了再张嘴，转不正也别一直打转
      const go = f.appetite >= 1 && dist < (f.kind === 'mako' ? 15 : 13); if (go && prey.y < 2.4) { this.mood(f, 'strike', 1.6); this.emit({ k: 'strike', id: f.id, kind: f.kind }); f.yaw += clamp(wrapPi(face(dx, dz) - f.yaw), -0.7, 0.7); }
      else if (calm) { // 饵静静泡着：在底下绕着它打转，越绕越近
        const R = lerp(6.5, 2.8, f.appetite) + f.draw * 0.15, a = Math.atan2(f.x - q.x, f.z - q.z) + (f.id % 2 ? 1 : -1) * 0.75, tx = q.x + Math.sin(a) * R, tz = q.z + Math.cos(a) * R; return [face(tx - f.x, tz - f.z), dist > R + 5 ? clamp((dist - R) * 1.5, 5, d.keen) : 4.4, 3.2, true]; }
      else { const gap = f.kind === 'mako' ? 7.5 : 6, bk = Math.max(1, pv), tx = prey.x - (prey.vx / bk) * gap * (pv > 2 ? 1 : 0.4), tz = prey.z - (prey.vz / bk) * gap * (pv > 2 ? 1 : 0.4), e = Math.hypot(tx - f.x, tz - f.z); return [face(tx - f.x, tz - f.z), clamp(pv + (e - 1.5) * 1.6, 3, Math.max(d.keen, live ? 0 : pv + 5)), 2.5, true]; } // 开着船全速拖，它也追得上
    }
    // 扑：朝它马上要到的地方去，拐弯不灵
    const lead = clamp(dist / (d.dash + 2), 0, 0.7), air = !live && q.air ? clamp((q.vy + Math.sqrt(Math.max(0, q.vy * q.vy + 2 * G.g * Math.max(0, q.y)))) / G.g) : 0, tt = f.kind === 'mahi' ? Math.max(lead, air) : lead, tx = prey.x + prey.vx * tt, tz = prey.z + prey.vz * tt;
    if (near < (live ? 2 : 1.75) + (!live && s.reefs.some((w) => seg(prey.x, prey.z, w.x0, w.z0, w.x1, w.z1)[0] < w.r + 0.6) ? 2.6 : 0) /* 饵横在浅礁上：鱼进不去，探头够得着就算 */ && prey.y < (f.kind === 'mahi' ? 2 : 0.5)) { if (live) this.bite(f, true); else if (!this.nip) { this.nip = { id: f.id, t: -G.hook.nip, held: this.was }; this.emit({ k: 'nibble', id: f.id }); } return [f.yaw, 2, d.turn, false]; }
    if (f.t > f.dur || (f.t > 0.35 && dx * fx(f.yaw) + dz * fz(f.yaw) < -1.5)) { this.emit({ k: 'whiff', id: f.id, kind: f.kind, x: mx, z: mz }); f.appetite = calm ? 0.75 : 0.35; this.mood(f, 'miss', f.kind === 'mako' ? 1.5 : 0.8); return [f.yaw, d.dash, 0.8, false]; }
    return [face(tx - f.x, tz - f.z), calm ? 11 : Math.max(d.dash, live ? 0 : pv + 5), live ? d.lunge : 6, false]; /* 扑饵就要扑准：咬钩不许磨蹭 */
  }
  /** 各有各的游法：直来直去、来回折返、走走停停、贴着船底、一窜一窜、飞快直穿。影子看得出是谁 */
  private swim(f: FishState, d: (typeof FISH)['mako'], m: Mind, rush: boolean, feast: boolean): [number, number, number, boolean] {
    const t = this.s.t + f.id * 2.3; if (rush) return [m.want, d.keen, 2.4, true]; const v = feast ? 1.5 : 1; let sp = d.roam, yaw = m.want, turn = 1.1;
    if (f.temper === 'plain') sp *= 0.85; else if (f.temper === 'double') { yaw += Math.sin(t * 0.9) > 0 ? 0.9 : -0.9; turn = 2; } else if (f.temper === 'feint') sp *= Math.sin(t * 1.1) > 0.1 ? 1.25 : 0.12; else if (f.temper === 'dive') { const b = this.s.boat, dx = b.x - f.x, dz = b.z - f.z, l = Math.hypot(dx, dz); if (l < 34 && l > 3 && b.speed < 9) yaw = face(dx, dz) + 0.9 * Math.sin(t * 0.5); sp *= l < 6 ? 0.45 : 0.7; } else if (f.temper === 'high') sp *= Math.sin(t * 2.6) > 0.55 ? 2.1 : 0.7; else sp *= 1.7;
    return [yaw, sp * v, turn, true];
  }
  /** 船靠太近、开太快：先一抖，再不收敛它就窜走。对饵上了心的，胆子大一倍 */
  private shy(f: FishState, m: Mind, dt: number) { const b = this.s.boat, y = G.shade.shy[f.temper]; if (!y || f.mood === 'hooked') { m.fear = 0; return; } const l = Math.hypot(f.x - b.x, f.z - b.z), k = f.mood === 'keen' || m.scent > 0 ? 0.5 : 1, near = l < (b.speed > 8 ? y[2] : y[0]) * k && b.speed >= y[1] && b.y < 1.5; m.fear = clamp(m.fear + (near ? dt / G.shade.fear : -dt * 0.8)); f.brew = m.fear; if (m.fear >= 1) this.spook(f, m); }
  /** 饵下了水还没鱼搭理：把最对口味又离得近的一条喊过来；附近真没鱼，就从深处浮上来一条。别让人干等 */
  private call(dt: number) {
    const s = this.s, q = s.bait; if (s.rope.tail !== 'bait' || s.cast.phase === 'fly' || this.nip) { this.idleT = 0; return; } if ((this.idleT += dt) < G.lure.call) return; this.idleT = G.lure.call - 0.5; if (s.fish.some((f) => (f.mood === 'keen' || f.mood === 'strike') && this.inBay(f.x, f.z) === this.inBay(q.x, q.z))) return;
    if (this.inBay(q.x, q.z)) { const own = s.fish.filter((f) => f.mood === 'roam' && this.mind.get(f.id)!.bay); for (const f of own) this.mind.get(f.id)!.scent = 3; if (own.length) return; const f = this.spare(q.x, q.z, 40, 'mahi'); if (f && this.surface(f, q.x, q.z, 8, 20, true)) this.mind.get(f.id)!.scent = 3; return; }
    const pv = Math.hypot(q.vx, q.vz), k = q.air ? 2 : pv < 1.8 ? 0 : 1; let best: FishState | null = null, top = -1e9; for (const f of s.fish) { if (f.mood !== 'roam' || f.big || this.mind.get(f.id)!.dash > 0) continue; const d = Math.hypot(f.x - q.x, f.z - q.z); if (d > G.lure.far) continue; const v = G.taste[f.temper][k]! * 24 - d; if (v > top) { top = v; best = f; } }
    if (best && Math.hypot(best.x - q.x, best.z - q.z) < 26) { this.mind.get(best.id)!.scent = 2.2; return; } const f = this.spare(q.x, q.z, 40); if (f) { this.surface(f, q.x, q.z, 11, 16); this.mind.get(f.id)!.scent = 2.5; } else if (best) this.mind.get(best.id)!.scent = 3;
  }
  /** 大致在不在画面里：镜头永远朝里，左右照平板的宽算，再远就看不清了 */
  private seen(x: number, z: number) { const p = uv(x, z), b = uv(this.s.boat.x, this.s.boat.z), v = p.v - b.v; return v > -16 && v < 80 && Math.abs(p.u - b.u) < 26 + 0.7 * v; }
  /** 离得最远、没人管的一条 */
  private spare(x: number, z: number, min: number, only?: 'mahi' | 'mako') { let best: FishState | null = null, top = min; for (const f of this.s.fish) { if (f.big || (only && f.kind !== only) || (f.mood !== 'roam' && f.mood !== 'gone') || this.back.some((q) => q.id === f.id && q.t > 45)) continue; if (f.mood === 'roam' && this.seen(f.x, f.z)) continue; const d = f.mood === 'gone' ? 90 : Math.min(Math.hypot(f.x - x, f.z - z), Math.hypot(f.x - this.s.boat.x, f.z - this.s.boat.z)); if (d > top) { top = d; best = f; } } return best; }
  /** 让它从深处浮上来：换到 (x, z) 周围 lo..hi 米的一处空海里，慢慢现身 */
  private surface(f: FishState, x: number, z: number, lo: number, hi: number, bay = false) {
    const s = this.s, i = this.back.findIndex((q) => q.id === f.id); for (let n = 0; n < 24; n++) { const a = this.rng.range(0, TAU), r = this.rng.range(lo, hi), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, u = uv(px, pz); if (this.w.depth(px, pz) < 4 || Math.hypot(px - O.x, pz - O.z) > EDGE || (bay ? !this.inBay(px, pz) || Math.hypot(u.u - BAY.u, u.v - BAY.v) > BAY.r - 8 : this.inBay(px, pz) || Math.hypot(u.u - BAY.u, u.v - BAY.v) < BAY.r + 3) || s.rocks.some((c) => Math.hypot(px - c.x, pz - c.z) < c.r + 3) || s.fish.some((o) => o !== f && o.mood !== 'gone' && Math.hypot(o.x - px, o.z - pz) < 9)) continue; if (i >= 0) this.back.splice(i, 1); this.spawn(f.kind as 'mahi', u.u, u.v, false, f.id); this.mind.get(f.id)!.bay = bay; return true; } return false;
  }
  /** 船走到哪儿，附近总有几条影子；彼此隔开，不挤成一堆 */
  private stream(dt: number) { if ((this.streamT -= dt) > 0) return; this.streamT = 0.6; const s = this.s, b = s.boat, S = G.shade; if (this.inBay(b.x, b.z)) return; let n = 0, brave = 0; for (const f of s.fish) if (!f.big && f.mood !== 'gone' && Math.hypot(f.x - b.x, f.z - b.z) < S.near) { n++; if (!S.shy[f.temper]) brave++; } if (n >= S.least + (brave > 1 ? 0 : 2)) return; const f = this.spare(b.x, b.z, S.near + 2, brave < 2 ? 'mako' : undefined); if (!f || !this.surface(f, b.x, b.z, 26, 48) || brave > 1) return; const g = s.fish.find((q) => q.id === f.id)!; if (g.kind === 'mako' && S.shy[g.temper] && (brave < 1 || !s.fish.every((q) => q === g || q.mood === 'gone' || q.temper !== g.temper || Math.hypot(q.x - b.x, q.z - b.z) > S.near))) { /* 眼前还没有的那种就留着，下一条再补不怕船的 */ g.temper = s.tally.mako > 2 && this.rng.chance(0.3) ? 'dive' : 'plain'; g.depth = S.depth[g.temper]; } } /* 至少两条不怕船的，开着船乱跑的人也有鱼钓 */
  private inBay(x: number, z: number) { const p = uv(x, z); return Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r - 1.5 && !(p.u > GATE.u - 6 && p.v < 47); }
  private bite(f: FishState, steal: boolean, grade: 0 | 1 | 2 = 0) {
    const s = this.s, r = s.rope, m = this.mind.get(f.id)!, old = s.hooked; if (steal && old) { this.emit({ k: 'steal', id: f.id, kind: f.kind, from: old.kind, x: old.x, z: old.z }); this.trick('steal'); this.stealT = s.t + 100; this.away(old, true); this.slowly(0.35, 0.3); } else this.emit({ k: 'bite', id: f.id, kind: f.kind, x: s.bait.x, z: s.bait.z });
    s.hooked = f; r.tail = 'fish'; r.fray = 0; m.push = 0; m.rams = 0; m.passed = 9; m.slack = 0; m.calm = 1.6; m.round = 0; m.combo = 0; m.faked = false; m.flips = 0; f.loose = 0; f.hops = 0; /* 刚咬住，劲头正足：先被它拖着跑一段，不会一口就翻 */ f.tilt = 0; f.tired = 0; f.appetite = 0; f.surge = true; f.brew = 0; m.puff = 1.15; m.rage = m.hoist = 0; m.lift = m.spent = false; m.woke = 0; m.course = face(f.x - s.boat.x, f.z - s.boat.z); this.press = this.reel = this.hot = this.last = 0; s.tug.red = s.tug.lax = false; this.idleT = 0; this.mood(f, 'hooked'); f.deed = f.kind === 'mako' ? 'flee' : 'dart'; f.dur = f.kind === 'mako' ? this.rng.range(...G.mako.flee) : 0.7; this.lay(); r.len = Math.max(r.span, 4); this.nip = null; m.leash = 99; m.won = m.bored = m.zone = m.gold = 0; m.fought = m.lock = m.glint = false; m.leaps = 0; m.held = m.lit = m.hang = 0; m.yank = false; m.flash = -9; m.dash = m.fear = 0; m.rush = r.span > G.rush.to + 1 ? G.rush.most : 0; m.easy = 0; s.ring = null; if (!f.big) { if (!f.bared) f.coat = this.draw(); /* 亮过又跑掉的，再钓上来还是它 */ f.seen = 0; f.bared = false; } f.tired = G.hook.cut[grade]!; if (grade === 2) s.tally.perfect++; this.emit({ k: 'set', id: f.id, grade }); this.slowly(grade === 2 ? 0.25 : 0.45, grade === 2 ? 0.22 : 0.1);
  }
  /** 抽花色：常见、少见、稀有、星辰。好久没出好货，机会一条比一条高；到数了必出 */
  private draw(): Coat { const T = this.s.tally, C = G.coat, add = Math.max(0, T.dry - C.after + 1) * C.more, o = C.odds, all = o[0] + o[1] + o[2] + o[3], r = this.rng.next(); let c: Coat = T.dryStar >= C.star - 1 ? 3 : 0; if (!c) { const good = (o[2] + o[3]) / all + (T.dry >= C.sure - 1 ? 1 : add); if (r < good) c = this.rng.next() < o[3] / (o[2] + o[3]) ? 3 : 2; else c = this.rng.next() < o[1] / (o[0] + o[1]) ? 1 : 0; } return c; }
  /** 花色亮出来一截；亮全了就是揭晓 */
  private bare(f: FishState, k: number, how: RevealHow) { if (f.bared) return; f.seen = Math.min(1, f.seen + k); if (f.seen < 0.99) { this.emit({ k: 'bare', id: f.id, seen: f.seen }); return; } f.seen = 1; f.bared = true; this.emit({ k: 'reveal', id: f.id, temper: f.temper, coat: f.coat, how, fresh: !this.s.tally.coats[f.temper + f.coat] }); this.slowly([0.6, 0.45, 0.32, 0.22][f.coat]!, [0.12, 0.25, 0.5, 0.85][f.coat]!); }
  /** 上了钩的各有各的脾气。使劲、被拽着、被扳着都费一口劲，用完就得喘；体力是整场的，用光就翻肚皮 */
  private fight(f: FishState, d: (typeof FISH)['mako'], m: Mind, dt: number): [number, number, number, boolean] {
    const b = this.s.boat, W = G.wind, dx = f.x - b.x, dz = f.z - b.z, dist = Math.hypot(dx, dz) || 1, away = face(dx, dz), full = G.line.full[f.kind as 'mahi'], pull = clamp(this.lastT / (full * 0.65)), wear = W.tire[f.kind as 'mahi']; m.slack = this.lastT < 1 ? m.slack + dt : 0; if (m.rush > 0) { m.slack = 0; f.t = 0; return [away + Math.PI, G.rush.v, 8, false]; } /* 朝船猛窜的时候只管窜：不跳、不掉头、不下潜 */ if (m.flash > -1) { const was = m.flash; m.flash -= dt; if (was > 0 && m.flash <= 0) this.bare(f, 0.34, 'pass'); } /* 擦过去的水花落了，才亮那一截 */
    f.tired = clamp(f.tired + dt * ((wear[0] + wear[1] * pull) * (f.big ? 0.6 : 1) + (this.grip && pull > 0.2 && dist < 2.6 + f.draw * 0.55 ? W.tire.side : 0))); /* 拽到船边它还有劲，就在船边扑腾着耗 */ if (f.surge) m.puff -= dt * (W.puff.idle + W.puff.held * pull); if (!m.glint && f.coat >= 2 && !f.bared && f.tired > 0.5) { m.glint = true; this.emit({ k: 'glint', id: f.id }); }
    if (f.tired >= 1 && (f.deed === 'flee' || f.deed === 'dart' || f.deed === 'burst' || f.deed === 'turn')) { m.spent = true; this.tip(f); this.trick('reel'); return [f.yaw, 0, 1, false]; }
    if (f.surge && m.puff <= 0 && (f.deed === 'flee' || f.deed === 'dart') && f.t > 0.5) { f.surge = false; f.brew = 0; f.t = 0; f.dur = lerp(W.rest[0], W.rest[1], f.tired) * this.rng.range(0.95, 1.1); m.rest0 = dist; m.won = 0; this.emit({ k: 'spent', id: f.id }); }
    if (!f.surge) { const H = G.haul; f.brew = clamp(1 - (f.dur - f.t) / 0.45); m.leash = dist + Math.min(lerp(H.leash[0], H.leash[1], f.tired), Math.max(1.5, m.won * 0.5)); /* 收回来的归你：下一阵最多抢回去一半 */
      if (f.t > f.dur && m.gold <= 0) { if (m.won < 1 && ++m.bored >= H.bored) { this.emit({ k: 'spit', kind: f.kind }); this.drop(); return [f.yaw, 5, 1, false]; } if (m.won >= 1) m.bored = 0; f.surge = true; f.brew = 0; f.t = 0; m.puff = 1; m.course = away + this.rng.range(-0.5, 0.5); f.dur = f.kind === 'mako' ? this.rng.range(...G.mako.flee) * 0.85 : this.rng.range(...G.mahi.dart) * 0.6; this.emit({ k: 'surge', id: f.id }); }
      else { m.course = this.grip ? f.yaw : away; if (m.gold > 0) return [f.yaw, 1, 0.3, true]; return this.grip ? [f.yaw + 0.25 * Math.sin(f.t * 1.7), W.drift, 0.5, true] : [away, H.stray, 1.5, true]; } }
    return f.kind === 'mahi' ? this.dance(f, d, m, dt, away) : this.duel(f, d, m, dt, dx, dz, dist, away);
  }
  /** 眼看要被提了：按自己的脾气拼最后一回。扛过去它就再没力气 */
  private stand(f: FishState, m: Mind) { m.fought = true; f.surge = true; f.brew = 0; f.t = 0; m.puff = 0.5; m.gold = 0; this.emit({ k: 'stand', id: f.id }); const b = this.s.boat, away = face(f.x - b.x, f.z - b.z); m.course = away; if (f.kind === 'mahi') { f.deed = 'dart'; f.dur = 0.12; } else if (f.temper === 'dive') { f.deed = 'sink'; f.dur = 0.8; this.emit({ k: 'sink', id: f.id }); } else if (f.temper === 'double' || f.temper === 'feint') { f.deed = 'turn'; f.dur = 0.35; { const seen = m.round > 0; m.combo = f.temper === 'double' && !seen ? G.mako.again - 1 : G.mako.again; m.faked = seen; f.hops = G.mako.again - m.combo; m.puff = 0.25; } /* 最后一搏要干脆：只冲一下，也不装了；还没露过那一手的，才照自己的脾气来 */ this.emit({ k: 'turn', id: f.id }); } else { f.deed = 'flee'; f.dur = 9; m.puff = 0.62; } m.leash = Math.hypot(f.x - b.x, f.z - b.z) + 4; }
  /** 一竿挑飞：从水里飞起来，划一道弧直接落到手里，必成 */
  private hoist(f: FishState, m: Mind) { const b = this.s.boat; m.lift = true; m.gold = 0; this.s.tug.gold = false; m.x0 = f.x - b.x; m.z0 = f.z - b.z; m.y0 = f.y; m.hang = 0; this.bulge(f, m, G.haul.high, G.haul.lift); this.mood(f, 'flip', G.haul.lift); f.vy = 6; this.emit({ k: 'hoist', id: f.id }); }
  /** 飞回手里的那道弧别从石头里穿：离哪根太近，就往旁边鼓出去绕开；正对着的往镜头这边绕 */
  private bulge(f: FishState, m: Mind, high: number, T: number) {
    const b = this.s.boat, L = Math.hypot(m.x0, m.z0) || 1, dx = m.x0 / L, dz = m.z0 / L, nx = -dz, nz = dx, near = nx * fx(K) + nz * fz(K) < 0 ? 1 : -1; let want = 0;
    for (const c of this.s.rocks) { const need = c.r + 0.8 + f.draw * 0.3, off = (u: number): [number, number] => { const px = m.x0 * (1 - u) + b.x + b.vx * u * T - c.x, pz = m.z0 * (1 - u) + b.z + b.vz * u * T - c.z; return [px * nx + pz * nz, px * dx + pz * dz]; }; let side = 0, least = need; const U = [0.15, 0.3, 0.42, 0.5, 0.58, 0.7, 0.85]; for (const u of U) { const [a, l] = off(u), d = Math.hypot(a, l); if (d < least && lerp(m.y0, b.y + 0.9, u) + 4 * high * u * (1 - u) < c.h + 0.8) { least = d; side = Math.abs(a) > need * 0.5 ? Math.sign(a) : near; } }
      if (side) for (const u of U) { const [a, l] = off(u), k = (side * Math.sqrt(Math.max(0, need * need - l * l)) - a) / (4 * u * (1 - u)); if (Math.abs(l) < need && k * side > 0 && Math.abs(k) > Math.abs(want)) want = clamp(k, -8, 8); } } m.bx = nx * want; m.bz = nz * want;
  }
  /** 够不够得着提：越近，它剩的体力越多也提得动。只在喘气、翻了肚皮时算 */
  private ripe(f: FishState, m: Mind): boolean { const b = this.s.boat, H = G.haul, d = Math.hypot(f.x - b.x, f.z - b.z); if (b.stun > 0) return false; if (f.mood === 'belly') return d < (m.spent ? H.dead : H.limp); return f.mood === 'hooked' && !f.surge && 1 - f.tired <= m.zone && d < H.dead; }
  /** 金区只在它喘着、线绷着往回收的时候长，长了就不缩 */
  private widen(f: FishState, m: Mind) { const b = this.s.boat, d = Math.hypot(f.x - b.x, f.z - b.z), Z = G.haul.zone; let z = 0; for (let i = 0; i < Z.length; i++) { const [a, v] = Z[i]!, n = Z[i + 1]; if (d <= a) z = n ? lerp(v, n[1], clamp((a - d) / (a - n[0]))) : v; } m.zone = Math.max(m.zone, z); }
  /** 鲯鳅：乱窜几秒就往天上跳，一下一下跳得高；打水漂的贴着水面连蹦三下 */
  private dance(f: FishState, d: (typeof FISH)['mako'], m: Mind, dt: number, away: number): [number, number, number, boolean] {
    if (f.t > f.dur) {
      const J = G.mahi, skip = f.temper === 'skip', going = skip && f.hops > 0, show = !skip && !f.bared, side = wrapPi(K + Math.PI / 2 - f.yaw), k = 1 - 0.3 * f.tired, up = (skip ? J.up2 : J.up * (f.big ? 1.1 : 1)) * k, v = (skip ? J.go2 : J.go) * (f.big ? 1.15 : 1), want = going ? f.yaw : show ? f.yaw + (Math.abs(side) < Math.PI / 2 ? side : wrapPi(side + Math.PI)) /* 要亮花色的那一跳横着画面跳：整个侧身亮给你看 */ : m.course + clamp(wrapPi(away - m.course), -1, 1) * 0.35 + this.rng.pick([-1, 1]) * this.rng.range(0.4, 1.2); /* 斜着往旁边蹿，跟在屁股后头追不上 */
      const near = f.yaw + clamp(wrapPi(want - f.yaw), -1.3, 1.3), [a, sp] = this.clearing(f, near, v, up, m.bay, !going && m.leaps < G.ring.from - 1); if (Math.abs(wrapPi(a - f.yaw)) > 1.35 && f.t < f.dur + 0.5) return [a, 5, 6, false]; /* 要跳的那边在身后：先转过去再跳，不许空中一下掉头 */ f.hops = going ? f.hops - 1 : skip ? 2 : 0; this.mood(f, 'leap'); f.vy = Math.sqrt(up * up + 2 * G.g * Math.max(0, 0.1 - f.y)); /* 从水下多深起跳，就多使多少劲：真的钻出来，不闪 */ f.yaw = a; f.vx = fx(a) * sp; f.vz = fz(a) * sp; f.tired = clamp(f.tired + G.wind.tire.leap * (going ? 0.4 : 1)); m.puff -= G.wind.puff.leap * (going ? 0.4 : 1); this.aim(f); if (!going) m.leaps++; if (skip) this.bare(f, 0.34, 'skip'); this.emit({ k: 'leap', id: f.id, kind: f.kind, x: f.x, z: f.z, size: f.draw }); if (!going) this.slowly(0.6, 0.1); return [a, sp, 1, false];
    }
    if ((m.wantT -= dt) <= 0) { m.wantT = this.rng.range(0.35, 0.7); m.course += clamp(wrapPi(away - m.course), -0.6, 0.6) * 0.5 + this.rng.range(-0.9, 0.9); } return [m.course, d.top * (1 - 0.2 * f.tired), d.turn, true];
  }
  /** 起跳前先看好落点：落在石头上、跳出内湾、跳上岸的方向都不要 */
  private clearing(f: FishState, want: number, v: number, up: number, bay: boolean, shun: boolean): [number, number] {
    const b = this.s.boat, T = (2 * up) / G.g, c = at(BAY.u, BAY.v), ok = (a: number, sp: number) => { for (const k of [0.35, 0.6, 0.8, 1]) { const x = f.x + fx(a) * sp * T * k, z = f.z + fz(a) * sp * T * k; for (const q of this.s.rocks) if (Math.hypot(x - q.x, z - q.z) < q.r + 1.6 + f.draw * 0.12) return false; if (this.w.depth(x, z) < 1.5) return false; if (shun && k > 0.7 && Math.hypot(x - b.x - b.vx * T * k, z - b.z - b.vz * T * k) < 3) return false; /* 还接不得的那几跳，别从船身上穿过去 */ const e = Math.hypot(x - c.x, z - c.z); if (bay ? e > BAY.r - 7 : e < BAY.r - 2) return false; } for (const q of this.s.reefs) if (seg(f.x + fx(a) * sp * T, f.z + fz(a) * sp * T, q.x0, q.z0, q.x1, q.z1)[0] < q.r + 1.5) return false; return true; };
    for (const k of [1, 0.7, 0.45]) for (let i = 0; i < 13; i++) { const a = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5; if (ok(a, v * k)) return [a, v * k]; } return [want, 1.5];
  }
  /** 鲨鱼：逃 → 掉头瞪着你 → 冲过来。怎么冲，看它的脾气 */
  private duel(f: FishState, d: (typeof FISH)['mako'], m: Mind, dt: number, dx: number, dz: number, dist: number, away: number): [number, number, number, boolean] {
    const s0 = this.s, b = this.s.boat, M = G.mako, top = d.top * (1 - 0.2 * f.tired), to = away + Math.PI, set = (deed: FishState['deed'], dur = 0) => { f.deed = deed; f.t = 0; f.dur = dur; }, n = this.old(), glare = (dur: number) => { set('turn', dur * (1 - 0.25 * n)); this.emit({ k: 'turn', id: f.id }); };
    switch (f.deed) {
      case 'burst': { if (m.combo) { if (dist > 9.5 || f.t > f.dur) glare(0.2); return [f.yaw, 17, 0.4, true]; } /* 擦过去不逃，冲出几步就回头 */ if (dist > M.room + 1 || f.t > 1.6) glare(M.turn); return [away + m.want * 0.5, top + 6, d.turn * 1.6, true]; }
      case 'turn': { if (f.temper === 'plain' && f.t > 0.32) this.bare(f, 1, 'face'); if ((f.t > f.dur && Math.abs(wrapPi(to - f.yaw)) < 0.5 && dist > (m.combo ? 5 : M.room - 1)) || f.t > f.dur + 1.1) { set('charge', 3.4 + Math.max(0, dist - 13) * 0.08); m.near = 99; m.coil = dist < 9 ? (m.combo ? 0.4 : 0.7) : m.combo ? 0 : 0.4; /* 离得太近：先蜷一下再弹出来，看得见、躲得及 */ this.emit({ k: 'charge', id: f.id }); } return [to, dist > 15 ? 13 : 4.5, m.combo ? 6.5 : 4, false]; } /* 船跑远了它就跟着压上来，不隔着老远干瞪眼 */
      case 'veer': { // 绕着船兜半圈，再从旁边真冲
        const a = away + m.side * 1.75 + clamp((dist - 8.5) * 0.12, -0.6, 0.6) * m.side; if (f.t > f.dur) { set('charge', 3); m.near = 99; m.coil = 0.3; this.emit({ k: 'charge', id: f.id }); } return [a, 15.5, 7, false]; }
      case 'sink': case 'lurk': { // 沉下去，躲在船底下跟着，远了就赶上来
        m.calm = 0.4; if (f.deed === 'sink' && f.t > f.dur) { set('lurk', m.fought ? M.last : M.lurk); m.hoist = 0; } else if (f.deed === 'lurk' && f.t > 3.6 && dist > 9) { glare(M.turn); return [to, 4.5, 4, false]; } else if (f.deed === 'lurk' && f.t > f.dur && dist < 9) { set('rise', M.rise); const k = M.rise - 0.12; /* 认的是照这么开下去马上要到的地方：直着跑躲不开，得拐 */ f.landX = b.x + b.vx * k; f.landZ = b.z + b.vz * k; f.landT = M.rise; this.emit({ k: 'rise', id: f.id, x: f.landX, z: f.landZ }); }
        return [dist < 2 ? b.yaw : to, clamp(dist * 2.4, 1, dist > 8 ? 23 : M.under), 6, false]; }
      case 'rise': { m.calm = 0.4; f.landT -= dt; const ex = f.landX - f.x, ez = f.landZ - f.z; if (f.landT <= 0) { this.erupt(f, m); return [f.yaw, 1, 1, false]; } const q = Math.min(1, dt / Math.max(dt, f.landT - 0.12), (34 * dt) / (Math.hypot(ex, ez) || 1)); f.x += ex * q; f.z += ez * q; f.vx = f.vz = 0; return [Math.hypot(ex, ez) > 0.4 ? face(ex, ez) : f.yaw, 1, 9, false]; } // 匀着挪到底下，正好赶上
      case 'charge': {
        if (f.t < dt * 1.5) m.sure = 0; m.near = Math.min(m.near, dist); const ahead = -(dx * fx(f.yaw) + dz * fz(f.yaw)), nose = Math.hypot(f.x + fx(f.yaw) * f.draw * 0.35 - b.x, f.z + fz(f.yaw) * f.draw * 0.35 - b.z);
        if (nose < 1.6 && b.y - this.wave(b.x, b.z) < 1.3 && f.t > Math.max(0.1, m.coil)) { this.ram(f, m); return [f.yaw, 6, 1, false]; }
        if (f.temper === 'feint' && !m.faked && dist < M.veer && f.t > m.coil + 0.1) { m.faked = true; m.side = b.vx * -dz + b.vz * dx > 0 ? 1 : -1; if (Math.hypot(b.vx, b.vz) < 2) m.side = this.rng.pick([-1, 1]); set('veer', M.swing); this.emit({ k: 'feint', id: f.id }); return [f.yaw, 15, 6, false]; } // 迎着船躲的那一边绕过去
        if (ahead < -1.5 || f.t > f.dur || (m.sure && f.t > m.sure + 1.15)) { this.emit({ k: 'pass', id: f.id, near: m.near }); m.passed = 0; if (f.temper === 'double') m.flash = G.show.pass; if (f.temper === 'double' && m.combo < M.again) { m.combo++; f.hops--; set('burst', 0.9); return [f.yaw, 17, 0.4, false]; } set('flee', this.rng.range(...M.flee)); m.course = f.yaw; m.wantT = 1; m.puff -= G.wind.puff.pass; return [f.yaw, top + 2, 0.35, false]; }
        // 瞄着船马上要到的地方，拐弯很钝；到了跟前就收不住了：这时候急转，它只能擦过去。冲过头还直着跑一截，绳子一绷，从侧面拽它最狠
        const tc = dist / Math.max(4, ((f.vx - b.vx) * -dx + (f.vz - b.vz) * -dz) / dist), tt = Math.min(0.9, tc); if (!m.sure && f.t > m.coil && (tc < M.lock || f.t > m.coil + 2.6)) m.sure = f.t; /* 一锁死就不再拐弯：看准了横着一让，它就擦过去 */ return [face(b.x + b.vx * tt - f.x, b.z + b.vz * tt - f.z), f.t < m.coil ? 1 : Math.min(M.rush + 3 * n + clamp((dist - 11) * 0.5, 0, 5), 8 + (13 + 4 * n) * (f.t - m.coil)), f.t < m.coil ? 3 : f.temper === 'double' && m.combo < M.again && this.grip && !m.sure ? 5 : m.sure ? 0.08 : d.rush, false]; } /* 回马枪头两下你要是还收着线，等于把它往自己身上拽：它跟着绳子拐过来 */
    }
    if (this.grip && s0.tug.heat > 0.55) f.t -= dt * 0.8; /* 越硬拽它越往外顶，不回头 */ if (f.t > f.dur || (m.slack > 1.3 && f.t > 1)) { m.round++; m.combo = 0; m.faked = false; m.want = 0; f.hops = f.temper === 'double' ? M.again : 0; if (f.temper === 'dive') { set('sink', 0.9); this.emit({ k: 'sink', id: f.id }); } else if (dist < M.room - 1) { set('burst', 1.6); this.emit({ k: 'burst', id: f.id }); } else glare(M.turn); return [away, top, d.turn, true]; }
    if ((m.wantT -= dt) <= 0) { m.wantT = this.rng.range(0.9, 1.7); const back = wrapPi(away - m.course); m.course = wrapPi(m.course + (Math.abs(back) > 1.3 ? back * 0.3 : back * 0.12) + this.rng.range(-0.4, 0.4)); m.want = this.rng.range(-0.4, 0.4); } const past = f.t < 0.9 && m.passed < 1.5; return [past ? f.yaw : m.course, top, past ? 0.35 : d.turn, true];
  }
  /** 从船底下顶出来：船还在那儿就被掀上天；躲开了，它自己蹿出水面，摔个肚皮朝天 */
  private erupt(f: FishState, m: Mind) {
    const b = this.s.boat; if (Math.hypot(b.x - f.landX, b.z - f.landZ) < G.mako.r && b.y - f.y < 1.5) { f.vx = b.vx * 0.4 + 0.1; f.vz = b.vz * 0.4; this.ram(f, m, true); return; } f.vx = fx(f.yaw) * 5; f.vz = fz(f.yaw) * 5; this.flip(f, 'breach');
  }
  private ram(f: FishState, m: Mind, under = false) {
    const s = this.s, b = s.boat, v = Math.hypot(f.vx, f.vz) || 1; b.vx += (f.vx / v) * (under ? 3 : 11); b.vz += (f.vz / v) * (under ? 3 : 11); b.stun = G.boat.stun; b.spin = (f.vx * b.vz - f.vz * b.vx > 0 ? 1 : -1) * 5.2; if (!b.air) { b.air = true; b.airT = 0; b.vy = under ? 8.4 : 4.4; } this.emit({ k: 'ram', x: (f.x + b.x) / 2, z: (f.z + b.z) / 2, v: under ? 1 : clamp(v / 18) }); this.slowly(0.3, 0.2); f.vx *= -0.35; f.vz *= -0.35; f.deed = 'flee'; f.t = 0; f.dur = this.rng.range(...G.mako.flee); f.tired = clamp(f.tired + 0.08); m.calm = 1.3; if (f.temper === 'double') m.flash = G.show.ram; if (f.temper === 'double' && m.combo < G.mako.again && !under) { m.combo++; f.hops--; f.deed = 'burst'; f.dur = 0.9; } else { m.combo = 9; f.hops = 0; } f.surge = true; m.course = face(f.x - b.x, f.z - b.z); m.puff = Math.max(m.puff, 0.35);
    if (++m.rams >= G.mako.rams) { this.emit({ k: 'spit', kind: f.kind }); this.drop(); }
  }
  /** 累垮了，自己翻过来 */
  private tip(f: FishState) { this.mood(f, 'belly', this.mind.get(f.id)!.spent ? G.wind.spent : FISH[f.kind as 'mahi'].belly); f.vy = 0; this.emit({ k: 'belly', id: f.id, kind: f.kind, x: f.x, z: f.z, size: f.draw * 0.4 }); }
  private fly(f: FishState, dt: number) {
    const s = this.s, b = s.boat, d = FISH[f.kind as 'mahi'], m = this.mind.get(f.id)!, flip = f.mood === 'flip'; f.vy -= G.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; this.graze(f); this.aim(f); f.tilt = flip ? 1 : 0; const sp = Math.hypot(f.vx, f.vz);
    if (flip) { f.roll += 9 * dt; f.pitch = damp(f.pitch, clamp(f.vy / 9, -1, 1), 7, dt); } else { f.yaw = dampAngle(f.yaw, face(f.vx, f.vz), 8, dt); f.pitch = damp(f.pitch, Math.atan2(f.vy, Math.max(5, sp)), 9, dt); f.roll = damp(f.roll, 0.5 * Math.sin(f.t * 7), 8, dt); }
    if (m.lift || m.lock) { // 挑起来的、落点圈接住的：划一道弧，稳稳落进手里
      const T = m.lift ? G.haul.lift : f.dur, hold = m.hang > 0; if (hold) { m.hang -= dt; f.t -= dt; } /* 钉在最高点，等花色亮全 */ const u = clamp(f.t / T), out = 4 * u * (1 - u), x = b.x + m.x0 * (1 - u) + m.bx * out, z = b.z + m.z0 * (1 - u) + m.bz * out, y = lerp(m.y0, b.y + 0.9, u) + 4 * (m.lift ? G.haul.high : Math.max(0.6, m.y0 * 0.25)) * u * (1 - u); f.vx = (x - f.x) / dt; f.vz = (z - f.z) / dt; f.vy = (y - f.y) / dt; f.x = x; f.y = y; f.z = z; if (u > 0.46 && !f.bared) { const S = G.show, sly = f.temper === 'feint', t = S.open[f.coat] + S.hold[f.coat] + (sly && f.coat ? S.fool : 0); this.bare(f, 1, sly ? 'trick' : 'hoist'); this.slowK = S.slow[f.coat]; this.slowT = t; m.hang = t * S.slow[f.coat]; } if (u >= 1) { const air = m.lock; m.lift = m.lock = false; this.land(f, air); } return; }
    // 到了最高点，花色亮出来：跳得高的头一跳就亮，潜水艇从船底飞上天时亮
    if (f.vy <= 0 && s.hooked === f && !f.bared && f.y > 0.8) { if (f.temper === 'high' && !flip) this.bare(f, 1, 'jump'); else if (f.temper === 'dive' && flip) this.bare(f, 1, 'breach'); }
    // 落点圈：只给鲯鳅自己跳的；画了就够得着，船碰到就锁住，必接
    if (!flip && s.hooked === f && (f.temper === 'high' || f.hops === 0)) { const D = Math.hypot(f.landX - b.x, f.landZ - b.z), R = G.ring; if (!s.ring && D < Math.min(R.far, R.r + 0.9 + 8 * f.landT + 0.5 * R.pull * f.landT * f.landT) && f.t > 0.12 && m.leaps >= R.from) /* 头两跳是给你看的，遛过了才接得着 */ s.ring = { x: f.landX, z: f.landZ, r: R.r, k: 1, lock: false }; if (s.ring) { s.ring.x = f.landX; s.ring.z = f.landZ; s.ring.k = clamp(f.landT / 1.6); if (D < R.r + 0.9 && b.stun <= 0 && f.t > 0.3) { m.lock = true; s.ring.lock = true; m.x0 = f.x - b.x; m.z0 = f.z - b.z; m.y0 = f.y; m.hang = 0; f.dur = clamp(f.landT, 0.35, 0.9); this.bulge(f, m, Math.max(0.6, m.y0 * 0.25), f.dur); f.t = 0; this.emit({ k: 'lock', id: f.id }); this.slowly(0.5, 0.2); return; } } }
    // 落网：往下掉的时候，船正好在底下
    const h = this.wave(f.x, f.z), over = Math.hypot(f.x - b.x, f.z - b.z); if (s.hooked === f && (flip || m.leaps >= G.ring.from) && f.vy < 0 && over < (f.temper === 'high' && !flip ? G.net.high : G.net.r) + f.draw * 0.12 && f.y - b.y < G.net.top && f.y - b.y > -0.6 && f.t > 0.35 && b.stun <= 0) { this.land(f, true); return; }
    if (f.y > h || f.vy > 0) return; s.ring = null; this.emit({ k: 'plop', x: f.x, z: f.z, v: clamp(f.draw / 6) });
    if (flip && s.hooked === f && m.from === 'breach' && m.flips === 1) { this.mood(f, 'hooked', G.mako.pant); f.deed = 'flee'; f.surge = false; f.brew = f.tilt = 0; f.hops = 0; f.roll = wrapPi(f.roll); f.vx *= 0.35; f.vz *= 0.35; f.vy = 0; f.y = h; m.puff = m.won = m.held = 0; m.rest0 = over; this.emit({ k: 'spent', id: f.id }); return; } // 潜水艇头一回顶空：摔得直喘，正好收线；再顶空一回才翻肚皮
    if (flip) { const Y = G.mako.belly; this.mood(f, 'belly', f.kind === 'mako' ? lerp(Y[0], Y[1], clamp((f.len - 2.4) / 1.2)) + Y[2] * (m.flips - 1) + 0.6 : d.belly); f.hops = 0; f.vx *= 0.35; f.vz *= 0.35; f.vy = 0; f.y = h; this.emit({ k: 'belly', id: f.id, kind: f.kind, x: f.x, z: f.z, size: f.draw }); } else {
      const J = G.mahi, more = f.temper === 'skip' && f.hops > 0; this.mood(f, 'hooked', more ? J.gap : this.rng.range(...J.dart)); f.surge = true; f.deed = 'dart'; m.course = f.yaw; f.vy = 0; m.wantT = 0; if (this.s.hooked !== f) { this.mood(f, 'miss', 1); return; } if (more) return;
      if (s.rope.len > s.rope.span + J.lag) { f.loose = Math.min(0.97, f.loose + J.slip[f.temper === 'skip' ? 1 : 0]!); this.emit({ k: 'loosen', id: f.id, v: f.loose }); } // 落水那一下线松着，钩子就豁一截
    }
  }
  /** 在天上也不许钻石头：碰上就擦着石面滑开，落点跟着改 */
  private graze(f: FishState) {
    for (const c of this.s.rocks) { if (f.y > c.h) continue; const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), m = c.r + 0.55 + f.draw * 0.13; if (d >= m || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = f.vx * nx + f.vz * nz; if (vn < 1) { f.vx += nx * (1 - vn); f.vz += nz * (1 - vn); } const out = Math.min(m - d, 0.09); f.x += nx * out; f.z += nz * out; }
  }
  private belly(f: FishState, dt: number) {
    const s = this.s, b = s.boat, m = this.mind.get(f.id)!, e = Math.exp(-0.9 * dt) * Math.min(1, 20 / (Math.hypot(f.vx, f.vz) || 1)); /* 拽得再猛也是漂过来的 */ f.vx *= e; f.vz *= e; f.x += f.vx * dt; f.z += f.vz * dt; f.y = damp(f.y, this.wave(f.x, f.z) + 0.05, 7, dt); f.pitch = damp(f.pitch, 0, 5, dt); const flat = Math.round(f.roll / TAU) * TAU + Math.PI; f.roll = damp(f.roll, flat, 5, dt); f.yaw = wrapPi(f.yaw + 0.3 * dt); f.tilt = 1; if (m.stuck < 0) { m.stuck = Math.min(0, m.stuck + dt); f.y += 1.5 * Math.sin((-m.stuck / 0.9) * Math.PI) * dt * 6; const B = this.pullB; f.vx = B.x * 8; f.vz = B.z * 8; } else { this.bang(f, 99, dt); m.stuck = this.grip && this.lastT > 14 && Math.hypot(f.vx, f.vz) < 2 && f.t > 0.4 ? m.stuck + dt : 0; if (m.stuck > 0.55) { m.stuck = -0.9; s.rope.wraps.length = 0; } } /* 卡在石头上拽不动：一使劲，从石头上滑过来 */
    if (this.grip && Math.hypot(f.x - b.x, f.z - b.z) < G.board && m.lit > 2 * G.haul.blink && b.stun <= 0) { this.hoist(f, m); return; } // 一直按着拖到船边的，也挑上来
    if (f.t > f.dur) { if (s.hooked === f && m.spent && ++m.woke > 1) { this.emit({ k: 'spit', kind: f.kind }); this.drop(); return; } /* 躺了两回都没人收，自己走了 */ f.tilt = 0; f.roll = wrapPi(f.roll); f.tired = Math.min(f.tired, 0.8); f.loose = 0; f.surge = true; f.brew = 0; m.puff = 0.8; m.spent = false; m.course = face(f.x - b.x, f.z - b.z); if (s.hooked === f) { const mako = f.kind === 'mako'; this.mood(f, 'hooked', mako ? this.rng.range(...G.mako.flee) : 0.8); f.deed = mako ? 'flee' : 'dart'; m.push = 0; } else this.mood(f, 'miss', 1.5); this.emit({ k: 'recover', id: f.id, kind: f.kind }); }
  }
  /** 上船 */
  private land(f: FishState, air: boolean) {
    const s = this.s, T = s.tally, key = f.kind === 'mako' ? 'bestMako' : 'bestMahi', best = f.len > T[key]; T[f.kind]++; this.bare(f, 1, 'hoist'); if (!f.big) { T.tempers[f.temper] = (T.tempers[f.temper] ?? 0) + 1; const c = f.temper + f.coat; T.coats[c] = (T.coats[c] ?? 0) + 1; T.dry = f.coat >= 2 ? 0 : T.dry + 1; T.dryStar = f.coat === 3 ? 0 : T.dryStar + 1; } if (best) T[key] = f.len; this.emit({ k: 'catch', id: f.id, kind: f.kind, temper: f.temper, coat: f.coat, big: f.big, len: f.len, air, best, x: s.boat.x, z: s.boat.z }); if (air) { this.trick('aircatch'); this.slowly(0.35, 0.35); } s.held = { kind: f.kind, temper: f.temper, coat: f.coat, len: f.len, draw: f.draw, big: f.big, t: 0 }; if (s.hooked === f) { s.hooked = null; s.rope.tail = 'none'; s.rope.wraps.length = 0; s.rope.fray = 0; this.lastT = 0; this.wait = G.cast.wait; this.armed = false; this.numb = true; s.ring = null; } this.away(f, false);
    if (f.kind === 'mako' && T.mako === 1) { for (const q of s.fish) if (q.kind === 'mako' && q.mood === 'roam' && Math.hypot(q.x - s.boat.x, q.z - s.boat.z) > 42) { q.temper = this.temper('mako', false); q.depth = G.shade.depth[q.temper]; } } // 钓过一条以后，别的脾气才陆续露面
  }
  private away(f: FishState, eaten: boolean) { this.mood(f, 'gone'); if (!eaten) f.show = 0; else f.show = 0; this.back.push({ kind: f.kind as 'mahi', big: f.big, t: f.big ? 90 : f.kind === 'mako' ? this.rng.range(35, 55) : this.rng.range(16, 28), id: f.id }); }
  /** 走了的过一阵从看不见的地方游回来 */
  private returns(dt: number) {
    const s = this.s, b = uv(s.boat.x, s.boat.z); for (let i = this.back.length - 1; i >= 0; i--) { const q = this.back[i]!; if ((q.t -= dt) > 0) continue; const spots = q.big ? [BIG_MAHI] : q.kind === 'mako' ? MAKO : MAHI, p = this.rng.pick(spots), u = p.u + this.rng.range(-8, 8), v = p.v + this.rng.range(-8, 8); if (Math.hypot(u - b.u, v - b.v) < (q.big ? 16 : 42)) { q.t = 2; continue; } this.back.splice(i, 1); this.spawn(q.kind, u, v, q.big, q.id); }
    for (const c of s.schools) { let n = 0; for (let i = 0; i < c.n; i++) n += c.on[i]!; if (c.sink > 0 || (n < c.n * 0.45 && Math.hypot(c.cx - s.boat.x, c.cz - s.boat.z) > 48)) { if ((c.sink += dt) < 1.8 && n) continue; /* 剩下的先沉下去，再换一群新的 */ const d = SCHOOLS[c.id]!; if (Math.hypot(d.u - b.u, d.v - b.v) > 48) this.school(c.id, d.u, d.v, d.n, d.bay); } }
  }

  // ───── 沙丁鱼群 ─────
  private flocks(dt: number) {
    if (dt <= 0) return; const s = this.s, b = s.boat, S = G.sardine, bf = b.speed > 1 ? [b.vx / b.speed, b.vz / b.speed] : [fx(b.yaw), fz(b.yaw)], bay = at(BAY.u, BAY.v), rise = b.y - this.wave(b.x, b.z); // 沙丁的高度从它那儿的水面算起，船也得这么算
    for (const c of s.schools) {
      let n = 0, cx = 0, cz = 0, vx = 0, vz = 0; for (let i = 0; i < c.n; i++) if (c.on[i]) { n++; cx += c.x[i]!; cz += c.z[i]!; vx += c.vx[i]!; vz += c.vz[i]!; } if (!n) { c.spread = 0; continue; } cx /= n; cz /= n; vx /= n; vz /= n; c.cx = cx; c.cz = cz; let spread = 0, fear = 0;
      const gap = lerp(2.5, 0.85, c.ball), pull = lerp(0.28, 1.1, c.ball), drift = s.t * 0.12 + c.id * 2.1, hx = O.x - cx, hz = O.z - cz, hr = Math.hypot(hx, hz), far = c.bay ? 0 : clamp((hr - EDGE + 30) / 20); if (Math.hypot(cx - b.x, cz - b.z) > 95) continue;
      for (let i = 0; i < c.n; i++) {
        if (!c.on[i]) continue; const x = c.x[i]!, z = c.z[i]!; let ax = (cx - x) * pull + (vx - c.vx[i]!) * 1.3 + Math.cos(drift) * 0.8 + (hx / (hr || 1)) * far * 4, az = (cz - z) * pull + (vz - c.vz[i]!) * 1.3 + Math.sin(drift) * 0.8 + (hz / (hr || 1)) * far * 4, crowd = 0, scare = 0;
        for (let j = 0; j < c.n; j++) { if (j === i || !c.on[j]) continue; const dx = x - c.x[j]!, dz = z - c.z[j]!, d2 = dx * dx + dz * dz; if (d2 < 2.2) crowd++; if (d2 < gap * gap) { const d = Math.sqrt(d2) + 0.05; ax += (dx / d) * 5 * (gap - d); az += (dz / d) * 5 * (gap - d); } }
        // 躲船：船越快躲得越早；正前方的往前逃（逃不过船），侧面的往外让，于是能从外圈把它们往里赶
        const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1, shy = S.shy * (0.45 + 0.55 * clamp(b.speed / 11)); if (d < shy && !b.air) { const k = (1 - d / shy), sx = dx + bf[0]! * d * 0.25, sz = dz + bf[1]! * d * 0.25, l = Math.hypot(sx, sz) || 1; ax += (sx / l) * S.dodge * k; az += (sz / l) * S.dodge * k; scare = Math.max(scare, k * 1.6); }
        for (const f of s.fish) { if (f.mood === 'gone' || f.y > 1) continue; const ex = x - f.x, ez = z - f.z, e = Math.hypot(ex, ez) || 1, R = f.kind === 'mako' ? 8 : 6; if (e < R) { ax += (ex / e) * 34 * (1 - e / R); az += (ez / e) * 34 * (1 - e / R); scare = Math.max(scare, 1 - e / R); } }
        let wall = 0; for (const q of s.rocks) { const ex = x - q.x, ez = z - q.z, e = Math.hypot(ex, ez) || 1, g = e - q.r; if (g < 2.2) { ax += (ex / e) * 26 * (1 - g / 2.2); az += (ez / e) * 26 * (1 - g / 2.2); wall = 1; if (g < 0.4) { c.x[i] = q.x + (ex / e) * (q.r + 0.4); c.z[i] = q.z + (ez / e) * (q.r + 0.4); } } }
        for (const q of s.reefs) { const [g0, nx, nz] = seg(x, z, q.x0, q.z0, q.x1, q.z1), g = g0 - q.r; if (g < 2) { ax += nx * 24 * (1 - g / 2); az += nz * 24 * (1 - g / 2); wall = 1; if (g < 0) { c.x[i]! -= nx * g; c.z[i]! -= nz * g; } } }
        if (c.bay) { const ex = bay.x - x, ez = bay.z - z, e = Math.hypot(ex, ez); if (e > BAY.r - 7) { ax += (ex / e) * 12 * (e - BAY.r + 7); az += (ez / e) * 12 * (e - BAY.r + 7); } }
        fear = Math.max(fear, scare); let y = c.y[i]!, vy = c.vy[i]!; let ux = c.vx[i]!, uz = c.vz[i]!;
        if (y > 0) { vy -= G.g * dt; y += vy * dt; if (d < G.net.r + 0.3 && vy < 2.6 && y - rise < 1.9 && y - rise > -0.3 && b.stun <= 0) { c.on[i] = 0; this.scoop(x, z); continue; } if (y <= 0) { y = -0.2; vy = 0; } }
        else {
          ux += ax * dt; uz += az * dt; const top = lerp(S.calm, S.flee, clamp(scare * 1.5)), v = Math.hypot(ux, uz); if (v > top) { const k = lerp(1, top / v, 1 - Math.exp(-9 * dt)); ux *= k; uz *= k; } y = c.sink > 0 ? y - 1.9 * dt : damp(y, -0.25, 3, dt);
          // 挤成一团又没处躲，就往天上蹦：越挤蹦得越多
          const press = clamp((crowd - 2) / 8), closing = (dx * b.vx + dz * b.vz) / d; if (d < 6.2 && b.speed > 5.5 && closing > 1 && !b.air) { const rate = 0.35 + 7 * press * press + (wall ? 1.5 : 0); if (this.rng.chance(1 - Math.exp(-rate * dt))) { y = 0.05; vy = this.rng.range(S.up[0], S.up[1]); ux *= 0.3; uz *= 0.3; } /* 慌得原地往上蹦，船就从底下兜过去 */ }
        }
        c.vx[i] = ux; c.vz[i] = uz; c.vy[i] = vy; c.y[i] = y; c.x[i]! += ux * dt; c.z[i]! += uz * dt; spread += Math.hypot(x - cx, z - cz);
      }
      c.spread = damp(c.spread, spread / n, 6, dt); c.fear = damp(c.fear, clamp(fear), 4, dt); c.ball = clamp(c.ball + (fear > 0.15 ? 0.3 : -0.09) * dt); // 吓着了会慢慢抱成一团，绕着赶越久抱得越紧
    }
  }
  private scoop(x: number, z: number) { const s = this.s; this.haulN++; this.haulT = 1.3; s.tally.sardine++; s.baits = Math.min(G.keep, s.baits + 1); const last = this.ev[this.ev.length - 1]; if (last?.k === 'scoop') { last.n++; last.total = this.haulN; } else this.emit({ k: 'scoop', n: 1, total: this.haulN, x, z }); }
}
const BO: End = { x: 0, y: 0, z: 0 }, SO: End = { x: 0, y: 0, z: 0 };
const BT = (x: number, y: number, z: number) => { BO.x = x; BO.y = y; BO.z = z; return BO; }, SK = (x: number, y: number, z: number) => { SO.x = x; SO.y = y; SO.z = z; return SO; };
export type { Rock };
/** 点到线段：距离与从线段指向点的单位向量 */
export function seg(x: number, z: number, x0: number, z0: number, x1: number, z1: number): [number, number, number] { const dx = x1 - x0, dz = z1 - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)), ex = x - x0 - dx * t, ez = z - z0 - dz * t, d = Math.hypot(ex, ez) || 1e-4; return [d, ex / d, ez / d]; }
export type { Kind };
