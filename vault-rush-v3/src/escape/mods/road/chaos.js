// 路上「趁乱」：你撞飞的路障，砸到身后 20 米内、差不多同一条线上的警车，打滑两秒、挨一点伤。半秒最多一回。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';

const K = ROAD.chaos;

export default class Chaos {
  static order = 500;
  constructor(E) { this.E = E; this.cd = 0; this.q = []; this.n = 0; }
  flung(o) {
    const E = this.E; if (this.cd > 0 || E.over) return; let b = null, bd = 1e9; for (const p of E.police.list) { if (p.mode === 'wreck' || p.mode === 'parked') continue; const d = o.s - p.s; if (d > 0 && d < K.back && Math.abs(p.x - o.x) < K.dx && d < bd) { bd = d; b = p; } }
    if (b) { this.cd = K.every; this.q.push({ p: b, t: Math.min(0.6, bd / 40) }); }
  }
  update(dt) {
    this.cd -= dt; const E = this.E; for (let i = this.q.length - 1; i >= 0; i--) { const { p } = this.q[i]; if ((this.q[i].t -= dt) > 0) continue; this.q.splice(i, 1); if (p.mode === 'wreck') continue; this.n++; p.slip = Math.max(p.slip, 2); p.cash = false; p.mode = 'tail'; p.t = 0; E.audio.play('policespin', { vol: 0.6 }); E.fx.emit('spark', p.s, p.x, 1, 12, { drag: 0.6, speed: 6 }); E.police._damage(p, K.dmg, Math.sign(p.x - E.van.x) || 1, L('路障砸中', 'Hit by your mess')); if (p.mode !== 'wreck') E.floatVan(L('路障砸中警车！', 'Your mess hit a cop!'), 'good', 1.05); }
  }
}
