// 路上「一口气」：急转弯甩下一箱货，砸在后面最近那辆警车上（两点伤）。自己掉一点点货，六秒一次。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';
import { crate } from '../../../art/props.js';

const K = ROAD.breath;

export default class Breath {
  static order = 500;
  constructor(E) { this.E = E; this.t = 0; this.cd = 2; this.box = null; this.n = 0; }
  build() { this.pool = this.E.dyn.def('road_crate', () => crate(0), 4); }
  /** 身后 4～25 米里最近的一辆 */
  _behind() { const E = this.E; let b = null, bd = 1e9; for (const p of E.police.list) { if (p.mode === 'wreck' || p.mode === 'parked') continue; const d = E.van.s - p.s; if (d >= K.back[0] && d <= K.back[1] && d < bd) { bd = d; b = p; } } return b; }
  update(dt) {
    const E = this.E, v = E.van; this.cd -= dt; if (this.box) this._fly(dt); if (E.over || v.air) return; const hard = Math.abs(v.latA) > K.lat || Math.abs(v.drift) > 0.92; this.t = hard ? this.t + dt : Math.max(0, this.t - dt * 2);
    if (this.t < K.hold || this.cd > 0) return; const p = this._behind(); if (!p) return; this.t = 0; this.cd = K.cd; const side = Math.sign(v.latA) || 1, T = 0.42; E.loseCargo(K.lose, null, side); E.audio.play('whoosh', { vol: 0.6, rate: 0.8 });
    E.bodies.add(this.pool, v.s - 2.8, v.x, 1.7 + v.h, { vs: v.v * 0.4 + p.v * 0.6 - (v.s - 2.8 - p.s) / T * 0.5, vx: (p.x - v.x) / T, vy: 5, spin: 9, life: 2.4, lift: 0.44, bounce: 0.3 }); this.box = { p, t: T };
  }
  /** 箱子在半空里，落到车上那一刻才算伤 */
  _fly(dt) { const b = this.box; if ((b.t -= dt) > 0) return; this.box = null; const { p } = b, E = this.E; if (p.mode === 'wreck') return; this.n++; E.audio.play('crash', { vol: 0.5 }); E.fx.emit('spark', p.s, p.x, 1.2, 10, { drag: 0.6, speed: 5 }); E.fx.emit('dust', p.s, p.x, 1, 8, { drag: 0.6, speed: 3, color: '#c99a5c' }); E.engine.shake(0.2); p.slip = Math.max(p.slip, 0.8); E.police._damage(p, K.dmg, Math.sign(p.x - E.van.x) || 1, L('掉箱砸中', 'Crate delivered')); if (p.mode !== 'wreck') E.floatVan(L('掉箱砸中！', 'Crate delivered!'), 'good', 1.1); }
}
