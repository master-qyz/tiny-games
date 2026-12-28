// 静派招牌「没来过」：连着安静每满 10 秒，之后拿的货多值 6%，最多加六成；一声大响清零，铃一响就没了。
// 安静了几秒由底座记（S.quiet：2 级以上的响声清零，被软垫盖掉的不算），这里只报给公式，再把涨了、没了喊出来。
import { L } from '../../../i18n.js';
import { PRICE } from '../../../data/tune.js';
import { Badge } from './badge.js';

const STEP = Math.round(PRICE.ghostStep * 100), LAST = Math.round(PRICE.ghostCap / PRICE.ghostStep);

export default class Ghost extends Badge {
  constructor(S) { super(S, 'hush'); this.at = 0; this.n = { best: 0, lost: 0 }; }
  price(f) { f.ghost = true; }
  update(dt) {
    super.update(dt); const S = this.S, u = S.alarm ? 0 : S.quiet / PRICE.ghostEvery, n = Math.min(LAST, Math.floor(u));
    if (n > this.at) { S.audio.play('hushpuff', { vol: 0.35, rate: 1.3 }); S.floatP(n >= LAST ? L(`嘘……+${STEP * n}% 封顶`, `Shh… +${STEP * n}%. Maxed out.`) : L(`嘘……+${STEP * n}%`, `Shh… +${STEP * n}%`), 'info', 0.8 + n * 0.02); this.kick('pop'); }
    else if (n < this.at) { this.n.lost++; this.kick('no'); if (!S.alarm) S.floatP(L('有动静，从头数', 'Too loud. Back to zero.'), 'bad', 0.95); }
    this.at = n; this.n.best = Math.max(this.n.best, n); this.set(n ? `+${STEP * n}%` : ''); this.ring(S.alarm || n >= LAST ? 0 : u - n);
  }
}
