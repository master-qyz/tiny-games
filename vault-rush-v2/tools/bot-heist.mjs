// 金库自动试玩机器人。只通过 __vr.input.bot 操作（移动/奔跑/动作/抛/道具），会寻路、按性价比选货、装车、按剩余时间撤离。
//
// 命令行：node tools/bot-heist.mjs [bank|all] [--skill=novice|good] [--leave=6] [--over=0] [--gear=auto|none|max] [--only=cash,gold] [--skip=trophy] [--runs=1] [--seed=5]
// 作为库：import { playHeist, GEAR } from './bot-heist.mjs'
import { launch } from './drive.mjs';
import { pathToFileURL } from 'node:url';

/** 打到每家银行时大致会有的装备 */
export const GEAR = [
  { up: {}, crew: {} },
  { up: { backpack: 3, gloves: 2, exo: 2, harness: 1, shoes: 1, jammer: 1, cargo: 2, flash: 1 }, crew: {} },
  { up: { backpack: 5, gloves: 4, exo: 4, harness: 3, shoes: 3, jammer: 3, cargo: 5, pick: 2, flash: 1 }, crew: { runner: 2 } },
  { up: { backpack: 7, gloves: 6, exo: 6, harness: 4, shoes: 5, jammer: 4, cargo: 8, pick: 4, cutter: 2, foam: 2, jack: 1, drill: 1, flash: 2, vest: 1 }, crew: { runner: 4, muscle: 3, smith: 2 } },
  { up: { backpack: 9, gloves: 8, exo: 8, harness: 5, shoes: 6, jammer: 6, cargo: 11, pick: 5, cutter: 3, foam: 3, jack: 2, winch: 1, drill: 2, flash: 2, vest: 2 }, crew: { runner: 5, muscle: 5, smith: 3 } },
  { up: { backpack: 11, gloves: 10, exo: 11, harness: 7, shoes: 8, jammer: 8, cargo: 13, pick: 7, cutter: 4, foam: 4, jack: 3, winch: 3, drill: 4, flash: 3, vest: 3 }, crew: { runner: 8, muscle: 7, smith: 5 } },
];

/** 注入页面的机器人本体（必须自包含） */
export function install() {
  const V = globalThis.__vr;
  class Bot {
    constructor(S, o) {
      this.S = S; this.o = { skill: 'good', leave: 6, over: 0, only: null, ...o }; this.nov = this.o.skill === 'novice'; this.job = null; this.wait = this.nov ? 1.2 : 0.1; this.log = {}; this.press = 0; this.stuck = 0; this.avoid = new Map(); this.fail = {}; this.maxStuck = 0; this.lx = 0; this.lz = 0; this.idle = 0; this.rnd = S.run.seed * 7919 + 13;
    }
    r() { this.rnd = (this.rnd * 1103515245 + 12345) & 0x7fffffff; return this.rnd / 0x7fffffff; }
    allow(k) { return !this.o.skip?.includes(k) && ( !this.o.only || this.o.only.includes(k)); }
    // ---- 移动 ----
    goto(b, x, z, { run = false, r = 0.42, near = 0.35, mag = 1 } = {}) {
      const S = this.S, p = S.player.pos, d = Math.hypot(x - p.x, z - p.z); if (d < near) { b.move.x = b.move.y = 0; return true; }
      const key = `${Math.round(x * 2)},${Math.round(z * 2)},${r}`; if (this.fk !== key || this.ft < S.t - 1.5) { this.fk = key; this.ft = S.t; this.f = S.grid.distField(x, z, r); }
      const o = (this.out ||= {}), goal = { x, z }; if (!S.grid.steer(this.f, p.x, p.z, Math.min(r, 0.5), o, goal)) { o.x = x; o.z = z; }
      let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (this.dodge > 0) { const q = dx; dx = -dz * this.side; dz = q * this.side; this.dodge -= 1 / 30; }
      const k = Math.min(mag, d < 0.8 ? 0.55 : 1); b.move.x = dx * k; b.move.y = -dz * k; b.run = run && d > 2.5 && S.player.stamina > 12; return false;
    }
    // ---- 机关：等激光熄灭、不走进手电光锥（熟手才会）----
    hazard(b) {
      const S = this.S, P = S.player, p = P.pos, m = Math.hypot(b.move.x, b.move.y); this.holding = false; if (this.nov || S.alarm || P.held?.kind === 'pallet') return;
      const ux = m > 0.05 ? b.move.x / m : 0, uz = m > 0.05 ? -b.move.y / m : 0;
      for (const l of S.haz.lasers) {
        const d = l.d; let soon = l.on; if (d.mode === 'blink') { const q = d.on + d.off, t = (S.t + (d.phase || 0)) % q; soon = t < d.on || t > q - 0.55; }
        if (!soon) continue; const gx = l.grp.position.x, gz = l.grp.position.z, ac = (p.x - gx) * l.uz - (p.z - gz) * l.ux, al = (p.x - gx) * l.ux + (p.z - gz) * l.uz; if (Math.abs(al) > l.len / 2 + 0.3) continue;
        const v = ux * l.uz - uz * l.ux, side = Math.sign(ac) || 1, a = Math.abs(ac);
        if (d.mode === 'sweep' && l.on && a < 1.5) { const vb = Math.sin((S.t / d.period) * 6.283 + (d.phase || 0) + 0.02) - Math.sin((S.t / d.period) * 6.283 + (d.phase || 0)), bn = (d.dx * l.uz - d.dz * l.ux) * vb; if (bn * side > 0) { b.move.x = l.uz * side; b.move.y = l.ux * side; b.run = true; this.holding = true; return; } }
        if (a > 0.45 && a < 1.25 && v * side < -0.1) { b.move.x = b.move.y = 0; this.holding = true; return; }
      }
      if ((this.brave = Math.max(0, (this.brave || 0) - 1 / 30)) > 0) return; if ((this.wt || 0) > 2.6) { this.brave = 5; this.wt = 0; return; } // 躲太久就硬闯
      for (const g of S.guards.list) if (g.state === 'patrol' && Math.hypot(g.x - p.x, g.z - p.z) < 9) {
        const f = (x, z) => g.fan.sees(S.grid, g.x, g.z, g.yaw, x, z) || Math.hypot(g.x - x, g.z - z) < 1.7;
        if (f(p.x, p.z)) { const rx = p.x - g.x, rz = p.z - g.z, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw), sd = Math.sign(rx * fz - rz * fx) || 1; b.move.x = fz * sd; b.move.y = fx * sd; b.run = true; this.holding = true; this.wt = (this.wt || 0) + 1 / 30; return; }
        if (m > 0.05 && f(p.x + ux * 0.9, p.z + uz * 0.9) && (this.wt = (this.wt || 0) + 1 / 30)) { b.move.x = b.move.y = 0; this.holding = true; return; }
      }
      if (!this.holding) this.wt = Math.max(0, (this.wt || 0) - 0.01);
    }
    tap(b) { if (!(this.press > 0)) this.press = 0.09; b.action = this.press > 0.03; }
    // ---- 选活 ----
    choose() {
      const S = this.S, P = S.player, L = S.level, f = S.grid.distField(P.pos.x, P.pos.z), vf = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4), st = S.run.stats; let best = null, bs = 0;
      const room = P.bagCap - P.bagSlots, left = (S.alarm ? this.o.over - S.run.overstay : S.time + this.o.over - this.o.leave);
      const add = (kind, o, x, z, val, work, pen = 1) => {
        if (!this.allow(kind) || (this.plan?.length && kind !== this.plan[0]) || (this.avoid.get(o) || 0) > S.t) return; const a = S.grid.dist(f, x, z), b = S.grid.dist(vf, x, z); if (!isFinite(a) || !isFinite(b)) return;
        const t = a / 4.2 + work + (b / 3.4) * pen; if (t > left) return; const s = (val / (t + 0.8)) * (this.nov ? 0.55 + this.r() * 0.9 : 1); if (s > bs) { bs = s; best = { kind, o, x, z }; }
      };
      const side = (o, d) => { let q = [o.x, o.z - d], bd = 1e9; for (const [ex, ez] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const x = o.x + ex * d, z = o.z + ez * d, n = S.grid.node(f.nav, x, z), nx = S.grid.ox + (n % f.nav.NW) + 0.5, nz = S.grid.oz + ((n / f.nav.NW) | 0) + 0.5; if (n < 0 || Math.hypot(nx - x, nz - z) > 0.95 || !S.grid.los(nx, nz, x, z, 0.38)) continue; const k = S.grid.dist(f, x, z); if (k < bd) { bd = k; q = [x, z]; } } return q; };
      if (this.nov && this.plan === undefined) this.plan = this.o.only ? [] : ['cash', 'gold', 'coin']; // 新手照着教学顺序各来一趟
      const front = (o, d = 0.75) => [o.x + Math.sin(o.yaw || 0) * d, o.z + Math.cos(o.yaw || 0) * d];
      for (const s of L.shelves) if (s.n > 0) {
        const [x, z] = s.all ? side(s, 0.98) : front(s); if (s.type === 'cash' && room > 0 && S.van.accepts('cash', 1, Math.min(room, s.n))) { const n = Math.min(room, s.n); add('cash', s, x, z, n * L.val('cash'), n / st.grabRate, P.bag.length ? 0.5 : 1); }
        if (s.type === 'gold' && S.van.accepts('gold', 1, Math.min(st.stackMax, s.n))) { const n = Math.min(st.stackMax, s.n); add('gold', s, x, z, n * L.val('gold'), n / st.stackRate); }
      }
      for (const l of S.items.loose) if (l.rest) { if (l.type === 'coin' && S.van.accepts('coin')) add('coin', l, l.x, l.z, L.val('coin'), 0.8); if (l.type === 'gold' && S.van.accepts('gold')) add('gold', l, l.x, l.z, L.val('gold'), 0.6); if (l.type === 'painting' || l.type === 'trophy') add(l.type, l, l.x, l.z, L.val(l.type, l.item.q), 1); }
      if (this.nov || !S.alarm) for (const b of L.boxes) if (!b.done && !b.claim && room > 0) { const [x, z] = front(b, 0.6); add('box', b, x, z, L.val('watch') * 1.15, 1.6 + st.lockPins * 1.1, 0.35); }
      if (room > 1) for (const c of L.cases) if (!c.done) add('jewel', c, ...side(c, 0.98), L.val('jewel'), st.cutTime, 0.45);
      for (const a of L.arts) if (!a.taken) { const [x, z] = front(a, 0.2); add('painting', a, x, z, L.val('painting'), 1, 1.3); }
      const T = L.trophy; if (T && !T.taken) add('trophy', T, ...side(T, 0.95), L.val('trophy') * 1.4, 6, 1.4);
      if (st.hasJack && (this.nov || !S.alarm)) for (const p of L.pallets) if (!p.loaded && S.van.accepts('pallet')) { const a = Math.atan2(S.grid.van.x - p.x, S.grid.van.rear - p.z); add('pallet', p, ...side(p, 1.35), L.val('pallet'), 4, 1.5); }
      if (st.hasWinch && !S.heavy.drag) for (const s of L.statues) if (s.state === 'idle' && S.van.accepts('statue')) add('statue', s, ...side(s, 1.35), L.val('statue'), 18, 1.6);
      for (const g of L.gates) if (g.state === 'shut') add('gate', g, g.x, g.z - 1.2, L.val('pallet') * 2.2, 0.5, 0.2);
      if (this.plan?.length) { this.plan.shift(); if (!best) return this.choose(); }
      return best;
    }
    // ---- 每步 ----
    step(dt) {
      const S = this.S, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; if (S.phase !== 'play') return b; const P = S.player, H = P.held, p = P.pos; this.press = Math.max(0, this.press - dt);
      const load = H ? 1 : P.bag.length ? 2 : 0; if (this.load0 && !load && this.job && !['statue', 'gate', 'box'].includes(this.job.kind)) this.job = null; this.load0 = load; // 每趟送完重新权衡
      if (P.grab) { this.tap(b); return b; }
      if (S.crack.lock) { // 开锁：瞄准亮区中心
        const k = S.crack.lock; const d = Math.abs(((k.ang - k.c + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (k.pause <= 0 && !this.lockWait && d < k.w * (this.nov ? 0.35 : 0.16)) { b.action = true; this.lockWait = true; if (this.nov && this.r() < 0.12) k.ang += k.w; } else this.lockWait = false; return b;
      }
      const sp = Math.hypot(p.x - this.lx, p.z - this.lz) / dt; this.lx = p.x; this.lz = p.z; if (this.wanted && sp < 0.35) { this.stuck += dt; this.maxStuck = Math.max(this.maxStuck, this.stuck); if (this.stuck > 0.9) { this.dodge = 0.5; this.side = this.r() < 0.5 ? 1 : -1; this.stuck = 0.3; this.bad = (this.bad || 0) + 1; if (this.bad > 6 && this.job) { this.avoid.set(this.job.o, S.t + 15); this.job = null; this.bad = 0; } } } else { this.stuck = 0; if (sp > 1.5) this.bad = 0; }
      this._think(b, dt); this.hazard(b); this.wanted = !this.holding && Math.hypot(b.move.x, b.move.y) > 0.3;
      if (!this.nov && this.o.dodge !== false && H?.kind !== 'pallet') this.evade(b);
      if (H?.kind === 'stack' && H.danger > 0.55 && !this.nov) { b.move.x += H.tx * 0.9; b.move.y -= H.tz * 0.9; } // 接住金塔
      if (S.haz.flashes > 0 && S.guards.near(p.x, p.z, 3) && !this.nov) b.tool = (S.t * 4) % 1 < 0.5;
      return b;
    }
    /** 熟手躲扑抓：看到近身保安起手就横向冲开；空手时被贴近也先拉开距离再干活 */
    evade(b) {
      const S = this.S, P = S.player, p = P.pos; let g = null, bd = 9;
      for (const q of S.guards.list) { if (q.stun > 0 || q.state === 'recover' || q.state === 'patrol' || q.state === 'enter') continue; const d = Math.hypot(q.x - p.x, q.z - p.z), r = q.state === 'windup' || q.state === 'lunge' ? 2.9 : P.held ? 0 : 1.9; if (d < r && d < bd) { bd = d; g = q; } }
      if (!g || (this.evT = (this.evT || 0) + 1 / 30) > 2.4) { if (!g) this.evT = Math.max(0, (this.evT || 0) - 1 / 20); if (g && this.evT > 4) this.evT = 0; return; } // 躲太久就硬干
      const ax = (p.x - g.x) / bd, az = (p.z - g.z) / bd, m = Math.hypot(b.move.x, b.move.y); let sx = -az, sz = ax; if (m > 0.1 && sx * b.move.x - sz * b.move.y < 0) { sx = -sx; sz = -sz; }
      const ok = (x, z) => S.grid.los(p.x, p.z, p.x + x * 1.6, p.z + z * 1.6, 0.4);
      for (const k of [0.9, 0.3, 2.2]) for (const s of [1, -1]) { const x = ax + sx * k * s, z = az + sz * k * s, l = Math.hypot(x, z); if (ok(x / l, z / l)) { b.move.x = x / l; b.move.y = -z / l; b.run = true; b.action = false; return; } }
    }
    dock(b, o = {}) { const v = this.S.grid.van; return this.goto(b, v.x + (o.dx || 0), v.rear + 1.35, o); }
    _think(b, dt) {
      const S = this.S, P = S.player, H = P.held, p = P.pos, v = S.grid.van, cur = S.interact.cur; if ((this.wait -= dt) > 0) return;
      const inZ = S.van.inZone(p.x, p.z), rem = S.alarm ? this.o.over - S.run.overstay : S.time + this.o.over; const dv = this.vd(p);
      const panic = rem < this.o.leave + dv / 4 || (P.hearts <= 0 && S.alarm);
      if (panic && (!H || H.kind !== 'pallet')) { // 收工
        if ((H || P.bag.length) && !S.van.zoneFull && dv > 1.2 && rem > 2) { this.dock(b, { run: true }); return; } if ((H || P.bag.length) && inZ && !S.carry.zoneFull && this.idle < 1.6) { this.idle += dt; return; }
        const d = v.door; if (this.goto(b, d.x - 0.2, d.z, { run: true, near: 0.5 }) || Math.hypot(d.x - p.x, d.z - p.z) < 1) { b.action = cur?.kind === 'leave'; } return;
      }
      const jam = S.heavy.drag?.s.state === 'jam' ? S.heavy.drag.s : null; if (jam && (!H || H.kind === 'sack')) { if (Math.hypot(jam.x - p.x, jam.z - p.z) < 1.85) { b.move.x = (jam.x - p.x) * 0.2; b.move.y = -(jam.z - p.z) * 0.2; if (cur?.kind === 'statue') this.tap(b); } else this.goto(b, jam.x, jam.z, { run: true, near: 1.6 }); return; }
      if (H) return this._deliver(b, H, dt);
      if (inZ && P.bag.length && !S.carry.zoneFull) return; // 正在卸货
      if (P.bagSlots >= P.bagCap * 0.92 || (P.bag.length && this.home)) { this.home = P.bag.length > 0; if (S.carry.zoneFull && inZ) { this.home = false; b.throw = true; return; } if (P.bag.length) { this.dock(b, { run: true }); return; } } this.home = false;
      if (!this.job || this.done(this.job)) { const old = this.job; this.job = this.choose(); if (this.nov) this.wait = 0.4 + this.r() * 1.2; if (!this.job) { if (P.bag.length) { this.home = true; return; } this.idle += dt; if (S.alarm || rem < 999) { const d = v.door; if (this.goto(b, d.x - 0.2, d.z, { run: true, near: 0.5 }) || Math.hypot(d.x - p.x, d.z - p.z) < 1) b.action = cur?.kind === 'leave' && S.run.cargo.length > 0; } return; } this.jt = 0; void old; return; }
      this._work(b, this.job, dt);
    }
    vd(p) { const S = this.S; if (!this.vf || this.vt < S.t - 3) { this.vt = S.t; this.vf = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4); } const d = S.grid.dist(this.vf, p.x, p.z); return isFinite(d) ? d : 10; }
    done(j) { const o = j.o, k = j.kind, P = this.S.player; if ((this.avoid.get(o) || 0) > this.S.t) return true; if (k === 'cash') return !o.n || P.bagSlots >= P.bagCap; if (k === 'gold') return o.slots ? !o.n : o.gone; if (k === 'coin') return o.gone; if (k === 'box') return o.done || o.claim || (!this.nov && this.S.alarm && !this.S.crack.lock); if (k === 'jewel') return o.done; if (k === 'painting' || k === 'trophy') return o.taken || o.gone; if (k === 'pallet') return o.loaded; if (k === 'statue') return o.state !== 'idle'; if (k === 'gate') return o.state !== 'shut'; return true; }
    _work(b, j, dt) {
      const S = this.S, P = S.player, p = P.pos, cur = S.interact.cur, o = j.o; this.jt += dt; if (this.jt > 26) { this.avoid.set(o, S.t + 20); this.fail[j.kind] = (this.fail[j.kind] || 0) + 1; this.job = null; return; }
      if (j.kind === 'statue') { const a = S.heavy.anchor; if (cur?.kind === 'hook') { this.tap(b); return; } this.goto(b, a.x + 0.7, a.z + 0.7, { run: true, near: 0.3 }); return; }
      const match = cur && !cur.dim && (cur.sh === o || cur.b === o || cur.c === o || cur.art === o || cur.p === o || cur.L === o || (j.kind === 'trophy' && cur.kind === 'trophy') || (j.kind === 'gate' && cur.kind === 'gate') || (j.kind === 'box' && cur.kind === 'box') || (j.kind === 'gold' && cur.kind === 'gold'));
      const d = Math.hypot(j.x - p.x, j.z - p.z);
      if (match && (d < 0.9 || j.kind === 'coin' || j.kind === 'gate')) { // 到位：执行
        if (j.kind === 'cash' || j.kind === 'gold') { b.action = true; if (d > 0.4) this.goto(b, j.x, j.z, { mag: 0.3 }); }
        else if (j.kind === 'jewel') { if (S.alarm || this.o.smash) this.tap(b); else b.action = true; } else if (j.kind === 'painting' || j.kind === 'trophy') b.action = true; else this.tap(b);
      } else this.goto(b, j.x, j.z, { run: !this.nov || this.r() < 0.9, near: 0.15 });
    }
    _deliver(b, H, dt) {
      const S = this.S, P = S.player, p = P.pos, v = S.grid.van, cur = S.interact.cur;
      if (H.kind === 'stack') { const cap = this.nov ? P.st.stackMax : Math.min(P.st.stackMax, Math.floor(9 / P.st.sway ** 0.8)); if (H.bars.length + H.pend < cap && cur?.kind === 'gold' && !cur.dim) { b.action = true; return; } if (S.van.inZone(p.x, p.z)) { if (S.carry._refT > S.t) b.throw = true; if (S.carry.unT > 0.9) b.throw = (S.t * 3) % 1 < 0.5; return; } this.dock(b, { mag: this.nov ? 1 : 0.92, run: this.nov && this.r() < 0.5 }); return; }
      if (H.kind === 'sack') {
        const hx = v.x - p.x, hz = v.rear - p.z, hd = Math.hypot(hx, hz), R = P.st.throwRange;
        if (H.charge > 0) { b.move.x = (hx / hd) * 0.6; b.move.y = (-hz / hd) * 0.6; const want = (hd / R - 0.22) / 0.78; b.throw = !(H.charge >= want || H.charge >= 1); if (this.nov && this.r() < 0.02) b.throw = false; return; }
        if (S.van.inZone(p.x, p.z)) { if (S.carry.unT > 0.9) b.throw = true; return; }
        if (hd < R - 0.3 && hd > 2.8 && Math.abs(hx) < hd * 0.8 && S.grid.los(p.x, p.z, v.x, v.rear + 0.5, 0.25)) { b.move.x = (hx / hd) * 0.5; b.move.y = (-hz / hd) * 0.5; if (!H.lift && Math.abs(Math.atan2(Math.sin(P.yaw - Math.atan2(hx, hz)), Math.cos(P.yaw - Math.atan2(hx, hz)))) < 0.3) b.throw = true; return; }
        this.dock(b, { run: true }); return;
      }
      if (H.kind === 'art') { if (S.van.inZone(p.x, p.z)) return; this.dock(b, { r: 0.65, run: this.nov && this.r() < 0.4, mag: 0.95 }); return; }
      if (H.kind === 'hook') { const j = this.job?.kind === 'statue' ? this.job.o : S.level.statues.find((s) => s.state === 'idle'); if (!j) { b.throw = true; return; } if (cur?.kind === 'statue' && cur.s === j && !cur.dim) { b.action = true; return; } this.goto(b, j.x, j.z, { run: true, near: 1.3 }); return; }
      if (H.kind === 'pallet') { // 沿宽通道推；离目标近就松油门
        const q = H.p; if (!this.pf || this.pt < S.t - 4) { this.pt = S.t; this.pf = S.grid.distField(v.x, v.rear + 1.2, 0.9); } const o = (this.po ||= {}); if (!S.grid.steer(this.pf, q.x, q.z, 0.86, o, { x: v.x, z: v.rear + 0.8 })) { o.x = v.x; o.z = v.rear; }
        const dx = o.x - q.x, dz = o.z - q.z, l = Math.hypot(dx, dz) || 1; const y = Math.atan2(dx, dz), e = Math.abs(Math.atan2(Math.sin(y - H.yaw), Math.cos(y - H.yaw))), m = e > 0.7 && H.v > 2 ? 0.35 : 1; b.move.x = (dx / l) * m; b.move.y = (-dz / l) * m; if (H.v < 0.25) { this.ps = (this.ps || 0) + dt; if (this.ps > 2.2) { b.move.x *= -1; b.move.y *= -1; if (this.ps > 3.4) this.ps = 0; } } else if (H.v > 0.8) this.ps = 0; this.jt = (this.jt || 0) + dt; if (this.jt > 45) { this.tap(b); this.avoid.set(q, S.t + 30); this.job = null; }
      }
    }
  }
  /** 完整跑一局。返回 run 摘要 */
  globalThis.__botRun = (opt = {}) => {
    const S = V.cur, run = S.run, bot = (globalThis.__bot = new Bot(S, opt)); const g0 = V.finishHeist; let ended = false; V.finishHeist = () => { ended = true; };
    const ev = { evict: 0, noise: 0, maxGuards: 0, alarmAt: null, grabs: [] }; const n0 = S.noise.bind(S); S.noise = (s, t, a) => { ev.noise += s; (ev.why ||= {})[t] = (ev.why[t] || 0) + 1; n0(s, t, a); };
    const hz = opt.hz || 30; let i = 0; const t0 = performance.now();
    for (; i < 260 * hz && !ended; i++) {
      V.input.bot = bot.step(1 / hz); V.step(1 / hz); if (S.phase === 'done') break; ev.maxGuards = Math.max(ev.maxGuards, S.guards?.alive || 0);
      const P = S.player; if (P && (!isFinite(P.pos.x) || !isFinite(P.pos.z))) throw new Error('玩家坐标 NaN'); if (opt.until && opt.until(S)) break;
    }
    V.input.bot = null; V.finishHeist = g0; const val = run.cargo.reduce((a, c) => a + c.value, 0);
    return { bank: run.bankId, secs: +(i / hz).toFixed(1), ended, busted: run.busted, value: val, clear: +(run.clear * 100).toFixed(1), load: +(run.loadRatio * 100).toFixed(0), n: run.cargo.length, count: { ...run.count }, handled: { ...run.handled }, boxes: run.boxes, hoops: run.hoops, bestStack: run.bestStack, perfectArt: run.perfectArt, stars: run.stars, overstay: +run.overstay.toFixed(1), grabs: run.grabs, noise: +ev.noise.toFixed(1), why: ev.why, guards: ev.maxGuards, fail: bot.fail, stuck: +bot.maxStuck.toFixed(1), ms: Math.round(performance.now() - t0) };
  };
}

/** launch 随机端口偶尔撞上浏览器禁用端口（6000/6665…），换一个再试 */
export async function openGame(o) { for (let i = 0; ; i++) try { return await launch(o); } catch (e) { if (i > 3 || !/UNSAFE_PORT/.test(e.message)) throw e; } }

/** 在已打开的页面里开一局并跑完 */
export async function playHeist(page, bank, { gear = GEAR[bank], skill = 'good', leave = 6, over = 0, only = null, skip = null, seed = 5, trophy = true, smash = false, sec = 0 } = {}) {
  if (!(await page.evaluate(() => !!globalThis.__botRun))) await page.evaluate(`(${install})()`);
  return page.evaluate(async ({ bank, gear, seed, trophy, sec, o }) => {
    const s = __vr.state; s.d.up = { ...gear.up }; s.d.crew = { ...gear.crew }; s.d.talent = { ...(gear.talent || {}) }; for (let i = 0; i <= bank; i++) s.d.banks[i] = { unlocked: true, wins: 1, sec: 0, maxSec: 0, best: 0 };
    s.d.trophies = trophy ? [] : [0, 1, 2, 3, 4, 5].map((i) => ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'][i]); s.d.intel[bank] = { intel: 'none', job: 'ghost' }; s.touch(); await __vr.startHeist(bank, { seed, sec }); return __botRun(o);
  }, { bank, gear, seed, trophy, sec, o: { skill, leave, over, only, skip, smash } });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), which = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all';
  const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender' });
  try {
    for (const b of which === 'all' ? [0, 1, 2, 3, 4, 5] : which.split(',').map(Number)) for (let k = 0; k < (+arg.runs || 1); k++) {
      const r = await playHeist(g.page, b, { skill: arg.skill || 'good', leave: +(arg.leave ?? 6), over: +(arg.over ?? 0), only: arg.only?.split(',') || null, skip: arg.skip?.split(',') || null, seed: (+arg.seed || 5) + k * 17, gear: arg.gear === 'none' ? { up: {}, crew: {} } : arg.gear === 'max' ? GEAR[5] : GEAR[b], trophy: arg.trophy !== '0', smash: !!arg.smash, sec: +(arg.sec ?? 0) });
      console.log(JSON.stringify(r));
    }
  } finally { if (g.errors.length) console.log('错误：', [...new Set(g.errors)].slice(0, 6)); await g.close(); }
}
