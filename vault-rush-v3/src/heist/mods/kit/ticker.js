// 赌徒怀表：价钱全在 game/price.js（钟走完以前 ×0.88，走完 ×1.4，每多撑 10 秒 +0.2，封顶 2.6）。这里只管看得见、听得见：
// 胸前的金怀表、钟旁那枚小牌换成表盘、每涨一格滴答一声。提前响铃不算，要等原来那口钟走完。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { PRICE } from '../../../data/tune.js';
import { tickerWatch, wear } from '../../../art/kitHero.js';
import './kit2.css';

const _v = new THREE.Vector3(), LAST = Math.ceil((PRICE.tickCap - PRICE.tick0) / PRICE.tickStep - 1e-6);

export default class Ticker {
  static order = 430;
  constructor(S) { this.S = S; this.n = -1; this.k = -1; }
  build() { this.o = wear(this.S.player.ch, 'chest', tickerWatch(), { y: 0.12, z: 0.215, s: 0.9 }); }
  hud() { this.el = this.S.hud.e.greed; this.el.classList.add('kt-dial'); }
  update() {
    const S = this.S; if (!S.out || S.phase !== 'play') return; const u = S.run.overT / PRICE.tickEvery, n = Math.min(LAST, Math.floor(u)), k = n >= LAST ? 1 : Math.round((u - n) * 20) / 20;
    if (k !== this.k) { this.k = k; this.el.style.setProperty('--k', k); } if (n === this.n) return; this.n = n; const x = +(PRICE.tick0 + PRICE.tickStep * n).toFixed(1);
    S.audio.play('ticktock', { rate: 1 + n * 0.05 }); S.floatP(L(`涨到 ×${x}`, `Now ×${x}`), 'gold', 0.95 + n * 0.05); this.o.getWorldPosition(_v); S.fx.emit('star', _v, n ? 6 : 16, { speed: 2, up: 2 });
  }
}
