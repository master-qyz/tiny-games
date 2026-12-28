// 招牌「趁乱」（响）：每声巨响（三级，响铃也算）以后 8 秒，手上的活都快三成：扫、摞、撬、切、架钻机、按住类。走路不加速。再响就重新数，不叠。
import { h } from '../../../core/util.js';
import { L } from '../../../i18n.js';
import { SIGN } from '../../../data/tune.js';
import { Badge } from './badge.js';

const K = SIGN.chaos;

export default class Chaos extends Badge {
  static order = 500;
  constructor(S) { super(S, 'loud'); this.left = 0; this.say = 0; this.n = 0; this.live = 0; S.bus.on('noise', (n) => { if (n.lv >= 3) this._bang(); }); }
  hud(root) { super.hud(root); this.dust = h('i.sg-dust'); root.append(this.dust); }
  _bang() { const S = this.S; if (S.phase !== 'play') return; const fresh = this.left <= 0; this.left = K.sec; this.n++; S.mult.set('act', 'chaos', K.k); this.kick('pop'); if (fresh) this.say = 0.9; if (this.dust) this.dust.style.opacity = 1; }
  update(dt) {
    super.update(dt); if (this.left <= 0) return; this.left -= dt; this.live += dt; if (this.say > 0 && (this.say -= dt) <= 0) this.S.floatP(L('趁乱！', "While they're busy!"), 'gold', 1.15); /* 等砸出来那一串价钱飘完再说 */ this.ring(Math.max(0, this.left / K.sec)); this.set(Math.max(1, Math.ceil(this.left)));
    if (this.left <= 0) { this.S.mult.clear('act', 'chaos'); this.ring(0); this.set(''); this.dust.style.opacity = 0; }
  }
}
