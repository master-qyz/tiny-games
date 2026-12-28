// 招牌「空心球」（飞）：扔进车厢的货只占六成车位。大手套、钱袋、蹦床弹进来的、打板的都算；镇店货往前抛不算。
import { L } from '../../../i18n.js';
import { SIGN } from '../../../data/tune.js';
import { Badge } from './badge.js';

export default class Net extends Badge {
  static order = 500;
  constructor(S) { super(S, 'fly'); this.n = 0; S.bus.on('hoop', (e) => this._in(e)); }
  /** 预览也走这里：只改占多少车位 */
  loaded(c) { if (c.m.hoop && !c.trophy) c.slots *= SIGN.net.slots; }
  _in({ c }) { if (!c || c.trophy) return; const S = this.S; this.n++; this.set(this.n); this.kick('pop'); S.audio.play('hoop', { rate: 1.25, vol: 0.5, delay: 0.06 }); if (this.n === 1 || this.n % 4 === 0) S.floatP(L('空心！少占四成', 'Swish! 40% less space'), 'gold', 1.05); }
}
