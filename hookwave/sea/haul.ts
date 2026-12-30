// 搏鱼手感试玩的规则：一条船、一根竿、一根线、一条愣头青。没有「该收 / 该松」这类状态，全是受力。
// 竿是越弯越硬的软弹簧，线不会伸长；拉力拽在鱼嘴上，从侧面拽，鱼头就被扳过来，身子横过来就跑不动、站不稳，扳够了就翻。
// 硬顶久了两头都会变：鱼顶住了劲，头扳不动；线轮烫了，咬不住线，哗哗往外吐。松半口气，全都缓过来，舵也听话，好去抢它的侧面。
// 只有一种输法：线轮拖光了，还硬绷着。
import { TAU, clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../src/core/math';
import { Rng } from '../src/core/rng';
import type { FishState, Mood, SeaEvent, SeaInput, SeaState, Trick, World } from './api';
import { EDGE, GATE, K, MOOR, O, REEFS, ROCKS, at } from './map';
import { lay, pulls, turns, type End } from './rope';
import { seg } from './sim';
import { FISH, G } from './spec';

/** 手感常数。力的单位取「船的质量为 1」 */
export const H = {
  /** 竿：弯 x 米时拉力 k x + k3 x^3，最多弯多少米；c 回弹阻尼 */ rod: { k: 7, k3: 5.2, c: 1, max: 2.2 },
  /** 卷筒：松手时鱼拉到多大劲才出线；按着时最多咬住多大劲，硬顶久了只剩多少；刚按下去要多久才咬实 */ drag: 11, hold: 31.5, worn: 13, /** 往外滑时每快一米每秒要多大劲：松着、按着 */ free: 0.5, thick: 4.2, /** 线全放出去时，水拖着它顶多少劲 */ water: 1.5, bite: 0.45,
  /** 摇轮子：空摇多快（线松着）、吃着劲时多快、多大劲就摇不动、手要多久才摇起来 */ slack: 9.5, wind: 5.2, stall: 31, ramp: 0.16,
  /** 线轮上一共多少米、最短收到多少 */ spool: 30, near: 2.4, /** 拖光了以后绷到多大劲算危险、连着几秒才断 */ limit: 13, snap: 2.2,
  /** 拉力扳鱼头多灵、最快每秒扳多少弧度；横着拽，它每秒站不稳几成；自己每秒缓回几成 */ nose: 0.172, /** 偏一点点时也有几分灵（越小越灵） */ sly: 0.71, /** 被扳着的时候，它自己往回拧的劲打几折掉 */ numb: 0.56, spin: 2, /** 扳到每秒多少弧度以上它才站不稳 */ firm: 0.58, tip: 1.3, heal: 0.08, /** 横着连拽几秒，它才开始歪 */ lever: 0.85, /** 正后方硬拽，它反倒借着劲站稳了，每秒多缓几成 */ brace: 0.42,
  /** 硬顶多少秒它就顶住了劲（线轮也烫了）；松到多小的劲、多久以后开始缓、几秒缓完；顶实了以后还能扳得动几成 */ dig: 2, ease: 16, wait: 0.14, rest: 0.5, stiff: 0.12,
  /** 线上吃到多大劲舵就打不动、最多打不动几成 */ helm: [14, 32] as [number, number], lock: 0.82,
  /** 画面上算「到头了」的劲 */ full: 58,
  /** 它使多大劲、最快多快、自己每秒转多少弧度 */ power: 50, top: 16, turn: 1.7,
  /** 一口气往外跑几秒才回头冲你；线松着多久它就回头；瞪你几秒；冲得多快；还差几秒撞上就收不住 */ flee: [6.5, 9.5] as [number, number], lax: 1.7, glare: 0.95, rush: 19, late: 0.8,
  /** 翻一回躺几秒，每多翻一回多躺一会儿 */ belly: [5.2, 1.4] as [number, number],
} as const;
const M = FISH.mako.mass, STEP = 1 / 120, fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a), face = (x: number, z: number) => Math.atan2(-x, -z);
/** 规则记着、画面用不着的那些 */
interface Mind { /** 站得多稳 0..1 */ bal: number; /** 身子正在转多快 */ w: number; /** 横着连拽了几成 */ lever: number; /** 认准往哪边跑、还认多久 */ course: number; courseT: number; /** 松快了多久、线松了多久 */ easeT: number; slack: number; /** 横躺着被拽了多久 */ push: number; passed: number; near: number; coil: number; flips: number; calm: number }

export class Haul {
  readonly s: SeaState; ev: SeaEvent[] = []; readonly rng: Rng;
  /** 0..1 硬顶了多久：1 就是它顶住了劲、线轮也烫了 */ dig = 0; /** 线上此刻多大劲、竿弯了几米、摇轮子的速度、按下去多久 */ lastT = 0; x = 0; wind = 0; private grip = 0;
  private rest = 0; private slowT = 0; private slowK = 1; private bumpT = 0; private tautAt = -9; private pullA: End = { x: 0, y: 0, z: 0 }; private pullB: End = { x: 0, y: 0, z: 0 }; private m: Mind = mind(); private coming = -1; private side = 1; private no = 0;
  constructor(private w: World, seed: number) {
    this.rng = new Rng(seed); const p = at(4, -44), m = at(MOOR.u, MOOR.v);
    this.s = {
      t: 0, slow: 1, boat: { x: p.x, z: p.z, vx: 0, vz: 0, speed: 0, yaw: K, y: 0, vy: 0, air: false, airT: 0, lean: 0, gas: 0, stun: 0, spin: 0, tow: 0 },
      rope: { tail: 'none', len: H.near, span: H.near, tension: 0, reeling: false, fray: 0, wraps: [] }, tug: { mode: 'none', k: 0, strain: 0, gain: 0 }, bait: { x: p.x, y: 0, z: p.z, vx: 0, vy: 0, vz: 0, yaw: 0, air: false, skim: 0, swing: 0 }, baits: 0,
      fish: [], hooked: null, schools: [], swells: [], held: null, rocks: ROCKS, reefs: REEFS, frenzy: null,
      skiff: { x: m.x, z: m.z, yaw: K + 0.7, vx: 0, vz: 0, mood: 'moor', loose: 1, lift: 0, jolt: 0, t: 0 },
      tally: { sardine: 0, mahi: 0, mako: 0, bestMako: 0, bestMahi: 0, haul: 0, tricks: {}, tempers: {}, freed: true },
    };
  }
  /** 线轮上还剩多少米 */
  get left() { return Math.max(0, H.spool - this.s.rope.len); }
  private emit(e: SeaEvent) { this.ev.push(e); }
  private slowly(k: number, t: number) { if (this.slowT <= 0 || k <= this.slowK) { this.slowK = k; this.slowT = Math.max(this.slowT, t); } }

  /** 再来一条：原来那条马上走，新的一条从外头直奔饵来，一秒多就咬上 */
  again() {
    const s = this.s, b = s.boat; if (s.hooked && s.hooked.mood === 'hooked') { this.mood(s.hooked, 'gone'); } s.hooked = null; s.held = null; s.rope.wraps.length = 0; s.rope.fray = 0; this.lastT = this.x = this.wind = this.dig = 0;
    // 挑一个开阔的方向：前头没有礁石、不出界
    let best = 0, top = -1e9; for (let i = 0; i < 24; i++) { const a = this.rng.range(0, TAU); let v = this.rng.range(0, 6) + 6 * fz(a) * -fz(K); for (const d of [8, 16, 26, 38]) { const x = b.x + fx(a) * d, z = b.z + fz(a) * d; for (const c of s.rocks) v -= 14 * clamp(1 - (Math.hypot(x - c.x, z - c.z) - c.r) / 8); v -= 0.8 * Math.max(0, Math.hypot(x - O.x, z - O.z) - EDGE + 26); if (this.w.depth(x, z) < 3) v -= 20; } if (v > top) { top = v; best = a; } }
    const r = s.rope, q = s.bait, D = 9; r.tail = 'bait'; r.len = D; q.x = b.x + fx(best) * 3; q.z = b.z + fz(best) * 3; q.y = 0.4; q.vx = b.vx + fx(best) * 9; q.vz = b.vz + fz(best) * 9; q.vy = 0; q.air = false; this.emit({ k: 'newbait' });
    const len = this.rng.range(FISH.mako.len[0], FISH.mako.len[1]), a = best + this.rng.pick([-1, 1]) * this.rng.range(0.5, 0.9), f: FishState = { id: ++this.no, kind: 'mako', len, draw: len * FISH.mako.big, big: false, temper: 'plain', x: b.x + fx(a) * 25, y: -0.4, z: b.z + fz(a) * 25, vx: 0, vy: 0, vz: 0, yaw: a + Math.PI, pitch: 0, roll: 0, mood: 'strike', deed: 'flee', t: 0, dur: 9, tilt: 0, tired: 0, surge: true, brew: 0, loose: 0, hops: 0, appetite: 1, landX: 0, landZ: 0, landT: 0, show: 0 };
    const i = (this.no - 1) % 3; s.fish[i] = f; /* 三个位子轮着坐：上一条还没游远、还举在手里，不许跟新来的抢同一个身子 */ this.m = mind(); this.coming = 0; this.side = this.rng.pick([-1, 1]); this.emit({ k: 'strike', id: f.id, kind: 'mako' });
  }

  tick(rdt: number, i: SeaInput): number {
    this.ev = []; const s = this.s; if (this.slowT > 0) this.slowT -= rdt; s.slow = damp(s.slow, this.slowT > 0 ? this.slowK : 1, this.slowT > 0 ? 40 : 9, rdt); const dt = rdt * s.slow; this.rest += dt; let n = Math.min(24, Math.floor(this.rest / STEP + 1e-6)); this.rest = Math.max(0, this.rest - n * STEP); const l0 = s.rope.len, n0 = n; for (; n > 0; n--) this.step(STEP, i);
    if (n0) s.tug.gain = damp(s.tug.gain, clamp((l0 - s.rope.len) / (n0 * STEP), -15, 15), 9, dt); s.tug.strain = s.rope.fray; if (s.held && (s.held.t += dt) > 1.9) s.held = null; return dt;
  }
  private step(dt: number, i: SeaInput) { const s = this.s; s.t += dt; this.boat(dt, i); this.bait(dt); for (const f of s.fish) if (f) this.fish(f, dt); this.rope(dt, i); }

  // ───── 船 ─────
  private boat(dt: number, i: SeaInput) {
    const b = this.s.boat, B = G.boat, r = this.s.rope, m = b.stun > 0 ? 0 : Math.min(1, Math.hypot(i.x, i.y)); b.stun = Math.max(0, b.stun - dt); this.bumpT -= dt; const want = m > 0.05 ? face(Math.cos(K) * i.x - Math.sin(K) * i.y, -Math.sin(K) * i.x - Math.cos(K) * i.y) : b.yaw, off = wrapPi(want - b.yaw);
    b.speed = Math.hypot(b.vx, b.vz); b.gas = damp(b.gas, m, 9, dt); let turn = clamp(off * 7, -1, 1) * lerp(B.turn, B.fast, clamp(b.speed / B.top)) * (b.air ? 0.35 : 1) * (m > 0.05 ? 1 : 0); const T = this.lastT;
    // 线拽着船头转。吃着大劲时舵打不动，只有顺着它才转得过去；手一松，舵马上听话
    if (T > 6 && !b.air) turn += clamp(T / 40) * 2.6 * Math.sin(wrapPi(face(this.pullA.x, this.pullA.z) - b.yaw)) * (1 - 0.75 * m);
    if (r.tail === 'fish' && !b.air && m > 0.05) { const along = Math.cos(wrapPi(want - face(this.pullA.x, this.pullA.z))); turn *= 1 - H.lock * smooth(H.helm[0], H.helm[1], T) * (1 - smooth(0.55, 0.95, along)); }
    b.yaw = wrapPi(b.yaw + turn * dt); b.lean = damp(b.lean, clamp(-turn / 2.4, -1, 1) * clamp(b.speed / 7), 8, dt); if (Math.abs(b.spin) > 0.01) b.spin *= Math.exp(-3.2 * dt); else b.spin = 0;
    let vf = b.vx * fx(b.yaw) + b.vz * fz(b.yaw), sx = b.vx - fx(b.yaw) * vf, sz = b.vz - fz(b.yaw) * vf;
    if (!b.air) { const push = B.power * m * (0.3 + 0.7 * Math.max(0, Math.cos(off))) * (r.tail === 'fish' ? 1 + 0.35 * (1 - smooth(10, 26, T)) : 1); vf += (push - B.power * (vf / B.top) * Math.abs(vf / B.top) * (m > 0.05 ? 1 : 0.35)) * dt; if (m <= 0.05) vf *= Math.exp(-B.coast * dt); const g = Math.exp(-B.grip * dt); sx *= g; sz *= g; }
    b.vx = fx(b.yaw) * vf + sx; b.vz = fz(b.yaw) * vf + sz; const ex = b.x - O.x, ez = b.z - O.z, er = Math.hypot(ex, ez); if (er > EDGE) { const k = (er - EDGE) * 2.8; b.vx -= (ex / er) * k * dt; b.vz -= (ez / er) * k * dt; } b.x += b.vx * dt; b.z += b.vz * dt;
    if (b.air) { b.airT += dt; b.vy -= G.g * dt; b.y += b.vy * dt; if (b.y <= 0) { this.emit({ k: 'land', v: clamp(-b.vy / 9) }); b.air = false; b.y = b.vy = 0; } } else b.y = b.vy = 0;
    this.collide();
  }
  private collide() {
    const s = this.s, b = s.boat, R = G.boat.r, hit = (nx: number, nz: number, deep: number, soft = false) => { const o = Math.min(deep, 0.1); b.x += nx * o; b.z += nz * o; const vn = b.vx * nx + b.vz * nz; if (vn >= 0) return; const k = soft ? 1 : 1.35; b.vx -= nx * vn * k; b.vz -= nz * vn * k; if (vn < -3.5 && this.bumpT <= 0) { this.bumpT = 0.4; if (soft) this.emit({ k: 'ground', x: b.x - nx * R, z: b.z - nz * R }); else this.emit({ k: 'bump', x: b.x - nx * R, z: b.z - nz * R, v: clamp(-vn / 14) }); } };
    for (const c of s.rocks) { if (b.air && b.y > c.h) continue; const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), m = c.r + R; if (d < m && d > 1e-4) hit(dx / d, dz / d, m - d); }
    for (const q of s.reefs) { const [d, nx, nz] = seg(b.x, b.z, q.x0, q.z0, q.x1, q.z1), m = q.r + 0.4; if (d < m) hit(nx, nz, m - d, true); }
    if (this.w.depth(b.x, b.z) < 0.9) { const e = 1.5, gx = this.w.depth(b.x + e, b.z) - this.w.depth(b.x - e, b.z), gz = this.w.depth(b.x, b.z + e) - this.w.depth(b.x, b.z - e), l = Math.hypot(gx, gz) || 1; hit(gx / l, gz / l, 0.12, true); }
  }

  // ───── 饵：只在它来之前拖那么一会儿 ─────
  private bait(dt: number) {
    const s = this.s, q = s.bait, r = s.rope, b = s.boat; if (r.tail !== 'bait') return; const e = Math.exp(-1.2 * dt); q.vx *= e; q.vz *= e; q.x += q.vx * dt; q.z += q.vz * dt; q.y = damp(q.y, 0.02, 6, dt); this.lay();
    if (r.span > r.len) { const o = r.span - r.len, d = this.pullB, l = Math.hypot(d.x, d.z) || 1, nx = d.x / l, nz = d.z / l; q.x += nx * o; q.z += nz * o; const need = Math.max(0, -(b.vx * this.pullA.x + b.vz * this.pullA.z)), vn = q.vx * nx + q.vz * nz; if (vn < need) { q.vx += nx * (need - vn); q.vz += nz * (need - vn); } }
    const sp = Math.hypot(q.vx, q.vz); if (sp > 0.6) q.yaw = dampAngle(q.yaw, face(q.vx, q.vz), 9, dt); q.skim = damp(q.skim, smooth(5, 11, sp), 6, dt); r.tension = damp(r.tension, 0.08, 10, dt); this.lastT = 0;
  }
  private lay() { const s = this.s, r = s.rope, b = s.boat; A0.x = b.x; A0.y = b.y + 0.6; A0.z = b.z; const e: End = r.tail === 'fish' && s.hooked ? s.hooked : s.bait, o = lay(r, A0, e, s.rocks); if (o.on) this.emit({ k: 'wrap', x: o.on.x, z: o.on.z }); else if (o.off) this.emit({ k: 'unwrap' }); pulls(r, A0, e, this.pullA, this.pullB); }

  // ───── 竿、线、轮 ─────
  private load(x: number) { return x <= 0 ? 0 : H.rod.k * x + H.rod.k3 * x * x * x; }
  private bent(T: number) { let x = Math.cbrt(T / H.rod.k3); for (let n = 0; n < 5; n++) x -= (this.load(x) - T) / (H.rod.k + 3 * H.rod.k3 * x * x); return Math.max(0, x); }
  private rope(dt: number, i: SeaInput) {
    const s = this.s, r = s.rope, b = s.boat, f = s.hooked; r.reeling = i.reel; if (r.tail !== 'fish' || !f) { if (r.tail === 'fish') r.tail = 'none'; if (r.tail === 'none') { r.tension = damp(r.tension, 0, 8, dt); r.span = r.len = H.near; } this.lastT = this.x = this.wind = 0; r.fray = 0; return; }
    const held = i.reel && b.stun <= 0, m = this.m, was = r.span; this.lay(); const rate = clamp((r.span - was) / dt, -20, 20), hug = Math.exp(-G.rope.hug * turns(r)), T0 = this.lastT; this.grip = held ? Math.min(1, this.grip + dt / H.bite) : 0;
    // 硬顶：线上一直吃着劲，它就顶住了，线轮也烫了；松开一小会儿才开始缓
    m.easeT = T0 < (held ? 4 : H.ease) ? m.easeT + dt : 0; if (T0 >= H.ease && held && f.mood === 'hooked') this.dig = Math.min(1, this.dig + dt / H.dig); else if (m.easeT > H.wait) this.dig = Math.max(0, this.dig - dt / H.rest);
    // 摇轮子：手先加速，线吃着劲越大摇得越慢，吃到头就摇不动
    const go = held ? (r.len > r.span + 0.3 ? H.slack : H.wind * clamp(1 - T0 / H.stall)) : 0; this.wind = damp(this.wind, go, go > this.wind ? 1 / H.ramp : 14, dt); r.len = Math.max(f.mood === 'hooked' ? 1.4 + f.draw * 0.55 : H.near, r.len - this.wind * dt);
    // 线不会伸长：两头多出来的那截全靠竿弯；劲比卷筒咬得住的大，线就往外吐，吐光了才没得吐
    let x = r.span - r.len; const g2 = this.grip * this.grip, lim = (lerp(H.drag, lerp(H.hold, H.worn, smooth(0.45, 1, this.dig)), g2) + H.water * clamp((r.len - 9) / (H.spool - 9))) / hug; /* 线放得越长，水拖着它的劲越大 */
    if (x > 0 && r.len < H.spool) { const over = this.load(x) - lim; if (over > 0) r.len = Math.min(H.spool, r.len + Math.min((over / lerp(H.free, H.thick, g2)) * dt, x - this.bent(lim))); x = r.span - r.len; } if (x > H.rod.max * 1.15) x = H.rod.max * 1.15; // 咬不住就往外滑，越猛滑得越快；按着时滑得慢而沉，松着时哗哗地走
    const T = x > 0 ? clamp(this.load(x) + H.rod.c * rate * clamp(x) * (rate > 0 ? 1 : 0.6), 0, 90) : 0; this.x = Math.max(0, x); this.lastT = T; if (T > 22 && T0 < 6 && s.t - this.tautAt > 0.25) { this.tautAt = s.t; this.emit({ k: 'taut', v: clamp(T / 60) }); } r.tension = damp(r.tension, Math.min(1.3, T / H.full), 16, dt); if (T <= 0 && r.tension < 0.02) r.tension = 0;
    const dry = r.len >= H.spool - 0.02; r.fray = clamp(r.fray + (dry && T > H.limit ? dt / H.snap : -0.6 * dt)); if (r.fray >= 1) { this.emit({ k: 'snap' }); this.lose(); return; }
    if (r.span > H.spool + H.rod.max) { const o = r.span - H.spool - H.rod.max, B = this.pullB, l = Math.hypot(B.x, B.z) || 1; f.x += (B.x / l) * Math.min(o, 0.1); f.z += (B.z / l) * Math.min(o, 0.1); const vn = (f.vx * B.x + f.vz * B.z) / l; if (vn < 0) { f.vx -= (B.x / l) * vn; f.vz -= (B.z / l) * vn; } }
    const A = this.pullA, B = this.pullB, back = T * hug; b.vx += A.x * back * dt; b.vz += A.z * back * dt; b.tow = damp(b.tow, clamp((back - 14) / 26), 6, dt); f.vx += (B.x * T * dt) / M; f.vz += (B.z * T * dt) / M; this.strain(f, T, dt);
  }
  /** 横着拽，它站不稳；站不住了还横着被拽，就翻 */
  private strain(f: FishState, T: number, dt: number) {
    const m = this.m, B = this.pullB; if (f.mood !== 'hooked') { m.push = 0; return; } const lat = Math.abs(B.x * -fz(f.yaw) + B.z * fx(f.yaw)); if (m.bal < 0.06 && (T / M) * lat > 6 && m.calm <= 0) m.push += dt; else m.push = Math.max(0, m.push - 1.5 * dt); f.tilt = clamp(1 - m.bal) * 0.98; if (m.push > 0.3) this.flip(f, f.deed === 'charge' || m.passed < 1.6 ? 'turn' : this.s.rope.wraps.length ? 'pillar' : 'yank');
  }
  private flip(f: FishState, how: Trick) {
    const m = this.m, B = this.pullB, l = Math.hypot(B.x, B.z) || 1; this.mood(f, 'flip'); m.push = 0; m.flips++; f.tilt = 1; f.vy = how === 'crash' ? 5 : 9.2; f.y = Math.max(f.y, -0.35); const k = how === 'crash' ? 0.3 : 0.35; f.vx = f.vx * k; f.vz = f.vz * k; if (how !== 'crash') { f.vx += (B.x / l) * 3.5; f.vz += (B.z / l) * 3.5; } this.aim(f); this.emit({ k: 'flip', id: f.id, kind: f.kind, x: f.x, z: f.z, how, size: f.draw }); this.slowly(0.3, 0.3);
  }
  private aim(f: FishState) { const t = (f.vy + Math.sqrt(Math.max(0, f.vy * f.vy + 2 * G.g * Math.max(0, f.y - 0.6)))) / G.g; f.landT = t; f.landX = f.x + f.vx * t; f.landZ = f.z + f.vz * t; }
  private lose() { const s = this.s, f = s.hooked; s.hooked = null; s.rope.tail = 'none'; s.rope.wraps.length = 0; s.rope.fray = 0; this.lastT = 0; if (f) this.mood(f, 'gone'); }

  // ───── 鱼 ─────
  private mood(f: FishState, m: Mood, dur = 0) { f.mood = m; f.t = 0; f.dur = dur; }
  private avoid(f: FishState, want: number, look: number) {
    let x = fx(want), z = fz(want); const push = (nx: number, nz: number, k: number) => { x += nx * k; z += nz * k; };
    for (const c of this.s.rocks) { const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz) - c.r - f.draw * 0.25; if (d < look && d > -2) push(dx / (d + c.r + 1), dz / (d + c.r + 1), 1.8 * (1 - d / look) ** 2); }
    for (const q of this.s.reefs) { const [d0, nx, nz] = seg(f.x, f.z, q.x0, q.z0, q.x1, q.z1), d = d0 - q.r - f.draw * 0.2; if (d < look) push(nx, nz, 2.2 * (1 - Math.max(0, d) / look) ** 2); }
    { const g = at(GATE.u - 4, GATE.v), dx = f.x - g.x, dz = f.z - g.z, d = Math.hypot(dx, dz); if (d < 14) push(dx / d, dz / d, 2.4 * (1 - d / 14)); } const ex = O.x - f.x, ez = O.z - f.z, e = Math.hypot(ex, ez); if (e > EDGE - 14) push(ex / e, ez / e, 0.12 * (e - EDGE + 14)); if (this.w.depth(f.x + fx(want) * 8, f.z + fz(want) * 8) < 2.5) push(ex / e, ez / e, 2); return face(x, z);
  }
  private fish(f: FishState, dt: number) {
    const s = this.s, m = this.m; f.t += dt; m.passed += dt; m.calm -= dt; if (f.mood === 'gone') { f.show = damp(f.show, 0, 1.6, dt); f.x += fx(f.yaw) * 14 * dt; f.z += fz(f.yaw) * 14 * dt; f.y = damp(f.y, -5, 0.6, dt); return; } f.show = damp(f.show, 1, 3, dt);
    if (f.mood === 'strike') { // 直奔饵来，到跟前一口咬住
      this.coming += dt; const q = s.bait, dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz), v = Math.max(15, Math.hypot(q.vx, q.vz) + 9); f.yaw = dampAngle(f.yaw, face(dx, dz), 9, dt); f.vx = damp(f.vx, fx(f.yaw) * v, 8, dt); f.vz = damp(f.vz, fz(f.yaw) * v, 8, dt); f.x += f.vx * dt; f.z += f.vz * dt; f.y = -0.15; this.bang(f); if (d < f.draw * 0.42 + 0.9 || this.coming > 4) this.bite(f); return;
    }
    if (f.mood === 'flip') return this.fly(f, dt); if (f.mood === 'belly') return this.belly(f, dt); if (f.mood !== 'hooked') return;
    const [want0, sp, rate, free] = this.duel(f, m, dt); if ((f.mood as Mood) !== 'hooked') return; const want = free ? this.avoid(f, want0, 7 + f.draw * 0.5) : want0, off = wrapPi(want - f.yaw), B = this.pullB, T = this.lastT, stiff = lerp(1, H.stiff, smooth(0.35, 1, this.dig));
    // 拉力拽在嘴上：正后方拽不转它，越靠侧面越扳得动。它一边被扳一边往回拧
    const sn = Math.sin(wrapPi(face(B.x, B.z) - f.yaw)), tq = T > 0 ? clamp(H.nose * (T / M) * Math.sign(sn) * Math.abs(sn) ** H.sly * stiff, -H.spin, H.spin) : 0, own = clamp(off * 5, -rate, rate) * (0.4 + 0.6 * m.bal) * (1 - H.numb * clamp(Math.abs(tq) / 1.2) * stiff); m.w = damp(m.w, own + tq, 6, dt); f.yaw = wrapPi(f.yaw + m.w * dt);
    const wide = Math.abs(sn) > 0.55 && T > 12 && s.rope.reeling; /* 身子得被横着连拽一小会儿才失去平衡，点一下扯一下没用 */ m.lever = clamp(m.lever + (wide ? dt / H.lever : -dt / 0.2)); const hit = Math.max(0, Math.abs(tq) - H.firm) * H.tip * smooth(0.35, 1, m.lever); if (f.surge ? m.bal < 0.22 : m.bal > 0.5) f.surge = !f.surge; m.bal = clamp(m.bal - hit * dt + (H.heal + H.brace * smooth(12, 24, T) * smooth(0.5, 0.2, Math.abs(sn))) * dt); f.tired = clamp(f.tired + dt * 0.008 * clamp(T / 20));
    const v0 = f.vx * fx(f.yaw) + f.vz * fz(f.yaw), acc = (H.power * (1 - 0.25 * f.tired) * (f.deed === 'flee' ? 0.35 + 0.65 * m.bal : 1)) / M, vs = Math.max(1, sp), vf = v0 + acc * Math.max(-2.6, 1 - (v0 / vs) * Math.abs(v0 / vs)) * dt, lx = f.vx - fx(f.yaw) * v0, lz = f.vz - fz(f.yaw) * v0, g = Math.exp(-lerp(3.2, 1.8, clamp(T / 40)) * dt);
    f.vx = fx(f.yaw) * vf + lx * g; f.vz = fz(f.yaw) * vf + lz * g; f.x += f.vx * dt; f.z += f.vz * dt; f.y = damp(f.y, -0.18, 5, dt); f.pitch = damp(f.pitch, 0, 6, dt); this.bang(f); if ((f.mood as Mood) !== 'hooked') return; this.rub(f, m); f.roll = damp(f.roll, f.tilt * 1.5 * (B.x * -fz(f.yaw) + B.z * fx(f.yaw) > 0 ? -1 : 1) - m.w * 0.2, 10, dt);
  }
  private bite(f: FishState) {
    const s = this.s, r = s.rope, q = s.bait; this.emit({ k: 'bite', id: f.id, kind: f.kind, x: q.x, z: q.z }); this.coming = -1; s.hooked = f; r.tail = 'fish'; this.m = mind(); this.m.calm = 1.2; this.mood(f, 'hooked', this.rng.range(...H.flee)); f.deed = 'flee'; f.appetite = 0; this.lay(); r.len = Math.max(r.span, 4); this.x = this.dig = this.grip = 0; const b = s.boat, a = face(f.x - b.x, f.z - b.z); this.m.course = a + this.side * 0.45; this.m.courseT = 1.8; this.slowly(0.45, 0.12);
  }
  /** 愣头青：闷头往外跑；跑够了、或者线松得太久，掉头直直冲你来一回 */
  private duel(f: FishState, m: Mind, dt: number): [number, number, number, boolean] {
    const s = this.s, b = s.boat, dx = f.x - b.x, dz = f.z - b.z, dist = Math.hypot(dx, dz) || 1, away = face(dx, dz), to = away + Math.PI, set = (deed: FishState['deed'], dur = 0) => { f.deed = deed; f.t = 0; f.dur = dur; }; m.slack = this.lastT < 1 ? m.slack + dt : 0;
    if (f.deed === 'turn') { if ((f.t > f.dur && Math.abs(wrapPi(to - f.yaw)) < 0.5 && dist > 11) || f.t > f.dur + 1.1) { set('charge', 3.4 + Math.max(0, dist - 13) * 0.08); m.near = 99; m.coil = dist < 9 ? 0.7 : 0; this.emit({ k: 'charge', id: f.id }); } return [to, dist > 15 ? 13 : 4.5, 4, false]; }
    if (f.deed === 'charge') {
      m.near = Math.min(m.near, dist); const ahead = -(dx * fx(f.yaw) + dz * fz(f.yaw)), nose = Math.hypot(f.x + fx(f.yaw) * f.draw * 0.35 - b.x, f.z + fz(f.yaw) * f.draw * 0.35 - b.z); if (nose < 1.6 && b.y < 1.3 && f.t > Math.max(0.1, m.coil)) { this.ram(f, m); return [f.yaw, 6, 1, false]; }
      if (ahead < -1.5 || f.t > f.dur) { this.emit({ k: 'pass', id: f.id, near: m.near }); m.passed = 0; set('flee', this.rng.range(...H.flee)); m.course = f.yaw; m.courseT = 1; return [f.yaw, H.top + 2, 0.35, false]; }
      const tc = dist / Math.max(4, ((f.vx - b.vx) * -dx + (f.vz - b.vz) * -dz) / dist), tt = Math.min(0.9, tc); return [face(b.x + b.vx * tt - f.x, b.z + b.vz * tt - f.z), f.t < m.coil ? 1 : Math.min(H.rush, 8 + 13 * (f.t - m.coil)), f.t < m.coil ? 3 : tc > H.late ? 1.5 : 0.08, false];
    }
    if (f.deed === 'burst') { if (dist > 13 || f.t > 1.6) { set('turn', H.glare); this.emit({ k: 'turn', id: f.id }); } return [away, H.top + 5, 2.6, true]; }
    if (this.dig > 0.6 && s.rope.reeling) f.t -= dt; // 越硬拽它越往外顶，绝不回头
    if (f.t > f.dur || (m.slack > H.lax && f.t > 1)) { if (dist < 11) { set('burst', 1.6); this.emit({ k: 'burst', id: f.id }); } else { set('turn', H.glare); this.emit({ k: 'turn', id: f.id }); } return [away, H.top, H.turn, true]; }
    // 略微斜着跑；被带得太偏，它就往另一边重新认个方向。硬顶着它时，它闷头往正前方顶
    if ((m.courseT -= dt) <= 0) { m.courseT = this.rng.range(2.6, 4); this.side = this.rng.chance(0.35) ? this.side : -this.side; m.course = away + this.side * this.rng.range(0.2, 0.65); } if (Math.abs(wrapPi(f.yaw - m.course)) > 1.25 && m.bal > 0.5 && this.lastT < H.ease) { m.course = away - Math.sign(wrapPi(f.yaw - away)) * this.rng.range(0.1, 0.5); m.courseT = this.rng.range(2.2, 3.4); }
    const past = f.t < 0.8 && m.passed < 1.4; return [past ? f.yaw : m.course + wrapPi(away - m.course) * 0.7 * smooth(0.3, 1, this.dig), H.top, past ? 0.35 : H.turn, true];
  }
  private ram(f: FishState, m: Mind) {
    const s = this.s, b = s.boat, v = Math.hypot(f.vx, f.vz) || 1; b.vx += (f.vx / v) * 11; b.vz += (f.vz / v) * 11; b.stun = G.boat.stun; b.spin = (f.vx * b.vz - f.vz * b.vx > 0 ? 1 : -1) * 5.2; b.air = true; b.airT = 0; b.vy = 4.4; this.emit({ k: 'ram', x: (f.x + b.x) / 2, z: (f.z + b.z) / 2, v: clamp(v / 18) }); this.slowly(0.3, 0.2); f.vx *= -0.35; f.vz *= -0.35; f.deed = 'flee'; f.t = 0; f.dur = this.rng.range(...H.flee); m.calm = 1.3; m.bal = Math.min(1, m.bal + 0.35); m.courseT = 0;
  }
  private bang(f: FishState) {
    for (const c of this.s.rocks) { const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), m = c.r + 0.5 + f.draw * 0.12; if (d >= m || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = f.vx * nx + f.vz * nz; const o = Math.min(m - d, 0.12); f.x += nx * o; f.z += nz * o; if (vn >= 0) continue; f.vx -= nx * vn; f.vz -= nz * vn; if (vn < -0.62 * H.top && f.t > 0.2 && f.mood === 'hooked' && (f.deed === 'charge' || this.m.passed < 1.2 || this.m.lever > 0.5)) { /* 冲过头、或者被你带着撞上去才算，它自己游不会犯这个傻 */ this.emit({ k: 'bump', x: c.x + nx * c.r, z: c.z + nz * c.r, v: 1 }); f.vx = nx * 12 - nz * 5; f.vz = nz * 12 + nx * 5; this.flip(f, 'crash'); return; } }
    for (const q of this.s.reefs) { const [d, nx, nz] = seg(f.x, f.z, q.x0, q.z0, q.x1, q.z1), m = q.r + 0.4; if (d < m) { const o = Math.min(m - d, 0.12); f.x += nx * o; f.z += nz * o; const vn = f.vx * nx + f.vz * nz; if (vn < 0) { f.vx -= nx * vn; f.vz -= nz * vn; } } }
  }
  /** 鱼身子不许长在船上：贴上了就擦着船帮让开 */
  private rub(f: FishState, m: Mind) {
    const b = this.s.boat; if ((f.deed === 'charge' && f.t > m.coil) || b.y > 1.2) return; const bx = fx(b.yaw) * 1.4, bz = fz(b.yaw) * 1.4, need = 0.65 + 0.1 * f.draw; if (Math.hypot(f.x - b.x, f.z - b.z) > 2 + need + f.draw * 0.4) return; let best = need, nx = 0, nz = 0; for (let i = -2; i <= 2; i++) { const k = i * 0.2 * f.draw, [d, ux, uz] = seg(f.x + fx(f.yaw) * k, f.z + fz(f.yaw) * k, b.x + bx, b.z + bz, b.x - bx, b.z - bz); if (d < best) { best = d; nx = ux; nz = uz; } } if (best >= need) return; const o = Math.min(need - best, 0.09); f.x += nx * o; f.z += nz * o; const vn = (f.vx - b.vx) * nx + (f.vz - b.vz) * nz; if (vn < 0) { f.vx -= nx * vn; f.vz -= nz * vn; }
  }
  private fly(f: FishState, dt: number) {
    const s = this.s, b = s.boat; f.vy -= G.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    for (const c of s.rocks) { if (f.y > c.h) continue; const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), m = c.r + 0.55 + f.draw * 0.13; if (d >= m || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = f.vx * nx + f.vz * nz; if (vn < 1) { f.vx += nx * (1 - vn); f.vz += nz * (1 - vn); } const o = Math.min(m - d, 0.09); f.x += nx * o; f.z += nz * o; }
    this.aim(f); f.tilt = 1; f.roll += 9 * dt; f.pitch = damp(f.pitch, clamp(f.vy / 9, -1, 1), 7, dt); const over = Math.hypot(f.x - b.x, f.z - b.z); if (f.vy < 0 && over < G.net.r + f.draw * 0.12 && f.y - b.y < G.net.top && f.y - b.y > -0.6 && f.t > 0.35 && b.stun <= 0) { this.land(f, true); return; }
    if (f.y > 0 || f.vy > 0) return; this.emit({ k: 'plop', x: f.x, z: f.z, v: clamp(f.draw / 6) }); this.mood(f, 'belly', H.belly[0] + H.belly[1] * (this.m.flips - 1)); f.vx *= 0.35; f.vz *= 0.35; f.vy = 0; f.y = 0; this.emit({ k: 'belly', id: f.id, kind: f.kind, x: f.x, z: f.z, size: f.draw });
  }
  private belly(f: FishState, dt: number) {
    const b = this.s.boat, e = Math.exp(-0.9 * dt); f.vx *= e; f.vz *= e; f.x += f.vx * dt; f.z += f.vz * dt; f.y = damp(f.y, 0.05, 7, dt); f.pitch = damp(f.pitch, 0, 5, dt); f.roll = damp(f.roll, Math.round(f.roll / TAU) * TAU + Math.PI, 5, dt); f.yaw = wrapPi(f.yaw + 0.3 * dt); f.tilt = 1; this.bang(f);
    if (Math.hypot(f.x - b.x, f.z - b.z) < G.board && f.t > 0.3 && b.stun <= 0) { this.land(f, false); return; } if (f.t <= f.dur) return; f.tilt = 0; f.roll = wrapPi(f.roll); this.mood(f, 'hooked', this.rng.range(...H.flee)); f.deed = 'flee'; this.m.bal = 0.45; this.m.push = 0; this.m.courseT = 0; this.m.calm = 0.8; this.emit({ k: 'recover', id: f.id, kind: f.kind });
  }
  private land(f: FishState, air: boolean) {
    const s = this.s, T = s.tally, best = f.len > T.bestMako; T.mako++; if (best) T.bestMako = f.len; this.emit({ k: 'catch', id: f.id, kind: f.kind, temper: f.temper, big: false, len: f.len, air, best, x: s.boat.x, z: s.boat.z }); if (air) this.slowly(0.35, 0.35); s.held = { kind: f.kind, temper: f.temper, len: f.len, draw: f.draw, big: false, t: 0 }; s.hooked = null; s.rope.tail = 'none'; s.rope.wraps.length = 0; s.rope.fray = 0; this.lastT = 0; this.mood(f, 'gone'); f.show = 0;
  }
}
const mind = (): Mind => ({ bal: 1, w: 0, lever: 0, course: 0, courseT: 0, easeT: 0, slack: 0, push: 0, passed: 9, near: 9, coil: 0, flips: 0, calm: 0 }), A0: End = { x: 0, y: 0, z: 0 };
