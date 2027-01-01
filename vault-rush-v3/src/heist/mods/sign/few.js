// 精派招牌「少而精」：开走那一刻车上不超过 24 件，整车多一成（几件怎么算在 game/price.js 的 pieces，加价走 tally）。
// 名画能卷：抱着画按住抛键 0.6 秒，卷起来塞背包，占 2 格背包，车位照旧 4 格，进了背包磕不坏。掉在地上就散开，还是一幅画。
import { L } from '../../../i18n.js';
import { PRICE, SIGN } from '../../../data/tune.js';
import { pieces, vanK } from '../../../game/price.js';
import { TAP } from '../../interact.js';
import { bagOf } from '../../take.js';
import { Badge } from './badge.js';

const K = SIGN.few, UP = Math.round((PRICE.few - 1) * 100), REACH = 1.75, HOME = 3.6; // REACH：让着真够得着的东西、压过“手里占着”的灰提示；HOME：离车尾这么近就不提了，马上卸货、扑车

export default class Few extends Badge {
  constructor(S) { super(S, 'fine'); this.c = -1; this.tap = -9; this.n = { rolled: 0 }; }
  build() {
    const S = this.S, P = S.player, me = this; this.can = bagOf({ type: 'painting', rolled: true }) > 0;
    this.t0 = S.interact.add({ // 抱着画、身边没别的事时跟着人走的目标：动作键放下，按住抛键卷起来
      get x() { return P.pos.x; }, get z() { return P.pos.z; }, y: 2.3, r: 9, kind: 'roll', mode: 'tap', ic: 'down', touch: L('放下', 'Drop'), near: () => REACH, verb: L('放下', 'Drop'), val: 0, sub: '',
      ready: () => (me.can && P.held?.kind === 'art' && P.held.item.type === 'painting' && !P.held.lift && P.pos.z > S.van.at.rear + HOME ? 1 : 0), down: () => S.carry.release(),
      alt: { key: 'throw', sec: K.roll, verb: L('卷起来', 'Roll it up'), touch: L('按住·卷', 'Roll'), ic: 'fragile', ready: () => this._fits(), done: () => this._roll() },
    });
  }
  /** 背包里腾得出来吗：先记上“卷着”再问背包 */
  _fits() { const h = this.S.player.held; if (h?.item?.type !== 'painting') return false; const it = h.item; it.rolled = true; const ok = this.S.player.canStow(it); it.rolled = false; return ok; }
  _roll() {
    const S = this.S, P = S.player, h = P.held, it = h?.item; if (h?.kind !== 'art' || it.type !== 'painting') return; it.rolled = true; if (!P.stow(it)) { it.rolled = false; return; } P.held = null; S.run.rolled++; this.n.rolled++; this.tap = -9;
    S.items.launch({ type: it.type, mesh: h.mesh }, h.mesh.position, (o) => P.back(o), { dur: 0.35, arc: 0.5, spin: 1.5, s0: 1, s1: 0.2, done: (q) => { S.items.kill(q); P.bagPop = 1; } }); S.audio.play('paperflip'); S.floatP(L('卷好了', 'Rolled up'), 'good', 1);
  }
  dropped(it) { it.rolled = false; } // 散开了
  loaded(c) { if (c.item.rolled && !c.preview) c.item.rolled = false; }
  tally(T) { const S = this.S, k = vanK(S.run); if (!(k > 1)) return; T.lines.push({ over:true, id:'fine', label: L('精派招牌加价 · 少而精', 'Fine Crew bonus · Less Is More'), v: Math.round(S.van.value * (k - 1)) }); }
  /** 抛键被“卷起来”占着的时候，点一下照样是放下 */
  _tap() {
    const S = this.S, b = S.input.btn('throw'); if (b.pressed && S.interact.alt === this.t0.alt) this.tap = S.t; if (b.down || this.tap < 0) return; const quick = S.t - this.tap < TAP; this.tap = -9; if (quick && S.player.held?.item?.type === 'painting') S.carry.release();
  }
  update(dt) {
    super.update(dt); this._tap(); const n = pieces(this.S.run.cargo); if (n === this.c) return; const was = this.c; this.c = n; const ok = n <= PRICE.fewMax, r = +n.toFixed(1); this.set(n ? `${r}/${PRICE.fewMax}` : ''); this.chip.el.classList.toggle('off', !ok);
    if (n && ok && was <= 0) this.S.floatV(L(`件件是宝 +${UP}%`, `All killer, no filler +${UP}%`), 'gold', 1); else if (!ok && was <= PRICE.fewMax && was >= 0) this.S.floatV(L(`超过 ${PRICE.fewMax} 件了，不加价`, `Over ${PRICE.fewMax} pieces. No bonus.`), 'info', 0.95);
  }
}
