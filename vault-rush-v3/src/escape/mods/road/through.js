// 路上「让一让」：和警车撞上，飞的是警车。它多挨两点伤，你只挨一半，车也重得推不动。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';

const K = ROAD.through;

export default class Through {
  static order = 500;
  constructor(E) { this.E = E; this.cd = 0; this.n = 0; }
  ram(p, H) {
    const E = this.E; H.me *= K.self; H.it += K.dmg; H.mass = Math.max(H.mass, K.mass); this.n++; E.fx.emit('spark', H.s, H.x, 0.9, 14, { drag: 0.6, speed: 9, up: 4 });
    if (E.over) return; E.slow(0.3, K.slow); E.audio.play('horn', { vol: 0.5 }); if (this.cd > 0) return; this.cd = K.gap; E.floatVan(L('让一让！', 'Coming through!'), 'gold', 1.2);
  }
  update(dt) { this.cd -= dt; }
}
