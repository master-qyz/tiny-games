// 大场面：每一单一次，挨着的两单不重样（按去过这家几次轮着来）。编排时先占好一段路，别的突发给它让开。
//   leap   飞越封锁  冲刺段：警车横成一排，中间架着一条坡道，从车头顶上飞过去；不敢飞的走最边上那条缝
//   pileup 连环车祸  车流段：前面排着一串车，一辆大巴横着扫进来，全掀翻；大巴来的那半边是空的
//   city   全城出动  追车段：直升机、前头插进来的警车、身后一拨接一拨，撑十几秒
//   slide  山体滑坡  左山右海的路；drop 码头掉箱子  两边是集装箱的路
import { L } from '../i18n.js';
import { clamp } from '../core/util.js';
import { CHUNK } from './routes.js';

const EARLY = 9.5; // 最早第几秒碰面：开场先报地名、报风声，别挤在一块
const LEN = 13, CALL = 3.3, HIT = 2.7; // 全城出动撑几秒；提前几秒报出来；碰面前几秒大巴扫进来
const TITLE = {
  leap: [L('警车封路', 'Full Blockade'), L('冲上坡道，从它们头上飞过去', 'Hit the ramp and fly over them')], pileup: [L('连环车祸', 'Pileup!'), L('左边空着，钻过去', 'Left side is open'), L('右边空着，钻过去', 'Right side is open')], city: [L('全城出动', 'All Units!'), L('撑住，别让他们围上来', "Hold on. Don't get boxed in")],
  slide: [L('山体滑坡', 'Rockslide!'), L('看着地上的影子躲', 'Watch the shadows and dodge')], drop: [L('吊车松手了', 'Cranes Let Go!'), L('箱子往下掉，看影子躲', 'Containers falling. Watch the shadows')],
};

/** 这一单演哪一个。教学那一单是缓一点的飞越封锁；零号金库、小活没有 */
export function pickBig(g) {
  const P = g.run.plan; if (P.act || P.mini) return null; const list = ['leap', 'pileup', 'city', ...(g.R.edge === 'cliff' ? ['slide'] : g.R.edge === 'quay' ? ['drop'] : [])], n = g.state.d.places?.[g.run.place.id]?.runs || 0;
  return new Big(g, g.rookie ? 'leap' : g.debug && g.run.big5 ? g.run.big5 : list[(n + g.run.rank) % list.length]);
}

export class Big {
  constructor(g, id) { this.g = g; this.id = this.name = id; this.s0 = this.s1 = -1; this.on = this.done = this.told = false; this.t = 0; this.sd = g.rng.chance(0.5) ? 1 : -1; this.air = id === 'city'; }
  /** 编排开始前占一段路。冲刺段的那个等 make_rush 来叫 */
  place(P) {
    const g = this.g, v = g.vRef, find = (...types) => { for (const t of types) { let b = null; for (const x of P.sections) if (x.type === t && !x.make && x.s1 - x.s0 > v * 3 && (!b || x.s1 - x.s0 > b.s1 - b.s0)) b = x; if (b) return b; } return null; };
    if (this.id === 'leap') { const x = (this.x = find('rush', 'chase', 'traffic')); if (!x) return void (this.id = null); const s = clamp((x.s0 + x.s1) / 2, x.s0 + v * 1.2, x.s1 - v * 1.1); this.s0 = s - v * 0.4; this.s1 = s + v * 1.3; this._leap(P, s); }
    else if (this.id === 'pileup') { const x = find('traffic', 'rush', 'chase'); if (!x) return void (this.id = null); let s = Math.max(v * EARLY, x.s0 + v * 4.6, x.s0 + (x.s1 - x.s0) * 0.55); if (g.R.cross) { let b = 0; for (const c of P.cross) { const at = c * CHUNK + 18; if (at > Math.max(v * EARLY, x.s0 + v * 2) && at < x.s1 - v && Math.abs(at - s) < Math.abs(b - s)) b = at; } this.street = b; if (b) s = b; } this._pileup(P, s); }
    else if (this.id === 'city') { const x = find('chase', 'heli', 'traffic', 'rush'); if (!x) return void (this.id = null); this.at = Math.max(v * EARLY, x.s0 + v * 0.5); }
    else { const x = find('traffic', 'chase', 'rush'); if (!x) return void (this.id = null); const s = Math.max(v * EARLY, x.s0 + Math.max(v * 1.5, (x.s1 - x.s0) * 0.35)); this['_' + this.id](P, s, Math.min(x.s1 - v * 0.6, s + v * 4.2)); }
  }
  /** 警车横成一排，坡道架在前头；另一边贴墙留一条缝。教学那一单只有一排，缝也宽 */
  _leap(P, s) {
    const g = this.g, w = g.track.half(s), sd = this.sd, rx = sd * w * 0.42, gap = g.rookie ? 5.4 : 4.5 - Math.min(0.5, g.heat * 0.4), y = s + 16; this.line = y; P.pits.push(s - 30, y + 26);
    P.pick('nitro', s - g.vRef * 1.4, rx); P.add('ramp', s, rx); for (const e of [-2.5, 2.5]) for (let k = 0; k < 5; k++) P.add('cone', s - 20 + k * 4, rx + e);
    for (let x = -sd * (w - gap - 2.35), k = 0; x * sd < w + 0.4; x += sd * 4.9, k++) P.add('copcar', y + (k & 1) * 1.2, x, { yaw: (k & 1 ? -1 : 1) * (Math.PI / 2) + g.rng.range(-0.12, 0.12) });
    for (let k = 0; k < 3; k++) P.add('cone', y - 9 + k * 4, -sd * (w - gap - 0.4 + k * 0.1)); if (!g.rookie) P.pick('nitro', s + g.vRef * 1.35, rx);
  }
  /** 半边路上排着一串车，等着被扫 */
  _pileup(P, s) {
    const g = this.g, r = g.rng, w = g.track.half(s), sd = this.sd; this.at = s; this.s0 = s - g.vRef * 0.5; this.s1 = s + g.vRef * 0.8; P.pits.push(s - 60, s + 44); // sd 是排着车的那半边；另一半空着
    for (let k = 0, n = w > 7.4 ? 6 : 5; k < n; k++) P.add('stay', s - 5 + (k >> 1) * 8.4 + r.range(0, 1.5), sd * (k & 1 ? w - 1.8 : w - 5.1), { t: r.int(0, 5), yaw: r.range(-0.05, 0.05), tag: 'pileup', pile: true });
  }
  _slide(P, a, b) { const g = this.g, r = g.rng; this.s0 = a; this.s1 = b; P.pits.push(a - 30, b + 10); let gx = 0; for (let s = a; s < b; s += 9) { const w = g.track.half(s); gx = clamp(gx + r.range(-2.4, 2.4), -w + 2.8, w - 2.8); for (const d of [-1, 1]) { const x = gx + d * r.range(3.6, 5.6); if (Math.abs(x) < w && r.chance(0.72)) P.add('fallrock', s + r.range(0, 5), x, { scale: r.range(1.1, 1.8), tag: 'slide' }); } } }
  _drop(P, a, b) { const g = this.g; this.s0 = a; this.s1 = b; P.pits.push(a - 30, b + 10); let d = this.sd; for (let s = a; s < b; s += g.vRef * (1.35 - g.heat * 0.2)) { const w = g.track.half(s); P.add('cont', s, d * (w - 1.7), { fall: true, tag: 'drop5' }); P.add('cont', s + 1, d * (w - 4.6), { fall: true, tag: 'drop5' }); P.add('crate', s + 4, d * g.rng.range(0.1, 0.5) * w); d = -d; } }

  update(dt) {
    const g = this.g, v = g.van; if (!this.id || this.done || g.over || g.noSpawn) return; const at = this.id === 'city' ? this.at : this.id === 'leap' ? this.line - 14 : this.id === 'pileup' ? this.at : this.s0, eta = (at - v.s) / Math.max(12, v.v);
    if (!this.told && eta < CALL) { this.told = true; const [a, b, c] = TITLE[this.id], dir = this.id === 'leap' ? (this.sd > 0 ? 'right' : 'left') : this.id === 'pileup' ? (this.sd > 0 ? 'left' : 'right') : null; g.say.ribbon(a, c && dir === 'right' ? c : b, { dir, eta, secs: 2.4 }); g.audio.play('alarm', { vol: 0.45 }); } // 往哪边走画在飘带上，不另外立牌子
    this['run_' + this.id]?.(dt, eta); if (v.s > this.s1 + 6 && this.s1 > 0) this._finish();
  }
  _finish() { this.done = true; this.on = false; }
  /** 从警车头上飞过去：给一份特技奖 */
  run_leap() { const g = this.g, v = g.van; if (!this.on && v.s > this.line) { this.on = true; g.beats.mark('leap'); if (v.air && v.h > 1.2) { g.stunt(L('飞越封锁', 'Over the blockade'), 2.6, v.x); g.slow(0.5, 0.35); } } }
  /** 大巴从横街（没有横街的路就从前头失控滑过来）扫进那一串车里 */
  run_pileup(dt, eta) {
    const g = this.g, T = g.traffic, sd = this.sd, s = this.at; if (!this.on && eta < HIT) {
      this.on = true; this.t = 0; const t = T.types[6 + g.rng.int(0, 1)], w = g.track.half(s); g.audio.play('horn', { vol: 1, pan: sd * 0.5 }); g.audio.play('whoosh', { vol: 0.8 });
      const b = this.street ? T.add({ t, s: s + 1, x: sd * (w + 13), v: 0, v0: 0, dir: 1, yaw: (-sd * Math.PI) / 2, tag: 'pileup' }) : T.add({ t, s: s + 58, x: sd * (w - 3.2), v: 0, v0: 0, dir: 1, yaw: Math.PI, tag: 'pileup' }); b.mass = 5;
      if (this.street) b.toss(3, -sd * 21, 1.6, -sd * 1.1, 0.2, sd * 0.7); else b.toss(-27, -sd * 1.2, 2, sd * 1.5, -0.3, 1.1);
    }
    if (!this.on) return; const was = this.t; this.t += dt; const hit = (k) => was < k && this.t >= k; let n = 0; // 大巴没扫着的，也跟着被掀翻：一辆接一辆，都往远处、往外侧滚
    if (hit(0.62) || hit(0.86) || hit(1.1)) for (const c of T.list) if (c.pile && !c.wreck && !c.gone && c.s > g.van.s + 14 && n < 2) { n++; T.fling(c, g.rng.range(7, 13), sd * g.rng.range(0.5, 4), g.rng.range(6, 9), sd); g.explode(c.s, c.x, 0.7); g.audio.play('crash', { vol: 0.8 }); }
    if (hit(0.62)) { g.engine.shake(0.45); g.beats.mark('pileup'); }
  }
  /** 直升机一来，前头插进两辆，身后不断人，警车一招接一招 */
  run_city(dt, eta) {
    const g = this.g, P = g.police; if (!this.on) { if (eta > 0.6) return; this.on = true; this.t = 0; this.was = g.extraCops; g.extraCops += 2; P.cool = 0; P.squad.rage = true; P.squad.cool = 1.4; this.mine = !g.heli.on; if (this.mine) g.heli.start(); g.audio.play('siren', { vol: 0.9 }); g.beats.mark('city'); return; }
    const was = this.t; this.t += dt; if (was < 1 && this.t >= 1 || was < 6.5 && this.t >= 6.5) { const p = P.active < 7 && P.spawn(true); if (p && p.mode === 'join') p.next = 'front'; }
    if (this.t > LEN) { g.extraCops = Math.max(0, g.extraCops - 2); P.squad.rage = false; if (this.mine) { const r = g.plan.heliRange; if (!r || g.van.s < r[0] || g.van.s > r[1]) g.heli.stop(); } g.stunt(L('撑过来了', 'You held on'), 2.2, g.van.x); this._finish(); }
  }
  run_slide() { const g = this.g; if (!this.on && g.van.s > this.s0 - g.van.v * 1.6) { this.on = true; g.engine.shake(0.5); g.audio.play('explode', { vol: 0.5 }); g.beats.mark('slide'); } }
}
