// 险派招牌「喝彩」：放倒一个保安，之后 10 秒从原位拿起来的货多值两成半，再倒一个重新数。抱大腿、被抓时挣开推倒的不算（那不叫本事）。
// 砸晕、撞飞、红布、蹦床、塔、货替你挡……都走 guards.down，都算。加价由 price 钩子报给公式。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { PRICE, SIGN } from '../../../data/tune.js';
import { Badge } from './badge.js';

const K = SIGN.ole, _v = new THREE.Vector3(), NOT = new Set(['free', 'hug', 'pin']), UP = Math.round((PRICE.cheer - 1) * 100);

export default class Ole extends Badge {
  constructor(S) { super(S, 'risk'); this.T = 0; this.n = { cheers: 0, took: 0 }; S.bus.on('guard:down', (e) => { if (!NOT.has(e.how) && S.phase === 'play') this._cheer(e.g); }); }
  price(f) { if (this.T > 0) f.cheer = true; }
  took(it, by) { if (this.T > 0 && by === 'me') { this.n.took++; const P = this.S.player.pos; if (it.type !== 'cash' || this.n.took % 5 === 0) this.S.fx.emit('star', _v.set(P.x, 1.5, P.z), 4, { speed: 1.6, up: 2 }); } }
  _cheer(g) {
    const S = this.S, fresh = !(this.T > 0); this.T = K.sec; this.n.cheers++; S.audio.play('crowd', { vol: fresh ? 1 : 0.6, rate: 1 + Math.min(0.2, this.n.cheers * 0.02) }); S.fx.emit('confetti', _v.set(g.x, 2, g.z), 14, { speed: 3, up: 3 }); if (fresh) S.floatP(L(`满堂彩 +${UP}%`, `The crowd goes wild +${UP}%`), 'gold', 1.15); this.kick('pop');
  }
  update(dt) { super.update(dt); if (this.T > 0) this.T = Math.max(0, this.T - dt); this.ring(this.T / K.sec); this.set(this.T > 0 ? `+${UP}%` : ''); }
}
