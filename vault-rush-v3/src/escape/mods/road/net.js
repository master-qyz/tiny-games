// 路上「空心球」：撒出去的钱在身后留成一团，五秒里冲进去的警车玻璃被糊住六秒。平常撒钱只糊当时跟得近的，这一团管后来的。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';

const K = ROAD.net, R = 8;

export default class Net {
  static order = 500;
  constructor(E) { this.E = E; this.list = []; this.n = 0; }
  threw(s, x) { this.list.push({ s: s - 3, x, t: K.cloud, puff: 0, hit: new Set() }); }
  update(dt) {
    const E = this.E, P = E.police;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]; if ((c.t -= dt) <= 0) { this.list.splice(i, 1); continue; } let n = 0;
      if ((c.puff -= dt) <= 0) { c.puff = 0.22; E.fx.emit('cash', c.s, c.x, 1.6, 6, { drag: 0, speed: 3.4, up: 2.6, life: 1.6 }); }
      for (const p of P.list) { if (p.mode === 'wreck' || p.mode === 'parked' || c.hit.has(p) || Math.hypot(p.s - c.s, p.x - c.x) > R) continue; c.hit.add(p); p.slip = Math.max(p.slip, K.slip); p.cash = true; p.hold = 0; p.mode = 'tail'; p.t = 0; n++; }
      if (n) { this.n += n; E.audio.play('policespin', { vol: 0.6 }); E.floatVan(L(`又糊住 ${n} 辆`, `${n} more, blinded`), 'good', 1); }
    }
  }
}
