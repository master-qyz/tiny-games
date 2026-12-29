// 路上「喝彩」：擦车一次响一声小号。擦车奖金翻倍在 game/kit.js 里乘过了，这里只管起哄，一个数都不改。
import { ROAD } from '../../../data/tune.js';

const K = ROAD.ole;

export default class Ole {
  static order = 500;
  constructor(E) { this.E = E; this.cd = 0; this.n = 0; }
  near(n) { const E = this.E; if (E.over || E.bare) return; this.n++; if (this.cd > 0) return; this.cd = K.gap; E.audio.play('oleho', { vol: 0.55, rate: 1 + Math.min(0.24, n * 0.04) }); if (!E.say.screen.busy) E.floatVan(n > 1 ? `Olé! ×${n}` : 'Olé!', 'gold', 1 + Math.min(0.4, n * 0.08)); E.fx.emit('star', E.van.s, E.van.x, 2.2 + E.van.h, 6, { drag: 0.9, speed: 4, up: 4, color: '#ff5a4a' }); }
  update(dt) { this.cd -= dt; }
}
