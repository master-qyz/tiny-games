// 突发「夜市占道」：路上有一段摆满了摊子，路宽只剩六成。提前三秒就看得见灯牌坊和一串串灯笼。
// 撞上摊子不掉货、不伤车，只掉速度；撞飞的摊子在路上留六秒，跟在后头的警车绊上就打滑，每绊倒一辆给一次特技奖。
// 占全程一成四，换掉一段普通车流：不挨着窄道、离终局三百米以外；左山右海的路没地方摆，不放（发卡的时候就不会发到那家）。
import { L } from '../../../i18n.js';
import { ROAD, DEAL } from '../../../data/tune.js';
import { EVENTS } from '../../../data/deals.js';
import { Kit, box, cyl, sphere } from '../../../art/kit.js';
import { makeRng } from '../../../core/util.js';
import { CHUNK } from '../../routes.js';
import * as SP from '../../setpieces.js';

const K = ROAD.market, CLEAR = 0.6, GAP = 6.4, FAR = 300, STAY = 6, BACK = 25, SEC = 1.6, AGAIN = 4, SEE = 280, HEAD = 6.5; // 路宽留几成；摊子隔几米；离终局多远；撞飞的留几秒；后头多远以内算“跟着”；滑几秒；同一辆隔几秒再绊；多远开始画；出发头几秒里不放
const snap = (v) => Math.round(v / CHUNK) * CHUNK;

/** 挂灯笼的杆子（初稿，等 GPT 定稿）：高 6.6 米，原点在脚底正中，灯朝 +Z */
export const poleGeo = (k) => {
  k.add(box(0.7, 0.3, 0.7, 0.05), '#8a7a68', 'matte', { y: 0.15 }); k.add(cyl(0.1, 0.13, 6.4, 8, 0), '#c8412a', 'gloss', { y: 3.4 }); k.add(sphere(0.16, 8, 5), '#ffc23d', 'gloss', { y: 6.65 });
  k.add(box(0.06, 0.06, 0.8, 0), '#5c3a2a', 'satin', { y: 4.6, z: 0.35 }); k.add(sphere(0.27, 8, 6), '#ff6a3a', 'glow', { y: 4.2, z: 0.68, sy: 0.9 }); k.add(cyl(0.12, 0.12, 0.07, 6, 0), '#ffc23d', 'satin', { y: 4.46, z: 0.68 });
};

export default class Market {
  static order = 700;
  constructor(E) { this.E = E; this.zone = null; this.told = 0; this.mess = []; this.last = new Map(); this.eat = false; this.rows = []; this.n = { hit: 0, cops: 0 }; E.run.evOn = false; /* 真有警车被摊子绊了，头版才登（settle 读它） */ this.look = makeRng((E.run.seed ^ 0x3a7e) >>> 0); }

  // ---------------------------------------------------------------- 编排
  /** 挑一段车流，切下来换成夜市；挑不着就不放 */
  plan(sections) {
    const { R } = this.E; if (R.edge === 'cliff') return; const body = sections[sections.length - 1].s0, len = Math.max(CHUNK * 3, snap(body * K.share)), nar = (x) => x?.type === 'narrow';
    let best = -1, bs = -1; sections.forEach((x, i) => { if (!['traffic', 'rush', 'chase'].includes(x.type) || nar(sections[i - 1]) || nar(sections[i + 1]) || x.s1 > body - FAR) return; const at = Math.max(x.s0, x.s1 - len), v = (at >= R.speed * HEAD ? 2e4 : 0) + (x.type === 'traffic' ? 1e4 : 0) + Math.min(x.s1 - x.s0, len); if (v > bs) { bs = v; best = i; } });
    if (best < 0) return; const x = sections[best], s0 = Math.max(x.s0, x.s1 - len), zone = (this.zone = { type: 'market', s0, s1: x.s1, traffic: 0, police: 0.9, blocked: true, make: (plan, q) => this._stalls(plan, q) });
    const out = sections.slice(); out.splice(best, 1, ...(s0 > x.s0 ? [{ ...x, type: s0 - x.s0 < CHUNK * 2 ? 'traffic' : x.type, s1: s0, police: 0.75 }] : []), zone); return out; // 前头那一截警车来得密一点，不然没人可绊；剩得太短就当普通车流，别在牌坊跟前撒钉刺
  }
  /** 两边各一排摊子，柜台朝着路；中间留六成 */
  _stalls(plan, x) {
    const { track, rng, vRef } = this.E; for (const sd of [-1, 1]) for (let s = x.s0 + 10 + (sd > 0 ? GAP / 2 : 0), i = 0; s < x.s1 - 8; s += GAP, i++) {
      const w = track.half(s); if (rng.chance(0.08)) continue; plan.add('stall', s, sd * (w * CLEAR + 0.66 + rng.range(0, 0.3)), { yaw: -sd * Math.PI / 2 + rng.range(-0.14, 0.14) }); if (i % 3 === 1) plan.add('crate', s + GAP / 2, sd * (w * CLEAR + 0.7 + rng.range(0, 0.4)), { yaw: rng.range(-0.5, 0.5) });
    }
    plan.pick('nitro', x.s0 + vRef * 1.2, 0); plan.pick('nitro', x.s1 - 14, 0);
  }

  // ---------------------------------------------------------------- 样子
  build() {
    const Z = this.zone, E = this.E; if (!Z) return; const D = E.dyn, w = E.R.half, dark = E.pal.T.night || E.pal.T.wet, st = (v) => () => (dark ? SP.rimmed('stall', SP.stall(v)) : SP.stall(v));
    this.stalls = [0, 1, 2].map((v) => D.def('nm_stall' + v, st(v), 30)); this.line = D.def('nm_line', () => SP.lanternLine(w * 2 + 5), 14, { cast: false }); this.gate = D.def('nm_gate', () => SP.archGate(w * 2 + 2.6, L('夜市', 'NIGHT MARKET')), 2);
    this.pole = D.def('nm_pole', () => { const k = new Kit(); poleGeo(k); return k.mesh(); }, 28); this.folk = [0, 1, 2].map((v) => D.def('nm_folk' + v, () => SP.pegPerson(v), 16, { cast: false })); this.scare = [0, 1, 2].map((v) => D.def('nm_scare' + v, () => SP.pegPerson(v, true), 16, { cast: false }));
    for (let s = Z.s0 + 12, i = 0; s < Z.s1 - 4; s += 18, i++) this.rows.push({ s, line: true }); const R = this.look; for (let s = Z.s0 + 8; s < Z.s1; s += 3.6 + R() * 4) { const sd = R() < 0.5 ? -1 : 1; this.rows.push({ s, sd, k: Math.floor(R() * 3), off: 1.1 + R() * 0.9, ph: R() * 9 }); }
  }
  _draw() {
    const E = this.E, Z = this.zone, D = E.dyn, v = E.van; if (v.s > Z.s1 + 30 || Z.s0 - v.s > SEE) return;
    for (const s of [Z.s0 + 3, Z.s1 - 3]) if (s > v.s - 20) D.put(this.gate, s, 0, 0);
    for (const r of this.rows) {
      if (r.s < v.s - 16 || r.s > v.s + SEE) continue; const w = E.track.half(r.s); if (r.line) { D.put(this.line, r.s, 0, 0); for (const sd of [-1, 1]) D.put(this.pole, r.s, sd * (w + 2.4), 0, -sd * Math.PI / 2); continue; }
      const ds = r.s - v.s; if (ds > 130) continue; const fear = ds < 30 && ds > -8, hop = Math.abs(Math.sin(E.t * (fear ? 14 : 4) + r.ph)) * (fear ? 0.12 : 0.05); r.back = Math.min(1, (r.back || 0) + (fear ? 0.09 : 0)); D.put((fear ? this.scare : this.folk)[r.k], r.s, r.sd * (w + r.off + r.back * 1.2), 0.14 + hop, -r.sd * Math.PI / 2 + Math.sin(E.t + r.ph) * 0.3); // 车冲近了往后让一步
    }
  }

  // ---------------------------------------------------------------- 路上
  mine(o) { const Z = this.zone; return !!Z && !!o && (o.kind === 'stall' || o.kind === 'crate') && o.s > Z.s0 - 2 && o.s < Z.s1 + 2; }
  update(dt) {
    const E = this.E, Z = this.zone; this.eat = false; if (!Z) return; const van = E.van, eta = (Z.s0 - van.s) / Math.max(14, van.v);
    if (!this.told && eta < DEAL.warn + 1.6) { this.told = 1; E.warn(L(...EVENTS.market.warn), 'up', 2.2); E.audio.play('gongshop', { vol: 0.5 }); }
    if (this.told === 1 && eta < 1.1) { this.told = 2; E.warn(L(...EVENTS.market.go), 'up', 2.4); E.audio.play('gongshop'); }
    for (const o of E.obs.list) if (o.kind === 'stall' && !o.nm && this.mine(o)) { o.nm = true; o.pool = this.stalls[Math.floor(o.s) % 3]; } // 三种颜色的棚子
    this._draw(); for (let i = this.mess.length - 1; i >= 0; i--) { const m = this.mess[i]; m.t -= dt; if (m.t <= 0 || m.b.onstep !== m.tag) this.mess.splice(i, 1); }
  }
  /** 撞飞的那座：不让它一路滚远，翻几下就躺在路上，横在后头那辆警车面前 */
  flung(o) {
    if (o.kind !== 'stall' || !this.mine(o)) return; const E = this.E, b = E.bodies.list[E.bodies.list.length - 1]; if (!b || Math.abs(b.s - o.s) > 1) return; const van = E.van, by = Math.abs(o.s - van.s) < 6;
    let c = null; if (by) for (const p of E.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && p.slip <= 0 && p.s < van.s && van.s - p.s < BACK && (!c || p.s > c.s)) c = p; // 往贴得最近的那辆警车面前滚
    b.vs *= 0.42; b.vx = Math.max(-6, Math.min(6, ((c ? c.x : van.x) - o.x) * 0.9)); b.vy = 6; b.life = STAY; b.spin = 6; const tag = (b.onstep = () => {}); this.mess.push({ b, tag, t: STAY, mine: by }); /* 牌子：那个实例收走再用到别的东西上，牌子就没了 */ if (by) { this.n.hit++; E.audio.play('stallcrash'); E.fx.emit('confetti', o.s, o.x, 1.4, 18, { drag: 0.7, speed: 6, up: 7, size: 0.22 }); }
  }
  /** 摊子只碍事，不伤车 */
  hurt(d, H) { if (H.what !== 'prop' || !this.mine(H.o)) return; this.eat = true; return 0; }
  lose() { if (!this.eat) return; this.eat = false; return 0; }
  /** 后头的警车绊上躺在路上的摊子 */
  police(p) {
    if (!this.mess.length || p.slip > 0 || p.y > 0.8) return false; const E = this.E, van = E.van; if (van.s - p.s > BACK || p.s > van.s + 2) return false; const was = this.last.get(p); if (was !== undefined && E.t - was < AGAIN) return false;
    for (const m of this.mess) {
      const b = m.b; if (!m.mine || Math.abs(b.s - p.s) > p.hl + 1.4 || Math.abs(b.x - p.x) > p.hw + 1.7 || b.y > 2.2) continue;
      this.last.set(p, E.t); p.slip = SEC; p.cash = false; p.mode = 'tail'; p.t = 0; p.hold = 0; this.n.cops++; E.run.evOn = true; b.rest = false; b.vs = p.v * 0.5; b.vy = 5; b.vx = (b.x - p.x) * 2 + 1; b.spin = 9;
      E.audio.play('policespin', { vol: 0.8 }); E.audio.play('stallcrash', { vol: 0.8 }); E.fx.emit('smoke', p.s, p.x, 0.3, 8, { drag: 0.6, size: 0.7 }); E.fx.emit('confetti', p.s, p.x, 1.2, 14, { drag: 0.7, speed: 6, up: 6, size: 0.2 }); E.stunt(L('摊子绊倒警车', 'Stall took out a cop'), 1, p.x); return true;
    }
    return false;
  }
  wreck(p) { this.last.delete(p); }
}
