// 路上不冷场：任何连着六秒里至少有一件要躲的事（零号金库、小活不管；教学那一单等教完才来，隔得久、只挑温和的）。分两层：
//   编排时（fill）  把段落里排好的东西捋一遍，空得太久的地方补一件看得见的死物：横穿车、设卡、钉刺带、施工、车祸、抛锚的大巴、一地货……
//   开起来（update）按“上一件过去多久 + 下一件还有多久”算，眼看要冷场就让路上的活物来一件：前车急刹、抢道、逆行、掉货、警车插队、直升机、警车打配合
// 两层都记着用过几次，不连着来同一样；临时来的也至少提前 BEAT.lead 秒看得见。
import { clamp, lerp } from '../core/util.js';
import { L } from '../i18n.js';
import { lead } from './cross.js';
import { BEAT, CROSS } from '../data/tune.js';
import { CHUNK } from './routes.js';

const HARD = new Set(['barricade', 'barrier', 'arrowL', 'arrowR', 'crate', 'barrel', 'stall', 'cont', 'rock', 'fallrock', 'spikes', 'ramp', 'copcar', 'crosser', 'stay']);
const SAME = { barrier: 'works', barricade: 'works', arrowL: 'works', arrowR: 'works', crate: 'spill', barrel: 'spill', copcar: 'check', crosser: 'cross', fallrock: 'rocks', rock: 'rocks' }; // 编排里现成的东西算哪一样
const ROOMY = { traffic: 1, chase: 1, heli: 1, rush: 1, start: 1, finale: 1 };
const BREAK = 5.2, LAST = 2.6; // 急刹、掉货的前车多久以后恢复正常；抢道、逆行的车盯着面包车几秒

export class Beats {
  constructor(g) {
    const P = g.run.plan; this.g = g; this.on = !P.act && !P.mini; this.soft = g.rookie; this.used = {}; this.prev = ''; this.last = 0; this.pend = 0; this.tick = 0; this.acts = []; this.heli = 0; this.log = [];
  }
  /** 有一件要躲的事到跟前了 */
  mark(kind) { this.last = this.g.t; if (this.log.at(-1) !== kind) this.log.push(kind); }
  _pick(list) { // [[名字, 分量, 能不能来]]：用得少的先来，不和上一件重样
    const r = this.g.rng; let best = 0, out = null; for (const [id, w, ok] of list) { const x = (r() + 0.2) * w / (1 + (this.used[id] || 0) * 1.6); if (ok && id !== this.prev && x > best) { best = x; out = id; } } return out;
  }
  _note(id) { this.used[id] = (this.used[id] || 0) + 1; this.prev = id; }

  // ---------------------------------------------------------------- 编排
  /** P 是排完段落的 Plan：把空得太久的地方补上 */
  fill(P) {
    if (!this.on) return; const g = this.g, v = g.vRef, spot = (g.police.squad.book(P), g.police.squad.spot), G = v * (this.soft ? BEAT.rookie[0] : lerp(...BEAT.plan, clamp(g.heat, 0, 1))), end = P.total - (g.route.finale === 'none' ? 262 : g.route.finale === 'train' ? 560 : 630), big = g.big;
    const pts = P.items.filter((it) => HARD.has(it.kind)).map((it) => [it.s, SAME[it.kind] || it.kind]); for (const x of P.sections) if (x.make) for (let s = x.s0; s < x.s1; s += v) pts.push([s, 'own']); // 插件换进来的段落自己管自己
    if (spot) for (let s = spot[0]; s <= spot[1]; s += v) pts.push([s, 'own']); if (big) for (let s = big.s0; s <= big.s1; s += v) pts.push([s, 'big']); pts.push([end + v * 1.6, 'end']); pts.sort((a, b) => a[0] - b[0]); let cur = v * (this.soft ? BEAT.rookie[1] : BEAT.from);
    for (const [s, kind] of pts) {
      while (Math.min(s, end) - cur > G * 1.08) { const at = Math.min(cur + G * g.rng.range(0.85, 1), s - v * 1.7), id = at > cur + v ? this._place(P, at, G) : null; cur = id ? Math.max(at, this.end) : cur + v * 1.2; }
      if (s > end) break; if (s > cur) { cur = s; if (kind !== 'own' && kind !== 'end') this.prev = kind; }
    }
  }
  /** 在 s 附近放一件，返回放了什么 */
  _place(P, s, G) {
    const g = this.g, { R, heat, rng } = g, x = P.at(s), w = g.track.half(s), big = g.big; if (x.make || (big && s > big.s0 - g.vRef * 2.7 && s < big.s1 + g.vRef)) return null; this.end = s;
    const roomy = ROOMY[x.type] && w > 5.6, crossAt = roomy && R.cross ? this._street(P, s, G) : 0, busy = P.blocked(s);
    const id = this._pick([['cross', 1.5, crossAt], ['check', 1 + heat, roomy && !busy && !this.soft], ['spikes', 1 + heat * 0.6, !this.soft], ['works', 1.1, roomy], ['crash', 1.2, roomy && !busy], ['bus', 0.9, roomy && !busy && w > 6.6], ['spill', 1, w > 4.4], ['cont', 1.3, R.edge === 'quay' && roomy], ['rocks', 1.5, R.edge === 'cliff' && x.type !== 'narrow']]);
    if (!id) return null; this._note(id); if (id === 'cross') { P.add('crosser', crossAt, 0, { side: rng.chance(0.5) ? 1 : -1, lead: 1 }); this.end = crossAt; return id; }
    const sd = this.sd = this.sd ? (rng.chance(0.65) ? -this.sd : this.sd) : rng.chance(0.5) ? 1 : -1, open = sd > 0 ? 'left' : 'right'; // sd 哪一侧被挡住；空着的那侧画箭头
    this['_' + id](P, s, sd, w, open); return id;
  }
  /** s 前后有没有还空着的横街 */
  _street(P, s, G) { for (const c of P.cross) { const at = c * CHUNK + 18; if (at > s - G * 0.4 && at < s + G * 0.3 && !P.blocked(at) && !P.items.some((it) => (it.kind === 'crosser' && it.s === at) || (HARD.has(it.kind) && Math.abs(it.s - at) < 30))) return at; } return 0; }
  _pit(P, a, b) { P.pits.push(a, b); }

  /** 警方设卡：一辆警车横在半边路上，前头一排拒马 */
  _check(P, s, sd, w, open) {
    const g = this.g, gap = 6.4 - g.heat * 0.7, edge = sd * (gap - w); this._pit(P, s - 20, s + 12); P.warn(s, L('警方设卡', 'Checkpoint'), open); P.add('copcar', s, edge + sd * 2.6, { yaw: sd * (Math.PI / 2) + g.rng.range(-0.25, 0.25) });
    for (let x = edge + sd * 1.6, k = 0; x * sd < w - 0.6; x += sd * 3.15, k++) P.add('barricade', s - 7 + k * 0.4, x); for (let k = 0; k < 4; k++) P.add('cone', s - 21 + k * 4, edge + sd * (3.4 - k * 0.9));
  }
  _spikes(P, s, sd, w, open) { P.add('spikes', s, sd * w * 0.5); P.warn(s, L('钉刺带', 'Spikes'), open); }
  /** 施工：先挡一侧，一秒多以后挡另一侧 */
  _works(P, s, sd, w, open) {
    const v = this.g.vRef * 1.2; P.warn(s, L('施工路障', 'Road works'), open); this._pit(P, s - 18, s + v + 12); P.add(sd > 0 ? 'arrowL' : 'arrowR', s - 7, sd * (w - 1.4));
    for (const [at, d] of [[s, sd], [s + v, -sd]]) { for (let q = 0; q < 2; q++) P.add('barrier', at + q * 0.5, d * (w - 1.1 - q * 2.1)); for (let k = 0; k < 4; k++) P.add('cone', at - 13 + k * 3.4, d * (w - 0.6 - k * 1.3)); } this.end = s + v;
  }
  /** 前方车祸：两辆小车撞在一起停在半边路上 */
  _crash(P, s, sd, w, open) {
    const r = this.g.rng; this._pit(P, s - 24, s + 16); P.warn(s, L('前方车祸', 'Crash ahead'), open); const a = r.range(0.5, 1.1);
    P.add('stay', s, sd * (w - 1.9), { t: r.int(0, 5), yaw: sd * a, tag: 'crash', smoke: true }); P.add('stay', s + 4.6, sd * (w - 4.7), { t: r.int(0, 5), yaw: -sd * r.range(1, 1.6), tag: 'crash' }); for (let k = 0; k < 3; k++) P.add('cone', s - 16 + k * 4, sd * (w - 1.2 - k * 1.5));
  }
  _bus(P, s, sd, w, open) { this._pit(P, s - 24, s + 16); P.warn(s, L('大巴抛锚', 'Broken-down bus'), open); P.add('stay', s, sd * (w - 4), { t: this.g.rng.int(6, 7), yaw: sd * this.g.rng.range(0.9, 1.25), tag: 'bus', smoke: true }); for (let k = 0; k < 4; k++) P.add('cone', s - 21 + k * 4, sd * (w - 1 - k * 1.7)); }
  /** 一地货箱油桶，留一条能走的线 */
  _spill(P, s, sd, w, open) { const r = this.g.rng, gx = -sd * w * 0.45; P.warn(s, L('满地货箱', 'Spilled cargo'), open); for (let k = 0, n = Math.round(w); k < n; k++) { let x = r.range(-1, 1) * (w - 0.7); if (Math.abs(x - gx) < 2.5) x = sd * r.range(0.05, 0.9) * (w - 0.7); P.add(k % 3 ? 'crate' : 'barrel', s + r.range(0, 17), x, { tag: 'spill' }); } this.end = s + 12; }
  _cont(P, s, sd, w, open) { this._pit(P, s - 18, s + 10); P.warn(s, L('集装箱挡道', 'Containers'), open, this.g.vRef * 2.2); P.add('cont', s, sd * (w - 1.5)); P.add('cont', s + 0.5, sd * (w - 4.15)); P.add('crate', s - 3.8, sd * (w - 6.2)); }
  _rocks(P, s, sd, w, open) { const r = this.g.rng, v = this.g.vRef; P.warn(s, L('落石！', 'Falling rocks!'), open, v * 2.4); for (let k = 0; k < 3; k++) P.add('fallrock', s + k * v * 0.32, sd * r.range(0.1 + k * 0.2, 0.4 + k * 0.2) * w, { scale: r.range(1, 1.5) }); this.end = s + v * 0.7; }

  // ---------------------------------------------------------------- 开起来以后
  /** 前头最近的一件还有几秒到 */
  _eta() {
    const g = this.g, s0 = g.van.s, v = Math.max(g.van.v, g.van.top0 * 0.6), P = g.plan, H = g.heli; let s = 1e9;
    for (const o of g.obs.list) if (o.s > s0 + 2 && o.s < s && HARD.has(o.kind)) s = o.s; for (const c of g.traffic.list) if (c.stay && c.s > s0 + 2 && c.s < s) s = c.s; for (const z of g.traffic.zones) if (z.s > s0 + 2 && z.s < s) s = z.s; for (const p of g.police.list) if (p.mode === 'parked' && p.s > s0 + 2 && p.s < s) s = p.s;
    for (let i = P.i; i < P.items.length; i++) if (HARD.has(P.items[i].kind)) { s = Math.min(s, P.items[i].s); break; } if (g.big && g.big.s0 > s0 && g.big.s0 < s) s = g.big.s0;
    return Math.min((s - s0) / v, this.pend > g.t ? this.pend - g.t : 1e9, H.on && H.lock > 0.2 ? 0.5 : 1e9);
  }
  update(dt) {
    const g = this.g; if (!this.on || g.over || g.noSpawn) return; this._acts(dt);
    if (this.heli > 0 && (this.heli -= dt) <= 0 && g.heli.on) g.heli.stop();
    if (g.fin.on || g.police.squad.booked || g.t < (this.soft ? BEAT.rookie[1] : BEAT.from) || (this.tick -= dt) > 0) return; this.tick = 0.12; const quiet = g.t - this.last, eta = this._eta(); if (quiet + eta < (this.soft ? BEAT.rookie[0] : BEAT.live) || eta < BEAT.lead || !g.say.clear) return; this._live(); // 说不上话就晚一点来：来了不报，等于偷袭
  }
  /** 临时来一件：挑得出来的都试一遍，来不了的换下一样。g.lead 是负的（警察晚到几秒）就先别叫警车 */
  _live() {
    const W = this.g.ways, v = this.g.van; if(W?.has(v.s) || W?.has(v.s+v.v*BEAT.lead)) return;
    const g = this.g, P = g.plan, { heat, van } = g, x = P.at(van.s + van.v * 2), open = ROOMY[x.type] && !P.blocked(van.s + van.v * 2), squad = g.police.squad, hard = !this.soft, team = !squad.easy, cops = team && g.t >= -g.lead, no = {}, H = P.heliRange, heli = !g.heli.on && !(this.used.heli > 0) && (!H || van.s > H[1] + 200 || van.s < H[0] - 500) && x.type !== 'narrow' && !g.big?.air;
    for (let k = 0; k < 6; k++) {
      const id = this._pick([['brake', 1.2, open && !no.brake], ['cut', 1, open && !no.cut], ['wrong', 1.3, hard && open && g.R.oncoming && !no.wrong], ['drop', 1.3, open && !no.drop], ['cross', 1.5, open && g.R.cross && !no.cross], ['front', 0.9 + heat, cops && open && !no.front], ['heli', 0.8, hard && heli && !no.heli], ['squad', 1.6, team && !squad.kind && !no.squad], ['charge', 0.35, cops && !squad.go && !no.charge]]);
      if (!id) { this.tick = 0.35; return; } const t = this['go_' + id](); if (t) { this._note(id); this.pend = g.t + t + 0.6; return; } no[id] = 1;
    }
  }
  /** 找一辆前方合适的车：dir 方向，a~b 秒以后碰面，偏离自己这条线不超过 dx */
  _car(dir, a, b, dx) { const v = this.g.van, w = this.g.track.half(v.s); let best = null, bk = 1e9; for (const c of this.g.traffic.list) { if (c.gone || c.wreck || c.cross || c.stay || c.act || c.park || c.zone || c.run || c.dir !== dir) continue; const t = (c.s - v.s - 5) / Math.max(5, v.v - c.VS), e = Math.abs(c.x - v.x); if (t < a || t > b || e > dx || Math.abs(c.x) > w) continue; const k = Math.abs(t - (a + b) / 2) + e * 0.2; if (k < bk) { bk = k; best = c; } } return best; }
  _act(c, kind, text, dir) { const g = this.g, v = g.van, t = (c.s - v.s - 5) / Math.max(5, v.v - c.VS); c.act = c.tag = kind; this.acts.push({ c, kind, t: 0, n: 4, d: 0.1 }); g.warn(text, dir, 1.7, t); return Math.min(t, 3.4); }
  go_brake() { const c = this._car(1, 1.9, 4.2, 3.2); return c && this._act(c, 'brake', L('前车急刹', 'Brake check!'), c.x > this.g.van.x ? 'left' : 'right'); }
  go_cut() { const c = this._car(1, 1.8, 3.6, 6.4); return c && Math.abs(c.x - this.g.van.x) > 1.6 && this._act(c, 'cut', L('有车抢道', 'Cut off!'), c.x > this.g.van.x ? 'left' : 'right'); }
  go_wrong() { const c = this._car(-1, 1.8, 3.4, 9); if (!c || c.t.big) return 0; this.g.audio.play('horn', { vol: 0.9, pan: clamp((c.x - this.g.van.x) * 0.15, -0.8, 0.8) }); return this._act(c, 'wrong', L('对面有车逆行', 'Wrong-way driver!'), 'up'); }
  go_drop() { const c = this._car(1, 2.4, 5, 5); return c && this._act(c, 'drop', L('前车在掉货', 'Truck losing its load'), 'up'); }
  go_cross() { // 前头正好有条空着的横街
    const g = this.g, v = g.van, T = g.traffic; for (const c of g.plan.cross) { const at = c * CHUNK + 18, d = at - v.s; if (d < lead(v)*CROSS.call+v.hl || d > lead(v)*CROSS.hold || g.plan.blocked(at) || T.zones.some((z) => Math.abs(z.s - at) < 60) || !g.solid.free(null, at, 0, g.track.half(at), 9, 9)) continue; if (T.reserve({ s: at, side: g.rng.chance(0.5) ? 1 : -1 })) return d / Math.max(16, v.v); } return 0;
  }
  go_front() { const g = this.g, P = g.police, at = P._street(); if (!at || P._near() >= 6 || P.squad.kind) return 0; const p = P.spawn(true); if (p.mode !== 'join') return 0; p.next = 'front'; g.warn(L('警车插队', 'Cop cutting in'), p.side > 0 ? 'right' : 'left', 1.6); g.audio.play('siren', { vol: 0.7 }); return (at - g.van.s) / 17; } // 近处有横街才行，不然它得在前头等十秒
  go_heli() { this.heli = 9; this.g.heli.start(); return 3; }
  go_squad() { return this.g.police.squad.start() ? 3 : 0; }

  /** 别的都凑不出来的时候：最近的一辆警车直接冲上来撞；身后一辆都没有就新来一辆 */
  go_charge() { const g = this.g, P = g.police, s = g.van.s; let b = null; for (const p of P.list) if ((p.mode === 'tail' || p.mode === 'front') && !p.duty && p.slip <= 0 && p.s > s - 34 && p.s < s + 16 && (!b || Math.abs(p.s - s) < Math.abs(b.s - s))) b = p; if (!b) { if (P._near() >= 6) return 0; b = P.spawn(); } P._set(b, 'flank'); return 2.6; }

  /** 演着的那几辆车：traffic.js 开车时读 c.aV（最快开多少）c.aX（往哪条线上靠） */
  _acts(dt) {
    const g = this.g, v = g.van; for (let i = this.acts.length - 1; i >= 0; i--) {
      const a = this.acts[i], c = a.c; a.t += dt; if (c.gone || c.wreck || c.act !== a.kind || c.s < v.s - 4 || a.t > BREAK) { if (!c.gone && c.act === a.kind) { c.act = null; c.aV = c.aX = null; } this.acts.splice(i, 1); continue; }
      const w = g.track.half(c.s); if (a.kind === 'brake') { c.aV = a.t < 2.8 ? 3 : null; if (a.t < 0.5) c.aX = clamp(v.x, -w + 1.4, w - 1.4); }
      else if (a.kind === 'cut') { if (a.t < LAST) c.aX = clamp(v.x, -w + 1.4, w - 1.4); c.aV = 12; }
      else if (a.kind === 'wrong') { if (a.t < 1.1) c.aX = clamp(v.x, -w + 1.4, w - 1.4); g.fx.glow('warm', c.s - c.t.hl - 5, c.x, 6, 0, 1.8); }
      else { c.aV = 13; if (a.n > 0 && (a.d -= dt) <= 0) { a.n--; a.d = 0.42; g.obs.spawn({ kind: a.n % 2 ? 'crate' : 'barrel', s: c.s - c.hl - 0.9, x: c.x + g.rng.range(-0.5, 0.5), tag: 'drop', slide: { vs: c.v * 0.7, vx: g.rng.range(-3.4, 3.4), y: 1.5 } }); g.audio.play('drop', { vol: 0.5 }); } }
    }
  }
}
